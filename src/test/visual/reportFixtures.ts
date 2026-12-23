import type { ReportDefinition, ReportExportRequest, ReportListItem, ReportPreview, ReportQuery, ReportSearch } from "@/shared/reports/api";
import definitionEn from "../fixtures/reports-http/report-en.json" with { type: "json" };
import definitionEs from "../fixtures/reports-http/report-es.json" with { type: "json" };
import excelEn from "../fixtures/reports-http/report-preview-excel-en.json" with { type: "json" };
import excelEs from "../fixtures/reports-http/report-preview-excel-es.json" with { type: "json" };
import pdfEs from "../fixtures/reports-http/report-preview-pdf-es.json" with { type: "json" };
import searchEn from "../fixtures/reports-http/report-search-en.json" with { type: "json" };
import searchEs from "../fixtures/reports-http/report-search-es.json" with { type: "json" };
import listEn from "../fixtures/reports-http/reports-en.json" with { type: "json" };
import listEs from "../fixtures/reports-http/reports-es.json" with { type: "json" };

/**
 * Any report (ADR 0055) without a server, with the bodies of `fixtures/reports-http`: the invented sales of the test report of the
 * backend, whose sheet of the PDF was drawn by its engine. `report-readonly` cannot export; `report-loading` never answers and
 * `report-failed` fails; `report-empty` has nothing; `report-many` passes the limit; `report-preview-loading` never draws,
 * `report-preview-failed` fails and `report-preview-slow` answers that it took too long; `report-wait` makes the export wait,
 * `report-exporting` never sends the file and `report-single` offers only the Excel. The menu (RM1-C) has the report of the example in every
 * one; `report-menu` has more areas, `report-menu-folder` also a folder of forms called like its area, `report-menu-loading` never
 * answers and `report-menu-failed` fails.
 */
