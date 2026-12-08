import { useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { openAuthenticatedStream } from "./httpClient";

const LIVE_NOTICES_PATH = "/api/live-notices";
const DEFAULT_RETRY_MS = 3_000;
const MAX_BACKOFF_MS = 30_000;
const REPLACED_VISIBLE_COOLDOWN_MS = 10_000;
const IDLE_WATCHDOG_MS = 65_000;
const SYSTEM_PERMISSIONS_TYPE = "system.permissions";
const CURRENT_USER_QUERY_KEY = ["current-user"] as const;

export interface LiveNotice {
  readonly type: string;
  readonly id: string | null;
}

export interface LiveNoticesConnectionOptions {
  readonly jitter?: () => number;
}

interface NoticeSubscriber {
  readonly type: string;
  readonly id?: string;
  readonly dedupeKey?: string;
  readonly onNotice: (notice: LiveNotice) => void;
  readonly onResync?: () => void;
}

interface SseParsedEvent {
  readonly event: string;
  readonly data: string;
  readonly id?: string;
  readonly retry?: number;
}

const subscribers = new Set<NoticeSubscriber>();
const deferredNotices = new Map<string, LiveNotice>();
let pendingFullResync = false;
let activeQueryClient: QueryClient | null = null;
let visibilityBound = false;
let resumeHiddenConnection: (() => void) | null = null;

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function ensureVisibilityListener(): void {
  if (visibilityBound || typeof document === "undefined") {
    return;
  }
  visibilityBound = true;
  document.addEventListener("visibilitychange", handleVisibilityChange);
}

function handleVisibilityChange(): void {
  if (isDocumentHidden()) {
    return;
  }

  flushDeferredWork();
  if (resumeHiddenConnection) {
    const resume = resumeHiddenConnection;
    resumeHiddenConnection = null;
    resume();
  }
}

function flushDeferredWork(): void {
  if (pendingFullResync) {
    pendingFullResync = false;
    deferredNotices.clear();
    deliverResyncNow();
    return;
  }

  if (deferredNotices.size === 0) {
    return;
  }

  const queued = [...deferredNotices.values()];
  deferredNotices.clear();
  for (const notice of queued) {
    deliverNoticeNow(notice);
  }
}

function dispatchNotice(notice: LiveNotice): void {
  if (isDocumentHidden()) {
    deferredNotices.set(`${notice.type}:${notice.id ?? ""}`, notice);
    return;
  }

  deliverNoticeNow(notice);
}

function dispatchResync(): void {
  if (isDocumentHidden()) {
    pendingFullResync = true;
    deferredNotices.clear();
    return;
  }

  deliverResyncNow();
}

function deliverNoticeNow(notice: LiveNotice): void {
  if (notice.type === SYSTEM_PERMISSIONS_TYPE && activeQueryClient) {
    void activeQueryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
  }

  const seenDedupeKeys = new Set<string>();
  for (const subscriber of subscribers) {
    if (subscriber.type !== notice.type) {
      continue;
    }
    if (subscriber.id !== undefined && subscriber.id !== notice.id) {
      continue;
    }
    if (subscriber.dedupeKey) {
      if (seenDedupeKeys.has(subscriber.dedupeKey)) {
        continue;
      }
      seenDedupeKeys.add(subscriber.dedupeKey);
    }
    subscriber.onNotice(notice);
  }
}

function deliverResyncNow(): void {
  if (activeQueryClient) {
    void activeQueryClient.invalidateQueries({ type: "active" });
  }

  for (const subscriber of subscribers) {
    subscriber.onResync?.();
  }
}

function defaultJitter(): number {
  return 0.8 + Math.random() * 0.4;
}

function parseRetryAfterMs(response: Response): number | undefined {
  const raw = response.headers.get("retry-after");
  if (!raw) return undefined;
  const seconds = Number.parseInt(raw, 10);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, MAX_BACKOFF_MS * 2) : undefined;
}

function parseNoticePayload(raw: string): LiveNotice | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.type !== "string" || record.type.length === 0) return null;
    const id = typeof record.id === "string" ? record.id : record.id === null || record.id === undefined ? null : null;
    return { type: record.type, id };
  } catch {
    return null;
  }
}

