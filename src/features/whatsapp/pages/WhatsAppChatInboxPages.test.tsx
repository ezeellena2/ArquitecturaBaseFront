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

const asked = () => {
  const queries: string[] = [];
  server.use(http.get("/api/whatsapp/chats", ({ request }) => {
    const query = new URL(request.url).searchParams;
    queries.push([query.get("page"), query.get("search"), query.get("unreadOnly"), query.get("needsPerson")].join("|"));
    return HttpResponse.json({ items: [chat(1)], page: Number(query.get("page")), pageSize: 20, hasNext: true });
  }));
  return queries;
};

// AB-111: reloading the page keeps the search, the filter and the page, as in every other list.
it("reads the search, the filter and the page from the address", async () => {
  const queries = asked();
  renderRouteWithProviders("/whatsapp/chat?search=Contacto&unreadOnly=true&page=2");
  await screen.findByRole("button", { name: "Contacto 1" });
  expect(screen.getByRole("searchbox")).toHaveValue("Contacto");
  expect(screen.getByRole("button", { name: "Mostrar Sin leer" })).toBeVisible();
  expect(queries[0]).toMatch(/^2\|Contacto\|true\|/);
});

it("writes the filter, the search and the page in the address, back to page 1 on each change and keeping the open conversation", async () => {
  asked();
  server.use(http.get("/api/whatsapp/chats/:id/messages", () => new HttpResponse(null, { status: 404 })));
  const { router } = renderRouteWithProviders("/whatsapp/chat?conversacion=chat-1");
  const address = () => Object.fromEntries(new URLSearchParams(router.state.location.search));
  await screen.findByRole("button", { name: "Contacto 1" });

  await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  await waitFor(() => expect(address()).toEqual({ conversacion: "chat-1", page: "2" }));

  await userEvent.click(screen.getByRole("button", { name: /^Mostrar/ }));
  await userEvent.click(await screen.findByRole("option", { name: "Necesita una persona" }));
  await waitFor(() => expect(address()).toEqual({ conversacion: "chat-1", needsPerson: "true" }));

  await userEvent.type(screen.getByRole("searchbox"), "Con");
  await waitFor(() => expect(address()).toEqual({ conversacion: "chat-1", needsPerson: "true", search: "Con" }));

  await userEvent.click(screen.getByRole("button", { name: /^Mostrar/ }));
  await userEvent.click(await screen.findByRole("option", { name: "Todos" }));
  await waitFor(() => expect(address()).toEqual({ conversacion: "chat-1", search: "Con" }));
});

it("starts at page 1 when the address carries an invalid page", async () => {
  const queries = asked();
  renderRouteWithProviders("/whatsapp/chat?page=abc");
  await screen.findByRole("button", { name: "Contacto 1" });
  expect(queries[0]).toMatch(/^1\|/);
});
