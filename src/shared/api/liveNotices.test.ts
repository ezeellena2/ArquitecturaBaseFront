import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureHttpClient, resetHttpClient } from "./httpClient";
import { createQueryClient } from "./queryClient";
import { supportContext } from "@/shared/lib/supportContext";
import {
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

    // Aviso para otro contacto: invalida la lista, no el hilo de chat-1.
    await act(async () => {
      streams[0].push("id: 1\nevent: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-2\"}\n\n");
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] });
    expect(invalidateSpy).not.toHaveBeenCalledWith({ queryKey: ["whatsapp", "thread", "chat-1"] });
    expect(receivedNotices).toEqual([]);

    invalidateSpy.mockClear();

    // Aviso para chat-1 + system.permissions.
    await act(async () => {
      streams[0].push(
        "id: 2\nevent: notice\ndata: {\"type\":\"whatsapp.chat\",\"id\":\"chat-1\"}\n\n"
        + "id: 3\nevent: notice\ndata: {\"type\":\"system.permissions\",\"id\":null}\n\n",
      );
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "thread", "chat-1"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["current-user"] });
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

    // Antes de los 7 s no reconecta.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(attempt).toBe(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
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
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["whatsapp", "list"] });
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
});
