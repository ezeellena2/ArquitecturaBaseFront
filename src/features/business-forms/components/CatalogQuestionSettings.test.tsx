import { MemoryRouter } from "react-router";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { CatalogQuestionSettings } from "./CatalogQuestionSettings";
import type { DraftQuestionSource } from "../model";

const filtersTitle = "Qué opciones ve cada persona", whatsappTitle = "En WhatsApp";
// The zones start folded (ZP1-A, 2026-11-02): a test that works inside one expands it first, as a person would.
async function expand(title: string) {
  await userEvent.click(await screen.findByRole("button", { name: "Expandir «" + title + "»" }));
}
// The band is the first row of a zone: its title with the (i), what it holds or its actions, and the arrow.
const bandOf = async (title: string) => (await screen.findByRole("region", { name: title })).firstElementChild as HTMLElement;

it("keeps a catalog reference readonly without reading catalogs when the author lacks permission", async () => {
  const onCatalogChange = vi.fn();
  await act(async () => { renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={{ actorId: "author", culture: "es", permissions: ["formtemplates.manage"] }} source={{ catalog: "01990000-0000-7000-8000-000000000091" }} readOnly={false} error="Revisá el catálogo." onCatalogChange={onCatalogChange} /></MemoryRouter>); });
  expect(screen.getByRole("button", { name: /^Catálogo/ })).toBeDisabled();
  expect(screen.getByText("Revisá el catálogo.")).toBeInTheDocument();
  expect(onCatalogChange).not.toHaveBeenCalled();
});

it("offers neither filters nor its own presentation for a Filters catalog", async () => {
  const id = "01990000-0000-7000-8000-000000000092";
  let served = false;
  server.use(
    http.get("/api/forms/catalogs", () => HttpResponse.json({ filterCounts: { byKind: { all: 1, manual: 0, filters: 1 } }, items: [{ id, name: "Técnicos", description: null, origin: "Filters", valueType: "Text", optionsCount: null, usageCount: 0, state: "Active", stateReason: null, canEdit: true }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
    http.get("/api/forms/catalogs/:id", () => { served = true; return HttpResponse.json({ id, key: id.replaceAll("-", ""), name: { es: "Técnicos", en: "Technicians" }, description: { es: "Personas del área", en: "People in the area" }, kind: "Filters", valueType: "Text", revision: 1, isActive: true, itemsCount: null, usageCount: 0, originalCulture: "es", unavailableReasonCode: null, filters: { textColumn: "name", detailColumn: null, conditions: [], excludeRecipient: false, sortColumn: "name", sortDescending: false }, proposal: null, fields: null, presentation: null, presentationCheck: null }); }));
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={{ actorId: "author", culture: "es", permissions: ["formtemplates.manage", "formcatalogs.read"] }} source={{ catalog: id }} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}><p>Una o varias</p></CatalogQuestionSettings></MemoryRouter>);
  await waitFor(() => expect(served).toBe(true));
  await waitFor(() => expect(screen.queryByText("Cargando…")).not.toBeInTheDocument());
  // A detail the strict guard rejects would also leave nothing to show; only a loaded catalog proves the Filters branch.
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByText("Una o varias")).toBeInTheDocument();
  expect(screen.queryByText("Qué opciones ve cada persona")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Agregar filtro fijo" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Qué viaja a WhatsApp/ })).not.toBeInTheDocument();
});

const ownCatalogId = "01990000-0000-7000-8000-000000000098";
const ownOption = (index: number) => ({ id: "01990000-0000-7000-8000-0000000009" + String(index).padStart(2, "0"), code: "C" + index, text: { es: "Opción " + index, en: null }, detail: {}, value: null, position: index, isActive: true, fields: {}, fieldTexts: {} });
const ownExamples = ["C1 · Distribuidora del Litoral Norte", "C2 · Ferretería Industrial del Centro", "C3 · Repuestos y Servicios del Oeste"].map((title, index) => ({ itemId: ownOption(index + 1).id, title }));
const ownPresentation = { title: ["code", "text"], description: [] };
function renderOwnPresentation(answer: (call: number) => Response | Promise<Response>, props: { inApp?: boolean } = {}) {
  const bodies: unknown[] = [];
  server.use(
    http.get("/api/forms/catalogs", () => HttpResponse.json({ filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } }, ...page([{ id: ownCatalogId, name: "Proveedores", description: null, origin: "Manual", valueType: "Text", optionsCount: 60, usageCount: 0, state: "Active", stateReason: null, canEdit: true }]) })),
    http.get("/api/forms/catalogs/:id", () => HttpResponse.json({ ...detail(ownCatalogId, "Manual"), name: { es: "Proveedores", en: "Suppliers" }, itemsCount: 60 })),
    // Only the first 20 options are loaded and one composes a long title: a count of this page alone would find just that one.
    http.get("/api/forms/catalogs/:id/items", () => HttpResponse.json({ ...page(Array.from({ length: 20 }, (_, index) => index === 19 ? { ...ownOption(20), text: { es: "Opción 20 con un nombre bastante largo", en: null } } : ownOption(index + 1))), totalCount: 60, totalPages: 3, hasNext: true })),
    http.post("/api/forms/catalogs/:id/presentation-checks", async ({ request }) => { bodies.push(await request.json()); return answer(bodies.length); }));
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={{ actorId: "author", culture: "es", permissions: ["formtemplates.manage", "formcatalogs.read"] }} source={{ catalog: ownCatalogId, presentation: ownPresentation }} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()} {...props} /></MemoryRouter>);
  return bodies;
}
const longTitles = () => HttpResponse.json({ cultures: [{ culture: "es", titleTooLongCount: 41, titleExamples: ownExamples, descriptionTooLongCount: 0, descriptionExamples: [] }] });

it("shows the server title check of an own presentation over every catalog option", async () => {
  const bodies = renderOwnPresentation(longTitles);
  expect(await screen.findByRole("button", { name: "Qué viaja a WhatsApp Propio de esta pregunta" })).toBeInTheDocument();
  expect(await screen.findByText("C1 · Opción 1")).toBeInTheDocument();
  expect(await screen.findByText("41 opciones superan los 30 caracteres del título.")).toBeInTheDocument();
  for (const example of ownExamples) expect(screen.getByText(example.title)).toBeInTheDocument();
  expect(screen.getByText("y 38 más")).toBeInTheDocument();
  expect(bodies).toEqual([{ presentation: ownPresentation }]);
});

// SA2-A: completed only in the app, «En WhatsApp» (what travels to WhatsApp and the length of its options) goes away, and
// nothing checks that length.
it("leaves out «En WhatsApp» and its length check in a form completed only in the app", async () => {
  const bodies = renderOwnPresentation(longTitles, { inApp: true });
  expect(await screen.findByRole("region", { name: filtersTitle })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: whatsappTitle })).not.toBeInTheDocument();
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(bodies).toEqual([]);
});