async function consumeSseStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onActivity: () => void,
  onEvent: (event: SseParsedEvent) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let eventName = "message";
  let eventId: string | undefined;
  let retryMs: number | undefined;
  let dataLines: string[] = [];
  let hasFields = false;

  function flushFrame() {
    if (!hasFields) {
      return;
    }
    onEvent({
      event: eventName,
      data: dataLines.join("\n"),
      id: eventId,
      retry: retryMs,
    });
    eventName = "message";
    eventId = undefined;
    retryMs = undefined;
    dataLines = [];
    hasFields = false;
  }

  function processLine(line: string) {
    if (line.length === 0) {
      flushFrame();
      return;
    }
    if (line.startsWith(":")) {
      return;
    }

    hasFields = true;
    const colon = line.indexOf(":");
    const field = colon >= 0 ? line.slice(0, colon) : line;
    let value = colon >= 0 ? line.slice(colon + 1) : "";
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }

    switch (field) {
      case "event":
        eventName = value || "message";
        break;
      case "data":
        dataLines.push(value);
        break;
      case "id":
        eventId = value;
        break;
      case "retry": {
        const parsed = Number.parseInt(value, 10);
        if (Number.isFinite(parsed) && parsed >= 500) {
          retryMs = parsed;
        }
        break;
      }
    }
  }

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (signal.aborted) {
        return;
      }
      if (done) {
        buffer += decoder.decode();
        if (buffer.length > 0) {
          for (const line of buffer.split(/\r\n|\r|\n/)) {
            processLine(line);
          }
          buffer = "";
        }
        flushFrame();
        return;
      }

      onActivity();
      buffer += decoder.decode(value, { stream: true });

      let match: RegExpExecArray | null;
      const lineBreak = /\r\n|\r|\n/;
      while ((match = lineBreak.exec(buffer)) !== null) {
        const line = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        processLine(line);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader already released or closed.
    }
  }
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = globalThis.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      globalThis.clearTimeout(timer);
      resolve();
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function waitUntilVisibleOrAborted(signal: AbortSignal): Promise<void> {
  if (!isDocumentHidden() || signal.aborted) {
    return Promise.resolve();
  }
  return new Promise(resolve => {
    function finish() {
      signal.removeEventListener("abort", finish);
      if (resumeHiddenConnection === finish) {
        resumeHiddenConnection = null;
      }
      resolve();
    }
    resumeHiddenConnection = finish;
    signal.addEventListener("abort", finish, { once: true });
  });
}

