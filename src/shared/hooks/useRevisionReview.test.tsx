import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/ApiError";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { useRevisionReview } from "./useRevisionReview";

vi.mock("@/shared/ui/notifications", () => ({ dismissNotification: vi.fn(), notify: vi.fn() }));
afterEach(() => { vi.clearAllMocks(); });

function setup(queryFn: () => Promise<number>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const onForbidden = vi.fn();
  client.setQueryData(["settings"], 1);
  const hook = renderHook(() => useRevisionReview({
    queryKey: ["settings"], queryFn, noticeId: "review", onForbidden,
    t: (key, options) => String(options?.traceId ?? key),
  }), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  return { ...hook, onForbidden };
}

it.each([401, 403])("does not offer a retry on %i and refreshes permissions only on forbidden", async status => {
  const { result, onForbidden } = setup(async () => { throw new ApiError(status, {}); });
  await act(() => result.current.readCurrent());
  expect(onForbidden).toHaveBeenCalledTimes(status === 403 ? 1 : 0);
  expect(notify).not.toHaveBeenCalled();
  expect(result.current.review).toBeUndefined();
  expect(result.current.reading).toBe(false);
});

it("ignores a failed review after closing the editor", async () => {
  let reject!: (error: Error) => void;
  const pending = new Promise<number>((_, fail) => { reject = fail; });
  const { result, unmount } = setup(() => pending);
  let reading!: Promise<void>;
  act(() => { reading = result.current.readCurrent(); });
  expect(result.current.reading).toBe(true);
  unmount();
  expect(dismissNotification).toHaveBeenCalledWith("review");
  reject(new ApiError(500, {}));
  await reading;
  expect(notify).not.toHaveBeenCalled();
});

it("offers a retry with the trace and reads the current revision even with a fresh cached value", async () => {
  const fetch = vi.fn<() => Promise<number>>().mockRejectedValueOnce(new ApiError(500, { traceId: "trace" })).mockResolvedValueOnce(2);
  const { result } = setup(fetch);
  await act(() => result.current.readCurrent());
  expect(notify).toHaveBeenCalledWith(expect.objectContaining({ id: "review", description: "trace", kind: "error" }));
  const retry = vi.mocked(notify).mock.calls[0][0].action;
  expect(retry?.label).toBe("review.action");
  await act(async () => { retry?.onClick(); });
  expect(result.current.review).toBe(2);
  expect(dismissNotification).toHaveBeenCalledWith("review");
});
