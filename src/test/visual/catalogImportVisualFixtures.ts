import type { CatalogDetail } from "@/features/business-forms/api/catalogResponse";
import type { CatalogImportMode, CatalogImportPreview } from "@/features/business-forms/api/catalogImports";
import { catalogImportPreviewFixture } from "../catalogImportFixtures";

interface BaseStore { writes: unknown[]; reads: string[]; handle(request: Request): Promise<Response> }
interface ImportSubmission { mode: CatalogImportMode; expectedRevision: number; fileName: string; bytes: number }
type ImportStep = "preview" | "apply";
export interface CatalogImportVisualStore extends BaseStore { previews: ImportSubmission[]; applies: ImportSubmission[]; hold(step: ImportStep): void; release(): void }

// Explicit simulated transport. No parser, database or actual producer evidence is claimed here.
export function createCatalogImportVisualStore(culture: "es" | "en", catalog: Pick<CatalogDetail, "id" | "valueType" | "name">,
  createBase: () => BaseStore, assistant: "pending" | "gone" | null = null): CatalogImportVisualStore {
  const base = createBase(), catalogId = catalog.id, typed = catalog.valueType === "Decimal";
  const previews: ImportSubmission[] = [], applies: ImportSubmission[] = [];
  let applied = false, held: ImportStep | null = null, release = () => {};
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
  const preview = (mode: CatalogImportMode): CatalogImportPreview => {
    const original = catalogImportPreviewFixture();
    const issues: CatalogImportPreview["issues"] = Array.from({ length: 24 }, (_, index) => ({
      row: index + 4, column: "code", severity: "Error", code: "Forms.CatalogImport.DuplicateCode",
      message: culture === "es" ? "Repetido: también está en otra fila."
        : "Duplicate: it is also in another row.", relatedRow: 2, length: null,
    }));
    issues.push({ row: 1, column: culture === "es" ? "Responsable" : "Supervisor", severity: "Warning", code: "Forms.CatalogImport.UnknownColumn",
      message: culture === "es" ? "Esta columna no es del catálogo: se ignora." : "This column is not part of the catalog: it is ignored.", relatedRow: null, length: null });
    return { ...original, catalogId, revision: applied ? 2 : 1, mode, sheetName: catalog.name[culture] ?? catalog.name.es ?? "", rowsRead: 27,
      counts: { added: 1, changed: 1, deactivated: mode === "Replace" ? 1 : 0, reactivated: 0, unchanged: 1, errorRows: 24, warnings: 1 },
      issues, added: [{ row: 2, code: "N", text: "Norte", value: typed ? "1500.5" : null }],
      changed: [{ row: 3, itemId: "01990000-0000-7000-8000-000000000081", code: "C1", changes: typed ? [{ column: "value", before: "1000", after: "1500.5" }] : [{ column: "text", before: "Pérez", after: "Pérez Norte" }] }],
      deactivated: mode === "Replace" ? [{ itemId: "01990000-0000-7000-8000-000000000083", code: "C3", text: "Ríos" }] : [],
      confirmations: { deactivations: mode === "Replace" ? 1 : 0, emptySheet: false, manyErrors: true } };
  };
  // A scene holds the next preview or apply to show the dialog while it works (IM2-A), then releases it.
  return { writes: base.writes, reads: base.reads, previews, applies, hold(step) { held = step; }, release() { held = null; release(); }, async handle(request) {
    const url = new URL(request.url);
    // IA2: the import of a proposal's spreadsheet, pending in this catalog, read from the copy of its turn (or gone).
    if (assistant && url.pathname === "/api/forms/catalogs/" + catalogId + "/assistant-import")
      return json({ catalogId, pending: { requestId: "01990000-0000-7000-8000-000000000071", proposalId: "01990000-0000-7000-8000-000000000072", fileName: "clientes.xlsx", rowCount: 27 } });
    if (assistant && (url.pathname.endsWith("/assistant-import-previews") || url.pathname.endsWith("/assistant-imports"))) {
      if (assistant === "gone") return json({ title: "Conflict", status: 409, code: "Forms.CatalogImport.SheetUnavailable", detail: culture === "es" ? "La copia ya no está." : "The copy is gone." }, 409);
      const body = await request.json() as { expectedRevision: number };
      const submission: ImportSubmission = { mode: "Replace", expectedRevision: body.expectedRevision, fileName: "clientes.xlsx", bytes: 0 };
      if (url.pathname.endsWith("/assistant-import-previews")) { previews.push(submission); return json(preview("Replace")); }
      applies.push(submission); applied = true;
      const current = await (await base.handle(new Request(url.origin + "/api/forms/catalogs/" + catalogId))).json() as CatalogDetail;
      return json({ catalog: { ...current, revision: 2, ...(current.deletion ? { deletion: { ...current.deletion, revision: 2 } } : {}) }, itemIdentityMap: {}, fieldIdentityMap: {} });
    }
    if (url.pathname.endsWith("/import-previews") || url.pathname.endsWith("/imports")) {
      if (request.method !== "POST") return json({ code: "MethodNotAllowed" }, 405);
      const form = await request.formData(); const file = form.get("file"), mode = form.get("mode");
      if (!(file instanceof File) || (mode !== "Replace" && mode !== "Append")) return json({ code: "General.Validation" }, 400);
      const submission: ImportSubmission = { mode, expectedRevision: Number(form.get("expectedRevision")), fileName: file.name, bytes: file.size };
      if (held === (url.pathname.endsWith("/import-previews") ? "preview" : "apply")) await new Promise<void>(resolve => { release = resolve; });
      if (url.pathname.endsWith("/import-previews")) { previews.push(submission); return json(preview(mode)); }
      applies.push(submission); applied = true;
      const current = await base.handle(new Request(url.origin + "/api/forms/catalogs/" + catalogId));
      const catalog = await current.json() as CatalogDetail;
      return json({ catalog: { ...catalog, revision: 2, ...(catalog.deletion ? { deletion: { ...catalog.deletion, revision: 2 } } : {}) }, itemIdentityMap: {}, fieldIdentityMap: {} });
    }
    if (applied && request.method === "GET" && url.pathname === "/api/forms/catalogs/" + catalogId) {
      const response = await base.handle(request); const catalog = await response.json() as CatalogDetail;
      return json({ ...catalog, revision: 2, ...(catalog.deletion ? { deletion: { ...catalog.deletion, revision: 2 } } : {}) });
    }
    return base.handle(request);
  } };
}
