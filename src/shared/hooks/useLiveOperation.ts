import { focusManager, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLiveNotice } from "@/shared/api/liveNotices";

/** Reads a private operation outside QueryCache. The first GET covers notices that arrived before
 * acceptance. A notice during a GET resolves the next wait, so a stale response cannot hide completion. */
export function useLiveOperation(type: string) {
  const pending = useRef(new Map<string, () => void>());
  function refresh(id: string | null = null) {
    if (id !== null) pending.current.get(id)?.();
    else for (const wake of pending.current.values()) wake();
  }
  useLiveNotice(type, notice => refresh(notice.id), { onResync: () => refresh(), readOnReady: true });
  useEffect(() => focusManager.subscribe(focused => { if (focused) refresh(); }), []);

  return useCallback(async function follow<T extends { state: string; turnTimeoutSeconds?: number | null }>(
    requestId: string,
    signal: AbortSignal,
    read: () => Promise<T>,
    timeoutSeconds?: number,
  ): Promise<T> {
    signal.throwIfAborted();
    let wake!: () => void;
    const changed = () => new Promise<void>(resolve => { wake = resolve; });
    const resume = () => wake();
    pending.current.set(requestId, resume);
    signal.addEventListener("abort", resume);
    let expired = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      for (;;) {
        const lastRead = expired;
        const next = changed();
        const status = await read();
        signal.throwIfAborted();
        if (lastRead || (status.state !== "pending" && status.state !== "running")) return status;
        const seconds = timeoutSeconds ?? status.turnTimeoutSeconds;
        // Explicit null means the server cannot confirm a running operation. Leave recovery
        // to the caller. Endpoints without this field can still be followed by notice alone.
        if (seconds === null) return status;
        if (timer === undefined && seconds !== undefined) {
          timer = setTimeout(() => { expired = true; resume(); }, seconds * 1000);
        }
        await next;
        signal.throwIfAborted();
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", resume);
      if (pending.current.get(requestId) === resume) pending.current.delete(requestId);
    }
  }, []);
}

/** A pending operation already read by TanStack Query. Its owner enables the first read and
 * decides when a failed read may be retried. The return value enables manual checks past the deadline. */
export function useLiveOperationQuery(type: string, pendingId: string | undefined, queryKey: QueryKey, timeoutSeconds?: number) {
  const client = useQueryClient();
  async function refreshPending(invalidatingClient?: QueryClient) {
    if (!pendingId) return;
    const filters = { queryKey, exact: true, type: "active" } as const;
    // A GET started before the notice may still say pending. Wait for it and only reread
    // if this same query is still active, without retrying a failed read.
    if (client.isFetching(filters)) {
      await client.refetchQueries(filters, { cancelRefetch: false });
    } else if (invalidatingClient === client) {
      return; // The full resync is about to read this idle query.
    }
    const current = client.getQueryState<{ state: string }>(queryKey);
    if (!current || current.status === "error") return;
    if (!current.data || current.data.state === "pending" || current.data.state === "running") {
      await client.refetchQueries(filters, { cancelRefetch: false });
    }
  }
  useLiveNotice(type, ({ id }) => {
    if (id === null || id === pendingId) void refreshPending();
  }, { onResync: refreshPending, readOnReady: true });

  const [overdueId, setOverdueId] = useState<string>();
  const checkDeadline = useEffectEvent(async (id: string) => {
    await refreshPending();
    setOverdueId(id);
  });
  useEffect(() => {
    if (!pendingId || !timeoutSeconds) return;
    const timer = setTimeout(() => { void checkDeadline(pendingId); }, timeoutSeconds * 1000);
    return () => clearTimeout(timer);
  }, [pendingId, timeoutSeconds]);
  return !!pendingId && overdueId === pendingId;
}