it("offers to retry the server check of an own presentation when it fails", async () => {
  const bodies = renderOwnPresentation(call => call === 1 ? HttpResponse.json({ title: "Error", status: 500 }, { status: 500 }) : longTitles());
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("No pudimos revisar el largo de las opciones.");
  expect(await screen.findByText("C1 · Opción 1")).toBeInTheDocument();
  // Without the server check nothing is counted from the 20 loaded options, although one of them is too long.
  expect(screen.queryByText(/superan? los 30/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Podés guardar/)).not.toBeInTheDocument();
  await userEvent.click(within(alert).getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText("41 opciones superan los 30 caracteres del título.")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(bodies).toHaveLength(2);
});

const manualId = "01990000-0000-7000-8000-000000000093", filtersId = "01990000-0000-7000-8000-000000000094", formId = "01990000-0000-7000-8000-000000000095";
const itemId = "01990000-0000-7000-8000-000000000096", juan = "01990000-0000-7000-8000-000000000097";
const previewScope = { actorId: "author", culture: "es" as const, permissions: ["formtemplates.read", "formtemplates.manage", "formcatalogs.read"] };
const page = <T,>(items: T[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasPrevious: false, hasNext: false });
const detail = (id: string, kind: "Manual" | "Filters") => ({ id, key: id.replaceAll("-", ""), name: { es: kind === "Manual" ? "Equipos" : "Técnicos", en: kind === "Manual" ? "Teams" : "Technicians" }, description: { es: "Para probar", en: "For testing" }, kind, valueType: "Text", revision: 1, isActive: true, itemsCount: kind === "Manual" ? 1 : null, usageCount: 0, originalCulture: "es", unavailableReasonCode: null, filters: kind === "Filters" ? { textColumn: "name", detailColumn: null, conditions: [], excludeRecipient: false, sortColumn: "name", sortDescending: false } : null, proposal: null, fields: kind === "Manual" ? [] : null, presentation: kind === "Manual" ? { title: ["text"], description: ["detail"] } : null, presentationCheck: kind === "Manual" ? { cultures: [{ culture: "es", titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }, { culture: "en", titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }] } : null });
function serveRecipientPreview() {
  const requests = { samples: 0, previews: [] as string[] };
  server.use(
    http.get("/api/forms/catalogs", () => HttpResponse.json({ filterCounts: { byKind: { all: 2, manual: 1, filters: 1 } }, ...page([{ id: manualId, name: "Equipos", description: null, origin: "Manual", valueType: "Text", optionsCount: 1, usageCount: 0, state: "Active", stateReason: null, canEdit: true }, { id: filtersId, name: "Técnicos", description: null, origin: "Filters", valueType: "Text", optionsCount: null, usageCount: 0, state: "Active", stateReason: null, canEdit: true }]) })),
    http.get("/api/forms/catalogs/:id", ({ params }) => HttpResponse.json(detail(String(params.id), params.id === manualId ? "Manual" : "Filters"))),
    http.get("/api/forms/catalogs/:id/items", () => HttpResponse.json(page([{ id: itemId, code: "A", text: { es: "Equipo A", en: null }, detail: {}, value: null, position: 1, isActive: true, fields: {}, fieldTexts: {} }]))),
    http.get("/api/forms/recipient-samples", () => { requests.samples++; return HttpResponse.json(page([{ id: juan, name: "Juan" }])); }),
    http.post("/api/forms/definitions/:id/recipient-previews", async ({ request }) => { const body = await request.json() as { source: { catalog: string } }; requests.previews.push(body.source.catalog); return HttpResponse.json({ recipient: { id: juan, name: "Juan", values: [] }, state: "Ready", optionCount: 1, limit: 200, exceedsLimit: false, options: [{ id: itemId, title: "Equipo A", description: null }] }); }));
  return requests;
}
const settings = (catalog: string, onPreviewChange = vi.fn()) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog }} questionId="q" definitionId={formId} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()} onPreviewChange={onPreviewChange}/></MemoryRouter>;

it("reads recipient samples only after opening the filters section", async () => {
  const requests = serveRecipientPreview();
  renderWithProviders(settings(manualId));
  await screen.findByRole("button", { name: "Expandir «" + filtersTitle + "»" });
  await act(async () => {});
  expect(requests.samples).toBe(0);
  await expand(filtersTitle);
  await waitFor(() => expect(requests.samples).toBe(1));
});

it("drops the recipient chosen for a Manual catalog when the question moves to a Filters catalog", async () => {
  const requests = serveRecipientPreview(), onPreviewChange = vi.fn();
  const view = renderWithProviders(settings(manualId, onPreviewChange));
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.click(await within(await openList(/^Como si lo recibiera/)).findByRole("option", { name: "Juan" }));
  expect(await screen.findByText("1 opción")).toBeInTheDocument();
  expect(onPreviewChange).toHaveBeenLastCalledWith("q", expect.objectContaining({ options: [{ id: itemId, title: "Equipo A", description: null }] }));
  view.rerender(settings(filtersId, onPreviewChange));
  await waitFor(() => expect(screen.queryByText("Cargando…")).not.toBeInTheDocument());
  expect(screen.queryByRole("button", { name: /^Como si lo recibiera/ })).not.toBeInTheDocument();
  expect(requests.previews).toEqual([manualId]);
  expect(onPreviewChange).toHaveBeenLastCalledWith("q", null);
});

it("explains why a person cannot be tried before saving only on hover or focus", async () => {
  serveRecipientPreview();
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: manualId }} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>);
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  const reason = "Guardá el formulario para probar con una persona.";
  expect(input).toBeDisabled();
  // No hint under the field: the reason is its description and its tooltip, on hover or on keyboard focus.
  expect(input).toHaveAccessibleDescription(reason);
  expect(screen.getAllByText(reason).every(node => node.closest("[hidden]"))).toBe(true);
  await userEvent.hover(input);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  await userEvent.unhover(input);
  const wrapper = input.closest<HTMLElement>("[tabindex='0']")!;
  act(() => wrapper.focus());
  expect(wrapper).toHaveFocus();
  expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
});

// No note under «Qué opciones ve cada persona»: how the filters work is the help of the (i) beside its title (LC3), folded
// or not, also in a form that is only read.
it("explains the filters in the (i) of their section instead of a note", async () => {
  serveRecipientPreview();
  const hint = "Los filtros se suman y usan los campos de papel «filtro». Un dato de la persona, o la respuesta de una pregunta anterior de elegir una, tiene que elegir del mismo catálogo que el campo.";
  for (const readOnly of [false, true]) {
    const view = renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: manualId }} questionId="q" readOnly={readOnly} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>);
    const section = await screen.findByRole("region", { name: "Qué opciones ve cada persona" });
    // The (i) keeps the text hidden as its accessible description: it is not in sight.
    expect(within(section).getByText(hint)).not.toBeVisible();
    await userEvent.hover(within(await bandOf(filtersTitle)).getByRole("button", { name: "Más información sobre Qué opciones ve cada persona" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(hint);
    view.unmount();
  }
});

