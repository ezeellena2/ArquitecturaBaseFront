import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import definitionJson from "@/test/fixtures/reports-http/report-es.json";
import searchJson from "@/test/fixtures/reports-http/report-search-es.json";
import { queryClient } from "@/shared/api/queryClient";
import type { ReportDefinition, ReportSearch } from "@/shared/reports/api";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { cellUnder } from "@/test/utils/tableCells";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));

const definition = definitionJson as ReportDefinition, sheet = definition.tabs[0]!, found = searchJson as ReportSearch;
const nothing: ReportSearch = { ...found, page: { ...found.page, items: [], totalCount: 0, totalPages: 0, hasNext: false }, charts: found.charts.map(chart => ({ ...chart, bars: [] })) };
let asked: Record<string, unknown>[];

beforeEach(() => {
  queryClient.clear();
  asked = [];
  server.use(
    http.get("/api/reports/test-sales", () => HttpResponse.json(definition)),
    http.post("/api/reports/test-sales/search", async ({ request }) => {
      asked.push(await request.json() as Record<string, unknown>);
      return HttpResponse.json(found);
    }),
  );
});

/// The first cell of the first row, once the records are there.
const records = () => screen.findByText(found.page.items[0]!.cells[0]!.text!);
async function choose(name: string, ...options: string[]) {
  screen.getByRole("button", { name: new RegExp(`^${name} `) }).focus();
  await userEvent.keyboard("{Enter}");
  const list = await screen.findByRole("listbox", { name });
  for (const option of options) await userEvent.click(within(list).getByRole("option", { name: new RegExp(`^${option}`) }));
  await userEvent.keyboard("{Escape}");
}

