import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { Picker } from "@/shared/ui/Picker";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import {
  addMcpConnection, authModes, fetchMcpConnection, mcpConnectionSettings, updateMcpConnection,
  type McpAuthMode, type McpConnection, type McpConnectionDetail,
} from "../api/mcp";
import { refreshMcpConnections, useMcpActionError } from "../useMcpConnections";

const emptyDraft = { name: "", url: "", authMode: "None" as McpAuthMode, headerName: "", secret: "", isEnabled: true };
const fields = ["name", "url", "authMode", "headerName", "secret"] as const;
type Draft = typeof emptyDraft;
type FieldErrors = Partial<Record<typeof fields[number], string>>;

function httpsDestination(address: string) {
  try {
    const url = new URL(address);
    if (url.protocol === "https:" && url.hostname && !url.username && !url.password &&
      !/[?#]/.test(address) && /^https:\/\//i.test(address)) return url.href;
  } catch {
    return undefined;
  }
}

export function McpConnectionDialog({ connection, onClose, focusFallback, onSaved }: {
  connection?: McpConnection;
  onClose: () => void;
  focusFallback?: RefObject<HTMLElement | null>;
  onSaved?: (result: McpConnectionDetail) => void;
}) {
  const { t } = useTranslation(["mcp", "common"]);
  const client = useQueryClient();
  const actionError = useMcpActionError();
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const [current, setCurrent] = useState(connection);
  const [draft, setDraft] = useState<Draft>(() => connection ? {
    ...mcpConnectionSettings(connection), headerName: connection.headerName ?? "", secret: "",
  } : emptyDraft);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const prefix = useId();
  const busy = useRef(false);
  const errorFocus = useRef<typeof fields[number]>(undefined);
  const notice = `mcp:connection-editor:${connection?.id ?? "new"}`;
  const destination = httpsDestination(draft.url.trim());
  const keepSecret = !!current && draft.authMode === current.authMode &&
    destination === httpsDestination(current.url);
  useEffect(() => () => { dismissNotification(notice); }, [notice]);
  useEffect(() => {
    if (pending || !errorFocus.current) return;
    document.getElementById(`${prefix}-${errorFocus.current}`)?.focus();
    errorFocus.current = undefined;
  }, [errors, pending, prefix]);

  function change<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft(previous => ({ ...previous, [field]: value, ...(field === "authMode" ? { secret: "" } : {}) }));
    setErrors(previous => ({ ...previous, [field]: undefined, ...(field === "authMode" ? { headerName: undefined, secret: undefined } : {}) }));
  }

  function showErrors(next: FieldErrors) {
    errorFocus.current = fields.find(field => next[field]);
    setErrors(next);
  }

  async function readConflict() {
    if (!connection) return;
    try {
      const latest = await fetchMcpConnection(connection.id);
      setCurrent(latest);
      setConflict(false);
      await refreshMcpConnections(client, latest);
      notify({ id: notice, kind: "warning", message: t("connection.conflict"), description: t("connection.conflictDetail") });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        void refreshMcpConnections(client);
        onClose();
        notify({ id: `mcp:missing:${connection.id}`, kind: "warning", message: t("notice.missing") });
        return;
      }
      if (actionError(notice, error).kind === "forbidden") onClose();
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const name = draft.name.trim();
    const url = draft.url.trim();
    const required = t("connection.required");
    const customHeader = draft.authMode === "CustomHeader";
    const headerName = customHeader ? draft.headerName.trim() : null;
    const secret = draft.authMode !== "None" ? draft.secret.trim() || null : null;

    if (!conflict) {
      const invalid: FieldErrors = {};
      if (!name) invalid.name = required;
      if (!url) invalid.url = required;
      else if (!destination) invalid.url = t("connection.invalidUrl");
      if (customHeader && !headerName) invalid.headerName = required;
      else if (headerName && !/^[!#$%&'*+.^_|~0-9a-z-]+$/i.test(headerName)) invalid.headerName = t("connection.invalidHeader");
      if (draft.authMode !== "None" && !keepSecret && !secret) invalid.secret = required;
      else if (draft.authMode === "Bearer" && secret && /^bearer(\s|$)/i.test(secret)) invalid.secret = t("connection.tokenWithBearer");
      if (Object.keys(invalid).length) { showErrors(invalid); return; }
    }

    busy.current = true;
    setPending(true);
    setErrors({});
    dismissNotification(notice);
    try {
      if (conflict) {
        await readConflict();
        return;
      }
      const body = { name, url, authMode: draft.authMode, headerName, secret, isEnabled: draft.isEnabled };
      const result = current ? await updateMcpConnection(current.id, body, current.revision) : await addMcpConnection(body);
      await refreshMcpConnections(client, result);
      onClose();
      onSaved?.(result);
      notify({ id: `mcp:saved:${result.id}`, kind: "success", message: t(current ? "notice.updated" : "notice.added", { name: result.name }) });
    } catch (error) {
      const visible = fields.filter(field => (field !== "headerName" || customHeader) && (field !== "secret" || draft.authMode !== "None"));
      const feedback = errorFeedback(error, { writing: true, fields: visible });
      if (error instanceof ApiError && error.code === "Mcp.Connection.RevisionConflict" && current) {
        setConflict(true);
        await readConflict();
      } else if (feedback.kind === "fields") {
        showErrors(Object.fromEntries(Object.entries(feedback.fields).map(([field, messages]) => [field, messages.join(" ")])));
      } else if (error instanceof ApiError && error.code === "Mcp.Connection.DestinationNotAllowed" && feedback.detail) {
        showErrors({ url: feedback.detail });
      } else if (actionError(notice, error).kind === "forbidden") {
        onClose();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const authId = `${prefix}-authMode`;
  const authLabel = t("columns.authMode");
  const title = connection ? t("actions.editOf", { name: connection.name }) : t("actions.add");
  const saving = t("actions.saving");
  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={restoreFocus} closeDisabledReason={pending ? saving : undefined}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form noValidate onSubmit={event => void save(event)} className="grid gap-4">
          <FormField label={t("columns.name")} required error={errors.name}>
            <Input id={`${prefix}-name`} name="name" value={draft.name} maxLength={120} required disabled={pending}
              onChange={event => change("name", event.target.value)} />
          </FormField>
          <FormField label={t("connection.https")} required error={errors.url}>
            <Input id={`${prefix}-url`} name="url" type="url" value={draft.url} maxLength={2048} required disabled={pending}
              onChange={event => change("url", event.target.value)} />
          </FormField>
          <FormField htmlFor={authId} label={authLabel} required error={errors.authMode}>
            <Picker trigger="field" label={authLabel} labelledBy={`${authId}-label`} disabled={pending} value={draft.authMode}
              options={authModes.map(id => ({
                id, label: t(id === "None" ? "auth.noneFull" : id === "CustomHeader" ? "auth.headerFull" : "auth.Bearer"),
              }))} onChange={value => { if (value !== draft.authMode) change("authMode", value as McpAuthMode); }} />
          </FormField>
          {draft.authMode === "CustomHeader" ? <FormField label={t("connection.headerName")} required error={errors.headerName}>
            <Input id={`${prefix}-headerName`} name="headerName" maxLength={64} value={draft.headerName} required disabled={pending}
              onChange={event => change("headerName", event.target.value)} />
          </FormField> : null}
          {draft.authMode !== "None" ? <FormField label={t(draft.authMode === "Bearer" ? "connection.token" : "connection.headerValue")}
            required={!keepSecret} help={t(draft.authMode === "Bearer" ? "connection.tokenHelp" : "connection.headerValueHelp")} error={errors.secret}>
            <Input id={`${prefix}-secret`} name="secret" type="password" autoComplete="new-password" maxLength={1024}
              value={draft.secret} required={!keepSecret} disabled={pending} placeholder={keepSecret ? t("connection.keepSecret") : undefined}
              onChange={event => change("secret", event.target.value)} />
          </FormField> : null}
          <CheckboxField label={t("status.active")} checked={draft.isEnabled} onCheckedChange={value => change("isEnabled", value)} disabled={pending} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t("common:actions.cancel")}</Button>
            <Button type="submit" pending={pending}>
              {pending ? saving : conflict ? t("common:actions.retry") : t(connection ? "common:actions.save" : "connection.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
