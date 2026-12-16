import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureHttpClient, resetHttpClient } from "./httpClient";
import { createQueryClient } from "./queryClient";
import { supportContext } from "@/shared/lib/supportContext";
import { useLiveOperation, useLiveOperationQuery } from "@/shared/hooks/useLiveOperation";
import {
  LIVE_NOTICE_WINDOW_MS,
  emitLiveNoticeForTest,
  emitLiveResyncForTest,
  resetLiveNoticesForTest,
  useLiveNotice,
  useLiveNoticesConnection,
  useLiveQueryInvalidation,
  type LiveNotice,
} from "./liveNotices";

interface ControlledStream {
  readonly push: (chunk: string) => void;
  readonly close: () => void;
  readonly error: (reason?: unknown) => void;
  readonly signal: AbortSignal;
}

function createControlledSseResponse(signal: AbortSignal, status = 200, headers?: Record<string, string>) {
  const encoder = new TextEncoder();
  let controllerRef!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controllerRef = controller;
      signal.addEventListener("abort", () => {
        try {
          controller.close();
        } catch {
          // Stream already closed.
        }
      }, { once: true });
    },
  });

  const response = new Response(stream, {
    status,
    headers: { "Content-Type": "text/event-stream", ...headers },
  });

  const handle: ControlledStream = {
    push: (chunk: string) => controllerRef.enqueue(encoder.encode(chunk)),
    close: () => controllerRef.close(),
    error: (reason?: unknown) => controllerRef.error(reason ?? new TypeError("Stream dropped")),
    signal,
  };

  return { response, handle };
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

function invalidatedKeys(spy: { mock: { calls: unknown[][] } }): unknown[] {
  return spy.mock.calls.map(([filters]) => (filters as { queryKey?: unknown }).queryKey ?? filters);
}

