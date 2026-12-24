import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import definitionJson from "@/test/fixtures/reports-http/report-es.json";
import excelJson from "@/test/fixtures/reports-http/report-preview-excel-es.json";
import pdfJson from "@/test/fixtures/reports-http/report-preview-pdf-es.json";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import type { ReportDefinition, ReportExportRequest, ReportPreview, ReportQuery } from "./api";
import { ReportExport } from "./ReportExport";
import { ReportExportDialog } from "./ReportExportDialog";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/hooks/usePrivateFormFile", async () => ({ ...await vi.importActual<typeof import("@/shared/hooks/usePrivateFormFile")>("@/shared/hooks/usePrivateFormFile"), savePrivateBlob: vi.fn() }));

const definition = definitionJson as ReportDefinition, pdf = pdfJson as ReportPreview, excel = excelJson as ReportPreview;
const query: ReportQuery = { filters: { branch: ["norte", "sur"] }, search: "demo", sort: "-amount" };
let previews: (ReportExportRequest & { sheet?: number })[], exports: ReportExportRequest[];

beforeEach(() => {
  vi.clearAllMocks();
  [previews, exports] = [[], []];
  server.use(
    http.get("/api/reports/test-sales", () => HttpResponse.json(definition)),
    http.post("/api/reports/test-sales/preview", async ({ request }) => {
      const body = await request.json() as (typeof previews)[number];
      previews.push(body);
      return HttpResponse.json(body.file === "Excel" ? excel : { ...pdf, sheet: { ...pdf.sheet!, number: body.sheet ?? 1, count: 3 } });
    }),
    http.post("/api/reports/test-sales/export", async ({ request }) => {
      const body = await request.json() as ReportExportRequest;
      exports.push(body);
      return new HttpResponse("file", { headers: { "content-type": "application/pdf", "content-disposition": "attachment; filename*=UTF-8''Ventas%2023-12-2026.pdf" } });
    }),
  );
});
afterEach(() => vi.restoreAllMocks());

async function show(props: Partial<Parameters<typeof ReportExportDialog>[0]> = {}) {
  const onClose = vi.fn();
  await act(async () => { renderWithProviders(<ReportExportDialog report="test-sales" query={query} count={120} onClose={onClose} {...props}/>); });
  return { dialog: await screen.findByRole("dialog", { name: "Exportar ventas" }), onClose };
}

const field = (dialog: HTMLElement, name: string) => within(dialog).getByRole("button", { name: new RegExp(`^${name} `) });
async function options(dialog: HTMLElement, name: string) {
  await act(async () => { field(dialog, name).focus(); });
  await userEvent.keyboard("{Enter}");
  return within(await screen.findByRole("listbox", { name })).getAllByRole("option");
}
async function pick(dialog: HTMLElement, name: string, option: RegExp) {
  await userEvent.click((await options(dialog, name)).find(item => option.test(item.textContent ?? ""))!);
}
/// The value next to a datum of a `DataList`.
const valueOf = (dialog: HTMLElement, label: string) => Array.from(dialog.querySelectorAll("dt")).find(item => item.textContent === label)!.nextElementSibling as HTMLElement;

