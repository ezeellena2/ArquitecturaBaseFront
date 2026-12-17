import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "@/shared/ui/button";
import { ComparisonTable, type ComparisonGroup } from "@/shared/ui/ComparisonTable";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FormField } from "@/shared/ui/FormField";
import { Picker } from "@/shared/ui/Picker";
import { Skeleton } from "@/shared/ui/skeleton";
import { Surface } from "@/shared/ui/Surface";
import { Textarea } from "@/shared/ui/textarea";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import {
  fetchMcpConnection, fetchMcpPermissions, mcpPermissionsKey, updateMcpTool,
  type McpConnectionDetail, type McpParameter, type McpTool,
} from "../api/mcp";
import { refreshMcpConnections, useMcpActionError, useMcpReadNotice } from "../useMcpConnections";
import { toolEnableBlock } from "../toolAvailability";

const defaultPermission = "ai.assistant.use";
const min = 10;
const max = 300;
const fields = ["requiredPermissionCode", "adminDescription"] as const;
type FieldErrors = Partial<Record<typeof fields[number], string>>;
type Translate = ReturnType<typeof useTranslation<"mcp">>["t"];
type SaveKind = "enable" | "disable";

function parameterType(parameter: McpParameter, t: Translate): string {
  if (parameter.items) return t("tool.Array", {
    type: parameterType(parameter.items, t), min: parameter.minItems, max: parameter.maxItems,
  });
  if (parameter.properties) return t("tool.Object", {
    fields: parameter.properties.map(field => `${field.name} (${parameterValue(field, t)})`).join(", "),
  });
  const parts = [t(`tool.${parameter.type}`)];
  if (parameter.options.length) parts.push(t("tool.options", { options: parameter.options.join(", ") }));
  if (parameter.minimum !== undefined) parts.push(t("tool.minimum", { value: parameter.minimum }));
  if (parameter.maximum !== undefined) parts.push(t("tool.maximum", { value: parameter.maximum }));
  return parts.join(" · ");
}

function parameterValue(parameter: McpParameter, t: Translate): string {
  const type = parameterType(parameter, t);
  return t("tool.paramValue", { type, requirement: t(parameter.required ? "tool.required" : "tool.optional") });
}

function parameterChanges(tool: McpTool, t: Translate): ComparisonGroup[] {
  const previous = new Map(tool.approvedParameters?.map(parameter => [parameter.name, parameter]));
  const current = new Map(tool.parameters.map(parameter => [parameter.name, parameter]));
  const names = new Set([...previous.keys(), ...current.keys()]);
  return [...names].flatMap(name => {
    const before = previous.get(name);
    const after = current.get(name);
    if (before && after && JSON.stringify(before) === JSON.stringify(after)) return [];
    return [{
      key: name, identity: [name],
      lines: [{ key: name, before: before ? parameterValue(before, t) : "—", after: after
        ? <strong>{parameterValue(after, t)}</strong>
        : <span className="text-[var(--color-content-muted)]">{t("tool.removed")}</span> }],
    }];
  });
}

