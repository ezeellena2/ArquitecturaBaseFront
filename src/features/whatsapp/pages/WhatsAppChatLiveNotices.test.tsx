import { act, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { queryClient } from "@/shared/api/queryClient";
import { LIVE_NOTICE_WINDOW_MS, emitLiveNoticeForTest, resetLiveNoticesForTest } from "@/shared/api/liveNotices";
import type { Chat } from "../api/chat";

vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));

const contact: Chat = { id: "chat-1", profileName: "Ana", phoneNumber: "+54 9 351 555-1234", mode: "Manual", modeRevision: 2, lastInboundAtUtc: new Date().toISOString(), lastInboundSequence: 3, unreadCount: 1, preview: "¿Llegó el pedido?" };
let inboxReads = 0;

beforeEach(() => {
  queryClient.clear();
  inboxReads = 0;
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read"] })),
    http.get("/api/whatsapp/chats", () => {
      inboxReads++;
      return HttpResponse.json({ page: { items: [contact], totalCount: 1, page: 1, pageSize: 20, totalPages: 1 }, allCount: 1, unreadCount: 1 });
    }));
});
afterEach(() => { resetLiveNoticesForTest(); queryClient.clear(); });

const closeWindow = () => act(async () => { await new Promise(resolve => setTimeout(resolve, LIVE_NOTICE_WINDOW_MS + 150)); });

// A2 (2026-12-12): every operator with the inbox open used to read it once per notice of any conversation, and a turn of the
// assistant sends five to ten. Now a burst costs at most one read per window, and what only the thread shows costs none.
it("reads the inbox at most once per window under a burst of ten notices, and never for what only the thread shows", async () => {
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Ana" });
  const loaded = inboxReads;

  act(() => {
    for (let index = 0; index < 10; index++) emitLiveNoticeForTest({ type: "whatsapp.chat", id: `chat-${index}` });
  });
  expect(inboxReads).toBe(loaded);
  await waitFor(() => expect(inboxReads).toBe(loaded + 1));
  await closeWindow();
  expect(inboxReads).toBe(loaded + 1);

  // Delivery states, queued sends and the assistant's work reach only the open thread.
  act(() => {
    for (let index = 0; index < 10; index++) emitLiveNoticeForTest({ type: "whatsapp.thread", id: `chat-${index}` });
  });
  await closeWindow();
  expect(inboxReads).toBe(loaded + 1);

  // This operator's own read, from this tab or another one, changes its unread counts: one more read.
  act(() => {
    emitLiveNoticeForTest({ type: "whatsapp.read-state", id: "chat-1" });
    emitLiveNoticeForTest({ type: "whatsapp.chat", id: "chat-1" });
  });
  await waitFor(() => expect(inboxReads).toBe(loaded + 2));
  await closeWindow();
  expect(inboxReads).toBe(loaded + 2);
});