/// Mantiene la única conexión SSE autenticada de la sesión (ADR 0043). Se monta una vez en `AppLayout`.
export function useLiveNoticesConnection(enabled: boolean, options?: LiveNoticesConnectionOptions): void {
  const queryClient = useQueryClient();
  const nextJitter = useEffectEvent(() => (options?.jitter ?? defaultJitter)());

  useEffect(() => {
    if (!enabled) {
      return;
    }

    ensureVisibilityListener();
    activeQueryClient = queryClient;
    const sessionController = new AbortController();
    const { signal } = sessionController;

    let hasConnectedOnce = false;
    let baseRetryMs = DEFAULT_RETRY_MS;
    let consecutiveFailures = 0;

    async function runLoop() {
      while (!signal.aborted) {
        const attemptController = new AbortController();
        const onSessionAbort = () => attemptController.abort();
        signal.addEventListener("abort", onSessionAbort, { once: true });

        let watchdogTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
        const clearWatchdog = () => {
          if (watchdogTimer !== undefined) {
            globalThis.clearTimeout(watchdogTimer);
            watchdogTimer = undefined;
          }
        };
        const resetWatchdog = () => {
          clearWatchdog();
          watchdogTimer = globalThis.setTimeout(() => {
            attemptController.abort();
          }, IDLE_WATCHDOG_MS);
        };

        let explicitDelayMs: number | undefined;
        let replacedByAnotherTab = false;

        try {
          const response = await openAuthenticatedStream(LIVE_NOTICES_PATH, attemptController.signal);
          if (signal.aborted) {
            return;
          }

          if (response.status === 401 || response.status === 403 || response.status === 404) {
            // Sesión vencida sin renovación, sin permiso o cuenta inexistente: no insistir.
            return;
          }

          if (!response.ok || !response.body) {
            consecutiveFailures++;
            explicitDelayMs = response.status === 429 ? parseRetryAfterMs(response) : undefined;
          } else {
            consecutiveFailures = 0;
            resetWatchdog();

            await consumeSseStream(response.body, attemptController.signal, resetWatchdog, frame => {
              if (frame.retry !== undefined) {
                baseRetryMs = frame.retry;
              }

              switch (frame.event) {
                case "ready":
                  if (hasConnectedOnce) {
                    dispatchResync();
                  } else {
                    hasConnectedOnce = true;
                  }
                  break;
                case "notice": {
                  const parsed = parseNoticePayload(frame.data);
                  if (parsed) {
                    dispatchNotice(parsed);
                  }
                  break;
                }
                case "resync":
                  dispatchResync();
                  break;
                case "replaced":
                  replacedByAnotherTab = true;
                  break;
                case "ping":
                default:
                  break;
              }
            });
          }
        } catch {
          if (signal.aborted) {
            return;
          }
          consecutiveFailures++;
        } finally {
          clearWatchdog();
          signal.removeEventListener("abort", onSessionAbort);
        }

        if (signal.aborted) {
          return;
        }

        if (replacedByAnotherTab) {
          if (isDocumentHidden()) {
            await waitUntilVisibleOrAborted(signal);
            continue;
          }
          await waitAbortable(REPLACED_VISIBLE_COOLDOWN_MS, signal);
          continue;
        }

        const exponent = Math.max(0, consecutiveFailures - 1);
        const computedBackoff = Math.min(MAX_BACKOFF_MS, baseRetryMs * (2 ** exponent));
        const jitteredBackoff = Math.round(computedBackoff * nextJitter());
        const waitMs = explicitDelayMs !== undefined ? Math.max(explicitDelayMs, baseRetryMs) : jitteredBackoff;

        await waitAbortable(waitMs, signal);
      }
    }

    void runLoop();

    return () => {
      sessionController.abort();
      if (activeQueryClient === queryClient) {
        activeQueryClient = null;
      }
    };
  }, [enabled, queryClient]);
}

/// Invalida `queryKey` cuando llega un aviso en vivo de `type` (y `options.id`, si se indica).
export function useLiveQueryInvalidation(
  type: string,
  queryKey: QueryKey,
  options?: { readonly id?: string; readonly enabled?: boolean },
): void {
  const queryClient = useQueryClient();
  const enabled = options?.enabled ?? true;
  const targetId = options?.id;
  const serializedKey = JSON.stringify(queryKey);
  const invalidateTarget = useEffectEvent(() => {
    void queryClient.invalidateQueries({ queryKey });
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    ensureVisibilityListener();
    const subscriber: NoticeSubscriber = {
      type,
      id: targetId,
      dedupeKey: `query:${type}:${targetId ?? "*"}:${serializedKey}`,
      onNotice: () => {
        invalidateTarget();
      },
    };
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  }, [enabled, serializedKey, targetId, type]);
}

/// Suscribe un manejador imperativo a avisos en vivo de `type` (por ejemplo, una sugerencia pendiente fuera de QueryCache).
export function useLiveNotice(
  type: string,
  handler: (notice: LiveNotice) => void,
  options?: { readonly id?: string; readonly enabled?: boolean; readonly onResync?: () => void },
): void {
  const enabled = options?.enabled ?? true;
  const targetId = options?.id;
  const invokeHandler = useEffectEvent((notice: LiveNotice) => {
    handler(notice);
  });
  const invokeResync = useEffectEvent(() => {
    options?.onResync?.();
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    ensureVisibilityListener();
    const subscriber: NoticeSubscriber = {
      type,
      id: targetId,
      onNotice: notice => invokeHandler(notice),
      onResync: () => invokeResync(),
    };
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  }, [enabled, targetId, type]);
}

/// Emite un aviso en pruebas unitarias de pantallas o hooks sin levantar un stream HTTP.
export function emitLiveNoticeForTest(notice: LiveNotice): void {
  dispatchNotice(notice);
}

/// Emite una señal de resincronización en pruebas unitarias de pantallas o hooks.
export function emitLiveResyncForTest(): void {
  dispatchResync();
}

export function resetLiveNoticesForTest(): void {
  subscribers.clear();
  deferredNotices.clear();
  pendingFullResync = false;
  activeQueryClient = null;
  resumeHiddenConnection = null;
}
