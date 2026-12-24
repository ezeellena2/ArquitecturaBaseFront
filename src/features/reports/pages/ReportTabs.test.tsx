import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import recordJson from "@/test/fixtures/reports-http/report-record-es.json";
import boxesJson from "@/test/fixtures/reports-http/report-tabs-boxes-es.json";
import definitionJson from "@/test/fixtures/reports-http/report-tabs-es.json";
import searchJson from "@/test/fixtures/reports-http/report-tabs-search-es.json";
import { queryClient } from "@/shared/api/queryClient";
import type { ReportDefinition, ReportRecord, ReportSearch } from "@/shared/reports/api";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));

const definition = definitionJson as ReportDefinition, pending = searchJson as ReportSearch, boxes = boxesJson as ReportSearch, record = recordJson as ReportRecord;
const address = "/reportes/test-collections";
let asked: Record<string, unknown>[], opened: Record<string, unknown>[];

beforeEach(() => {
  queryClient.clear();
  [asked, opened] = [[], []];
  server.use(
    http.get("/api/reports/test-collections", () => HttpResponse.json(definition)),
    http.post("/api/reports/test-collections/search", async ({ request }) => {
      const body = await request.json() as { tab?: string };
      asked.push(body);
      return HttpResponse.json(body.tab === "boxes" ? boxes : pending);
    }),
    http.post("/api/reports/test-collections/record", async ({ request }) => { opened.push(await request.json() as Record<string, unknown>); return HttpResponse.json(record); }),
  );
});
afterEach(() => vi.restoreAllMocks());

const rows = () => screen.findByRole("link", { name: "F-2004" });
const parameters = (router: { state: { location: { search: string } } }) => Object.fromEntries(new URLSearchParams(router.state.location.search));

describe("a report with tabs (RS1-A)", () => {
  it("opens on the first one, says how many has the one that is waiting and when the data are from", async () => {
    renderRouteWithProviders(address);
    await rows();

    expect(screen.getByRole("heading", { level: 1, name: "Cobranzas" })).toBeInTheDocument();
    expect(within(screen.getByRole("tablist", { name: "Cobranzas" })).getAllByRole("tab").map(tab => [tab.textContent, tab.getAttribute("aria-selected")]))
      .toEqual([["A cobrar", "true"], ["Por cliente", "false"], ["Cajas", "false"], ["Recibos sin cargar (3)", "false"]]);
    expect(screen.getByRole("heading", { level: 2, name: "Facturas a cobrar" })).toBeInTheDocument();
    expect(screen.getByText(pending.dataFrom)).toBeInTheDocument();
    expect(screen.getByText("2 de menos de $ 100 suman $ 80 y no se listan")).toBeInTheDocument();
    expect(asked).toEqual([{ tab: "pending", filters: {}, page: 1, pageSize: 20 }]);
  });

  it("goes to another one with the filters they share, without its search, its order or its page, and comes back with the browser", async () => {
    const { router } = renderRouteWithProviders(`${address}?branch=centro&customer=Taller%20Demo&search=F&sort=-pending&page=2`);
    await rows();

    await userEvent.click(screen.getByRole("tab", { name: "Cajas" }));

    expect(await screen.findByRole("link", { name: "Centro" })).toBeInTheDocument();
    // The one of the customer is not of this tab: it travels, for the ones that have it, and the bar does not show it.
    expect(asked.at(-1)).toEqual({ tab: "boxes", filters: { branch: ["centro"], customer: ["Taller Demo"] }, page: 1, pageSize: 20 });
    expect(parameters(router)).toEqual({ tab: "boxes", branch: "centro", customer: "Taller Demo", pageSize: "20" });
    expect(screen.getByRole("button", { name: /^Sucursal / })).toHaveTextContent("Centro");
    expect(screen.queryByRole("button", { name: /^Cliente / })).not.toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    // It keeps saying how many the other one has.
    expect(screen.getByRole("tab", { name: "Recibos sin cargar (3)" })).toBeInTheDocument();
    expect(screen.getAllByText("Sin dato")).toHaveLength(4);

    await act(async () => { await router.navigate(-1); });
    expect(await rows()).toBeInTheDocument();
    expect(parameters(router)).toMatchObject({ search: "F", sort: "-pending", page: "2" });
  });

  it("clears the filters of the tab it is in and leaves the ones of the others", async () => {
    const { router } = renderRouteWithProviders(`${address}?tab=boxes&branch=centro&customer=Taller%20Demo`);
    await screen.findByRole("link", { name: "Centro" });

    await userEvent.click(screen.getByRole("button", { name: "Limpiar todo" }));

    await waitFor(() => expect(parameters(router)).toEqual({ tab: "boxes", customer: "Taller Demo", pageSize: "20" }));
  });

  it("opens the first one when the address names a tab that is not there", async () => {
    renderRouteWithProviders(`${address}?tab=another`);
    await rows();

    expect(screen.getByRole("tab", { name: "A cobrar" })).toHaveAttribute("aria-selected", "true");
    expect(asked[0]).toMatchObject({ tab: "pending" });
  });
});