it("offers filter additions in the section header", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  const onSourceChange = vi.fn();
  const view = renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog }} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={onSourceChange}/></MemoryRouter>);
  const band = () => bandOf(filtersTitle);
  // Both additions act on the whole section, so they go in its band, once it is expanded.
  await expand(filtersTitle);
  // Until the person data arrive no field matches one, so the addition is off with its reason: read it again once enabled.
  await waitFor(async () => expect(within(await band()).getByRole("button", { name: "Agregar filtro según quien lo recibe" })).toBeEnabled());
  const fixed = within(await band()).getByRole("button", { name: "Agregar filtro fijo" });
  expect(fixed).toBeEnabled();
  await userEvent.click(fixed);
  expect(onSourceChange).toHaveBeenLastCalledWith({ catalog: maximumCatalog, match: [{ fieldId: zone, value: null }] });
  view.unmount();
  // A catalog without filter fields keeps them in the band, disabled, with the reason as tooltip and description, not below.
  serveRecipientPreview();
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const reason = "Este catálogo no tiene campos de filtro disponibles.";
  for (const name of ["Agregar filtro según quien lo recibe", "Agregar filtro fijo"]) {
    const button = within(await band()).getByRole("button", { name });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription(reason);
  }
  expect(screen.getAllByText(reason).every(node => node.closest("[hidden]"))).toBe(true);
});

it("reads no recipient samples for a Filters catalog of a saved form", async () => {
  const requests = serveRecipientPreview();
  renderWithProviders(settings(filtersId));
  await waitFor(() => expect(screen.queryByText("Cargando…")).not.toBeInTheDocument());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(requests.samples).toBe(0);
});

it("offers Retry after a failed recipient preview and keeps it disabled during a 429 wait", async () => {
  const requests = serveRecipientPreview();
  server.use(http.post("/api/forms/definitions/:id/recipient-previews", () => { requests.previews.push(manualId); return requests.previews.length === 1 ? HttpResponse.json({ title: "Error", status: 500, traceId: "trace" }, { status: 500 }) : HttpResponse.json({ code: "RateLimit.Exceeded", retryAfter: 5 }, { status: 429 }); }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.click(await within(await openList(/^Como si lo recibiera/)).findByRole("option", { name: "Juan" }));
  const failed = await screen.findByRole("alert");
  expect(failed).toHaveTextContent("No se pudo preparar la vista previa.");
  await userEvent.click(within(failed).getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(requests.previews).toHaveLength(2));
  const waiting = await screen.findByRole("button", { name: "Reintentar" });
  await waitFor(() => expect(waiting).toHaveAttribute("aria-disabled", "true"));
  // The wait is the button's reason (tooltip and description), not a text beside it; the state keeps saying it failed.
  expect(waiting).toHaveAccessibleDescription("Esperá 5 segundos para volver a intentar.");
  expect(screen.getByRole("alert")).toHaveTextContent("No se pudo preparar la vista previa.");
  expect(requests.previews).toHaveLength(2);
});

it("retries the recipient samples after they fail", async () => {
  const requests = serveRecipientPreview();
  server.use(http.get("/api/forms/recipient-samples", () => { requests.samples++; return requests.samples === 1 ? HttpResponse.json({ title: "Error", status: 500, traceId: "trace" }, { status: 500 }) : HttpResponse.json(page([{ id: juan, name: "Juan" }])); }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const failed = await screen.findByRole("alert");
  expect(failed).toHaveTextContent("No se pudo preparar la vista previa.");
  await userEvent.click(within(failed).getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  expect(requests.samples).toBe(2);
});

it("keeps Retry disabled during the wait of a 429 on the recipient samples", async () => {
  const requests = serveRecipientPreview();
  server.use(http.get("/api/forms/recipient-samples", () => { requests.samples++; return HttpResponse.json({ code: "RateLimit.Exceeded", retryAfter: 5 }, { status: 429 }); }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const failed = await screen.findByRole("alert");
  expect(failed).toHaveTextContent("No se pudo preparar la vista previa.");
  const retry = within(failed).getByRole("button", { name: "Reintentar" });
  expect(retry).toHaveAttribute("aria-disabled", "true");
  expect(retry).toHaveAccessibleDescription("Esperá 5 segundos para volver a intentar.");
  expect(requests.samples).toBe(1);
  // Coming back to the window or reconnecting inside the wait does not repeat the read on its own (RF13-1).
  try {
    await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); onlineManager.setOnline(false); onlineManager.setOnline(true); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(requests.samples).toBe(1);
    expect(within(screen.getByRole("alert")).getByRole("button", { name: "Reintentar" })).toHaveAttribute("aria-disabled", "true");
  } finally { focusManager.setFocused(undefined); onlineManager.setOnline(true); }
});

// Only network, 5xx and 429 can be retried (point 28): a rejected search (400) or a lost permission (403) offers no Retry
// that would fail again, and a 403 says the permission is gone, like the preview.
it.each([
  [400, { code: "Validation.Failed", errors: { search: ["Usá hasta 100 caracteres."] } }, "No se pudo preparar la vista previa."],
  [403, { code: "Auth.Forbidden" }, "Ya no tenés permiso para probar con personas."],
] as const)("offers no Retry when the recipient samples fail with %i", async (status, body, text) => {
  const requests = serveRecipientPreview();
  server.use(http.get("/api/forms/recipient-samples", () => { requests.samples++; return HttpResponse.json(body, { status }); }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const failed = await screen.findByRole("alert");
  expect(failed).toHaveTextContent(text);
  expect(within(failed).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  expect(requests.samples).toBe(1);
});

const maximumCatalog = "01990000-0000-7000-8000-0000000000a1", zones = "01990000-0000-7000-8000-0000000000a2", zone = "01990000-0000-7000-8000-0000000000a3", category = "01990000-0000-7000-8000-0000000000a4", attribute = "01990000-0000-7000-8000-0000000000a5";
const filterField = (id: string, key: string, es: string, type: "catalog" | "text", position: number) => ({ id, key, name: { es, en: es }, type, sourceCatalogId: type === "catalog" ? zones : null, required: false, unique: false, min: null, max: null, maxLength: type === "text" ? 80 : null, role: "filter", position, isActive: true, valuesCount: 3, usedBy: [] });
type MaximumBody = { source: { match?: { personAttributeId?: string }[]; groupBy?: string } };
function serveMaximum(answer: (body: MaximumBody, call: number) => Response | Promise<Response>) {
  const bodies: MaximumBody[] = [];
  server.use(
    http.get("/api/forms/catalogs", () => HttpResponse.json({ filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } }, ...page([{ id: maximumCatalog, name: "Proveedores", description: null, origin: "Manual", valueType: "Text", optionsCount: 200, usageCount: 0, state: "Active", stateReason: null, canEdit: true }]) })),
    http.get("/api/forms/catalogs/:id", () => HttpResponse.json({ ...detail(maximumCatalog, "Manual"), name: { es: "Proveedores", en: "Suppliers" }, itemsCount: 200, fields: [filterField(zone, "zone", "Zona", "catalog", 1), filterField(category, "category", "Rubro", "text", 2)] })),
    http.get("/api/forms/catalogs/:id/items", () => HttpResponse.json(page([]))),
    http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [{ id: attribute, key: "zone", name: { es: "Zona", en: "Zone" }, originalCulture: "es", type: "Catalog", sourceCatalogId: zones, sourceCatalogName: "Zonas", position: 0, isActive: true, revision: 1, usedBy: [] }] })),
    http.post("/api/forms/recipient-maximums", async ({ request }) => { const body = await request.json() as MaximumBody; bodies.push(body); return answer(body, bodies.length); }));
  return bodies;
}
// No person is chosen and the form is not saved: the maximum depends only on the filters.
const maximumQuestion = (type: "choice" | "multiChoice", match: NonNullable<DraftQuestionSource["match"]>) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match }} type={type} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>;

// Board LR1: what the person tried has reads in two columns, the datum in grey and its value beside it, not «Zona: Norte».
it("reads the data of the person tried in two columns", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  server.use(http.get("/api/forms/recipient-samples", () => HttpResponse.json(page([{ id: juan, name: "Juan" }]))),
    http.post("/api/forms/definitions/:id/recipient-previews", () => HttpResponse.json({ recipient: { id: juan, name: "Juan", values: [{ attributeId: attribute, name: "Zona", text: "Norte" }] }, state: "Ready", optionCount: 1, limit: 200, exceedsLimit: false, options: [{ id: itemId, title: "Equipo A", description: null }] })));
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match: [{ fieldId: zone, personAttributeId: attribute }] }} questionId="q" definitionId={formId} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()} onPreviewChange={vi.fn()}/></MemoryRouter>);
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.click(await within(await openList(/^Como si lo recibiera/)).findByRole("option", { name: "Juan" }));
  expect(await screen.findByText("1 opción")).toBeInTheDocument();
  expect(screen.getByText("Norte").closest("dd")?.previousElementSibling).toHaveTextContent(/^Zona$/);
  expect(screen.queryByText("Zona: Norte")).not.toBeInTheDocument();
});

