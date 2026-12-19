
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import { currentUserQueryKeyRoot } from "@/auth/useCurrentUser";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { Picker } from "@/shared/ui/Picker";
import { Skeleton } from "@/shared/ui/skeleton";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import {
  addExternalDatabase, externalDatabaseCodeExists, externalDatabaseKey, externalDatabaseSettings, externalDatabasesListKey,
  fetchExternalDatabase, inspectServerCertificate, tlsModes, updateExternalDatabase,
  type ExternalDatabase, type ExternalDatabaseInput, type ExternalDatabaseServerCertificate, type TlsMode,
} from "../api/externalDatabases";
import { isExternalDatabaseCodeInUse, isExternalDatabaseConflict } from "../errors";
import { certificateFileContent, maxCertificateFileBytes } from "../certificateFile";
import { ServerCertificateField } from "./ServerCertificateField";

/** A certificate file chosen in this dialog, read by the API: it goes with the next «Guardar». */
interface ChosenCertificate {
  content: string;
  details: ExternalDatabaseServerCertificate;
}

type Draft = Omit<ExternalDatabaseInput, "port" | "commandTimeoutSeconds" | "password" | "hostNameInCertificate" | "serverCertificate"> & {
  port: string;
  commandTimeoutSeconds: string;
  password: string;
  hostNameInCertificate: string;
  serverCertificate: ChosenCertificate | null;
};
type Field = keyof Draft;
type FieldErrors = Partial<Record<Field, string>>;
type Recovery = { kind: "conflict" } | { kind: "uncertain"; code: string };

const emptyDraft: Draft = {
  name: "", code: "", host: "", port: "", databaseName: "", sqlUserName: "", password: "",
  tlsMode: "Mandatory", hostNameInCertificate: "", commandTimeoutSeconds: "10", isEnabled: true, serverCertificate: null,
};
const requiredFields = ["name", "code", "host", "port", "databaseName", "sqlUserName", "commandTimeoutSeconds"] as const;
const identityFields = ["host", "port", "databaseName", "sqlUserName", "tlsMode", "hostNameInCertificate"] as const;
const validatesCertificate = (tlsMode: TlsMode) => tlsMode !== "PinnedServerCertificate";
const allowedTlsModes = (host: string): readonly TlsMode[] => host.trim() === "127.0.0.1" ? tlsModes : ["Mandatory", "Strict"];

function createDraft(connection?: ExternalDatabase): Draft {
  return connection ? {
    ...externalDatabaseSettings(connection), port: String(connection.port), commandTimeoutSeconds: String(connection.commandTimeoutSeconds),
    password: "", hostNameInCertificate: connection.hostNameInCertificate ?? "", serverCertificate: null,
  } : emptyDraft;
}

function matchesRange(value: string, min: number, max: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max;
}

function isVisibleField(key: string, tlsMode: TlsMode): key is Field {
  return Object.hasOwn(emptyDraft, key) && (key !== "hostNameInCertificate" || validatesCertificate(tlsMode))
    && (key !== "serverCertificate" || !validatesCertificate(tlsMode));
}

interface DialogProps {
  connection?: ExternalDatabase;
  onClose: () => void;
  focusFallback?: RefObject<HTMLElement | null>;
}

