import { focusManager } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emitLiveNoticeForTest, emitLiveResyncForTest, LIVE_NOTICE_WINDOW_MS } from "@/shared/api/liveNotices";
import { useLiveOperation } from "./useLiveOperation";

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

it("reads each operation once, again on its notices or resync, and only once at its original deadline", async () => {
  const { result } = renderHook(() => useLiveOperation("operation"));
  const signal = new AbortController().signal;
  const first = vi.fn(async () => ({ state: "pending" }));
  const second = vi.fn(async () => ({ state: "running" }));
  const a = result.current("a", signal, first, 60);
  const b = result.current("b", signal, second, 60);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(first).toHaveBeenCalledTimes(1);
  emitLiveNoticeForTest({ type: "operation", id: "a" });
  emitLiveNoticeForTest({ type: "operation", id: "a" });
  await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
  expect(first).toHaveBeenCalledTimes(2);
  expect(second).toHaveBeenCalledTimes(1);
  emitLiveNoticeForTest({ type: "operation", id: null });
  await vi.advanceTimersByTimeAsync(LIVE_NOTICE_WINDOW_MS);
  emitLiveResyncForTest();
  await vi.advanceTimersByTimeAsync(0);
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await vi.advanceTimersByTimeAsync(30_000 - 2 * LIVE_NOTICE_WINDOW_MS - 1);
  expect(first).toHaveBeenCalledTimes(5);
  expect(second).toHaveBeenCalledTimes(4);
  await vi.advanceTimersByTimeAsync(1);
  await expect(a).resolves.toEqual({ state: "pending" });
  await expect(b).resolves.toEqual({ state: "running" });
  emitLiveResyncForTest();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(first).toHaveBeenCalledTimes(6);
  expect(second).toHaveBeenCalledTimes(5);
});

it("honors cancellation and never consumes a later notice for a retired read", async () => {
  const { result } = renderHook(() => useLiveOperation("operation"));
  const controller = new AbortController();
  const read = vi.fn(async () => ({ state: "running" }));
  const pending = result.current("a", controller.signal, read, 60);
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  emitLiveResyncForTest();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(read).toHaveBeenCalledTimes(1);
});