// Each addition gives its own reason (point 38): no person data matches the remaining fields, or every filter field is in use.
it("explains why each filter addition is disabled", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  const question = (match: NonNullable<DraftQuestionSource["match"]>) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match }} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>;
  const view = renderWithProviders(question([{ fieldId: zone, value: null }]));
  const band = () => bandOf(filtersTitle);
  await expand(filtersTitle);
  // The reason is known once the person data arrive: the button gets its tooltip then, so it is read again.
  await waitFor(async () => expect(within(await band()).getByRole("button", { name: "Agregar filtro según quien lo recibe" })).toHaveAccessibleDescription("Ningún dato de las personas usa el catálogo de estos campos."));
  expect(within(await band()).getByRole("button", { name: "Agregar filtro según quien lo recibe" })).toHaveAttribute("aria-disabled", "true");
  const fixed = within(await band()).getByRole("button", { name: "Agregar filtro fijo" });
  expect(fixed).toBeEnabled();
  expect(fixed).not.toHaveAccessibleDescription();
  view.rerender(question([{ fieldId: zone, value: null }, { fieldId: category, value: "Frío" }]));
  for (const name of ["Agregar filtro según quien lo recibe", "Agregar filtro fijo"]) {
    const button = within(await band()).getByRole("button", { name });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Ya se usan todos los campos de filtro.");
  }
});

// An incomplete filter (no value, no person data) disables the test with a person: the reason says so, like an unsaved form.
it("explains that the filters must be complete to try with a person", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  server.use(http.get("/api/forms/recipient-samples", () => HttpResponse.json(page([{ id: juan, name: "Juan" }]))));
  const question = (match: NonNullable<DraftQuestionSource["match"]>) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match }} questionId="q" definitionId={formId} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>;
  const view = renderWithProviders(question([{ fieldId: category, value: null }]));
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  expect(input).toBeDisabled();
  expect(input).toHaveAccessibleDescription("Completá los filtros para probar con una persona.");
  view.rerender(question([{ fieldId: category, value: "Frío" }]));
  await waitFor(() => expect(screen.getByRole("button", { name: /^Como si lo recibiera/ })).toBeEnabled());
  expect(screen.getByRole("button", { name: /^Como si lo recibiera/ })).not.toHaveAccessibleDescription();
});

it("tells the maximum per person and that everyone sees the same options with only fixed filters", async () => {
  const bodies = serveMaximum(body => HttpResponse.json(body.source.match?.some(match => match.personAttributeId) ? { maximum: 18, maximumLabel: "Zona Sur" } : { maximum: 180, maximumLabel: null }));
  const view = renderWithProviders(maximumQuestion("multiChoice", [{ fieldId: zone, personAttributeId: attribute }]));
  expect(await screen.findByText("Como mucho 18 por persona (Zona Sur, la más grande): entra en una pregunta de varias (20).")).toBeInTheDocument();
  view.rerender(maximumQuestion("choice", [{ fieldId: category, value: "Frío" }]));
  expect(await screen.findByText("Todos ven las mismas 180: entra en el desplegable (200).")).toBeInTheDocument();
  expect(screen.queryByText(/Como mucho/)).not.toBeInTheDocument();
  view.rerender(maximumQuestion("multiChoice", [{ fieldId: category, value: "Frío" }]));
  expect(await screen.findByText("Todos ven las mismas 180: no entra en una pregunta de varias (20).")).toBeInTheDocument();
  // The limit comes from the question type: changing only the type reads nothing again.
  expect(bodies).toEqual([{ source: { catalog: maximumCatalog, match: [{ fieldId: zone, personAttributeId: attribute }] } }, { source: { catalog: maximumCatalog, match: [{ fieldId: category, value: "Frío" }] } }]);
});

