import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { currentUserQueryKeyRoot } from "@/auth/useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import {
  deleteMcpConnection, discoverMcpTools, mcpConnectionSettings, mcpDetailKey, mcpDetailRoot,
  mcpListKey, updateMcpConnection, type McpConnection, type McpConnectionDetail,
} from "./api/mcp";

export async function refreshMcpConnections(client: QueryClient, result?: McpConnectionDetail) {
  if (result) {
    const current = mcpDetailKey(result.id);
    await client.cancelQueries({ queryKey: current });
    client.setQueryData(current, result);
  }
  await Promise.all([
    client.invalidateQueries({ queryKey: mcpListKey }),
    client.invalidateQueries({ queryKey: mcpDetailRoot, predicate: query => query.queryKey[2] !== result?.id }),
  ]);
}

export function useMcpReadNotice(id: string, message: string, error: unknown) {
  const { t } = useTranslation(["mcp", "common"]);
  useEffect(() => {
    if (error && errorFeedback(error).kind === "error" && !(error instanceof ApiError && error.status === 404))
      notify({ id, kind: "error", message, description: readErrorMessage(error, t) });
    else
      dismissNotification(id);
  }, [error, id, message, t]);
  useEffect(() => () => { dismissNotification(id); }, [id]);
}

export function useMcpActionError() {
  const client = useQueryClient();
  const { t } = useTranslation(["mcp", "common"]);
  return (id: string, error: unknown) => {
    const feedback = errorFeedback(error, { writing: true });
    if (feedback.kind === "forbidden")
      void client.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
    else if (feedback.kind !== "session" && feedback.kind !== "cancelled")
      notify({ id, kind: "error", message: operationalErrorMessage(error, t) });
    return feedback;
  };
}

export function useMcpConnectionActions() {
  const client = useQueryClient();
  const { t } = useTranslation(["mcp", "common"]);
  const actionError = useMcpActionError();
  const wait = useCountdown(0);
  const waitText = useWaitText("long");
  const waiting = wait.isRunning ? waitText(wait.seconds) : undefined;
  const mounted = useRef(false);
  const activeDiscovery = useRef<string | null>(null);
  const discoveryNotice = useRef<string | null>(null);
  const discoveryBlockedUntil = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (discoveryNotice.current) dismissNotification(discoveryNotice.current);
    };
  }, []);

  const discovery = useMutation({
    mutationFn: (row: McpConnection) => discoverMcpTools(row.id),
    onSuccess: async (result, row) => {
      const id = `mcp:discover:${result.id}`;
      if (mounted.current) {
        if (result.lastDiscoveryStatus === "Succeeded") {
          notify({ id, kind: "success", message: t("notice.responded", { name: result.name }) });
        } else {
          const timedOut = result.lastDiscoveryErrorCode === "Mcp.Connection.Timeout";
          notify({
            id, kind: "error",
            message: t(timedOut ? "notice.discoveryFailed" : "notice.discoveryRejected", { name: result.name }),
            description: t(timedOut ? "discovery.timeout" : "discovery.failure", { seconds: result.timeoutSeconds }),
            action: { label: t("common:actions.retry"), onClick: () => startDiscovery(row) },
          });
        }
      }
      await refreshMcpConnections(client, result);
    },
    onError: (error, row) => {
      const id = `mcp:discover:${row.id}`;
      const feedback = errorFeedback(error, { writing: true });
      if (feedback.kind === "wait") {
        const seconds = Math.max(1, Math.ceil(feedback.retryAfterSeconds ?? 1));
        discoveryBlockedUntil.current = Date.now() + seconds * 1000;
        wait.restart(seconds);
        notify({ id, kind: "error", message: t("notice.discoveryRejected", { name: row.name }),
          description: t("discovery.wait", { wait: waitText(seconds) }) });
      } else {
        actionError(id, error);
      }
      if (feedback.kind === "uncertain" || (error instanceof ApiError && [404, 409].includes(error.status)))
        void refreshMcpConnections(client);
    },
  });

  function startDiscovery(row: McpConnection) {
    if (!mounted.current || activeDiscovery.current || discoveryBlockedUntil.current > Date.now()) return;
    const id = `mcp:discover:${row.id}`;
    if (discoveryNotice.current) dismissNotification(discoveryNotice.current);
    discoveryNotice.current = id;
    activeDiscovery.current = id;
    discovery.mutate(row, { onSettled: () => { activeDiscovery.current = null; } });
  }

  const toggle = useMutation({
    mutationFn: (row: McpConnection) => updateMcpConnection(row.id, {
      ...mcpConnectionSettings(row), secret: null, isEnabled: !row.isEnabled,
    }, row.revision),
    onSuccess: async (result) => {
      await refreshMcpConnections(client, result);
      notify({ id: `mcp:status:${result.id}`, kind: "success",
        message: t(result.isEnabled ? "notice.activated" : "notice.paused", { name: result.name }) });
    },
    onError: (error, row) => {
      const feedback = actionError(`mcp:status:${row.id}`, error);
      if (feedback.kind === "uncertain" || (error instanceof ApiError && [404, 409].includes(error.status)))
        void refreshMcpConnections(client);
    },
  });

  const remove = useMutation({
    mutationFn: (row: McpConnection) => deleteMcpConnection(row.id),
    onSuccess: (_, row) => {
      notify({ id: `mcp:delete:${row.id}`, kind: "success", message: t("notice.deleted", { name: row.name }) });
    },
    onError: (error, row) => {
      const feedback = actionError(`mcp:delete:${row.id}`, error);
      if (feedback.kind === "uncertain" || (error instanceof ApiError && [404, 409].includes(error.status)))
        void refreshMcpConnections(client);
    },
  });

  const forget = useCallback((id: string) => {
    client.removeQueries({ queryKey: mcpDetailKey(id) });
    void refreshMcpConnections(client);
  }, [client]);

  return { startDiscovery, discovery, toggle, remove, forget, waiting };
}