export function McpToolDialog({ connection, tool, onClose, focusFallback }: {
  connection: McpConnectionDetail;
  tool: McpTool;
  onClose: () => void;
  focusFallback?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation(["mcp", "common"]);
  const client = useQueryClient();
  const actionError = useMcpActionError();
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const prefix = useId();
  const [reviewedTool, setReviewedTool] = useState(tool);
  const [permission, setPermission] = useState(tool.requiredPermissionCode ?? defaultPermission);
  const [description, setDescription] = useState(tool.adminDescription ?? tool.serverDescription?.slice(0, max) ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState<SaveKind>();
  const [conflict, setConflict] = useState<SaveKind>();
  const [missing, setMissing] = useState(false);
  const busy = useRef(false);
  const errorFocus = useRef<typeof fields[number]>(undefined);
  const current = connection.tools.find(item => item.id === tool.id);
  const notice = `mcp:tool-editor:${tool.id}`;
  const permissions = useQuery({
    queryKey: mcpPermissionsKey, queryFn: ({ signal }) => fetchMcpPermissions(signal),
    meta: { errorOwner: "local" },
  });
  useMcpReadNotice(notice + ":permissions", t("notice.permissions"), permissions.error);
  useEffect(() => () => { dismissNotification(notice); }, [notice]);
  useEffect(() => {
    if (pending || !errorFocus.current) return;
    document.getElementById(`${prefix}-${errorFocus.current}`)?.focus();
    errorFocus.current = undefined;
  }, [errors, pending, prefix]);

  const reviewing = reviewedTool.state === "RequiresReview";
  const editing = tool.state === "Enabled" && !reviewing;
  const title = t(reviewing ? "tool.reviewTitle" : editing ? "actions.editOf" : "tool.enableTitle", { name: tool.name });
  const approvalBlock = missing || !current ? t("blocked.missingTool")
    : !permissions.data ? t("blocked.permissions") : toolEnableBlock(reviewedTool, connection, t);
  const groups = reviewing && reviewedTool.schemaSha256 ? parameterChanges(reviewedTool, t) : [];
  const incompatible = reviewedTool.compatibility === "NonScalarSchema" || reviewedTool.compatibility === "WritesData"
    ? t(`blocked.${reviewedTool.compatibility}`) : undefined;
  const actionLabel = t(reviewing ? "tool.approve" : editing ? "common:actions.save" : "tool.enable");
  const saving = t("actions.saving");
  const permissionLabel = t("columns.requiredPermission");
  const permissionId = `${prefix}-requiredPermissionCode`;

  function showErrors(next: FieldErrors) {
    errorFocus.current = fields.find(field => next[field]);
    setErrors(next);
  }

  async function readConflict(kind: SaveKind) {
    try {
      const latest = await fetchMcpConnection(connection.id);
      const updated = latest.tools.find(item => item.id === tool.id);
      if (updated) setReviewedTool(updated);
      setMissing(!updated);
      setConflict(undefined);
      await refreshMcpConnections(client, latest);
      notify({ id: notice, kind: "warning", message: t("tool.conflict"),
        description: t(!updated ? "blocked.missingTool" : kind === "disable" ? "tool.conflictDisable" : editing ? "tool.conflictSave" : "tool.conflictEnable") });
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

  async function save(kind: SaveKind) {
    if (busy.current || missing || !current || (kind === "enable" && approvalBlock && !conflict)) return;
    const isEnabled = kind === "enable";
    const text = description.trim();
    if (isEnabled && !conflict) {
      const invalid: FieldErrors = {};
      if (!permissions.data?.some(item => item.code === permission)) invalid.requiredPermissionCode = t("tool.permissionRequired");
      if (text.length < min || text.length > max) invalid.adminDescription = t("tool.descriptionLength", { min, max });
      if (Object.keys(invalid).length) { showErrors(invalid); return; }
    }
    busy.current = true;
    setPending(kind);
    setErrors({});
    dismissNotification(notice);
    try {
      if (conflict) {
        await readConflict(conflict);
        return;
      }
      const result = await updateMcpTool(connection.id, tool.id, {
        isEnabled, requiredPermissionCode: isEnabled ? permission : reviewedTool.requiredPermissionCode,
        adminDescription: isEnabled ? text : reviewedTool.adminDescription,
        expectedRevision: reviewedTool.revision, schemaSha256: reviewedTool.schemaSha256,
      });
      await refreshMcpConnections(client, result);
      onClose();
      notify({ id: `mcp:tool:${tool.id}`, kind: "success", message: t(!isEnabled ? "notice.toolDisabled" : editing ? "notice.toolUpdated" : "notice.toolEnabled", { name: tool.name }) });
    } catch (error) {
      const feedback = errorFeedback(error, { writing: true, fields });
      if (error instanceof ApiError && error.code === "Mcp.Tool.RevisionConflict") {
        setConflict(kind);
        await readConflict(kind);
      } else if (error instanceof ApiError && error.code === "Mcp.Tool.InvalidPermission") {
        showErrors({ requiredPermissionCode: t("tool.permissionRequired") });
        void permissions.refetch();
      } else if (error instanceof ApiError && error.code === "Mcp.Tool.NotFound") {
        setMissing(true);
        void refreshMcpConnections(client);
        notify({ id: notice, kind: "warning", message: t("blocked.missingTool") });
      } else if (feedback.kind === "fields") {
        showErrors(Object.fromEntries(Object.entries(feedback.fields).map(([field, messages]) => [field, messages.join(" ")])));
      } else {
        if (actionError(notice, error).kind === "forbidden") onClose();
        if (error instanceof ApiError && ["Mcp.Tool.ToolLimitReached", "Mcp.Tool.NotCompatible"].includes(error.code ?? ""))
          void refreshMcpConnections(client);
      }
    } finally {
      setPending(undefined);
      busy.current = false;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(conflict ?? "enable");
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent aria-describedby={undefined} className={reviewing ? "sm:max-w-2xl" : undefined}
        onCloseAutoFocus={restoreFocus} closeDisabledReason={pending ? saving : undefined}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form noValidate onSubmit={submit} className="grid gap-4">
          {reviewing ? <Surface>
            {incompatible ? <EmptyState embedded title={t(`compatibility.${reviewedTool.compatibility}`)} description={incompatible} />
              : groups.length ? <ComparisonTable columns={{ identity: [{ key: "name", header: t("tool.parameter") }],
              before: t("tool.approved"), after: t("tool.current") }} groups={groups} />
              : <EmptyState embedded title={t("tool.schemaUpdated")} />}
          </Surface> : <Surface>
            <DataList flush items={[
              { key: "description", label: t("tool.serverDescription"), value: reviewedTool.serverDescription || "—" },
              ...reviewedTool.parameters.map(parameter => ({
                key: `parameter:${parameter.name}`, label: parameter.name, value: parameterValue(parameter, t),
              })),
            ]} />
          </Surface>}
          {permissions.isPending ? <Skeleton role="status" aria-label={t("common:states.loading")} className="h-8 w-full" />
            : permissions.isError && !permissions.data ? <EmptyState embedded
              title={permissions.error instanceof ApiError && permissions.error.status === 403 ? t("common:errors.forbidden.title") : t("notice.permissions")}
              action={permissions.error instanceof ApiError && permissions.error.status === 403 ? undefined
                : <Button type="button" variant="outline" onClick={() => void permissions.refetch()}>{t("common:actions.retry")}</Button>} />
            : <FormField htmlFor={permissionId} label={permissionLabel} required help={t("tool.permissionHelp")} error={errors.requiredPermissionCode}>
              <Picker trigger="field" label={permissionLabel} labelledBy={`${permissionId}-label`}
                value={permissions.data?.some(item => item.code === permission) ? permission : ""}
                options={permissions.data?.map(item => ({ id: item.code, label: item.name, description: item.area })) ?? []}
                disabled={!!pending || missing} onChange={value => {
                  setPermission(value);
                  setErrors(previous => ({ ...previous, requiredPermissionCode: undefined }));
                }} />
            </FormField>}
          <FormField label={t("columns.adminDescription")} required help={t("tool.descriptionHelp")} error={errors.adminDescription}>
            <Textarea id={`${prefix}-adminDescription`} value={description} maxLength={max} required
              rows={4} disabled={!!pending || missing} onChange={event => {
                setDescription(event.target.value);
                setErrors(previous => ({ ...previous, adminDescription: undefined }));
              }} />
          </FormField>
          <span className="-mt-3 text-right text-xs tabular-nums text-[var(--color-content-muted)]">
            {t("tool.characters", { length: description.length, max })}
          </span>
          <DialogFooter>
            {reviewing ? <Button type="button" variant="outline" className="sm:mr-auto" pending={pending === "disable"}
              disabled={!!pending || missing} onClick={() => void save("disable")}>
              {pending === "disable" ? t("actions.disabling") : t("actions.disable")}
            </Button> : null}
            <Button type="button" variant="outline" disabled={!!pending} onClick={onClose}>{t("common:actions.cancel")}</Button>
            <DisabledReason reason={conflict || pending ? undefined : approvalBlock} className="max-sm:*:flex-1">
              <Button type="submit" pending={pending === "enable"} disabled={!!pending || (!!approvalBlock && !conflict)}>
                {pending === "enable" ? saving : conflict ? t("common:actions.retry") : actionLabel}
              </Button>
            </DisabledReason>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
