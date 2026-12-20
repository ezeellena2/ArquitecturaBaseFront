import type { FormEntry, FormEntryOption } from "@/features/business-forms/api/entries";
import type { FormOverview, FormOverviewRow } from "@/features/business-forms/api/overview";
import { responseFormId } from "../responseFixtures";

const id = (value: number) => "0199a0c0-0000-7000-8000-" + String(value).padStart(12, "0");
export const formEntryFixtureIds = { visit: id(601), sheet: responseFormId };

/**
 * Explicit synthetic doubles for loading from the app: «Visita» (CW2-A to CW5), the sheet's form next to the panel (CW2-B)
 * and MF1 with «Cargar» (CW1-B). The bodies exported by the backend qualify the HTTP contract separately.
 */
export function createFormEntryVisualFixtures(language: "es" | "en", scenario: string) {
  const en = language === "en";
  const fields = { branch: id(611), service: id(612), equipment: id(613), consumption: id(614), surface: id(615), date: id(616), notes: id(617), photos: id(618), amount: id(619), detail: id(620), confirmed: id(621), tasks: id(622) };
  const branches: FormEntryOption[] = Array.from({ length: 58 }, (_, index) => ({ id: id(700 + index), title: (en ? "Branch " : "Sucursal ") + (index + 1),
    description: ["Kiosco Central", "Almacén La Esquina", "Mercado del Oeste", "Despensa Norte"][index % 4] }));
  const models: FormEntryOption[] = ["AC-2300", "RF-110", "BC-75", "TE-40"].map((title, index) => ({ id: id(780 + index), title, description: null }));
  const missingData = scenario === "entries-missing-data";
  // CW7: «Sucursal» depends on the answer to «Cliente», so it waits for it and brings only that customer's branches.
  const dependent = scenario === "entries-dependent";
  // CW15-B: a zone per section title; the photos still go at the end.
  const titled = scenario === "entries-sections";
  const section = (es: string, english: string) => titled ? { section: en ? english : es } : {};
  const customer = id(623);
  const customers: FormEntryOption[] = ["Kiosco Central", "Almacén La Esquina", "Mercado del Oeste", "Despensa Norte"].map((title, index) => ({ id: id(800 + index), title, description: null }));
  const visit: FormEntry = { definitionId: formEntryFixtureIds.visit, versionId: id(602), versionNumber: 3, prefix: "VIS", name: en ? "Visit" : "Visita", culture: language,
    submitLabel: en ? "Send" : "Enviar", maxFileSizeMiB: 25, questions: [
      ...dependent ? [{ fieldId: customer, type: "choice" as const, label: en ? "Customer" : "Cliente", help: null, required: true, maxLength: null, options: null, selection: null, files: null,
        catalog: { onlyOption: null, issue: null, missingData: null } }] : [],
      { ...section("Sucursal y servicio", "Branch and service"), fieldId: fields.branch, type: "choice", label: en ? "Branch" : "Sucursal", help: dependent ? null : en ? "Only the branches of your zone, active this year." : "Solo las sucursales de tu zona, activas este año.",
        required: true, maxLength: null, options: null, selection: null, files: null,
        catalog: missingData ? { onlyOption: null, issue: "Forms.Record.RecipientDataMissing", missingData: en ? "Zone" : "Zona" }
          : { onlyOption: null, issue: null, missingData: null, ...dependent ? { dependsOn: [customer] } : {} } },
      { fieldId: fields.service, type: "choice", label: en ? "Service" : "Servicio", help: null, required: true, maxLength: null,
        options: (en ? ["Installation", "Maintenance", "Repair", "Inspection", "Removal"] : ["Instalación", "Mantenimiento", "Reparación", "Inspección", "Retiro"]).map((label, index) => ({ id: id(790 + index), label })),
        selection: null, files: null, catalog: null },
      { ...section("Equipo", "Equipment"), fieldId: fields.equipment, type: "choice", label: en ? "Equipment" : "Equipo", help: null, required: true, maxLength: null, options: null, selection: null, files: null,
        catalog: { onlyOption: null, issue: null, missingData: null } },
      { fieldId: fields.consumption, type: "decimal", label: en ? "Consumption (kWh)" : "Consumo (kWh)", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.surface, type: "decimal", label: en ? "Surface (m²)" : "Superficie (m²)", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.date, type: "date", label: en ? "Visit date" : "Fecha de la visita", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      // Several own options, in the only piece to choose (2026-11-22).
      { ...section("Tareas", "Tasks"), fieldId: fields.tasks, type: "multiChoice", label: en ? "Tasks done" : "Tareas realizadas", help: null, required: false, maxLength: null,
        options: (en ? ["Filter cleaning", "Part replacement", "Function test", "Adjustment", "Calibration", "Painting", "Lubrication"]
          : ["Limpieza de filtros", "Cambio de repuesto", "Prueba de funcionamiento", "Ajuste", "Calibración", "Pintura", "Lubricación"]).map((label, index) => ({ id: id(800 + index), label })),
        selection: { minSelected: 0, maxSelected: 7 }, files: null, catalog: null },
      { fieldId: fields.notes, type: "longText", label: en ? "Notes" : "Observaciones", help: null, required: false, maxLength: 500, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.photos, type: "photo", label: en ? "Equipment photos" : "Fotos del equipo", help: null, required: false, maxLength: null, options: null, selection: null,
        files: { minFiles: 0, maxFiles: 3, photoSource: "cameraOrGallery" }, catalog: null },
    ] };
  const sheetEntry: FormEntry = { definitionId: formEntryFixtureIds.sheet, versionId: id(603), versionNumber: 2, prefix: "TEST", name: en ? "Delivery report" : "Informe de entregas", culture: language,
    submitLabel: en ? "Send" : "Enviar", maxFileSizeMiB: 25, questions: [
      { fieldId: fields.amount, type: "decimal", label: en ? "Amount" : "Importe", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.notes, type: "longText", label: en ? "Notes" : "Observaciones", help: null, required: false, maxLength: 500, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.confirmed, type: "boolean", label: en ? "Confirmed" : "Confirmado", help: null, required: false, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.detail, type: "shortText", label: en ? "Optional detail" : "Detalle opcional", help: null, required: false, maxLength: 120, options: null, selection: null, files: null, catalog: null },
    ] };
  // RG2-A: «Recepción de insumos» with the block «Artículos», on the page (`entries-rows`) and next to the sheet (`responses-app-rows`).
  const rows = scenario === "entries-rows" || scenario === "responses-app-rows";
  const block = { supplier: id(624), remito: id(625), items: id(626), article: id(627), quantity: id(628), unit: id(629), state: id(630), notes: id(631) };
  const articles: FormEntryOption[] = ["LAVANDINA 5 L", "DETERGENTE 750 ML", "RESMA A4 75 G - CAJA X 10", "GUANTES DE LÁTEX M"].map((title, index) => ({ id: id(830 + index), title, description: null }));
  const reception = (definitionId: string, versionId: string): FormEntry => ({ definitionId, versionId, versionNumber: 4, prefix: "INS", name: en ? "Supplies reception" : "Recepción de insumos",
    culture: language, submitLabel: en ? "Send" : "Enviar", maxFileSizeMiB: 25, questions: [
      { fieldId: block.supplier, type: "shortText", label: en ? "Supplier" : "Proveedor", help: null, required: true, maxLength: 80, options: null, selection: null, files: null, catalog: null },
      { fieldId: block.remito, type: "shortText", label: en ? "Delivery note No." : "N° de remito", help: null, required: true, maxLength: 30, options: null, selection: null, files: null, catalog: null },
      { fieldId: block.items, type: "group", label: en ? "Articles" : "Artículos", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null,
        rows: { minRows: 1, maxRows: 20 } },
      { fieldId: block.article, type: "choice", label: en ? "Article" : "Artículo", help: null, required: true, maxLength: null, options: null, selection: null, files: null,
        catalog: { onlyOption: null, issue: null, missingData: null }, repeated: true },
      { fieldId: block.quantity, type: "decimal", label: en ? "Quantity" : "Cantidad", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null, repeated: true },
      { fieldId: block.unit, type: "choice", label: en ? "Unit" : "Unidad", help: null, required: true, maxLength: null, selection: null, files: null, catalog: null, repeated: true,
        options: (en ? ["Liters", "Kilos"] : ["Litros", "Kilos"]).map((label, index) => ({ id: id(840 + index), label })) },
      { fieldId: block.state, type: "boolean", label: en ? "Arrived in good condition?" : "¿Llegó en buen estado?", help: null, required: false, maxLength: null, options: null, selection: null, files: null, catalog: null, repeated: true },
      { fieldId: block.notes, type: "longText", label: en ? "Notes" : "Observaciones", help: null, required: false, maxLength: 600, options: null, selection: null, files: null, catalog: null, repeated: true },
    ] });
  // CA1-A and CO1-A (`entries-engine`): an invoice whose period shows only for services, with the amount of each item and the total
  // computed while it is loaded, on the page and next to the sheet.
  const engine = scenario === "entries-engine" || scenario === "responses-app-engine";
  const bill = { concept: id(632), goods: id(633), services: id(634), period: id(635), items: id(636), detail: id(637), quantity: id(638), price: id(639), amount: id(650), total: id(651) };
  const plain = { help: null, maxLength: null, options: null, selection: null, files: null, catalog: null };
  const invoice = (definitionId: string, versionId: string): FormEntry => ({ definitionId, versionId, versionNumber: 1, prefix: "FAC", name: en ? "Invoice" : "Factura",
    culture: language, submitLabel: en ? "Send" : "Enviar", maxFileSizeMiB: 25, questions: [
      { ...plain, fieldId: bill.concept, type: "choice", label: en ? "Concept" : "Concepto", required: true,
        options: [{ id: bill.goods, label: en ? "Goods" : "Productos" }, { id: bill.services, label: en ? "Services" : "Servicios" }] },
      { ...plain, fieldId: bill.period, type: "date", label: en ? "Period from" : "Período desde", required: true, showWhen: { questionId: bill.concept, values: [bill.services] } },
      { ...plain, fieldId: bill.items, type: "group", label: en ? "Items" : "Artículos", required: true, rows: { minRows: 1, maxRows: 20 } },
      { ...plain, fieldId: bill.detail, type: "shortText", label: en ? "Description" : "Descripción", required: true, maxLength: 80, repeated: true },
      { ...plain, fieldId: bill.quantity, type: "decimal", label: en ? "Quantity" : "Cantidad", required: true, repeated: true },
      { ...plain, fieldId: bill.price, type: "decimal", label: en ? "Unit price" : "Precio unitario", required: true, repeated: true },
      { ...plain, fieldId: bill.amount, type: "decimal", label: en ? "Amount" : "Importe", required: false, repeated: true, calculation: { operation: "multiply", operands: [bill.quantity, bill.price] } },
      { ...plain, fieldId: bill.total, type: "decimal", label: "Total", required: false, calculation: { operation: "sum", operands: [bill.amount] } },
    ] });
  const entries = new Map(rows ? [[visit.definitionId, reception(visit.definitionId, id(604))], [sheetEntry.definitionId, reception(sheetEntry.definitionId, id(605))]]
    : engine ? [[visit.definitionId, invoice(visit.definitionId, id(606))], [sheetEntry.definitionId, invoice(sheetEntry.definitionId, id(607))]]
    : [[visit.definitionId, visit], [sheetEntry.definitionId, sheetEntry]]);
  const createOnly = scenario === "entries-create-only";
  const names = en ? ["Visit", "Reading", "Order", "Delivery", "Previous survey"] : ["Visita", "Lectura", "Pedido", "Entrega", "Relevamiento anterior"];
  // Whoever only completes forms counts their own and sees their last one (CW9).
  const counts = createOnly ? [9, 86, 12, 0, 3] : [12, 321, 125, 0, 4];
  const overviewRows: FormOverviewRow[] = names.map((name, index) => ({ id: index === 0 ? visit.definitionId : id(640 + index), name, prefix: ["VIS", "LEC", "PED", "ENT", "REL"][index],
    deactivatedAtUtc: index === 4 ? "2026-10-20T15:00:00Z" : null, pendingApprovalCount: null,
    responseCount: counts[index],
    lastResponse: index === 3 ? null : { id: id(660 + index), number: ["VIS", "LEC", "PED", "ENT", "REL"][index] + "-" + String(counts[index]).padStart(6, "0"),
      submittedAtUtc: "2026-10-" + String(29 - index).padStart(2, "0") + "T13:52:00Z", state: "Received" } }));
  const calls: { method: string; path: string }[] = [];
  return {
    permissions: scenario.startsWith("entries") ? createOnly ? ["formrecords.create"] : ["formrecords.read", "formrecords.create"] : undefined,
    calls,
    async handle(request: Request): Promise<Response | null> {
      const url = new URL(request.url);
      calls.push({ method: request.method, path: url.pathname });
      if (url.pathname === "/api/forms/overview" && scenario.startsWith("entries")) {
        const state = url.searchParams.get("state") ?? "Active";
        const selected = overviewRows.filter(row => createOnly ? row.deactivatedAtUtc === null : (state === "Deactivated") === (row.deactivatedAtUtc !== null));
        const body: FormOverview = { forms: { items: selected, page: 1, pageSize: 20, totalCount: selected.length, totalPages: 1, hasPrevious: false, hasNext: false },
          filterCounts: { active: overviewRows.filter(row => row.deactivatedAtUtc === null).length, deactivated: createOnly ? 0 : 1, deactivatedPending: null } };
        return Response.json(body);
      }
      const match = /^\/api\/forms\/entries\/([^/]+)(?:\/versions\/[^/]+\/questions\/([^/]+)\/options)?$/.exec(url.pathname);
      if (!match) return null;
      const entry = entries.get(match[1]);
      if (!entry) return Response.json({ code: "Forms.Definition.NotFound" }, { status: 404 });
      if (match[2]) {
        const chosenCustomer = customers.find(option => option.id === url.searchParams.get(`answers[${customer}]`))?.title;
        const source = match[2] === fields.equipment ? models : match[2] === customer ? customers : match[2] === block.article ? articles : dependent ? branches.filter(branch => branch.description === chosenCustomer) : branches;
        const search = (url.searchParams.get("search") ?? "").toLocaleLowerCase(language);
        const matching = source.filter(option => (option.title + " " + (option.description ?? "")).toLocaleLowerCase(language).includes(search));
        // The size the front asks for, as the server answers it.
        const page = Number(url.searchParams.get("page") ?? 1), size = Number(url.searchParams.get("pageSize") ?? 20);
        const items = matching.slice((page - 1) * size, page * size);
        return Response.json({ items, page, pageSize: size, totalCount: matching.length, totalPages: Math.ceil(matching.length / size), hasPrevious: page > 1, hasNext: page * size < matching.length });
      }
      // The send goes by XMLHttpRequest, outside this fetch double: each scene answers it with its own route.
      return request.method === "GET" ? Response.json(entry) : Response.json({ code: "Test.UnexpectedFetch" }, { status: 405 });
    },
  };
}