describe("ReportExportDialog (XP1-A)", () => {
  it("shows the sheet of the PDF with what the screen filters, and says what goes out and how it is called", async () => {
    const { dialog } = await show();

    expect(await within(dialog).findByRole("img", { name: "Página 1 de Ventas" })).toHaveAttribute("src", `data:image/png;base64,${pdf.sheet!.image}`);
    expect(previews).toEqual([{ ...query, file: "Pdf", parts: ["Totals", "Charts", "Table"], sheet: 1 }]);
    expect(valueOf(dialog, "Ventas")).toHaveTextContent("120");
    expect(valueOf(dialog, "Filtros")).toHaveTextContent(`${pdf.filters[0]!.title}: ${pdf.filters[0]!.names.join(", ")}`);
    expect(valueOf(dialog, "Nombre")).toHaveTextContent(pdf.fileName);
    expect(within(dialog).getByText("Página 1 de 3")).toBeInTheDocument();
  });

  it("goes over the sheets and starts again from the first one when what it has changes", async () => {
    const { dialog } = await show();
    await within(dialog).findByText("Página 1 de 3");
    expect(within(dialog).getByRole("button", { name: /^Página anterior/ })).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(within(dialog).getByRole("button", { name: "Página siguiente" }));
    expect(await within(dialog).findByText("Página 2 de 3")).toBeInTheDocument();
    await pick(dialog, "Qué lleva", /Gráficos/);

    await waitFor(() => expect(previews.at(-1)).toMatchObject({ parts: ["Totals", "Table"], sheet: 1 }));
  });

  it("goes as many sheets as it is told to, without waiting for the ones in between", async () => {
    let release = () => {};
    const held = new Promise<void>(resolve => { release = resolve; });
    const { dialog } = await show();
    await within(dialog).findByText("Página 1 de 3");
    server.use(http.post("/api/reports/test-sales/preview", async ({ request }) => {
      const body = await request.json() as (typeof previews)[number];
      previews.push(body);
      await held;
      return HttpResponse.json({ ...pdf, sheet: { ...pdf.sheet!, number: body.sheet, count: 3 } });
    }));

    await userEvent.click(within(dialog).getByRole("button", { name: "Página siguiente" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Página siguiente" }));

    // The bar says where it goes; the sheet before stays in sight until that one arrives.
    expect(within(dialog).getByText("Página 3 de 3")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Página 1 de Ventas" })).toBeInTheDocument();
    release();
    expect(await within(dialog).findByRole("img", { name: "Página 3 de Ventas" })).toBeInTheDocument();
    expect(previews.at(-1)?.sheet).toBe(3);
  });

  it("keeps at least one part of the PDF", async () => {
    const { dialog } = await show();
    await within(dialog).findByText("Página 1 de 3");
    await pick(dialog, "Qué lleva", /Gráficos/);
    await userEvent.click(screen.getByRole("option", { name: /Tabla/ }));

    expect(screen.getByRole("option", { name: /Totales/ })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: /Totales/ })).toHaveTextContent("Tiene que llevar algo.");
  });

  it("offers the Excel with a row per sale or per article, and all its columns", async () => {
    const { dialog } = await show();
    await pick(dialog, "Archivo", /Excel/);

    expect(await within(dialog).findByText("Primeras 20 filas")).toBeInTheDocument();
    expect(previews.at(-1)).toEqual({ ...query, file: "Excel", detail: false });
    expect(within(dialog).getByRole("columnheader", { name: "Artículo" })).toBeInTheDocument();
    expect((await options(dialog, "Filas")).map(option => option.textContent)).toEqual(["Una por venta (120)", "Una por artículo (240)"]);
    await userEvent.keyboard("{Escape}");
    await pick(dialog, "Columnas", /Todas \(11\)/);
    await waitFor(() => expect(previews.at(-1)?.columns).toHaveLength(11));
    await pick(dialog, "Filas", /Una por artículo/);

    // With a row per article the columns are the ones of the sale in sight and the ones of the article: there is nothing to choose.
    await waitFor(() => expect(previews.at(-1)).toEqual({ ...query, file: "Excel", detail: true }));
    expect(within(dialog).queryByRole("button", { name: /^Columnas / })).not.toBeInTheDocument();
  });

  it("downloads what it shows with the name the server gives it, says so and closes", async () => {
    const { dialog, onClose } = await show();
    await within(dialog).findByText("Página 1 de 3");

    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a PDF" }));

    await waitFor(() => expect(savePrivateBlob).toHaveBeenCalledWith(expect.any(File), "Ventas 23-12-2026.pdf"));
    expect(exports).toEqual([{ ...query, file: "Pdf", parts: ["Totals", "Charts", "Table"] }]);
    expect(await screen.findByText("Descargamos el PDF.")).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("offers only what the report has", async () => {
    server.use(http.get("/api/reports/test-sales", () => HttpResponse.json({ ...definition, tabs: definition.tabs.map(tab => ({ ...tab, files: ["Excel"], detail: null, columns: tab.columns.filter(column => !column.hidden) })) })));
    const { dialog } = await show();

    expect(await within(dialog).findByText("Primeras 20 filas")).toBeInTheDocument();
    for (const name of ["Archivo", "Qué lleva", "Filas", "Columnas"]) expect(within(dialog).queryByText(name)).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Exportar a Excel" })).toBeEnabled();
  });

  it("takes the columns the screen has in sight", async () => {
    const { dialog } = await show({ columns: ["number", "amount"] });
    await within(dialog).findByText("Página 1 de 3");
    expect(previews.at(-1)?.columns).toEqual(["number", "amount"]);

    await pick(dialog, "Archivo", /Excel/);
    expect((await options(dialog, "Columnas")).map(option => option.textContent)).toEqual(["Solo las visibles (2)", "Todas (11)"]);
  });

  it("does not ask for a file with more records than the limit, and says why", async () => {
    const { dialog } = await show({ count: 12_480 });

    const why = "Podés exportar hasta 10.000 ventas. Acotá los filtros para continuar.";
    expect(await within(within(dialog).getByRole("region", { name: "Contenido de la vista previa" })).findByText(why)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toHaveAttribute("aria-disabled", "true");
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toHaveAccessibleDescription(why);
    expect(within(dialog).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(previews).toEqual([]);
  });

  it("turns the export off with what the server says of that file", async () => {
    server.use(http.post("/api/reports/test-sales/preview", () => HttpResponse.json({ status: 400, code: "Reports.Report.TooManyRows", detail: "El Excel tendría más de 100.000 filas." }, { status: 400 })));
    const { dialog } = await show();

    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toHaveAccessibleDescription("El Excel tendría más de 100.000 filas."));
    expect(within(within(dialog).getByRole("region")).getByText("El Excel tendría más de 100.000 filas.")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });

  it("keeps the export on when only the preview fails, and tries it again", async () => {
    let failures = 1;
    server.use(http.post("/api/reports/test-sales/preview", () => failures-- > 0 ? HttpResponse.json({ status: 500, traceId: "00-a" }, { status: 500 }) : HttpResponse.json(pdf)));
    const { dialog } = await show();

    expect(await within(dialog).findByText("No pudimos armar la vista previa.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Reintentar" }));

    expect(await within(dialog).findByRole("img")).toBeInTheDocument();
  });

  it("waits the time the server asks for", async () => {
    server.use(http.post("/api/reports/test-sales/export", () => HttpResponse.json({ status: 429, retryAfter: 40 }, { status: 429, headers: { "Retry-After": "40" } })));
    const { dialog, onClose } = await show();
    await within(dialog).findByText("Página 1 de 3");

    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a PDF" }));

    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toHaveAccessibleDescription(/Esperá (40|39) segundos para volver a exportar\./));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says a failure of the export in the notice of the app and stays open", async () => {
    server.use(http.post("/api/reports/test-sales/export", () => HttpResponse.json({ status: 400, code: "Reports.Report.Empty", detail: "No hay nada para exportar con estos filtros." }, { status: 400 })));
    const { dialog, onClose } = await show();
    await within(dialog).findByText("Página 1 de 3");

    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a PDF" }));

    expect(await screen.findByText("No hay nada para exportar con estos filtros.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops the download of whoever closes it", async () => {
    let aborted = false;
    server.use(http.post("/api/reports/test-sales/export", async ({ request }) => {
      await new Promise<void>(resolve => { request.signal.addEventListener("abort", () => { aborted = true; resolve(); }); });
      return HttpResponse.error();
    }));
    await act(async () => { renderWithProviders(<ReportExport report="test-sales" query={query} count={120} many="ventas"/>); });
    await userEvent.click(await screen.findByRole("button", { name: "Exportar" }));
    const dialog = await screen.findByRole("dialog", { name: "Exportar ventas" });
    await within(dialog).findByText("Página 1 de 3");
    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a PDF" }));

    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(aborted).toBe(true));
    expect(savePrivateBlob).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("«Exportar» of a screen", () => {
  it("is off without anything to export and says why", async () => {
    await act(async () => { renderWithProviders(<ReportExport report="test-sales" query={query} count={0} many="ventas"/>); });

    const button = await screen.findByRole("button", { name: /^Exportar/ });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("No hay ventas para exportar.");
  });

  it("waits for the records of the screen without a reason", async () => {
    await act(async () => { renderWithProviders(<ReportExport report="test-sales" query={query} count={undefined} many="ventas"/>); });

    expect(await screen.findByRole("button", { name: "Exportar" })).toBeDisabled();
  });
});

describe("ReportExportDialog on the phone (XP2-A)", () => {
  beforeEach(() => { vi.spyOn(globalThis, "matchMedia").mockImplementation(media => ({ matches: media.includes("640px"), media, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })); });
  afterEach(() => { Reflect.deleteProperty(navigator, "share"); Reflect.deleteProperty(navigator, "canShare"); });
  const phoneShares = (share: (data: ShareData) => Promise<void>) => { Object.assign(navigator, { canShare: () => true, share: vi.fn(share) }); };

  it("hands the PDF to another app with its name", async () => {
    phoneShares(async () => {});
    const { dialog, onClose } = await show();
    await within(dialog).findByText("Página 1 de 3");
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Compartir" }));

    await waitFor(() => expect(navigator.share).toHaveBeenCalledOnce());
    const [{ files }] = vi.mocked(navigator.share).mock.calls[0] as [ShareData];
    expect([files![0]!.name, files![0]!.type]).toEqual(["Ventas 23-12-2026.pdf", "application/pdf"]);
    expect(onClose).toHaveBeenCalledOnce();
    expect(savePrivateBlob).not.toHaveBeenCalled();
  });

  it("asks for another tap when the browser took too long, and hands the same file at once", async () => {
    let tries = 0;
    phoneShares(async () => { if (tries++ === 0) throw new DOMException("Too late", "NotAllowedError"); });
    const { dialog, onClose } = await show();
    await within(dialog).findByText("Página 1 de 3");

    await userEvent.click(within(dialog).getByRole("button", { name: "Compartir" }));
    expect(await screen.findByText("El PDF está listo. Tocá Compartir de nuevo.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Compartir" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(exports).toHaveLength(1);
  });

  it("offers Cancelar and the download where the browser hands no files, and always for the Excel", async () => {
    const { dialog } = await show();
    await within(dialog).findByText("Página 1 de 3");

    expect(within(dialog).queryByRole("button", { name: "Compartir" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Exportar a PDF" })).toBeInTheDocument();
  });
});