it("warns instead of confirming the limit when the filters leave no option for anyone", async () => {
  // A fixed value that matches no option, or one still being typed («Frí» before «Frío»), gives a maximum of 0.
  serveMaximum(() => HttpResponse.json({ maximum: 0, maximumLabel: null }));
  const view = renderWithProviders(maximumQuestion("choice", [{ fieldId: category, value: "Frí" }]));
  const none = await screen.findByText("Con estos filtros nadie ve ninguna opción.");
  expect(none.closest("[role=status]")).toHaveClass("text-[var(--color-warning-700)]");
  expect(screen.queryByText(/entra en/)).not.toBeInTheDocument();
  view.rerender(maximumQuestion("multiChoice", [{ fieldId: zone, personAttributeId: attribute }]));
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Con estos filtros nadie ve ninguna opción."));
  expect(screen.queryByText(/Como mucho/)).not.toBeInTheDocument();
});

// Every read that takes time says so in its place (decision of 2026-10-31): the maximum, the people to try with, a retry and
// the length check of an own presentation no longer leave their line empty while they wait.
it("says the maximum per person is being calculated while it is read", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  serveMaximum(async () => { await gate; return HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }); });
  renderWithProviders(maximumQuestion("multiChoice", [{ fieldId: zone, personAttributeId: attribute }]));
  const calculating = await screen.findByText("Calculando cuántas opciones ve cada persona…");
  expect(calculating.closest("[role=status]")).not.toBeNull();
  await act(async () => { release(); });
  expect(await screen.findByText("Como mucho 18 por persona (Zona Sur, la más grande): entra en una pregunta de varias (20).")).toBeInTheDocument();
  expect(screen.queryByText("Calculando cuántas opciones ve cada persona…")).not.toBeInTheDocument();
});

it("says it is searching while the people to try with load again after Retry", async () => {
  const requests = serveRecipientPreview();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/forms/recipient-samples", async () => { requests.samples++; if (requests.samples === 1) return HttpResponse.json({ title: "Error", status: 500 }, { status: 500 }); await gate; return HttpResponse.json(page([{ id: juan, name: "Juan" }])); }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const failed = await screen.findByRole("alert");
  await userEvent.click(within(failed).getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText("Buscando…")).toBeInTheDocument();
  expect(screen.getByText("Buscando…").closest("[role=status]")).not.toBeNull();
  await act(async () => { release(); });
  await waitFor(() => expect(screen.queryByText("Buscando…")).not.toBeInTheDocument());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("says it is searching in the open list while people load, and that none matches", async () => {
  const requests = serveRecipientPreview();
  const gates: (() => void)[] = [];
  server.use(http.get("/api/forms/recipient-samples", async ({ request }) => {
    requests.samples++;
    const search = new URL(request.url).searchParams.get("search") ?? "";
    if (search) await new Promise<void>(resolve => gates.push(resolve));
    return HttpResponse.json(page(search === "zzz" ? [] : [{ id: juan, name: "Juan" }]));
  }));
  renderWithProviders(settings(manualId));
  await expand(filtersTitle);
  const input = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  await waitFor(() => expect(input).toBeEnabled());
  await openList(/^Como si lo recibiera/);
  await userEvent.type(screen.getByRole("combobox", { name: "Buscar en Como si lo recibiera" }), "zzz");
  await waitFor(() => expect(screen.getByRole("status", { name: "Buscando…" })).toBeInTheDocument());
  await waitFor(() => expect(gates).toHaveLength(1));
  await act(async () => { gates[0]!(); });
  expect(await screen.findByText("Ninguna opción coincide con «zzz».")).toBeInTheDocument();
});

it("says the option lengths of an own presentation are being checked", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  renderOwnPresentation(async () => { await gate; return longTitles(); });
  const checking = await screen.findByText("Revisando el largo de las opciones…");
  expect(checking.closest("[role=status]")).not.toBeNull();
  await act(async () => { release(); });
  expect(await screen.findByText("41 opciones superan los 30 caracteres del título.")).toBeInTheDocument();
  expect(screen.queryByText("Revisando el largo de las opciones…")).not.toBeInTheDocument();
});

it("gives no reason that is not true yet while the person data load", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  server.use(http.get("/api/forms/person-attributes", async () => { await gate; return HttpResponse.json({ items: [] }); }));
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match: [{ fieldId: zone, personAttributeId: attribute }] }} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>);
  const section = await screen.findByRole("region", { name: "Qué opciones ve cada persona" });
  await expand(filtersTitle);
  const person = within(section).getByRole("button", { name: "Agregar filtro según quien lo recibe" });
  expect(person).toBeDisabled();
  expect(person).not.toHaveAccessibleDescription();
  // The saved person filter does not say its data is unavailable before the data arrive.
  expect(within(section).getByRole("button", { name: /^Dato de la persona/ })).toHaveAccessibleName("Dato de la persona …");
  await act(async () => { release(); });
  await waitFor(() => expect(within(section).getByRole("button", { name: "Agregar filtro según quien lo recibe" })).toHaveAccessibleDescription("Ningún dato de las personas usa el catálogo de estos campos."));
  expect(within(section).getByRole("button", { name: /^Dato de la persona/ })).toHaveAccessibleName("Dato de la persona Campo no disponible");
});