describe("liveNotices SSE client (ADR 0043)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetHttpClient();
    resetLiveNoticesForTest();
    setVisibility("visible");
  });

  afterEach(() => {
    resetLiveNoticesForTest();
    resetHttpClient();
    setVisibility("visible");
    toast.dismiss();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("sends Bearer token, parses split SSE frames, invalidates matching queries, and refreshes active queries only on reconnect or resync", async () => {
    const streams: ControlledStream[] = [];
    const seenAuth: (string | null)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenAuth.push(headers.get("authorization"));
      const { response, handle } = createControlledSseResponse(init!.signal!);
      streams.push(handle);
      return response;
    });

    configureHttpClient({ getAccessToken: () => "token-inicial", getLanguage: () => "es" });

    const client = createQueryClient();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const receivedNotices: LiveNotice[] = [];
    let resyncCount = 0;

    function Wrapper({ children }: PropsWithChildren) {
      return createElement(QueryClientProvider, { client }, children);
    }

    const hook = renderHook(() => {
      useLiveNoticesConnection(true, { jitter: () => 1 });
      useLiveQueryInvalidation("whatsapp.chat", ["whatsapp", "list"]);
      useLiveQueryInvalidation("whatsapp.chat", ["whatsapp", "thread", "chat-1"], { id: "chat-1" });
      useLiveNotice("whatsapp.chat", notice => receivedNotices.push(notice), {
        id: "chat-1",
        onResync: () => { resyncCount++; },
      });
    }, { wrapper: Wrapper });

    await act(async () => {});
    expect(seenAuth).toEqual(["Bearer token-inicial"]);
    expect(streams).toHaveLength(1);

    // Primer ready (fragmentado con \r\n y comentarios): NO dispara resync global.
    await act(async () => {
      streams[0].push(": comentario\r\nevent: rea");
      streams[0].push("dy\r\nretry: 2000\r\ndata: {\"v\":1}\r\n\r\n");
    });
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(resyncCount).toBe(0);

    // Aviso para otro contacto: al cerrar la ventana invalida la lista sin cancelar una lectura en curso, no el hilo de chat-1.
    await act(async () => {
      streams[0].push("id: 1\nevent: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-2\"}\n\n");
    });
    expect(invalidateSpy).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] }, { cancelRefetch: false });
    expect(invalidatedKeys(invalidateSpy)).not.toContainEqual(["whatsapp", "thread", "chat-1"]);
    expect(receivedNotices).toEqual([]);

    invalidateSpy.mockClear();

    // Aviso para chat-1 + system.permissions.
    await act(async () => {
      streams[0].push(
        "id: 2\nevent: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-1\"}\n\n"
        + "id: 3\nevent: notice\ndata: {\"type\":\"system.permissions\",\"id\":null}\n\n",
      );
      await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] }, { cancelRefetch: false });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "thread", "chat-1"] }, { cancelRefetch: false });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["current-user"] }, { cancelRefetch: false });
    expect(receivedNotices).toEqual([{ type: "whatsapp.chat", id: "chat-1" }]);

    invalidateSpy.mockClear();

    // Corte de conexión y reconexión tras retry=2000ms: el segundo ready SÍ dispara resync único.
    await act(async () => {
      streams[0].close();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(streams).toHaveLength(2);

    await act(async () => {
      streams[1].push("event: ready\ndata: {\"v\":1}\n\n");
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ type: "active" });
    expect(resyncCount).toBe(1);

    hook.unmount();
    expect(streams[1].signal.aborted).toBe(true);
  });

  it("renews token once on 401, calls onSessionExpired on unrecoverable 401, honors 429 Retry-After, and fails silently without toasts or traceId", async () => {
    let token = "expired-token";
    let expiredCalls = 0;
    let renewCalls = 0;
    let attempt = 0;
    const streams: ControlledStream[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      attempt++;
      if (attempt === 1) {
        return new Response(JSON.stringify({ status: 401, traceId: "00-11111111111111111111111111111111-2222222222222222-01" }), {
          status: 401,
          headers: { "Content-Type": "application/problem+json" },
        });
      }
      if (attempt === 2) {
        return new Response(JSON.stringify({ status: 429, retryAfter: 7, traceId: "00-33333333333333333333333333333333-4444444444444444-01" }), {
          status: 429,
          headers: { "Content-Type": "application/problem+json", "Retry-After": "7" },
        });
      }
      if (attempt === 3) {
        const { response, handle } = createControlledSseResponse(init!.signal!);
        streams.push(handle);
        return response;
      }
      return new Response(JSON.stringify({ status: 401 }), { status: 401 });
    });

    configureHttpClient({
      getAccessToken: () => token,
      renewSession: async () => {
        renewCalls++;
        if (renewCalls === 1) {
          token = "fresh-token";
          return token;
        }
        return undefined;
      },
      onSessionExpired: () => {
        expiredCalls++;
      },
    });

    const client = createQueryClient();
    function Wrapper({ children }: PropsWithChildren) {
      return createElement(QueryClientProvider, { client }, children);
    }

    const hook = renderHook(() => {
      useLiveNoticesConnection(true, { jitter: () => 1 });
    }, { wrapper: Wrapper });

    await act(async () => {});
    // Attempt 1 (401) -> renewed -> Attempt 2 (429 Retry-After: 7)
    expect(renewCalls).toBe(1);
    expect(attempt).toBe(2);
    expect(toast.getToasts()).toHaveLength(0);
    expect(supportContext().lastTraceId).toBeNull();

    // Nunca antes de los 7 s del Retry-After, y repartido entre pestañas (M14): con jitter 1 espera ×1,2, 8,4 s.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8399);
    });
    expect(attempt).toBe(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(attempt).toBe(3);
    expect(streams).toHaveLength(1);

    // Watchdog de 65 s sin latidos: aborta y al reconectar recibe 401 definitivo -> onSessionExpired y frena.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(65_000);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(expiredCalls).toBe(1);
    expect(toast.getToasts()).toHaveLength(0);
    expect(supportContext().lastTraceId).toBeNull();

    const attemptsAfterExpiry = attempt;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(attempt).toBe(attemptsAfterExpiry);

    hook.unmount();
  });

  it("keeps stream open while tab is hidden, defers and deduplicates invalidations until visible, and pauses reconnection on event: replaced while hidden", async () => {
    const streams: ControlledStream[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const { response, handle } = createControlledSseResponse(init!.signal!);
      streams.push(handle);
      return response;
    });

    configureHttpClient({ getAccessToken: () => "token" });

    const client = createQueryClient();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const delivered: LiveNotice[] = [];

    function Wrapper({ children }: PropsWithChildren) {
      return createElement(QueryClientProvider, { client }, children);
    }

    const hook = renderHook(() => {
      useLiveNoticesConnection(true, { jitter: () => 1 });
      useLiveQueryInvalidation("whatsapp.chat", ["whatsapp", "list"]);
      useLiveNotice("whatsapp.chat", notice => delivered.push(notice), { id: "chat-1" });
    }, { wrapper: Wrapper });

    await act(async () => {});
    await act(async () => {
      streams[0].push("event: ready\ndata: {\"v\":1}\n\n");
    });

    // Ocultamos la pestaña: el stream NO se aborta.
    act(() => {
      setVisibility("hidden");
    });
    expect(streams[0].signal.aborted).toBe(false);

    // Llegan 3 avisos repetidos con la pestaña oculta: 0 invalidaciones en segundo plano.
    await act(async () => {
      streams[0].push(
        "event: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-1\"}\n\n"
        + "event: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-1\"}\n\n"
        + "event: ping\ndata: {}\n\n",
      );
    });
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(delivered).toHaveLength(0);

    // Al volver a estar visible, dispara una sola vez.
    act(() => {
      setVisibility("visible");
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] }, { cancelRefetch: false });
    expect(delivered).toEqual([{ type: "whatsapp.chat", id: "chat-1" }]);

    // Si estando oculta es desplazada por una 6ta pestaña (event: replaced), pausa reconexión hasta volver a visible.
    act(() => {
      setVisibility("hidden");
    });
    await act(async () => {
      streams[0].push("event: replaced\ndata: {\"reason\":\"connection-limit\"}\n\n");
      streams[0].close();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(streams).toHaveLength(1);

    await act(async () => {
      setVisibility("visible");
    });
    expect(streams).toHaveLength(2);

    hook.unmount();
  });
  it("joins a burst into one read per window and, when the query was already reading, waits for it and reads once more without cancelling it", async () => {
    const client = createQueryClient();
    let reads = 0;
    let holding = false;
    let release: (() => void) | undefined;
    const heard: LiveNotice[] = [];

    function Wrapper({ children }: PropsWithChildren) {
      return createElement(QueryClientProvider, { client }, children);
    }

    const hook = renderHook(() => {
      useQuery({
        queryKey: ["whatsapp", "list", 1],
        queryFn: async () => {
          reads++;
          if (holding) {
            await new Promise<void>(done => { release = done; });
          }
          return reads;
        },
      });
      useLiveQueryInvalidation(["whatsapp.chat", "whatsapp.read-state"], ["whatsapp", "list"]);
      useLiveNotice(["whatsapp.chat", "whatsapp.thread"], notice => heard.push(notice), { id: "chat-1" });
    }, { wrapper: Wrapper });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(reads).toBe(1);

    // Ten notices of four contacts and three types in one window: the list reads once and the handler hears chat-1 once.
    act(() => {
      for (let index = 0; index < 8; index++) {
        emitLiveNoticeForTest({ type: "whatsapp.chat", id: `chat-${index % 4}` });
      }
      emitLiveNoticeForTest({ type: "whatsapp.read-state", id: "chat-1" });
      emitLiveNoticeForTest({ type: "whatsapp.thread", id: "chat-1" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS - 1);
    });
    expect(reads).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(reads).toBe(2);
    expect(heard).toEqual([{ type: "whatsapp.chat", id: "chat-1" }]);

    // A read already on its way may have started before the change: it is neither cancelled nor repeated on top of it, and
    // the list reads once more when it settles.
    holding = true;
    act(() => {
      void client.refetchQueries({ queryKey: ["whatsapp", "list"] });
    });
    expect(reads).toBe(3);
    act(() => {
      emitLiveNoticeForTest({ type: "whatsapp.chat", id: "chat-9" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
    });
    expect(reads).toBe(3);
    holding = false;
    await act(async () => {
      release?.();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(reads).toBe(4);
    expect(client.getQueryData(["whatsapp", "list", 1])).toBe(4);

    // A notice that only the thread hears does not read the list.
    act(() => {
      emitLiveNoticeForTest({ type: "whatsapp.thread", id: "chat-2" });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
    });
    expect(reads).toBe(4);

    hook.unmount();
  });
  it("resumes after a reconnection with Last-Event-ID and reads every screen again only when the server started over", async () => {
    const streams: ControlledStream[] = [];
    const sentLastEventIds: (string | null)[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      sentLastEventIds.push(new Headers(init?.headers).get("last-event-id"));
      const { response, handle } = createControlledSseResponse(init!.signal!);
      streams.push(handle);
      return response;
    });
    configureHttpClient({ getAccessToken: () => "token" });
    const client = createQueryClient();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    function Wrapper({ children }: PropsWithChildren) {
      return createElement(QueryClientProvider, { client }, children);
    }
    const read = vi.fn(async () => ({ state: "pending" }));
    const transcript = vi.fn(async () => ({ state: "running" }));
    const other = vi.fn();
    const hook = renderHook(() => {
      useLiveNoticesConnection(true, { jitter: () => 1 });
      useLiveNotice("whatsapp.chat", () => {}, { onResync: other });
      useQuery({ queryKey: ["turn"], queryFn: read });
      useLiveOperationQuery("ai.turn", "turn", ["turn"]);
      return useLiveOperation("ai.turn");
    }, { wrapper: Wrapper });
    const controller = new AbortController();
    const operation = hook.result.current("audio", controller.signal, transcript, 225);
    await act(async () => {});
    expect(read).toHaveBeenCalledTimes(1);
    expect(transcript).toHaveBeenCalledTimes(1);
    const epoch = "0".repeat(31) + "1";

    await act(async () => {
      streams[0].push(`event: ready\nretry: 1000\ndata: {"v":1,"epoch":"${epoch}","resumed":false,"last":5}\n\n`);
      streams[0].push("id: 6\nevent: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-1\"}\n\n");
    });

    expect(read).toHaveBeenCalledTimes(2);
    expect(transcript).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
    // M14: the token expired and the server closed the stream. The tab comes back saying where it was, and the server caught
    // it up: only pending operations check for a completion missed while the server's listener was disconnected.
    await act(async () => { streams[0].close(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(sentLastEventIds).toEqual([null, `${epoch}.6`]);
    invalidateSpy.mockClear();
    await act(async () => { streams[1].push(`event: ready\ndata: {"v":1,"epoch":"${epoch}","resumed":true,"last":9}\n\n`); });
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledTimes(3);
    expect(transcript).toHaveBeenCalledTimes(3);
    controller.abort();
    await expect(operation).rejects.toMatchObject({ name: "AbortError" });

    // A server that started over (another process, or more than it remembers): the tab reads its screens again.
    await act(async () => { streams[1].close(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(sentLastEventIds[2]).toBe(`${epoch}.6`);
    await act(async () => { streams[2].push(`event: ready\ndata: {"v":1,"epoch":"${"0".repeat(31)}2","resumed":false,"last":0}\n\n`); });
    expect(invalidateSpy).toHaveBeenCalledWith({ type: "active" });
    expect(other).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(4);
    expect(transcript).toHaveBeenCalledTimes(3);

    // A different resync catches an initial GET in flight. If it still says pending, a fresh GET is needed.
    let finish!: (value: { state: string }) => void;
    read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await act(async () => { void client.resetQueries({ queryKey: ["turn"] }); });
    expect(read).toHaveBeenCalledTimes(5);
    await act(async () => { emitLiveResyncForTest(); });
    expect(read).toHaveBeenCalledTimes(5);
    await act(async () => { finish({ state: "pending" }); });
    expect(read).toHaveBeenCalledTimes(6);
    hook.unmount();
  });
});
