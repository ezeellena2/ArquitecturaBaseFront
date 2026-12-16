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
/// A2 (2026-12-12): los avisos de una ráfaga se juntan por `(tipo, id)` y se entregan juntos al cerrar la ventana, así que una
/// pantalla lee una vez por ventana y no una por aviso.
export const LIVE_NOTICE_WINDOW_MS = 300;

export interface LiveNotice {
  readonly type: string;
  readonly id: string | null;
}

export interface LiveNoticesConnectionOptions {
  readonly jitter?: () => number;
}

interface QueryRead {
  readonly client: QueryClient;
  readonly queryKey: QueryKey;
  readonly stamp: string;
}

interface NoticeSubscriber {
  readonly types: ReadonlySet<string>;
  readonly id?: string;
  /// Una consulta que se vuelve a leer: una vez por entrega, aunque la pidan varios avisos, tipos o suscriptores.
  readonly read?: QueryRead;
  readonly onNotice?: (notice: LiveNotice) => void;
  readonly onResync?: (invalidatingClient?: QueryClient) => void;
  readonly readOnReady?: boolean;
}

interface SseParsedEvent {
  readonly event: string;
  readonly data: string;
  readonly id?: string;
  readonly retry?: number;
}

const subscribers = new Set<NoticeSubscriber>();
const deferredNotices = new Map<string, LiveNotice>();
const windowNotices = new Map<string, LiveNotice>();
let windowTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
let pendingFullResync = false;
let pendingReady = false;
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

function noticeKey(notice: LiveNotice): string {
  return `${notice.type}:${notice.id ?? ""}`;
}

function clearNoticeWindow(): void {
  if (windowTimer !== undefined) {
    globalThis.clearTimeout(windowTimer);
    windowTimer = undefined;
  }
  windowNotices.clear();
}

function flushDeferredWork(): void {
  const readOnReady = pendingReady;
  pendingReady = false;
  if (pendingFullResync) {
    pendingFullResync = false;
    deferredNotices.clear();
    deliverResyncNow();
    return;
  }

  if (readOnReady) deliverReadyNow();
  if (deferredNotices.size === 0) {
    return;
  }

  const queued = [...deferredNotices.values()];
  deferredNotices.clear();
  deliverNoticesNow(queued);
}

function dispatchNotice(notice: LiveNotice): void {
  if (isDocumentHidden()) {
    deferredNotices.set(noticeKey(notice), notice);
    return;
  }

  windowNotices.set(noticeKey(notice), notice);
  windowTimer ??= globalThis.setTimeout(flushNoticeWindow, LIVE_NOTICE_WINDOW_MS);
}

function flushNoticeWindow(): void {
  windowTimer = undefined;
  const batch = [...windowNotices.values()];
  windowNotices.clear();
  if (isDocumentHidden()) {
    // The tab was hidden during the window: like any notice that arrives hidden, it waits until it is visible again.
    for (const notice of batch) {
      deferredNotices.set(noticeKey(notice), notice);
    }
    return;
  }

  deliverNoticesNow(batch);
}

function dispatchResync(): void {
  // A full resync reads every active query again: the notices of the open window are already part of it.
  clearNoticeWindow();
  if (isDocumentHidden()) {
    pendingFullResync = true;
    deferredNotices.clear();
    return;
  }

  deliverResyncNow();
}

function deliverNoticesNow(notices: readonly LiveNotice[]): void {
  const reads = new Map<string, QueryRead>();
  const calls: (() => void)[] = [];
  const heard = new Set<string>();
  for (const notice of notices) {
    if (notice.type === SYSTEM_PERMISSIONS_TYPE && activeQueryClient) {
      const stamp = JSON.stringify(CURRENT_USER_QUERY_KEY);
      reads.set(stamp, { client: activeQueryClient, queryKey: CURRENT_USER_QUERY_KEY, stamp });
    }

    let index = 0;
    for (const subscriber of subscribers) {
      index++;
      if (!subscriber.types.has(notice.type) || subscriber.id !== undefined && subscriber.id !== notice.id) {
        continue;
      }
      if (subscriber.read) {
        reads.set(subscriber.read.stamp, subscriber.read);
        continue;
      }
      // A handler hears each object once per delivery, whichever of its types changed it.
      const once = `${index}:${notice.id ?? ""}`;
      if (subscriber.onNotice && !heard.has(once)) {
        heard.add(once);
        const handler = subscriber.onNotice;
        calls.push(() => handler(notice));
      }
    }
  }

  // Whether a query is already reading is decided before this delivery starts any read, so it never waits on itself.
  const pending = [...reads.values()].map(read => ({ read, busy: read.client.isFetching({ queryKey: read.queryKey }) > 0 }));
  for (const { read, busy } of pending) {
    void readAgain(read, busy);
  }
  for (const call of calls) {
    call();
  }
}

/// Vuelve a leer una consulta sin cancelar la lectura en curso (`cancelRefetch: false`): varias entregas seguidas se suman a
/// la misma. Si ya leía antes de esta entrega, pudo haber leído antes del cambio: se la espera y se lee una vez más.
async function readAgain(read: QueryRead, busy: boolean): Promise<void> {
  if (busy) {
    await read.client.refetchQueries({ queryKey: read.queryKey, type: "active" }, { cancelRefetch: false });
  }
  await read.client.invalidateQueries({ queryKey: read.queryKey }, { cancelRefetch: false });
}

// An operation can finish before the first subscription or during an upstream outage
// outside the stream's replay history. Only subscribers awaiting such work opt in.
function deliverReadyNow(): void {
  for (const subscriber of subscribers) {
    if (subscriber.readOnReady) subscriber.onResync?.();
  }
}