describe("ReportPage", () => {
  it("draws the sheet of the report with the words of the server: its name, its totals, its charts and its table", async () => {
    renderRouteWithProviders("/reportes/test-sales");

    expect(await screen.findByRole("heading", { level: 1, name: "Ventas" })).toBeInTheDocument();
    const [first] = found.page.items;
    const visible = sheet.columns.filter(column => !column.hidden), row = (await records()).closest("tr")!, table = row.closest("table")!;
    expect(within(table).getAllByRole("columnheader").map(header => header.textContent)).toEqual(visible.map(column => column.title));
    expect(cellUnder(table, row, "Importe ($)")).toHaveTextContent(first!.cells[visible.findIndex(column => column.id === "amount")]!.text!);
    for (const total of found.totals) expect(screen.getAllByText(total.value).length).toBeGreaterThan(0);
    expect(within(screen.getByRole("list", { name: "Ventas por cliente ($)" })).getAllByRole("listitem")).toHaveLength(found.charts[1]!.bars.length);
    // Without tabs of its own, nothing draws the only one it has.
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByText(found.dataFrom)).toBeInTheDocument();
    // Without an order of its own, the server uses the one of the report.
    expect(asked).toEqual([{ filters: {}, page: 1, pageSize: 20 }]);
  });

  it("filters by several options, keeps them in the address and starts again from the first page", async () => {
    const { router } = renderRouteWithProviders("/reportes/test-sales?page=2");
    await records();

    await choose("Sucursal", "Norte", "Sur");

    await waitFor(() => expect(asked.at(-1)).toEqual({ filters: { branch: ["norte", "sur"] }, page: 1, pageSize: 20 }));
    expect(new URLSearchParams(router.state.location.search).getAll("branch")).toEqual(["norte", "sur"]);
  });

  it("says what an old link filters by, although it is no longer an option, and lets it go", async () => {
    const { router } = renderRouteWithProviders("/reportes/test-sales?seller=Quien%20no%20est%C3%A1");
    await records();

    expect(screen.getByRole("button", { name: /^Vendedor / })).toHaveTextContent("Quien no está");
    await userEvent.click(screen.getByRole("button", { name: "Quitar el filtro Vendedor" }));

    expect(asked[0]).toMatchObject({ filters: { seller: ["Quien no está"] } });
    await waitFor(() => expect(asked.at(-1)).toMatchObject({ filters: {} }));
    expect(router.state.location.search).not.toContain("seller");
  });

  it("orders by a column from its header", async () => {
    renderRouteWithProviders("/reportes/test-sales");
    await records();

    await userEvent.click(screen.getByRole("button", { name: /^Importe/ }));

    await waitFor(() => expect(asked.at(-1)).toMatchObject({ sort: "-amount", page: 1 }));
  });

  it("says there are none with these filters and takes them away", async () => {
    server.use(http.post("/api/reports/test-sales/search", async ({ request }) => {
      const body = await request.json() as { filters: Record<string, string[]>; search?: string };
      return HttpResponse.json(Object.keys(body.filters).length > 0 || body.search ? nothing : found);
    }));
    const { router } = renderRouteWithProviders("/reportes/test-sales?branch=oeste&search=nadie");

    expect(await screen.findByText("No hay ventas con estos filtros.")).toBeInTheDocument();
    const exporting = screen.getByRole("button", { name: "Exportar" });
    expect(exporting).toHaveAttribute("aria-disabled", "true");
    expect(exporting).toHaveAccessibleDescription("No hay ventas para exportar.");
    await userEvent.click(within(screen.getByText("No hay ventas con estos filtros.").parentElement!).getByRole("button", { name: "Limpiar filtros" }));

    expect(await records()).toBeInTheDocument();
    expect(router.state.location.search).not.toMatch(/branch|search/);
  });

  it("exports what it shows, with its filters and its order", async () => {
    const previews: unknown[] = [];
    server.use(http.post("/api/reports/test-sales/preview", async ({ request }) => { previews.push(await request.json()); return HttpResponse.json({ status: 500 }, { status: 500 }); }));
    renderRouteWithProviders("/reportes/test-sales?branch=norte&branch=sur&seller=Carla%20Paz&search=demo&sort=-amount");
    await records();

    await userEvent.click(await screen.findByRole("button", { name: "Exportar" }));

    await waitFor(() => expect(previews[0]).toMatchObject({ file: "Pdf", filters: { branch: ["norte", "sur"], seller: ["Carla Paz"] }, search: "demo", sort: "-amount" }));
  });

  it("does not offer the export to whoever cannot", async () => {
    server.use(http.get("/api/reports/test-sales", () => HttpResponse.json({ ...definition, canExport: false })));
    renderRouteWithProviders("/reportes/test-sales");
    await records();

    expect(screen.queryByRole("button", { name: /Exportar/ })).not.toBeInTheDocument();
  });

  it("shows only what the report has", async () => {
    server.use(
      http.get("/api/reports/test-sales", () => HttpResponse.json({ ...definition, tabs: [{ ...sheet, filters: [], searchLabel: null, totals: 0, charts: [] }] })),
      http.post("/api/reports/test-sales/search", () => HttpResponse.json({ ...found, totals: [], charts: [], options: [] })));
    renderRouteWithProviders("/reportes/test-sales");
    await records();

    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Vendido")).not.toBeInTheDocument();
    expect(screen.queryByText("Ventas por mes ($)")).not.toBeInTheDocument();
  });

  it("is forbidden without the permission of the report, also when it is taken away later", async () => {
    server.use(http.get("/api/reports/test-sales", () => HttpResponse.json({ status: 403, code: "Reports.Report.Forbidden" }, { status: 403 })));
    const { unmount } = renderRouteWithProviders("/reportes/test-sales");
    expect(await screen.findByText("No tenés permiso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Reporte" })).toBeInTheDocument();
    unmount();

    queryClient.clear();
    server.use(
      http.get("/api/reports/test-sales", () => HttpResponse.json(definition)),
      http.post("/api/reports/test-sales/search", () => HttpResponse.json({ status: 403, code: "Reports.Report.Forbidden" }, { status: 403 })));
    renderRouteWithProviders("/reportes/test-sales");
    expect(await screen.findByText("No tenés permiso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Ventas" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Exportar/ })).not.toBeInTheDocument();
  });

  it("says a report does not exist without offering to try again", async () => {
    server.use(http.get("/api/reports/other", () => HttpResponse.json({ status: 404, code: "Reports.Report.NotFound", detail: "Este reporte no existe en esta instalación." }, { status: 404 })));
    renderRouteWithProviders("/reportes/other");

    expect(await screen.findByText("Este reporte no existe en esta instalación.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("tries again what failed, the sheet or its records", async () => {
    let [sheets, searches] = [1, 1];
    server.use(
      http.get("/api/reports/test-sales", () => sheets-- > 0 ? HttpResponse.json({ status: 500, traceId: "00-a" }, { status: 500 }) : HttpResponse.json(definition)),
      http.post("/api/reports/test-sales/search", () => searches-- > 0 ? HttpResponse.json({ status: 500, traceId: "00-b" }, { status: 500 }) : HttpResponse.json(found)));
    renderRouteWithProviders("/reportes/test-sales");

    await userEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("No pudimos cargar los datos.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await records()).toBeInTheDocument();
  });
});
