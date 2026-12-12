import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { queryClient } from "@/shared/api/queryClient";
import { resetLiveNoticesForTest } from "@/shared/api/liveNotices";
import type { Chat } from "../api/chat";

vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));

const chat = (index: number): Chat => ({ id: `chat-${index}`, profileName: `Contacto ${index}`, phoneNumber: null, mode: "Manual", modeRevision: 1, lastInboundAtUtc: new Date().toISOString(), lastInboundSequence: 1, unreadCount: 0, preview: "Hola" });
const pages: number[] = [];

beforeEach(() => {
  queryClient.clear();
  pages.length = 0;
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read"] })));
});
afterEach(() => { resetLiveNoticesForTest(); queryClient.clear(); });

// PG1-A (A2, 2026-12-12): the server says only whether another page follows, without counting every contact, so the pager shows the
// page's number without a total and turns «Siguiente» off on the last one.
it("pages with the number of the page, without a total, and turns «Siguiente» off on the last one", async () => {
  server.use(http.get("/api/whatsapp/chats", ({ request }) => {
    const page = Number(new URL(request.url).searchParams.get("page"));
    pages.push(page);
    return HttpResponse.json({ items: page === 1 ? [chat(1), chat(2)] : [chat(3)], page, pageSize: 20, hasNext: page === 1 });
  }));
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Contacto 1" });
  const pager = screen.getByRole("button", { name: "Siguiente" }).parentElement!;
  expect(within(pager).getByRole("button", { name: "Anterior" })).toBeDisabled();
  expect(within(pager).getByText("1", { exact: true })).toBeVisible();
  expect(pager).not.toHaveTextContent("/");

  await userEvent.click(within(pager).getByRole("button", { name: "Siguiente" }));
  await screen.findByRole("button", { name: "Contacto 3" });
  await waitFor(() => expect(within(pager).getByRole("button", { name: "Siguiente" })).toBeDisabled());
  expect(within(pager).getByText("2", { exact: true })).toBeVisible();
  expect(within(pager).getByRole("button", { name: "Anterior" })).toBeEnabled();
  expect(pages).toEqual([1, 2]);
});

it("shows no pager when the first page is the only one", async () => {
  server.use(http.get("/api/whatsapp/chats", () => HttpResponse.json({ items: [chat(1)], page: 1, pageSize: 20, hasNext: false })));
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Contacto 1" });
  expect(screen.queryByRole("button", { name: "Siguiente" })).not.toBeInTheDocument();
});