export function createReportVisualFixtures(language: "es" | "en", scenario: string) {
  const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
  const base = (language === "en" ? definitionEn : definitionEs) as ReportDefinition;
  const definition: ReportDefinition = { ...base, canExport: scenario !== "report-readonly", files: scenario === "report-single" ? ["Excel"] : base.files };
  const found = (language === "en" ? searchEn : searchEs) as ReportSearch;
  const requests: { path: string; body: unknown }[] = [];
  const listed = (language === "en" ? listEn : listEs) as ReportListItem[], sales = listed[0]!.area!;
  const named = (key: string, spanish: string, english: string, area: ReportListItem["area"]): ReportListItem => ({ key, title: language === "en" ? english : spanish, area });
  const others = (spanish: string, english: string, icon: string) => ({ name: language === "en" ? english : spanish, icon });
  // By name, as the server sends them.
  const menu = scenario.startsWith("report-menu") ? [...listed, named("cash", "Caja diaria", "Daily cash", null), named("collections", "Cobranzas por vencer", "Upcoming collections", sales),
    named("commissions", "Comisiones", "Commissions", sales), named("shortages", "Faltantes", "Shortages", others("Depósito", "Warehouse", "📦")),
    named("suppliers", "Compras por proveedor", "Purchases by supplier", others("Compras", "Purchases", "🧾"))].sort((a, b) => a.title.localeCompare(b.title, language)) : listed;
  return {
    requests,
    async handle(request: Request): Promise<Response | undefined> {
      const { pathname } = new URL(request.url);
      if (pathname === "/api/reports") return scenario === "report-menu-loading" ? new Promise<Response>(() => {}) : scenario === "report-menu-failed" ? json({ status: 500, traceId: "00-visual" }, 500) : json(menu);
      if (pathname === "/api/forms/menu" && scenario === "report-menu-folder") return json({ canManage: true, menus: [{ folderId: "0199a0c0-0000-7000-8000-0000000000f2", name: sales.name, icon: "🤝", revision: 1, catalogCount: 0,
        forms: [{ id: "0199a0c0-0000-7000-8000-0000000000a1", name: language === "en" ? "Order" : "Nota de pedido" }], groups: [{ folderId: "0199a0c0-0000-7000-8000-0000000000f3", name: language === "en" ? "Visits" : "Visitas", icon: "📁", revision: 1,
          forms: [{ id: "0199a0c0-0000-7000-8000-0000000000a2", name: language === "en" ? "Customer visit" : "Visita a un cliente" }] }] }] });
      if (!pathname.startsWith("/api/reports/test-sales")) return pathname.startsWith("/api/reports/")
        ? json({ status: 404, code: "Reports.Report.NotFound", detail: language === "en" ? "This report does not exist in this installation." : "Este reporte no existe en esta instalación." }, 404) : undefined;
      const action = pathname.slice("/api/reports/test-sales".length);
      if (action === "") return json(definition);
      const body = await request.json() as ReportExportRequest & ReportQuery & { page?: number; pageSize?: number; sheet?: number };
      requests.push({ path: action, body });
      if (action === "/search") {
        if (scenario === "report-loading") return new Promise<Response>(() => {});
        if (scenario === "report-failed") return json({ status: 500, traceId: "00-visual" }, 500);
        if (scenario === "report-empty") return json({ ...found, page: { ...found.page, items: [], totalCount: 0, totalPages: 0, hasNext: false }, totals: found.totals.map(total => ({ ...total, value: "$ 0", detail: language === "en" ? "0 sales" : "0 ventas" })), charts: found.charts.map(chart => ({ ...chart, bars: [] })) } satisfies ReportSearch);
        if (scenario === "report-many") return json({ ...found, page: { ...found.page, totalCount: 12_480, totalPages: 624, hasNext: true } });
        return json({ ...found, page: { ...found.page, page: body.page ?? 1, hasPrevious: (body.page ?? 1) > 1 } });
      }
      if (action === "/preview") {
        if (scenario === "report-preview-loading") return new Promise<Response>(() => {});
        if (scenario === "report-preview-failed") return json({ status: 500, traceId: "00-visual" }, 500);
        if (scenario === "report-preview-slow") return json({ status: 400, code: "Reports.Report.BudgetExceeded", detail: language === "en" ? "The report took too long. Narrow the filters and try again." : "El reporte demoró demasiado. Acotá los filtros y volvé a intentar." }, 400);
        if (body.file === "Excel") {
          const excel = (language === "en" ? excelEn : excelEs) as ReportPreview;
          return json(body.detail ? excel : { ...excel, rows: { columns: definition.columns.filter(column => body.columns ? body.columns.includes(column.id) : !column.hidden).map(column => ({ title: column.title, numeric: column.type === "Number" })),
            items: found.page.items.map(row => ({ cells: definition.columns.flatMap((column, index) => {
              const visible = definition.columns.filter(item => !item.hidden).indexOf(column);
              return body.columns && !body.columns.includes(column.id) || !body.columns && column.hidden ? [] : [visible < 0 ? `${column.title} ${index}` : row.cells[visible]!.text];
            }), starts: false })) } } satisfies ReportPreview);
        }
        // The example is the first sheet; the rest are the same drawing with their number.
        const pdf = pdfEs as ReportPreview;
        return json({ ...pdf, fileName: language === "en" ? "Sales 12-23-2026.pdf" : pdf.fileName, sheet: { ...pdf.sheet!, number: body.sheet ?? 1, count: body.parts?.includes("Table") ? 3 : 1 } } satisfies ReportPreview);
      }
      if (scenario === "report-exporting") return new Promise<Response>(() => {});
      if (scenario === "report-wait") return json({ status: 429, code: "Http.TooManyRequests", detail: "…", retryAfter: 40 }, 429, { "Retry-After": "40" });
      const type = body.file === "Pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      return new Response(new Blob(["file"], { type }), { status: 200, headers: { "Content-Type": type, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(body.file === "Pdf" ? "Ventas 23-12-2026.pdf" : "Ventas 23-12-2026.xlsx")}` } });
    },
  };
}