it("offers Retry when the maximum per person cannot be read", async () => {
  const bodies = serveMaximum((_body, call) => call === 1 ? HttpResponse.json({ title: "Error", status: 500, traceId: "trace" }, { status: 500 }) : HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  renderWithProviders(maximumQuestion("multiChoice", [{ fieldId: zone, personAttributeId: attribute }]));
  const failed = await screen.findByRole("alert");
  expect(failed).toHaveTextContent("No pudimos calcular cuántas opciones ve cada persona.");
  await userEvent.click(within(failed).getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText("Como mucho 18 por persona (Zona Sur, la más grande): entra en una pregunta de varias (20).")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(bodies).toHaveLength(2);
});

// ZP1-A (2026-11-02): «Qué opciones ve cada persona» and «En WhatsApp» start folded and their band says what they hold;
// expanded, «Agregar filtro…» comes back to the band in its place.
it("starts both zones folded, each band saying what it holds", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: null }));
  renderWithProviders(maximumQuestion("choice", [{ fieldId: category, value: "Frío" }]));
  const filters = await screen.findByRole("region", { name: filtersTitle });
  const toggle = within(filters).getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(within(filters).getByText("Rubro: Frío")).toBeVisible();
  expect(within(filters).queryByRole("group", { name: "Condición 1" })).not.toBeInTheDocument();
  expect(within(filters).queryByRole("button", { name: "Agregar filtro fijo" })).not.toBeInTheDocument();
  const whatsapp = screen.getByRole("region", { name: whatsappTitle });
  expect(within(whatsapp).getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
  expect(within(whatsapp).getByText("Como en el catálogo · Texto · Detalle")).toBeVisible();
  expect(within(whatsapp).queryByRole("button", { name: /^Qué viaja a WhatsApp/ })).not.toBeInTheDocument();
  await userEvent.click(toggle);
  expect(within(filters).getByRole("button", { name: "Plegar «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "true");
  expect(within(filters).getByRole("group", { name: "Condición 1" })).toBeVisible();
  expect(within(await bandOf(filtersTitle)).getByRole("button", { name: "Agregar filtro fijo" })).toBeVisible();
  expect(within(filters).queryByText("Rubro: Frío")).not.toBeInTheDocument();
  expect(within(whatsapp).getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
});

// A fixed filter says its value, a catalog one by the label of its option and never its GUID; one by who receives it says
// so, and an incomplete one says it has no value.
it("names each filter in the folded band", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  const south = "01990000-0000-7000-8000-0000000000a6";
  server.use(http.get("/api/forms/catalogs/:id/items", ({ params }) => HttpResponse.json(page(params.id === zones ? [{ id: south, code: "S", text: { es: "Sur", en: "South" }, detail: {}, value: null, position: 1, isActive: true, fields: {}, fieldTexts: {} }] : []))));
  const view = renderWithProviders(maximumQuestion("multiChoice", []));
  const band = await bandOf(filtersTitle);
  expect(within(band).getByText("Sin filtros")).toBeVisible();
  const cases: [NonNullable<DraftQuestionSource["match"]>, string][] = [
    [[{ fieldId: zone, personAttributeId: attribute }], "Zona según quien lo recibe"],
    [[{ fieldId: zone, value: south }], "Zona: Sur"],
    [[{ fieldId: category, value: null }], "Rubro: sin valor"],
    [[{ fieldId: zone, personAttributeId: attribute }, { fieldId: category, value: "Frío" }], "Zona según quien lo recibe · Rubro: Frío"],
  ];
  for (const [match, text] of cases) {
    view.rerender(maximumQuestion("multiChoice", match));
    expect(await within(band).findByText(text)).toBeVisible();
  }
  expect(within(band).getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "false");
  expect(document.body).not.toHaveTextContent(south);
});

it("says the own presentation and its parts in the folded band of «En WhatsApp»", async () => {
  renderOwnPresentation(() => HttpResponse.json({ cultures: [{ culture: "es", titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }] }));
  const band = await bandOf(whatsappTitle);
  expect(await within(band).findByText("Propio de esta pregunta · Código · Texto")).toBeVisible();
  expect(within(band).getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
});

// A zone with an error opens by itself, so the editor can focus the marked control; the person can fold it again, and only
// another problem opens it again.
it("opens the zone with an error by itself, and only a new one opens it again after folding it", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: null }));
  const question = (errors: Readonly<Record<string, readonly string[]>>) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match: [{ fieldId: category, value: null }] }} questionId="q" readOnly={false} errors={errors} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>;
  const view = renderWithProviders(question({ "match[0].value": ["Completá este campo."] }));
  const filters = await screen.findByRole("region", { name: filtersTitle });
  expect(within(filters).getByRole("button", { name: "Plegar «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "true");
  expect(within(filters).getByText("Completá este campo.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(within(filters).getByRole("button", { name: "Plegar «Qué opciones ve cada persona»" }));
  view.rerender(question({ "match[0].value": ["Completá este campo."] }));
  expect(within(filters).getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "false");
  view.rerender(question({ "match[0].value": ["Elegí un valor de la lista."] }));
  expect(within(filters).getByRole("button", { name: "Plegar «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "true");
  expect(within(filters).getByText("Elegí un valor de la lista.")).toBeVisible();
});

it.each([
  ["choice", 0, "Con estos filtros nadie ve ninguna opción."],
  ["multiChoice", 180, "Todos ven las mismas 180: no entra en una pregunta de varias (20)."],
] as const)("opens «Qué opciones ve cada persona» by itself when the maximum warns (%s, %i)", async (type, count, text) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  serveMaximum(async () => { await gate; return HttpResponse.json({ maximum: count, maximumLabel: null }); });
  renderWithProviders(maximumQuestion(type, [{ fieldId: category, value: "Frío" }]));
  const filters = await screen.findByRole("region", { name: filtersTitle });
  expect(within(filters).getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "false");
  await act(async () => { release(); });
  expect(await within(filters).findByText(text)).toBeVisible();
  expect(within(filters).getByRole("button", { name: "Plegar «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
});

it("opens «En WhatsApp» by itself when the length check warns", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  renderOwnPresentation(async () => { await gate; return longTitles(); });
  const whatsapp = await screen.findByRole("region", { name: whatsappTitle });
  expect(within(whatsapp).getByRole("button", { name: "Expandir «En WhatsApp»" })).toHaveAttribute("aria-expanded", "false");
  await act(async () => { release(); });
  expect(await within(whatsapp).findByText("41 opciones superan los 30 caracteres del título.")).toBeVisible();
  expect(within(whatsapp).getByRole("button", { name: "Plegar «En WhatsApp»" })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "false");
});

it("opens «En WhatsApp» by itself with an error in its parts", async () => {
  serveRecipientPreview();
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: manualId }} questionId="q" readOnly={false} errors={{ "presentation.title": ["Elegí al menos una parte."] }} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>);
  const whatsapp = await screen.findByRole("region", { name: whatsappTitle });
  expect(within(whatsapp).getByRole("button", { name: "Plegar «En WhatsApp»" })).toHaveAttribute("aria-expanded", "true");
  expect(within(whatsapp).getByText("Elegí al menos una parte.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Expandir «Qué opciones ve cada persona»" })).toHaveAttribute("aria-expanded", "false");
});

// CW7: a filter by another answer names an earlier single choice of its field's catalog; the other questions say why not.
it("adds a filter by another answer and lets choose only an earlier single choice of the field's catalog", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  server.use(http.get("/api/forms/catalogs/:id", ({ params }) => HttpResponse.json(params.id === zones ? { ...detail(zones, "Manual"), name: { es: "Zonas", en: "Zones" } }
    : { ...detail(maximumCatalog, "Manual"), name: { es: "Proveedores", en: "Suppliers" }, itemsCount: 200, fields: [filterField(zone, "zone", "Zona", "catalog", 1), filterField(category, "category", "Rubro", "text", 2)] })));
  const answers = { current: "Proveedor", choices: (sourceCatalogId: string | null) => [
    { id: "q-zone", number: "1", label: "Zona", catalog: zones, reason: sourceCatalogId === zones ? null : "otherCatalog" as const },
    { id: "q-screws", number: "2", label: "Tornillos", catalog: maximumCatalog, reason: "otherCatalog" as const },
    { id: "q-product", number: "4", label: "Producto", catalog: zones, reason: "later" as const }] };
  server.use(http.get("/api/forms/recipient-samples", () => HttpResponse.json(page([]))));
  const onSourceChange = vi.fn();
  const view = renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog }} questionId="q" answers={answers} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={onSourceChange}/></MemoryRouter>);
  await expand(filtersTitle);
  const add = async () => within(await bandOf(filtersTitle)).getByRole("button", { name: "Agregar filtro según otra respuesta" });
  await waitFor(async () => expect(await add()).toBeEnabled());
  await userEvent.click(await add());
  expect(onSourceChange).toHaveBeenLastCalledWith({ catalog: maximumCatalog, match: [{ fieldId: zone, questionId: null }] });
  view.unmount();

  const chosen = vi.fn();
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match: [{ fieldId: zone, questionId: null }] }} questionId="q" definitionId="definition" answers={answers} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={chosen}/></MemoryRouter>);
  await expand(filtersTitle);
  const condition = await screen.findByRole("group", { name: "Condición 1" });
  expect(within(condition).getByText("Según otra respuesta")).toBeInTheDocument();
  // What each question chooses from goes in grey under its name; one that cannot give the answer is off, with why.
  const list = await openList(within(condition).getByRole("button", { name: /^Respuesta de/ }));
  const zoneOption = await within(list).findByRole("option", { name: "Zona (pregunta 1)" });
  await waitFor(() => expect(zoneOption).toHaveAccessibleDescription("Elige de Zonas"));
  expect(zoneOption).not.toHaveAttribute("aria-disabled");
  const screws = within(list).getByRole("option", { name: "Tornillos (pregunta 2)" });
  expect(screws).toHaveAttribute("aria-disabled", "true");
  await waitFor(() => expect(screws).toHaveAccessibleDescription("Elige de Proveedores: otro catálogo"));
  expect(within(list).getByRole("option", { name: "Producto (pregunta 4)" })).toHaveAccessibleDescription("Va después de Proveedor");
  await userEvent.click(zoneOption);
  expect(chosen).toHaveBeenLastCalledWith({ catalog: maximumCatalog, match: [{ fieldId: zone, questionId: "q-zone" }] });
  // It is tried by loading the form: the test with a person is off with that reason, and no maximum is read.
  expect(screen.getByRole("button", { name: /^Como si lo recibiera/ })).toHaveAccessibleDescription("Depende de otra respuesta: se prueba cargando el formulario.");
});

