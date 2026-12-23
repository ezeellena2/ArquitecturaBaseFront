import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { StrictMode } from "react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { routes } from "@/app/routes";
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
/// A page with nothing: a double of the list, built like the exported pages.
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const emptyPage: HelpdeskRequestPage = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };

/// How many times the page asked the support's Jira what changed (`POST api/helpdesk/refresh`).
let refreshes = 0;

/// Whoever opens Soporte, with the module installed and the bodies the backend exports for «Míos» and «De todos». `list`
/// answers the list instead, and `refresh` the question to Jira (204 by default); each read of the list is kept, with its address.
/// An open request answers the exported conversation without captures (its panel has its own tests).
function setup({ permissions = ["helpdesk.request"], list, refresh }: { permissions?: readonly string[]; list?: (url: URL) => Response | Promise<Response>;
  refresh?: () => Response | Promise<Response> } = {}) {
  const reads: URL[] = [];
  server.use(
    http.post("/api/helpdesk/refresh", () => { refreshes++; return refresh ? refresh() : HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false }); }),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", ({ request }) => {
      const url = new URL(request.url);
      reads.push(url);
      return list ? list(url) : cohort.response(url.searchParams.get("scope") === "all" ? "helpdesk-requests-all.json" : "helpdesk-requests-mine.json");
    }),
    http.get("/api/helpdesk/requests/:id", ({ params }) =>
      HttpResponse.json({ ...cohort.json("helpdesk-request-detail.json") as object, id: String(params.id), captures: [] })),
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

/// The question to Jira of the opening and the read of the list after it are over: «Actualizar» is on again.
const refreshed = () => screen.findByRole("button", { name: "Actualizar" });

beforeEach(() => { queryClient.clear(); refreshes = 0; });
afterEach(() => vi.useRealTimers());

describe("Mis pedidos (SO1)", () => {
  it("lists the person's requests with the columns of SO1, in their order", async () => {
    setup();
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    // The dot of what is new goes first, with its title only for the screen reader (SO7-A); «Pidió» goes always, also in «Míos»,
    // which mixes the own requests and the followed ones (SO42).
    expect(headers(table)).toEqual(["Novedad", "N°", "Enviado", "Tipo", "Título", "Pidió", "Estado"]);
    // The number in grey while the ticket does not exist, the date and time in the person's zone and the name of whoever asked.
    expect(rows(table)).toEqual([
      ["", "—", "06/12/2026, 0:42", "Mejora", "Exportar a planilla", "Ana Pruebas", "Enviando"],
      ["", "SOP-132", "06/12/2026, 0:42", "Problema", "El filtro tarda en abrir", "Bruno Pruebas", "Recibido"],
      ["", "SOP-131", "06/12/2026, 0:42", "Problema", "No guarda el formulario", "Ana Pruebas", "En curso"],
    ]);
    // «Pidió» orders from its header, by the backend's field, as any column with a datum.
    expect(within(table).getByRole("button", { name: "Pidió" })).toBeVisible();
    // Without «Ver los pedidos de la empresa» there is no scope to choose.
    expect(screen.queryByRole("button", { name: /^Pedidos / })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tipo Todos los tipos" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Estado Todos los estados" })).toBeVisible();
  });

  it("offers «De todos» with «Ver los pedidos de la empresa», with who asked as in «Míos»", async () => {
    const reads = setup({ permissions: readAll });
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    expect(headers(await screen.findByRole("table"))).toContain("Pidió");
    await choose(user, "Pedidos Míos", "De todos");
    await waitFor(() => expect(address(router)).toEqual({ pageSize: "20", scope: "all" }));
    await waitFor(() => expect(headers(screen.getByRole("table"))).toEqual(["Novedad", "N°", "Enviado", "Tipo", "Título", "Pidió", "Estado"]));
    expect(rows(screen.getByRole("table")).map(row => row[5])).toEqual(["Bruno Pruebas", "Ana Pruebas"]);
    expect(reads.at(-1)?.searchParams.get("scope")).toBe("all");
  });

  // AB-259: the backend leaves out `requesterName` when the account of whoever asked has no name.
  it("says «Sin nombre» in «Pidió» for a request of an account without a name", async () => {
    const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
    const [unnamed, ...named] = mine.items;
    const { requesterName: _requesterName, ...withoutName } = unnamed;
    setup({ list: () => HttpResponse.json({ ...mine, items: [withoutName, ...named] }) });
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    expect(rows(table).map(row => [row[4], row[5]])).toEqual([
      ["Exportar a planilla", "Sin nombre"], ["El filtro tarda en abrir", "Bruno Pruebas"], ["No guarda el formulario", "Ana Pruebas"]]);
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
    await user.keyboard("{Escape}");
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
    expect(screen.getAllByRole("link", { name: "Nuevo pedido" })).toHaveLength(2);
  });

  it("says there are no requests yet with «De todos»", async () => {
    setup({ permissions: readAll, list: () => HttpResponse.json(emptyPage) });
    renderRouteWithProviders("/soporte?scope=all");
    expect(await screen.findByRole("heading", { name: "Todavía no hay pedidos" })).toBeVisible();
    expect(screen.getAllByRole("link", { name: "Nuevo pedido" })).toHaveLength(2);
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
    await refreshed();
    const before = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(reads.length).toBeGreaterThan(before));
    sent = true;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(rows(screen.getByRole("table"))[0][1]).toBe("SOP-132"));
    const after = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(reads.length).toBe(after);
  });
});