export function ExternalDatabaseDialog({ connection, onClose, focusFallback }: DialogProps) {
  const { t } = useTranslation(["externalDatabases", "common"]);
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const [pending, setPending] = useState(false);
  const [confirmedConnection, setConfirmedConnection] = useState<ExternalDatabase>();
  const query = useQuery({
    queryKey: externalDatabaseKey(connection?.id ?? ""),
    queryFn: ({ signal }) => fetchExternalDatabase(connection!.id, signal),
    enabled: !!connection,
    staleTime: 0,
    meta: { errorOwner: "local" },
  });
  const title = connection ? t("actions.editOf", { name: connection.name }) : t("actions.add");
  const noticeId = `external-databases:detail:${connection?.id ?? "new"}`;
  const error = query.error;
  if (connection && !confirmedConnection && query.isFetchedAfterMount && query.isSuccess && !query.isFetching) {
    setConfirmedConnection(query.data);
  }
  const opening = !!connection && !confirmedConnection;

  useEffect(() => {
    if (!error) return;
    if (errorFeedback(error).kind === "error") {
      notify({ id: noticeId, kind: "error", message: t(opening ? "editor.loadError" : "editor.refreshError"), description: readErrorMessage(error, t) });
    }
  }, [error, noticeId, opening, t]);
  useEffect(() => () => { dismissNotification(noticeId); }, [noticeId]);

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={restoreFocus}
        closeDisabledReason={pending ? t("editor.saving") : undefined}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        {opening && (query.isPending || query.isFetching) ? (
          <div role="status" aria-label={t("common:states.loading")} className="grid gap-4">
            {requiredFields.map(field => <Skeleton key={field} className="h-8 w-full" />)}
          </div>
        ) : opening ? (
          <>
            <EmptyState embedded title={error instanceof ApiError && error.status === 403
              ? t("common:errors.forbidden.title") : t("editor.loadError")}
              action={error instanceof ApiError && error.status === 403 ? undefined : (
                <Button type="button" variant="outline" onClick={() => void query.refetch()}>{t("common:actions.retry")}</Button>
              )}
            />
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common:actions.close")}</Button></DialogFooter>
          </>
        ) : (
          <ExternalDatabaseForm connection={confirmedConnection} onClose={onClose} pending={pending} onPendingChange={setPending} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ExternalDatabaseForm({ connection, onClose, pending, onPendingChange }: DialogProps & {
  pending: boolean;
  onPendingChange: (value: boolean) => void;
}) {
  const { t } = useTranslation(["externalDatabases", "common"]);
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => createDraft(connection));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [baseline, setBaseline] = useState(connection);
  const [recovery, setRecovery] = useState<Recovery>();
  const [reading, setReading] = useState(false);
  const noticeId = `external-databases:save:${connection?.id ?? "new"}`;
  const conflictNotice = noticeId + ":conflict";
  const form = useRef<HTMLFormElement>(null);
  const destination = {
    host: draft.host.trim().toLowerCase(), port: Number(draft.port),
    databaseName: draft.databaseName.trim(), sqlUserName: draft.sqlUserName.trim(), tlsMode: draft.tlsMode,
    hostNameInCertificate: validatesCertificate(draft.tlsMode) ? draft.hostNameInCertificate.trim() || null : null,
  };
  const pinned = !validatesCertificate(draft.tlsMode);
  // Another certificate is another destination (BE6-A): the saved password does not go to it.
  const savedCertificate = baseline?.tlsMode === "PinnedServerCertificate" ? baseline.serverCertificate : null;
  const changesCertificate = pinned && draft.serverCertificate !== null && draft.serverCertificate.details.thumbprint !== savedCertificate?.thumbprint;
  const shownCertificate = pinned ? draft.serverCertificate?.details ?? savedCertificate : null;
  const changesDestination = baseline !== undefined && identityFields.some(field => baseline[field] !== destination[field]);
  const changesIdentity = changesDestination || (baseline !== undefined && changesCertificate);
  const passwordRequired = !baseline || changesIdentity;

  useEffect(() => () => { dismissNotification(conflictNotice); }, [conflictNotice]);

  function change<K extends Field>(field: K, value: Draft[K]) {
    setDraft(previous => {
      const next = { ...previous, [field]: value };
      if (field === "host" && !allowedTlsModes(next.host).includes(next.tlsMode)) next.tlsMode = "Mandatory";
      return next;
    });
    setErrors(previous => ({
      ...previous, [field]: undefined,
      ...(field === "host" ? { tlsMode: undefined } : {}),
      ...(identityFields.some(identityField => identityField === field) ? { password: undefined } : {}),
    }));
  }

  function validate() {
    const result: FieldErrors = {};
    for (const field of requiredFields) {
      if (!draft[field].trim()) result[field] = t("editor.required");
    }
    if (draft.code.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.code.trim())) result.code = t("editor.invalidCode");
    if (passwordRequired && !draft.password.trim()) {
      result.password = t(changesDestination ? "editor.passwordRequiredForDestination"
        : changesIdentity ? "editor.passwordRequiredForCertificate" : "editor.required");
    }
    if (pinned && !shownCertificate) result.serverCertificate = t("editor.certificate.required");
    if (draft.port && !matchesRange(draft.port, 1, 65_535)) result.port = t("editor.invalidPort", { min: "1", max: "65535" });
    if (draft.commandTimeoutSeconds && !matchesRange(draft.commandTimeoutSeconds, 3, 30)) result.commandTimeoutSeconds = t("editor.invalidTimeout", { min: 3, max: 30 });
    return result;
  }

  function showFieldErrors(next: FieldErrors) {
    setErrors(next);
    form.current?.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
  }

  async function readCurrent(attempt: Recovery) {
    try {
      let existingCode: string | undefined;
      if (connection) {
        const latest = await fetchExternalDatabase(connection.id);
        client.setQueryData(externalDatabaseKey(latest.id), latest);
        setBaseline(latest);
      } else if (attempt.kind === "uncertain") {
        if (await externalDatabaseCodeExists(attempt.code)) existingCode = attempt.code;
      }
      setRecovery(undefined);
      void client.invalidateQueries({ queryKey: externalDatabasesListKey });
      if (attempt.kind === "conflict" && connection) {
        notify({ id: conflictNotice, kind: "warning", message: t("editor.conflict", { name: connection.name }), description: t("editor.conflictDetail") });
      } else if (existingCode === draft.code.trim()) {
        showFieldErrors({ code: t("editor.inUse") });
      } else if (existingCode) {
        notify({ id: conflictNotice, kind: "info", message: t("editor.rereadFound", { code: existingCode }), description: t("editor.rereadDetail") });
      } else {
        notify({ id: conflictNotice, kind: "info", message: t("editor.reread"), description: t("editor.rereadDetail") });
      }
    } catch (error) {
      const feedback = errorFeedback(error);
      if (feedback.kind === "forbidden") {
        void client.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
        onClose();
      } else if (feedback.kind === "error") {
        notify({ id: noticeId, kind: "error", message: readErrorMessage(error, t) });
      }
    }
  }

  async function pickCertificate(file: File) {
    setErrors(previous => ({ ...previous, serverCertificate: undefined }));
    if (file.size > maxCertificateFileBytes) {
      setErrors(previous => ({ ...previous, serverCertificate: t("editor.certificate.tooLarge", { max: maxCertificateFileBytes / 1024 }) }));
      return;
    }
    setReading(true);
    try {
      const content = await certificateFileContent(file);
      const details = await inspectServerCertificate(content);
      setDraft(previous => ({ ...previous, serverCertificate: { content, details } }));
    } catch (error) {
      const message = error instanceof ApiError ? error.errors?.serverCertificate?.[0] : undefined;
      if (message) {
        setErrors(previous => ({ ...previous, serverCertificate: message }));
        return;
      }
      const feedback = errorFeedback(error);
      if (feedback.kind === "forbidden") {
        void client.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
        onClose();
      } else if (!["session", "cancelled"].includes(feedback.kind)) {
        notify({ id: noticeId, kind: "error", message: operationalErrorMessage(error, t) });
      }
    } finally {
      setReading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || reading) return;
    const invalid = recovery ? {} : validate();
    if (Object.keys(invalid).length > 0) {
      showFieldErrors(invalid);
      return;
    }

    setErrors({});
    onPendingChange(true);
    dismissNotification(noticeId);
    dismissNotification(conflictNotice);
    try {
      if (recovery) {
        await readCurrent(recovery);
        return;
      }
      const body: ExternalDatabaseInput = {
        ...destination, name: draft.name.trim(), code: draft.code.trim(),
        password: draft.password.trim() ? draft.password : null,
        commandTimeoutSeconds: Number(draft.commandTimeoutSeconds), isEnabled: draft.isEnabled,
        serverCertificate: pinned ? draft.serverCertificate?.content ?? null : null,
      };
      const result = baseline ? await updateExternalDatabase(baseline.id, body, baseline.revision) : await addExternalDatabase(body);
      client.setQueryData(externalDatabaseKey(result.id), result);
      await client.invalidateQueries({ queryKey: externalDatabasesListKey });
      onClose();
      notify({ id: noticeId, kind: "success", message: t(connection ? "notice.saved" : "notice.added", { name: result.name }) });
    } catch (error) {
      if (connection && isExternalDatabaseConflict(error)) {
        const conflict = { kind: "conflict" } as const;
        setRecovery(conflict);
        await readCurrent(conflict);
        return;
      }

      const mapped: FieldErrors = {};
      let hiddenError: string | undefined;
      if (error instanceof ApiError) {
        for (const [rawField, messages] of Object.entries(error.errors ?? {})) {
          const field = rawField[0]?.toLowerCase() + rawField.slice(1);
          if (isVisibleField(field, draft.tlsMode)) mapped[field] = messages[0];
          else hiddenError ??= messages[0];
        }
        if (isExternalDatabaseCodeInUse(error)) mapped.code = error.detail ?? t("editor.inUse");
      }
      if (Object.keys(mapped).length > 0) showFieldErrors(mapped);
      const feedback = errorFeedback(error, { writing: true });
      if (feedback.kind === "uncertain") {
        setRecovery({ kind: "uncertain", code: draft.code.trim() });
        notify({ id: noticeId, kind: "error", message: operationalErrorMessage(error, t) });
        return;
      }
      if (feedback.kind === "forbidden") {
        void client.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
        onClose();
      } else if (!["session", "cancelled"].includes(feedback.kind) && (!Object.keys(mapped).length || hiddenError)) {
        notify({ id: noticeId, kind: "error", message: hiddenError ?? operationalErrorMessage(error, t, "save") });
      }
    } finally {
      onPendingChange(false);
    }
  }

  function input(field: Exclude<Field, "isEnabled" | "tlsMode" | "serverCertificate">, label: string, options: {
    type?: "number" | "password"; optional?: boolean; help?: string; placeholder?: string;
  } = {}) {
    const required = !options.optional;
    return (
      <FormField label={label} required={required} error={errors[field]} help={options.help}>
        <Input type={options.type ?? "text"} name={field} autoComplete={options.type === "password" ? "new-password" : "off"}
          spellCheck={false} aria-required={required || undefined} value={draft[field]} placeholder={options.placeholder}
          readOnly={pending} onChange={event => change(field, event.target.value)} />
      </FormField>
    );
  }

  return (
    <form ref={form} className="grid gap-3" noValidate onSubmit={event => void submit(event)}>
      {input("name", t("columns.name"))}
      {input("code", t("columns.code"), { help: t("editor.codeHelp") })}
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        {input("host", t("editor.host"), { help: t("editor.hostHelp") })}
        {input("port", t("editor.port"), { type: "number" })}
      </div>
      {input("databaseName", t("editor.databaseName"))}
      <div className="grid grid-cols-2 gap-3">
        {input("sqlUserName", t("editor.sqlUserName"))}
        {input("password", t("editor.password"), {
          type: "password", optional: !passwordRequired,
          placeholder: passwordRequired ? undefined : t("editor.passwordUnchanged"),
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <FormField label={t("editor.tlsMode")} required help={t("editor.tlsHelp")} error={errors.tlsMode}>
          <Picker label={t("editor.tlsMode")} value={draft.tlsMode} disabled={pending}
            options={allowedTlsModes(draft.host).map(id => ({ id, label: t(`editor.tls.${id}`) }))}
            onChange={value => {
              const mode = tlsModes.find(mode => mode === value);
              if (mode) change("tlsMode", mode);
            }} />
        </FormField>
        {input("commandTimeoutSeconds", t("editor.commandTimeoutSeconds"), { type: "number" })}
      </div>
      {validatesCertificate(draft.tlsMode)
        ? input("hostNameInCertificate", t("editor.hostNameInCertificate"), { optional: true, help: t("editor.certificateHelp") })
        : <ServerCertificateField certificate={shownCertificate} isNew={changesCertificate} reading={reading} disabled={pending}
          error={errors.serverCertificate} onPick={file => void pickCertificate(file)} />}
      <CheckboxField label={t("status.active")} checked={draft.isEnabled} disabled={pending} error={errors.isEnabled}
        onCheckedChange={value => change("isEnabled", value)} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>{t("common:actions.cancel")}</Button>
        <Button type="submit" pending={pending} disabled={reading}>{t(recovery
          ? pending ? "common:states.loading" : "editor.rereadAction"
          : pending ? "editor.saving" : connection ? "common:actions.save" : "editor.add")}</Button>
      </DialogFooter>
    </form>
  );
}