// LD3-A (2026-11-07): in a question of the block «Respuesta de» says whether the answer is the one of its own item or the one
// for all the items; in a question outside, those of the block are off with «Está en el bloque».
it("says where the answer comes from in the block and turns off a question of the block outside it", async () => {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: "Zona Sur" }));
  server.use(http.get("/api/forms/catalogs/:id", ({ params }) => HttpResponse.json(params.id === zones ? { ...detail(zones, "Manual"), name: { es: "Zonas", en: "Zones" } }
    : { ...detail(maximumCatalog, "Manual"), name: { es: "Proveedores", en: "Suppliers" }, itemsCount: 200, fields: [filterField(zone, "zone", "Zona", "catalog", 1)] })));
  server.use(http.get("/api/forms/recipient-samples", () => HttpResponse.json(page([]))));
  const answers = { current: "Artículo", choices: () => [
    { id: "q-zone", number: "1", label: "Zona", catalog: zones, reason: null, items: "all" as const },
    { id: "q-area", number: "2.1", label: "Área", catalog: zones, reason: null, items: "same" as const },
    { id: "q-depot", number: "2.2", label: "Depósito", catalog: zones, reason: "inBlock" as const }] };
  renderWithProviders(<MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match: [{ fieldId: zone, questionId: null }] }} questionId="q" definitionId="definition" answers={answers} readOnly={false} onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>);
  await expand(filtersTitle);
  const condition = await screen.findByRole("group", { name: "Condición 1" });
  const list = await openList(within(condition).getByRole("button", { name: /^Respuesta de/ }));

  await waitFor(() => expect(within(list).getByRole("option", { name: "Zona (pregunta 1)" })).toHaveAccessibleDescription("Elige de Zonas · para todos los ítems"));
  expect(within(list).getByRole("option", { name: "Área (pregunta 2.1)" })).toHaveAccessibleDescription("Elige de Zonas · del mismo ítem");
  const depot = within(list).getByRole("option", { name: "Depósito (pregunta 2.2)" });
  expect(depot).toHaveAccessibleDescription("Está en el bloque");
  expect(depot).toHaveAttribute("aria-disabled", "true");
});

// LD1-A (2026-11-07): below «Permitir elegir varias», «Elegir primero por un campo» and, checked, «Campo» with the active text
// and catalog fields of the catalog, of either role.
const price = "01990000-0000-7000-8000-0000000000a6", retired = "01990000-0000-7000-8000-0000000000a7";
const groupFields = [filterField(zone, "zone", "Zona", "catalog", 1), { ...filterField(category, "category", "Rubro", "text", 2), role: "data" },
  { ...filterField(price, "price", "Precio", "text", 3), type: "decimal", maxLength: null }, { ...filterField(retired, "old_category", "Rubro anterior", "text", 4), isActive: false }];
function serveGroupCatalog(fields: readonly unknown[] = groupFields) {
  serveMaximum(() => HttpResponse.json({ maximum: 18, maximumLabel: null }));
  server.use(http.get("/api/forms/catalogs/:id", () => HttpResponse.json({ ...detail(maximumCatalog, "Manual"), name: { es: "Proveedores", en: "Suppliers" }, itemsCount: 200, fields })));
}
const groupQuestion = (source: DraftQuestionSource, onSourceChange = vi.fn(), props: { type?: "choice" | "multiChoice"; errors?: Record<string, string[]>; inApp?: boolean } = {}) =>
  <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={source} questionId="q" readOnly={false} onCatalogChange={vi.fn()} onSourceChange={onSourceChange} {...props}><p>Permitir elegir varias</p></CatalogQuestionSettings></MemoryRouter>;

