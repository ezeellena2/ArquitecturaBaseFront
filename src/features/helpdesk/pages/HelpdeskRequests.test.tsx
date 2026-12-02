import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskRequestPage } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const readAll = ["helpdesk.request", "helpdesk.readall"] as const;
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
/// A page with nothing: a double of the list, built like the exported pages.
const emptyPage: HelpdeskRequestPage = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };

/// Whoever opens Soporte, with the module installed and the bodies the backend exports for «Míos» and «De todos». `list`
/// answers the list instead; each read of it is kept, with its address.
function setup({ permissions = ["helpdesk.request"], list }: { permissions?: readonly string[]; list?: (url: URL) => Response | Promise<Response> } = {}) {
  const reads: URL[] = [];
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", ({ request }) => {
      const url = new URL(request.url);
      reads.push(url);
      return list ? list(url) : cohort.response(url.searchParams.get("scope") === "all" ? "helpdesk-requests-all.json" : "helpdesk-requests-mine.json");
    }),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
  return reads;
}

const headers = (table: HTMLElement) => within(table).getAllByRole("columnheader").map(header => header.textContent);
const rows = (table: HTMLElement) => within(table).getAllByRole("row").slice(1).map(row => within(row).getAllByRole("cell").map(cell => cell.textContent));
const address = (router: { state: { location: { search: string } } }) => Object.fromEntries(new URLSearchParams(router.state.location.search));

/// The piece to choose opens with the keyboard, like the other Radix lists in the tests, and a click chooses.
async function choose(user: ReturnType<typeof userEvent.setup>, trigger: string, option: string) {
  const button = await screen.findByRole("button", { name: trigger });
  await act(async () => { button.focus(); });
  await user.keyboard("{Enter}");
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}

beforeEach(() => queryClient.clear());
afterEach(() => vi.useRealTimers());

