import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { ApiError } from "@/shared/api/ApiError";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { ActionsMenu } from "@/shared/ui/ActionsMenu";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataList } from "@/shared/ui/DataList";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { CheckIcon, PencilIcon, PowerIcon, RefreshIcon, TrashIcon } from "@/shared/ui/icons";
import { notify } from "@/shared/ui/notifications";
import { Page } from "@/shared/ui/Page";
import { Skeleton } from "@/shared/ui/skeleton";
import { Surface } from "@/shared/ui/Surface";
import { fetchMcpConnection, mcpDetailKey, mcpListRoute, updateMcpTool, type McpTool } from "../api/mcp";
import { McpAddress, McpChecked, McpConnectionState, McpQuota } from "../components/McpConnectionCells";
import { McpConnectionDialog } from "../components/McpConnectionDialog";
import { McpToolDialog } from "../components/McpToolDialog";
import { McpTools } from "../components/McpTools";
import { refreshMcpConnections, useMcpActionError, useMcpConnectionActions, useMcpReadNotice } from "../useMcpConnections";

export function McpConnectionPage() {
  const { connectionId = "" } = useParams();
  return <McpConnectionDetail key={connectionId} connectionId={connectionId} />;
}

function McpConnectionDetail({ connectionId }: { connectionId: string }) {
  const { t, i18n } = useTranslation(["mcp", "common"]);
  const { data: user } = useCurrentUser();
  const canManage = usePermissions().has("mcp.manage");
  const phone = useMediaQuery("(width < 640px)");
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const listSearch = typeof location.state?.listSearch === "string" && location.state.listSearch.startsWith("?")
    ? location.state.listSearch : "";
  const backTo = { to: mcpListRoute + listSearch, label: t("back") };
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [tool, setTool] = useState<McpTool>();
  const menu = useRef<HTMLButtonElement>(null);
  const toolsHeading = useRef<HTMLHeadingElement>(null);
  const actions = useMcpConnectionActions();
  const actionError = useMcpActionError();
  const { data: connection, error, isPending, refetch } = useQuery({
    queryKey: mcpDetailKey(connectionId), queryFn: ({ signal }) => fetchMcpConnection(connectionId, signal),
    meta: { errorOwner: "local" },
  });
  const title = connection?.name ?? t("title");
  useBreadcrumbLeaf(connection?.name);
  useMcpReadNotice(`mcp:detail:${connectionId}`, t("notice.loadDetail"), error);

  const disable = useMutation({
    mutationFn: (tool: McpTool) => updateMcpTool(connectionId, tool.id, {
      isEnabled: false, requiredPermissionCode: tool.requiredPermissionCode, adminDescription: tool.adminDescription,
      expectedRevision: tool.revision, schemaSha256: tool.schemaSha256,
    }),
    onSuccess: async (result, tool) => {
      await refreshMcpConnections(client, result);
      notify({ id: `mcp:tool:${tool.id}`, kind: "success", message: t("notice.toolDisabled", { name: tool.name }) });
      if (document.activeElement === document.body) toolsHeading.current?.focus();
    },
    onError: (error, tool) => {
      const id = `mcp:tool:${tool.id}`;
      if (error instanceof ApiError && error.code === "Mcp.Tool.RevisionConflict") {
        void refetch();
        notify({ id, kind: "warning", message: t("tool.conflict"), description: t("tool.conflictRow") });
      } else {
        const feedback = actionError(id, error);
        if (feedback.kind === "uncertain") void refetch();
      }
    },
  });

  if (error instanceof ApiError && error.status === 403) return <ForbiddenPage title={title} backTo={backTo} />;
  if (!connection || (error instanceof ApiError && error.status === 404)) {
    const missing = error instanceof ApiError && error.status === 404;
    return <Page title={title} backTo={backTo} loading={isPending}>
      {isPending ? <Surface title={t("zones.connection")} padded>
        <div role="status" aria-label={t("common:states.loading")} className="grid gap-3">
          <Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4 w-1/3" />
        </div>
      </Surface> : <EmptyState title={t(missing ? "notice.missing" : "notice.loadDetail")} action={missing
        ? <Button asChild variant="outline"><Link to={backTo.to}>{backTo.label}</Link></Button>
        : <Button variant="outline" onClick={() => void refetch()}>{t("common:actions.retry")}</Button>} />}
    </Page>;
  }

  const discovering = actions.discovery.isPending;
  const operating = discovering || actions.toggle.isPending || disable.isPending;
  const waitReason = actions.waiting ? t("discovery.wait", { wait: actions.waiting }) : undefined;
  const headerActions = canManage ? (
    <div className="flex items-center gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-[minmax(0,1fr)_auto]">
      <DisabledReason reason={waitReason} className="max-sm:[&>button]:w-full">
        <Button type="button" variant="outline" size={phone ? "touch" : "default"} pending={discovering}
          className="max-sm:w-full" disabled={actions.toggle.isPending || disable.isPending || !!waitReason}
          onClick={() => actions.startDiscovery(connection)}>
          {discovering ? null : <RefreshIcon aria-hidden="true" />}{t(discovering ? "actions.discovering" : "actions.discover")}
        </Button>
      </DisabledReason>
      <span>
        <ActionsMenu label={t("actions.more")} variant="outline" size={phone ? "icon-touch" : "icon"} triggerRef={menu} pending={actions.toggle.isPending}
          disabled={discovering || disable.isPending}
          onCloseAutoFocus={event => { event.preventDefault(); menu.current?.focus(); }}
          items={[
            { label: t("actions.editConnection"), icon: PencilIcon, onSelect: () => setEditing(true) },
            { label: t(connection.isEnabled ? "actions.pause" : "actions.activate"),
              icon: connection.isEnabled ? PowerIcon : CheckIcon, onSelect: () => actions.toggle.mutate(connection) },
            { label: t("actions.delete"), icon: TrashIcon, destructive: true, onSelect: () => setDeleting(true) },
          ]} />
      </span>
    </div>
  ) : undefined;

  return (
    <Page title={title} backTo={backTo} actions={headerActions} statusInlineOnMobile status={<>
      <McpConnectionState enabled={connection.isEnabled} badge />
      <McpQuota count={connection.totalEnabledToolCount} limit={connection.toolLimit} />
    </>}>
      <div className="grid gap-4">
        <Surface title={t("zones.connection")}>
          <DataList flush items={[
            { key: "url", label: t("columns.url"), value: <McpAddress url={connection.url} /> },
            { key: "auth", label: t("columns.authMode"), value: t(`auth.${connection.authMode}`) },
            { key: "checked", label: t("columns.lastDiscoveredAtUtc"), value: <McpChecked connection={connection} language={i18n.language} zone={user?.timeZoneId} /> },
          ]} />
        </Surface>
        <McpTools connection={connection} discovering={discovering} phone={phone} busy={operating} titleRef={toolsHeading}
          onEdit={canManage ? setTool : undefined} onDisable={canManage ? item => disable.mutate(item) : undefined}
          disablingId={disable.isPending ? disable.variables.id : undefined} />
      </div>
      {canManage && editing ? <McpConnectionDialog connection={connection} onClose={() => setEditing(false)} focusFallback={menu} /> : null}
      {canManage && tool ? <McpToolDialog connection={connection} tool={tool} onClose={() => setTool(undefined)} focusFallback={toolsHeading} /> : null}
      {canManage && deleting ? <ConfirmDialog open onOpenChange={setDeleting}
        title={t("delete.title", { name: connection.name })} description={t("delete.description")}
        confirmLabel={t("actions.delete")} destructive pending={actions.remove.isPending} pendingLabel={t("actions.deleting")}
        focusFallback={menu} onConfirm={() => actions.remove.mutate(connection, {
          onSuccess: () => { void navigate(backTo.to, { replace: true }); actions.forget(connection.id); },
        })} /> : null}
    </Page>
  );
}