it("chooses first by an active text or catalog field of the catalog, below the multiplicity", async () => {
  serveGroupCatalog();
  const onSourceChange = vi.fn();
  const view = renderWithProviders(groupQuestion({ catalog: maximumCatalog }, onSourceChange));
  const toggle = await screen.findByRole("checkbox", { name: "Elegir primero por un campo" });
  expect(screen.getByText("Permitir elegir varias").compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(toggle).not.toBeChecked();
  expect(screen.queryByRole("button", { name: /^Campo / })).not.toBeInTheDocument();
  // Checking it chooses the first field that serves; the field is changed afterwards.
  await userEvent.click(screen.getByText("Elegir primero por un campo", { exact: true }));
  expect(onSourceChange).toHaveBeenLastCalledWith({ catalog: maximumCatalog, groupBy: zone });

  view.rerender(groupQuestion({ catalog: maximumCatalog, groupBy: category }, onSourceChange));
  expect(screen.getByRole("checkbox", { name: "Elegir primero por un campo" })).toBeChecked();
  const list = await openList("Campo Rubro");
  expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Zona", "Rubro"]);
  expect(within(list).getByRole("option", { name: "Rubro" })).toHaveAttribute("aria-selected", "true");
  await userEvent.click(within(list).getByRole("option", { name: "Zona" }));
  expect(onSourceChange).toHaveBeenLastCalledWith({ catalog: maximumCatalog, groupBy: zone });
  await userEvent.click(screen.getByText("Elegir primero por un campo", { exact: true }));
  expect(onSourceChange).toHaveBeenLastCalledWith({ catalog: maximumCatalog });
});

// «Qué opciones ve cada persona» counts by value, because WhatsApp's 200 apply to each value and to the list of values; it needs
// no filter.
it("counts the options by value when the question chooses first by a field, even without filters", async () => {
  const bodies = serveMaximum(body => HttpResponse.json(body.source.match ? { maximum: 460, maximumLabel: "Zona Sur", groups: 230, largestGroup: 2 }
    : body.source.groupBy === category ? { maximum: 125, maximumLabel: null, groups: 3, largestGroup: 75 } : { maximum: 450, maximumLabel: null, groups: 2, largestGroup: 230 }));
  const view = renderWithProviders(groupQuestion({ catalog: maximumCatalog, groupBy: category }));
  const fits = await screen.findByText("Todos ven las mismas 125, en 3 valores de «Rubro». El más grande tiene 75: entra en el desplegable (200).");
  expect(fits.closest("[role=status]")).toHaveClass("text-[var(--color-success-700)]");
  view.rerender(groupQuestion({ catalog: maximumCatalog, groupBy: zone }));
  const exceeds = await screen.findByText("Todos ven las mismas 450, en 2 valores de «Zona». El más grande tiene 230: no entra en el desplegable (200).");
  expect(exceeds.closest("[role=status]")).toHaveClass("text-[var(--color-warning-700)]");
  view.rerender(groupQuestion({ catalog: maximumCatalog, match: [{ fieldId: zone, personAttributeId: attribute }], groupBy: category }));
  expect(await screen.findByText("Como mucho 460 por persona (Zona Sur, la más grande), en 230 valores de «Rubro». Los valores no entran en el desplegable (200).")).toBeInTheDocument();
  expect(bodies).toEqual([{ source: { catalog: maximumCatalog, groupBy: category } }, { source: { catalog: maximumCatalog, groupBy: zone } },
    { source: { catalog: maximumCatalog, match: [{ fieldId: zone, personAttributeId: attribute }], groupBy: category } }]);
});

// SA2-A: completed only in the app, a list of one choice has no WhatsApp limit (the dropdown of 200); a question of several keeps its 20.
it("drops the dropdown limit of a list of one choice completed only in the app", async () => {
  serveMaximum(body => HttpResponse.json(body.source.groupBy === category ? { maximum: 125, maximumLabel: null, groups: 3, largestGroup: 75 }
    : body.source.match?.some(match => match.personAttributeId) ? { maximum: 450, maximumLabel: "Zona Sur" } : { maximum: 450, maximumLabel: null }));
  const inApp = (type: "choice" | "multiChoice", match: NonNullable<DraftQuestionSource["match"]>) => <MemoryRouter><CatalogQuestionSettings scope={previewScope} source={{ catalog: maximumCatalog, match }} type={type} questionId="q" readOnly={false} inApp onCatalogChange={vi.fn()} onSourceChange={vi.fn()}/></MemoryRouter>;
  const view = renderWithProviders(groupQuestion({ catalog: maximumCatalog, groupBy: category }, vi.fn(), { inApp: true }));
  expect((await screen.findByText("Todos ven las mismas 125, en 3 valores de «Rubro».")).closest("[role=status]")).toHaveClass("text-[var(--color-success-700)]");
  view.rerender(inApp("choice", [{ fieldId: category, value: "Frío" }]));
  expect(await screen.findByText("Todos ven las mismas 450.")).toBeInTheDocument();
  view.rerender(inApp("choice", [{ fieldId: zone, personAttributeId: attribute }]));
  expect(await screen.findByText("Como mucho 450 por persona (Zona Sur, la más grande).")).toBeInTheDocument();
  view.rerender(inApp("multiChoice", [{ fieldId: category, value: "Frío" }]));
  expect(await screen.findByText("Todos ven las mismas 450: no entra en una pregunta de varias (20).")).toBeInTheDocument();
  expect(screen.queryByText(/desplegable/)).not.toBeInTheDocument();
});

it("keeps choosing first off in a question of several, with its reason", async () => {
  serveGroupCatalog();
  renderWithProviders(groupQuestion({ catalog: maximumCatalog }, vi.fn(), { type: "multiChoice" }));
  const toggle = await screen.findByRole("checkbox", { name: "Elegir primero por un campo" });
  expect(toggle).toHaveAttribute("aria-disabled", "true");
  expect(toggle).toHaveAccessibleDescription(/No se combina con «Permitir elegir varias»\./);
});

it("does not offer choosing first in a catalog without text or catalog fields", async () => {
  serveGroupCatalog([{ ...filterField(price, "price", "Precio", "text", 1), type: "decimal", maxLength: null }]);
  renderWithProviders(groupQuestion({ catalog: maximumCatalog }));
  expect(await screen.findByRole("region", { name: filtersTitle })).toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: "Elegir primero por un campo" })).not.toBeInTheDocument();
});

it("keeps a field that no longer serves and shows the server error under it", async () => {
  serveGroupCatalog();
  const message = "El campo para elegir primero ya no está en el catálogo, está dado de baja o no es de texto ni una opción de un catálogo.";
  const view = renderWithProviders(groupQuestion({ catalog: maximumCatalog, groupBy: retired }, vi.fn(), { errors: { groupBy: [message] } }));
  const select = await screen.findByRole("button", { name: "Campo Rubro anterior" });
  expect(select).toHaveAccessibleDescription(message);
  expect(within(await openList("Campo Rubro anterior")).getAllByRole("option").map(option => option.textContent)).toEqual(["Rubro anterior", "Zona", "Rubro"]);
  await userEvent.keyboard("{Escape}");
  // A field the catalog no longer has is never shown by its id.
  const missing = "01990000-0000-7000-8000-0000000000a8";
  view.rerender(groupQuestion({ catalog: maximumCatalog, groupBy: missing }));
  expect(screen.getByRole("button", { name: "Campo Campo no disponible" })).toBeInTheDocument();
});

// The Picker opens with the keyboard, like the other Radix lists in the tests; its button says the label and the chosen one.
async function openList(name: string | RegExp | HTMLElement) {
  const trigger = name instanceof HTMLElement ? name : screen.getByRole("button", { name });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox");
}