function deliverResyncNow(): void {
  // Subscribers must see which reads were in flight before this invalidation starts new ones.
  for (const subscriber of subscribers) {
    subscriber.onResync?.(activeQueryClient ?? undefined);
  }
  if (activeQueryClient) {
    void activeQueryClient.invalidateQueries({ type: "active" });
  }
}

function typeSet(stamp: string): ReadonlySet<string> {
  return new Set(JSON.parse(stamp) as string[]);
}

function typeStamp(type: string | readonly string[]): string {
  return JSON.stringify(typeof type === "string" ? [type] : [...type].sort());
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

interface ReadyPayload {
  readonly epoch: string | undefined;
  readonly resumed: boolean;
  readonly last: number | undefined;
}

function parseReadyPayload(raw: string): ReadyPayload {
  try {
    const parsed: unknown = JSON.parse(raw);
    const record = typeof parsed === "object" && parsed !== null ? parsed as Record<string, unknown> : {};
    const epoch = typeof record.epoch === "string" && /^[0-9a-f]{32}$/.test(record.epoch) ? record.epoch : undefined;
    const last = typeof record.last === "number" && Number.isSafeInteger(record.last) && record.last >= 0 ? record.last : undefined;
    return { epoch, resumed: epoch !== undefined && record.resumed === true, last };
  } catch {
    return { epoch: undefined, resumed: false, last: undefined };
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
    // M14: where this tab resumes when it reconnects (every 15 minutes, when its token expires): the server's epoch and the last
    // notice it read. With them the server sends what the tab missed and it does not read every screen again.
    let resumeEpoch: string | undefined;
    let lastEventId: number | undefined;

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
          const response = await openAuthenticatedStream(LIVE_NOTICES_PATH, attemptController.signal,
            resumeEpoch !== undefined && lastEventId !== undefined ? { "Last-Event-ID": `${resumeEpoch}.${lastEventId}` } : undefined);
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
                case "ready": {
                  const ready = parseReadyPayload(frame.data);
                  // A stream that caught up on what the tab missed needs no resync; one that started over does, and its last id is
                  // where the tab resumes next time.
                  if (hasConnectedOnce && !ready.resumed) {
                    dispatchResync();
                  } else if (isDocumentHidden()) {
                    pendingReady = true;
                  } else {
                    deliverReadyNow();
                  }
                  hasConnectedOnce = true;
                  resumeEpoch = ready.epoch;
                  if (!ready.resumed) {
                    lastEventId = ready.last;
                  }
                  break;
                }
                case "notice": {
                  const parsed = parseNoticePayload(frame.data);
                  if (parsed) {
                    dispatchNotice(parsed);
                  }
                  const id = frame.id === undefined ? Number.NaN : Number(frame.id);
                  if (Number.isSafeInteger(id)) {
                    lastEventId = id;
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
        const jitter = nextJitter();
        // M14: every tab the server turned away at its limit came back at the same second. After a 429 the wait grows like
        // any other failure, never comes before Retry-After and is spread among the tabs (×1.0 to ×1.4).
        const waitMs = explicitDelayMs !== undefined
          ? Math.round(Math.max(explicitDelayMs, computedBackoff) * (1 + Math.max(0, jitter - 0.8)))
          : Math.round(computedBackoff * jitter);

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

/// Vuelve a leer `queryKey` cuando llega un aviso en vivo de `type` (uno o varios tipos, y `options.id`, si se indica): una vez
/// por ventana de entrega, aunque lleguen muchos.
export function useLiveQueryInvalidation(
  type: string | readonly string[],
  queryKey: QueryKey,
  options?: { readonly id?: string; readonly enabled?: boolean },
): void {
  const queryClient = useQueryClient();
  const enabled = options?.enabled ?? true;
  const targetId = options?.id;
  const serializedKey = JSON.stringify(queryKey);
  const types = typeStamp(type);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    ensureVisibilityListener();
    const subscriber: NoticeSubscriber = {
      types: typeSet(types),
      id: targetId,
      read: { client: queryClient, queryKey: JSON.parse(serializedKey) as QueryKey, stamp: serializedKey },
    };
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  }, [enabled, queryClient, serializedKey, targetId, types]);
}

/// Suscribe un manejador imperativo a avisos en vivo de `type` (uno o varios tipos; por ejemplo, una sugerencia pendiente
/// fuera de QueryCache). Oye cada objeto una vez por ventana de entrega.
export function useLiveNotice(
  type: string | readonly string[],
  handler: (notice: LiveNotice) => void,
  options?: { readonly id?: string; readonly enabled?: boolean; readonly onResync?: NoticeSubscriber["onResync"]; readonly readOnReady?: boolean },
): void {
  const enabled = options?.enabled ?? true;
  const targetId = options?.id;
  const readOnReady = options?.readOnReady;
  const types = typeStamp(type);
  const invokeHandler = useEffectEvent((notice: LiveNotice) => {
    handler(notice);
  });
  const invokeResync = useEffectEvent((invalidatingClient?: QueryClient) => {
    options?.onResync?.(invalidatingClient);
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    ensureVisibilityListener();
    const subscriber: NoticeSubscriber = {
      types: typeSet(types),
      id: targetId,
      onNotice: notice => invokeHandler(notice),
      onResync: client => invokeResync(client),
      readOnReady,
    };
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  }, [enabled, targetId, types, readOnReady]);
}

/// Emite un aviso en pruebas unitarias de pantallas o hooks sin levantar un stream HTTP. Se entrega, como los del stream, al
/// cerrar la ventana de `LIVE_NOTICE_WINDOW_MS`.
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
  clearNoticeWindow();
  pendingFullResync = false;
  pendingReady = false;
  activeQueryClient = null;
  resumeHiddenConnection = null;
}