describe("Lo nuevo y «Actualizar» (SO7-A)", () => {
  const jiraDown = "No pudimos consultar al soporte: lo que ves puede no estar al día.";
  /// The question to Jira waits until the test answers it.
  function held() {
    const answers: (() => void)[] = [];
    let revision = 0;
    return { answer: () => answers.shift()?.(), refresh: () => new Promise<Response>(resolve =>
      answers.push(() => resolve(HttpResponse.json({ syncRevision: revision++, syncing: false, lastSyncFailed: false })))) };
  }

  it("shows what is kept at once, asks Jira once on opening, also in StrictMode, and keeps the list when the revision is unchanged", async () => {
    const jira = held();
    const reads = setup({ refresh: jira.refresh });
    const router = createMemoryRouter(routes, { initialEntries: ["/soporte"] });
    render(<StrictMode><AppProviders><RouterProvider router={router} /></AppProviders></StrictMode>);
    // The list does not wait for Jira; meanwhile «Actualizar» is off with its ring, before «Nuevo pedido».
    expect(rows(await screen.findByRole("table"))).toHaveLength(3);
    const refreshing = await screen.findByRole("button", { name: "Actualizando…" });
    expect(refreshing).toBeDisabled();
    expect(refreshing.compareDocumentPosition(screen.getAllByRole("link", { name: "Nuevo pedido" })[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(refreshes).toBe(1));
    const before = reads.length;
    jira.answer();
    await refreshed();
    expect(reads).toHaveLength(before);
    expect(refreshes).toBe(1);
  });

  it("asks again with «Actualizar», says «Actualizando…» while it waits and then reads the list again", async () => {
    const jira = held();
    const reads = setup({ refresh: jira.refresh });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    await waitFor(() => expect(refreshes).toBe(1));
    jira.answer();
    await user.click(await refreshed());
    expect(await screen.findByRole("button", { name: "Actualizando…" })).toBeDisabled();
    await waitFor(() => expect(refreshes).toBe(2));
    const before = reads.length;
    jira.answer();
    await refreshed();
    expect(reads.length).toBeGreaterThan(before);
  });

  it("leaves the list as it was when the last sync failed and shows its notice", async () => {
    setup({ refresh: () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: true }) });
    renderRouteWithProviders("/soporte");
    expect(await screen.findByText(jiraDown)).toBeVisible();
    expect(screen.getAllByText(jiraDown)).toHaveLength(1);
    await refreshed();
    expect(rows(screen.getByRole("table")).map(row => row[1])).toEqual(["—", "SOP-132", "SOP-131"]);
    expect(screen.queryByRole("heading", { name: "No pudimos cargar los pedidos" })).not.toBeInTheDocument();
  });

  it("marks a request with something new with a dot the reader names, in a first column without a title in sight that does not order", async () => {
    setup();
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    // Its title is only for the screen reader: the scenes see that it is not in sight.
    const news = within(table).getByRole("columnheader", { name: "Novedad" });
    expect(within(table).getAllByRole("columnheader")[0]).toBe(news);
    expect(within(news).queryByRole("button")).not.toBeInTheDocument();
    expect(news).not.toHaveAttribute("aria-sort");
    const [sending, followed, inProgress] = within(table).getAllByRole("row").slice(1);
    expect(within(inProgress).getAllByRole("cell")[0]).toContainElement(within(inProgress).getByRole("img", { name: "Con novedades" }));
    expect(within(sending).queryByRole("img", { name: "Con novedades" })).not.toBeInTheDocument();
    expect(within(followed).queryByRole("img", { name: "Con novedades" })).not.toBeInTheDocument();
  });

  it("filters by any of the six states of the ticket, in their order", async () => {
    const reads = setup();
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    const button = await screen.findByRole("button", { name: "Estado Todos los estados" });
    await act(async () => { button.focus(); });
    await user.keyboard("{Enter}");
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map(option => option.textContent)).toEqual(["Enviando", "Recibido", "En curso", "Resuelto", "No se pudo enviar", "Eliminado en Jira"]);
    // The requests in either of the marked ones (AB-447): each goes in its own parameter, to the address and to the backend.
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "Resuelto" }));
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "No se pudo enviar" }));
    await waitFor(() => expect(new URLSearchParams(router.state.location.search).getAll("state")).toEqual(["resolved", "failed"]));
    await waitFor(() => expect(reads.at(-1)!.searchParams.getAll("state")).toEqual(["resolved", "failed"]));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Quitar el filtro Estado" }).parentElement).toHaveTextContent("Estado: Resuelto, No se pudo enviar");
  });

  it("opens a request with a click on its row, with the filters, the order and the page in the address, and marks its row", async () => {
    setup();
    const user = userEvent.setup();
    const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
    // The size already in the address: the page does not add it while the test clicks.
    const { router } = renderRouteWithProviders("/soporte?type=problem&sort=title&page=2&pageSize=20");
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row").slice(1).map(row => row.getAttribute("aria-selected"))).toEqual([null, null, null]);
    await user.click(within(table).getByText("No guarda el formulario"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/" + mine.items[2].id));
    expect(address(router)).toEqual({ type: "problem", sort: "title", page: "2", pageSize: "20" });
    await waitFor(() => expect(within(screen.getByRole("table")).getAllByRole("row").slice(1).map(row => row.getAttribute("aria-selected"))).toEqual(["false", "false", "true"]));
    expect(screen.getByRole("heading", { name: "Soporte", level: 1 })).toBeVisible();
  });
});