describe("Mis pedidos (SO1)", () => {
  it("lists the person's requests with the columns of SO1, in their order", async () => {
    setup();
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    expect(headers(table)).toEqual(["N°", "Enviado", "Tipo", "Título", "Estado"]);
    // The number in grey while the ticket does not exist, and the date and time in the person's zone.
    expect(rows(table)).toEqual([
      ["—", "02/12/2026, 13:06", "Mejora", "Exportar a planilla", "Enviando"],
      ["SOP-131", "02/12/2026, 13:06", "Problema", "No guarda el formulario", "En curso"],
    ]);
    // Without «Ver los pedidos de la empresa» there is no scope to choose.
    expect(screen.queryByRole("button", { name: /^Pedidos / })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tipo Todos los tipos" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Estado Todos los estados" })).toBeVisible();
  });

  it("offers «De todos» with «Ver los pedidos de la empresa», and then says who asked", async () => {
    const reads = setup({ permissions: readAll });
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    expect(headers(await screen.findByRole("table"))).not.toContain("Pidió");
    await choose(user, "Pedidos Míos", "De todos");
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", scope: "all" }));
    await waitFor(() => expect(headers(screen.getByRole("table"))).toEqual(["N°", "Enviado", "Tipo", "Título", "Pidió", "Estado"]));
    expect(rows(screen.getByRole("table")).map(row => row[4])).toEqual(["Bruno Pruebas", "Ana Pruebas"]);
    expect(reads.at(-1)?.searchParams.get("scope")).toBe("all");
  });

  it("keeps the filters, the order and the page in the address with the names of the backend, and without what goes by default", async () => {
    const reads = setup({ permissions: readAll });
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte?page=2");
    await screen.findByRole("table");
    expect(address(router)).toEqual({ page: "2", pageSize: "20" });
    expect(Object.fromEntries(reads.at(-1)!.searchParams)).toEqual({ page: "2", pageSize: "20" });

    // A filter goes back to page 1.
    await choose(user, "Tipo Todos los tipos", "Problema");
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", type: "problem" }));
    await choose(user, "Estado Todos los estados", "Enviando");
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", type: "problem", state: "sending" }));
    // The order too, by the field of the backend.
    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "Título" }));
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", type: "problem", state: "sending", sort: "title" }));
    await waitFor(() => expect(Object.fromEntries(reads.at(-1)!.searchParams)).toEqual({ page: "1", pageSize: "20", type: "problem", state: "sending", sort: "title" }));

    // The filters set are chips; «Limpiar todo» takes them out and keeps the order.
    expect(screen.getByRole("button", { name: "Quitar el filtro Tipo" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Quitar el filtro Estado" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Limpiar todo" }));
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", sort: "title" }));
  });

  it("keeps the table with its header and the ring while the requests arrive", async () => {
    setup({ list: async () => { await delay("infinite"); return HttpResponse.json(emptyPage); } });
    renderRouteWithProviders("/soporte");
    // The table is a placeholder with its header until the rows arrive (ES1-A): the reader hears «Cargando…».
    expect(await screen.findByRole("heading", { name: "Soporte", level: 1 })).toBeVisible();
    await waitFor(() => expect(screen.getAllByRole("status").some(status => status.textContent?.includes("Cargando"))).toBe(true));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Todavía no le pediste nada al soporte" })).not.toBeInTheDocument();
  });

  it("says the person has not asked anything yet, with «Nuevo pedido»", async () => {
    setup({ list: () => HttpResponse.json(emptyPage) });
    renderRouteWithProviders("/soporte");
    expect(await screen.findByRole("heading", { name: "Todavía no le pediste nada al soporte" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Nuevo pedido" })).toHaveLength(2);
  });

  it("says there are no requests yet with «De todos»", async () => {
    setup({ permissions: readAll, list: () => HttpResponse.json(emptyPage) });
    renderRouteWithProviders("/soporte?scope=all");
    expect(await screen.findByRole("heading", { name: "Todavía no hay pedidos" })).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Nuevo pedido" })).toHaveLength(2);
  });

  it("says no request matches, how many filters there are and offers to clear them", async () => {
    const user = userEvent.setup();
    setup({ list: () => HttpResponse.json(emptyPage) });
    const { router } = renderRouteWithProviders("/soporte?type=problem&search=excel&sort=title");
    expect(await screen.findByRole("heading", { name: "Ningún pedido coincide" })).toBeVisible();
    expect(screen.getByText("Hay 2 filtros aplicados.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", sort: "title" }));
  });

  it("offers «Reintentar» when the list fails, with the cause and its code in the notice", async () => {
    let fail = true;
    setup({ list: () => fail ? HttpResponse.json({ title: "Error", status: 500, code: "Server.Unexpected", traceId }, { status: 500 }) : cohort.response("helpdesk-requests-mine.json") });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    expect(await screen.findByRole("heading", { name: "No pudimos cargar los pedidos" })).toBeVisible();
    expect(await screen.findByText(new RegExp(traceId))).toBeVisible();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("table")).toBeVisible();
  });

  it("waits what the server asks after a 429, with «Reintentar» off and the wait as its reason", async () => {
    setup({ list: () => HttpResponse.json({ title: "Demasiados pedidos", status: 429, code: "RateLimit.Exceeded", detail: "Hiciste demasiados pedidos.", retryAfter: 30 }, { status: 429 }) });
    renderRouteWithProviders("/soporte");
    expect(await screen.findByRole("heading", { name: "No pudimos cargar los pedidos" })).toBeVisible();
    const retry = screen.getByRole("button", { name: "Reintentar" });
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/^Reintentá en \d+ s$/);
  });

  it("reads the list again while a request is being sent, and stops when none is left", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
    const received: HelpdeskRequestPage = { ...mine, items: mine.items.map(item => ({ ...item, state: "received", ticketKey: item.ticketKey ?? "SOP-132" })) };
    let sent = false;
    const reads = setup({ list: () => { const body = sent ? received : mine; return HttpResponse.json(body); } });
    renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    const before = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(reads.length).toBeGreaterThan(before));
    sent = true;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(rows(screen.getByRole("table"))[0][0]).toBe("SOP-132"));
    const after = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(reads.length).toBe(after);
  });
});