describe("touching to filter", () => {
  it("leaves only the option of a total and, touched again, lets it go", async () => {
    const { router } = renderRouteWithProviders(address);
    await rows();
    const overdue = () => screen.getByRole("button", { name: /^Vencido \$ 824\.988/ });
    expect(overdue()).toHaveAttribute("aria-pressed", "false");
    // Only the ones that filter are touched.
    expect(screen.queryByRole("button", { name: /^A cobrar \$ 4\.416\.523/ })).not.toBeInTheDocument();

    await userEvent.click(overdue());
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ filters: { state: ["overdue"] }, page: 1 }));
    expect(parameters(router)).toMatchObject({ state: "overdue" });
    await waitFor(() => expect(overdue()).toHaveAttribute("aria-pressed", "true"));

    await userEvent.click(overdue());
    await waitFor(() => expect(parameters(router)).not.toHaveProperty("state"));
  });

  it("leaves only the option of a bar, whatever was chosen, and marks it", async () => {
    const { router } = renderRouteWithProviders(`${address}?customer=Mutual%20Demo&customer=Estudio%20Demo`);
    await rows();
    const list = screen.getByRole("list", { name: "A cobrar por cliente ($)" });
    expect(within(list).getAllByRole("button", { pressed: true })).toHaveLength(2);

    await userEvent.click(within(list).getByRole("button", { name: /^Taller Demo .*vencido 88\.240$/ }));

    await waitFor(() => expect(new URLSearchParams(router.state.location.search).getAll("customer")).toEqual(["Taller Demo"]));
    await userEvent.click(within(screen.getByRole("list", { name: "A cobrar por mes de vencimiento ($)" })).getByRole("button", { name: "Sin fecha: 58.800" }));
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ filters: { customer: ["Taller Demo"], month: ["undated"] } }));
  });
});

describe("a record of the list", () => {
  it("opens from its first datum with everything it has, stays in the address and closes", async () => {
    const { router } = renderRouteWithProviders(`${address}?state=overdue&search=F`);
    await userEvent.click(await rows());

    const dialog = await screen.findByRole("dialog", { name: "Factura F-2004 Vencido" });
    expect(opened).toEqual([{ tab: "pending", filters: { state: ["overdue"] }, search: "F", record: "F-2004" }]);
    expect(Array.from(dialog.querySelectorAll("dt")).map(label => [label.textContent, label.nextElementSibling!.textContent])).toEqual(record.data.map(({ title, value }) => [title, value.text]));
    expect(within(dialog).getByRole("heading", { level: 3, name: "Recibos (6)" })).toBeInTheDocument();
    expect(within(dialog).getAllByText("Sin cargar")).toHaveLength(2);
    expect(parameters(router)).toMatchObject({ record: "F-2004", state: "overdue" });

    await userEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(parameters(router)).not.toHaveProperty("record");
    expect(await rows()).toHaveFocus();
  });

  it("opens from anywhere in its row", async () => {
    renderRouteWithProviders(address);
    const row = (await rows()).closest("tr")!;

    await userEvent.click(within(row).getByText("Taller Demo"));

    expect(await screen.findByRole("dialog", { name: "Factura F-2004 Vencido" })).toBeInTheDocument();
  });

  it("says when it is no longer in the list, and tries again what failed for another reason", async () => {
    let failures = 1;
    server.use(http.post("/api/reports/test-collections/record", async ({ request }) => {
      const { record: key } = await request.json() as { record: string };
      if (key === "F-0") return HttpResponse.json({ status: 404, code: "Reports.Record.NotFound", detail: "Este registro ya no está en la lista." }, { status: 404 });
      return failures-- > 0 ? HttpResponse.json({ status: 500, traceId: "00-a" }, { status: 500 }) : HttpResponse.json(record);
    }));
    const { router } = renderRouteWithProviders(`${address}?record=F-0`);

    const gone = await screen.findByRole("dialog", { name: "Factura" });
    expect(await within(gone).findByText("Este registro ya no está en la lista.")).toBeInTheDocument();
    expect(within(gone).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();

    await act(async () => { await router.navigate(`${address}?record=F-2004`); });
    await userEvent.click(await within(await screen.findByRole("dialog", { name: "Factura" })).findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("dialog", { name: "Factura F-2004 Vencido" })).toBeInTheDocument();
  });
});

describe("Actualizar", () => {
  it("reads again what is in sight, keeping it meanwhile", async () => {
    renderRouteWithProviders(address);
    await rows();
    let answer = () => {};
    server.use(http.post("/api/reports/test-collections/search", async () => {
      await new Promise<void>(resolve => { answer = resolve; });
      return HttpResponse.json({ ...pending, dataFrom: "Datos del 23/12/2026, 9:05" });
    }));

    await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));

    expect(await screen.findByRole("button", { name: "Actualizando…" })).toBeDisabled();
    expect(await rows()).toBeInTheDocument();
    await waitFor(() => { answer(); expect(screen.getByText("Datos del 23/12/2026, 9:05")).toBeInTheDocument(); });
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeEnabled();
  });

  it("keeps what was in sight, with its date, when it cannot, and says so once", async () => {
    renderRouteWithProviders(address);
    await rows();
    server.use(http.post("/api/reports/test-collections/search", () => HttpResponse.json({ status: 503, code: "ExternalData.Source.Unavailable", detail: "La base externa no respondió. Probá de nuevo en unos minutos.", traceId: "00-a" }, { status: 503 })));

    await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));

    expect(await screen.findByText("La base externa no respondió. Probá de nuevo en unos minutos.")).toBeInTheDocument();
    expect(await rows()).toBeInTheDocument();
    expect(screen.getByText(pending.dataFrom)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Vencido \$/ })).toBeInTheDocument();
  });
});

it("puts the main number beside the first datum on the phone, and says its orders with its own words", async () => {
  vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query.includes("width < 640px"), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList);
  renderRouteWithProviders(address);
  const table = (await rows()).closest("table")!;

  expect(within(table).getAllByRole("columnheader").map(header => header.textContent).slice(0, 4)).toEqual(["Número", "A cobrar ($)", "Cliente", "Sucursal"]);
  await userEvent.click(screen.getByRole("button", { name: /Filtros y orden/ }));
  expect(await screen.findByRole("button", { name: /^Ordenar por/ })).toHaveTextContent("Estado, lo más urgente primero");
});
