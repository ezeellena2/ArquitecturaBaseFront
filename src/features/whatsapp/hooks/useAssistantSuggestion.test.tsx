import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, expect, it, vi } from "vitest";
import { createQueryClient } from "@/shared/api/queryClient";
import { ApiError } from "@/shared/api/ApiError";
import { LIVE_NOTICE_WINDOW_MS, emitLiveNoticeForTest, emitLiveResyncForTest, resetLiveNoticesForTest } from "@/shared/api/liveNotices";
import * as assistantApi from "../api/assistant";
import { useAssistantSuggestion } from "./useAssistantSuggestion";

afterEach(() => { resetLiveNoticesForTest(); vi.useRealTimers(); vi.restoreAllMocks(); });
it("does not poll on a fixed timer, consults on whatsapp.chat live notice, pauses after 429, and resumes only on an explicit read after Retry-After", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-17T12:00:00Z"));
  const pending: assistantApi.AssistantSuggestion = { requestId: "request", sourceMessageId: "source", state: "Pending", proposal: null, outgoing: null };
  const request = vi.spyOn(assistantApi, "requestAssistantSuggestion").mockResolvedValue(pending);
  const read = vi.spyOn(assistantApi, "getAssistantSuggestion").mockRejectedValueOnce(new ApiError(429, { retryAfter: 30 })).mockResolvedValue({ ...pending, state: "NoReply" });
  const client = createQueryClient();
  function Wrapper({ children }: PropsWithChildren) { return <QueryClientProvider client={client}>{children}</QueryClientProvider>; }
  const hook = renderHook(() => useAssistantSuggestion("chat", 7, { sourceMessageId: "source", pointer: null, owner: "operator:chat:source", available: true }, true, true, true), { wrapper: Wrapper });
  await act(async () => {});
  expect(request).toHaveBeenCalledOnce();

  // En reposo durante 60 s no hace ningún GET periódico, y un aviso de otro contacto se ignora.
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  await act(async () => { emitLiveNoticeForTest({ type: "whatsapp.chat", id: "other-chat" }); await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS); });
  expect(read).not.toHaveBeenCalled();

  // El aviso en vivo de este contacto (el cierre del asistente llega como `whatsapp.thread`) dispara una lectura al cerrar la
  // ventana, aunque lleguen varios; ante 429 queda pausada hasta una consulta explícita tras Retry-After.
  await act(async () => {
    emitLiveNoticeForTest({ type: "whatsapp.thread", id: "chat" });
    emitLiveNoticeForTest({ type: "whatsapp.chat", id: "chat" });
  });
  expect(read).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS); });
  expect(read).toHaveBeenCalledOnce();
  await act(async () => { await hook.result.current.consult(); });
  expect(read).toHaveBeenCalledOnce();
  await act(async () => { await vi.advanceTimersByTimeAsync(31000); });
  expect(hook.result.current.waitSeconds).toBe(0);
  expect(hook.result.current.waiting).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
  act(() => { emitLiveNoticeForTest({ type: "whatsapp.chat", id: "chat" }); emitLiveResyncForTest(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS); });
  expect(read).toHaveBeenCalledOnce();
  await act(async () => { await hook.result.current.consult(); });
  expect(read).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenCalledOnce();
  hook.unmount();
});

it("reconciles a suspended countdown on visibility and clears a new wait when changing contacts", async () => {
  vi.useFakeTimers();
  let elapsed = 0;
  vi.spyOn(performance, "now").mockImplementation(() => elapsed);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const request = vi.spyOn(assistantApi, "requestAssistantSuggestion")
    .mockRejectedValueOnce(new ApiError(429, { retryAfter: 30 }))
    .mockRejectedValueOnce(new ApiError(429, { retryAfter: 10 }))
    .mockResolvedValue({ requestId: "last", sourceMessageId: "source", state: "NoReply", proposal: null, outgoing: null });
  const client = createQueryClient();
  function Wrapper({ children }: PropsWithChildren) { return <QueryClientProvider client={client}>{children}</QueryClientProvider>; }
  const hook = renderHook((chat: string) => useAssistantSuggestion(chat, 7,
    { sourceMessageId: "source", pointer: null, owner: "operator:" + chat, available: true }, true, true, true),
    { wrapper: Wrapper, initialProps: "first" });
  await act(async () => {});
  expect(hook.result.current.waitSeconds).toBe(30);
  elapsed = 31000;
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(hook.result.current.waiting).toBe(false);
  expect(request).toHaveBeenCalledOnce();
  await act(async () => { hook.rerender("second"); });
  expect(hook.result.current.waitSeconds).toBe(10);
  await act(async () => { hook.rerender("third"); });
  expect(hook.result.current.waiting).toBe(false);
  expect(request).toHaveBeenCalledTimes(3);
  // Sonner dismisses the previous contacts' notifications on the next animation frame.
  act(() => { vi.advanceTimersToNextFrame(); });
  expect(vi.getTimerCount()).toBe(0);
  hook.unmount();
  toast.dismiss();
});

it("says one second, not «1 segundos», for a one-second wait", async () => {
  vi.spyOn(assistantApi, "requestAssistantSuggestion").mockRejectedValue(new ApiError(429, { retryAfter: 1 }));
  const client = createQueryClient();
  function Wrapper({ children }: PropsWithChildren) { return <QueryClientProvider client={client}>{children}</QueryClientProvider>; }
  const hook = renderHook(() => useAssistantSuggestion("chat", 7, { sourceMessageId: "source", pointer: null, owner: "operator:chat:source", available: true }, true, true, true), { wrapper: Wrapper });
  await act(async () => {});
  expect(toast.getToasts().map(item => "title" in item ? item.title : null)).toContain("Esperá 1 segundo antes de volver a consultar o enviar.");
  hook.unmount();
  toast.dismiss();
});
