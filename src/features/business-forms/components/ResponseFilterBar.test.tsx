import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { responseFormId } from "@/test/responseFixtures";
import type { ResponseColumn, ResponseQuery } from "../responses";
import { ResponseFilterBar } from "./ResponseFilterBar";
import { ResponseExportDialog } from "./ResponseExportDialog";
vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/hooks/usePrivateFormFile", async () => ({ ...await vi.importActual<typeof import("@/shared/hooks/usePrivateFormFile")>("@/shared/hooks/usePrivateFormFile"), savePrivateBlob: vi.fn() }));
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => vi.restoreAllMocks());
const failures: ResponseColumn = { fieldId: "01990000-0000-7000-8000-000000000910", type: "multiChoice", label: "Fallas",
  introducedInVersion: 1, options: [{ id: "01990000-0000-7000-8000-000000000911", label: "Frío" }, { id: "01990000-0000-7000-8000-000000000912", label: "Ruido" }] };
// A catalog question: its column has no options, they come from the server.
const article: ResponseColumn = { fieldId: "01990000-0000-7000-8000-000000000930", type: "choice", label: "Artículo", introducedInVersion: 1, options: [] };
const detergent = "01990000-0000-7000-8000-000000000931", bleach = "01990000-0000-7000-8000-000000000932";
const delivered: ResponseColumn = { fieldId: "01990000-0000-7000-8000-000000000940", type: "boolean", label: "¿Llegó completo?", introducedInVersion: 1, options: [] };
const quantity: ResponseColumn = { fieldId: "01990000-0000-7000-8000-000000000920", type: "decimal", label: "Cantidad", introducedInVersion: 1, options: [] };
const photo: ResponseColumn = { fieldId: "01990000-0000-7000-8000-000000000950", type: "photo", label: "Foto del remito", introducedInVersion: 1, options: [] };
const ana = "01990000-0000-7000-8000-0000000009a1", version3 = "01990000-0000-7000-8000-0000000009b3";
function setup({ gate, permissions = ["formrecords.read"] }: { gate?: Promise<void>; permissions?: string[] } = {}) {
  const requests: unknown[] = [];
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.post("/api/forms/definitions/:id/records/filter-options/search", async ({ request }) => {
      const body = await request.json() as { dimension: string; fieldId?: string; search?: string };
      requests.push(body);
      if (body.search && gate) await gate;
      const all = body.dimension === "actor" ? [{ id: ana, label: "Ana Pérez" }]
        : body.dimension === "version" ? [{ id: version3, label: "3" }]
          : body.fieldId === failures.fieldId ? failures.options
            : body.fieldId === article.fieldId ? [{ id: detergent, label: "Detergente 750 ml" }, { id: bleach, label: "Lavandina 2 L" }]
              : body.fieldId === delivered.fieldId ? [{ id: "true", label: "true" }, { id: "false", label: "false" }] : [];
      const items = all.filter(item => !body.search || item.label.toLowerCase().includes(body.search.toLowerCase()));
      return HttpResponse.json({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0, hasPrevious: false, hasNext: false });
    }),
  );
  return requests;
}
const selected: ResponseQuery = { page: 3, pageSize: 20, states: ["Approved"], search: "visit" };
const menu = (query: ResponseQuery, apply = vi.fn(), names: Record<string, string> = {}) => renderWithProviders(<ResponseFilterBar formId={responseFormId} route={{ query, names, setFilter: apply }}
  columns={[failures, article, delivered, quantity, photo]} loaded hasApproval zone="UTC"/>);
const open = async () => { await userEvent.click(screen.getByRole("button", { name: /^Filtros/ })); return within(await screen.findByRole("dialog", { name: "Filtros" })); };
// The filter of a question is the only piece to choose (DS1-A): its button says the filter and what is chosen, and its list
// opens with the keyboard, like the other Radix lists in the tests.
const filterButton = (panel: ReturnType<typeof within>, name: string) =>
  panel.getByRole("button", { name: (accessible: string, element: Element | null) => accessible.startsWith(name + " ") && element?.getAttribute("aria-haspopup") === "listbox" });
const openCombo = async (panel: ReturnType<typeof within>, name: string) => {
  const trigger = filterButton(panel, name);
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return within(await screen.findByRole("listbox", { name }));
};

// Board PL1-A: the list on the left (Recibida, each question in order, Cargó and Versión) and what is chosen on the right.
// A photo or a document has nothing to filter since «Respuesta» is gone (PL2-A), so it is not in the list.
it("lists what can be filtered and starts with Recibida, without Apply, Cancelar nor a count", async () => {
  setup();
  menu(selected);
  const panel = await open();
  expect(panel.getAllByRole("button").filter(button => button.closest("ul")).map(button => button.textContent)).toEqual(["Recibida", "Fallas", "Artículo", "¿Llegó completo?", "Cantidad", "Cargó", "Versión del formulario"]);
  expect(panel.getByRole("region", { name: "Recibida" })).toBeInTheDocument();
  expect(panel.queryByRole("button", { name: /^(Aplicar|Cancelar|Ver \d+ respuestas?)$/ })).not.toBeInTheDocument();
  expect(panel.queryByText("Contando…")).not.toBeInTheDocument();
});

it("loads only the facet whose picker is opened", async () => {
  const requests = setup();
  const requestedCounts = vi.fn();
  server.use(http.post("/api/forms/definitions/:id/records/filter-counts/search", () => {
    requestedCounts();
    return HttpResponse.json({ items: [{ id: bleach, label: "Lavandina 2 L", count: 3 }],
      page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false });
  }));
  menu(selected);
  const panel = await open();
  for (const name of ["Fallas", "¿Llegó completo?", "Cargó", "Versión del formulario", "Artículo"]) {
    await userEvent.click(panel.getByRole("button", { name }));
    expect(filterButton(panel, name)).toHaveAttribute("aria-expanded", "false");
  }
  expect(requests).toEqual([]);

  const list = await openCombo(panel, "Artículo");
  expect(await list.findByRole("option", { name: "Lavandina 2 L" })).toBeInTheDocument();
  expect(requestedCounts).not.toHaveBeenCalled();
  expect(requests).toEqual([expect.objectContaining({ dimension: "choice", fieldId: article.fieldId, page: 1 })]);
});

// Whoever only completes forms filters what they loaded: «Cargó» would always be them (CW6-C).
it("leaves Cargó out for whoever only completes forms and skips its options", async () => {
  const requests = setup({ permissions: ["formrecords.create"] });
  menu(selected);
  const panel = await open();
  expect(panel.getAllByRole("button").filter(button => button.closest("ul")).map(button => button.textContent)).toEqual(["Recibida", "Fallas", "Artículo", "¿Llegó completo?", "Cantidad", "Versión del formulario"]);
  await userEvent.click(panel.getByRole("button", { name: "Versión del formulario" }));
  expect(await (await openCombo(panel, "Versión del formulario")).findByRole("option", { name: "Versión 3" })).toBeVisible();
  expect(requests).not.toContainEqual(expect.objectContaining({ dimension: "actor" }));
});

// Board PL2-A with AB-447: a question with options is a list of several that says «Todas» or the chosen ones; each mark applies at once
// and leaves it open, and it keeps the responses with any of them.
it("applies each option marked in a question at once, without counts nor text under the options", async () => {
  setup();
  const apply = vi.fn();
  menu(selected, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Fallas" }));
  expect(filterButton(panel, "Fallas")).toHaveAccessibleName("Fallas Todas");
  const list = await openCombo(panel, "Fallas");
  await list.findByRole("option", { name: "Frío" });
  expect(list.getAllByRole("option").map(option => option.textContent)).toEqual(["Frío", "Ruido"]);
  // Two options: no search in the list, and no count.
  expect(screen.queryByRole("combobox", { name: "Buscar en Fallas" })).not.toBeInTheDocument();
  expect(screen.queryByText("2 opciones")).not.toBeInTheDocument();
  await userEvent.click(list.getByRole("option", { name: "Ruido" }));
  await userEvent.click(list.getByRole("option", { name: "Frío" }));
  const [cold, noise] = failures.options.map(option => option.id);
  // The versions of the address are not touched: nobody gave them.
  expect(apply.mock.calls).toEqual([
    [expect.objectContaining({ states: ["Approved"], search: "visit", conditions: [{ fieldId: failures.fieldId, operator: "anyOf", values: [noise] }] }), undefined, { [noise]: "Ruido" }],
    [expect.objectContaining({ states: ["Approved"], search: "visit", conditions: [{ fieldId: failures.fieldId, operator: "anyOf", values: [noise, cold] }] }), undefined, { [cold]: "Frío", [noise]: "Ruido" }],
  ]);
  expect(apply.mock.calls[0][0]).not.toHaveProperty("page");
  expect(list.getByRole("option", { name: "Frío" })).toHaveAttribute("aria-selected", "true");
});

// A catalog question's column has no options: its closed list says the names remembered when they were chosen.
it("names the chosen catalog options in its closed list and its chip, and remembers the name of another one", async () => {
  const requests = setup();
  const apply = vi.fn();
  menu({ ...selected, conditions: [{ fieldId: article.fieldId, operator: "in", values: [bleach] }] }, apply, { [bleach]: "Lavandina 2 L" });
  expect(screen.getByRole("button", { name: "Quitar el filtro Artículo" }).parentElement).toHaveTextContent("Artículo: Lavandina 2 L");
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Artículo con filtro" }));
  expect(filterButton(panel, "Artículo")).toHaveAccessibleName("Artículo Lavandina 2 L");
  expect(requests).toEqual([]);
  const list = await openCombo(panel, "Artículo");
  expect(await list.findByRole("option", { name: "Lavandina 2 L" })).toHaveAttribute("aria-selected", "true");
  await userEvent.click(list.getByRole("option", { name: "Detergente 750 ml" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ conditions: [{ fieldId: article.fieldId, operator: "in", values: [bleach, detergent] }] }), undefined,
    { [bleach]: "Lavandina 2 L", [detergent]: "Detergente 750 ml" });
});

it("loads the label of a version filter from the address with its picker closed", async () => {
  const requests = setup();
  menu({ ...selected, versionIds: [version3] });
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Versión del formulario con filtro" }));

  expect(await panel.findByRole("button", { name: "Versión del formulario Versión 3" })).toHaveAttribute("aria-expanded", "false");
  expect(requests).toEqual([expect.objectContaining({ dimension: "version", page: 1 })]);
});

it("takes the filter away when the last mark goes", async () => {
  setup();
  const apply = vi.fn();
  menu({ ...selected, conditions: [{ fieldId: failures.fieldId, operator: "anyOf", values: [failures.options[0].id] }] }, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Fallas con filtro" }));
  expect(filterButton(panel, "Fallas")).toHaveAccessibleName("Fallas Frío");
  const list = await openCombo(panel, "Fallas");
  await userEvent.click(await list.findByRole("option", { name: "Frío" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ states: ["Approved"], conditions: [] }), undefined, {});
});

// With more than ten options the search goes inside the list (DS1-A) and searches among all of them in the server; meanwhile the
// open list says so.
it("searches the options in the list's search when they are many and says Buscando… meanwhile", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const requests = setup({ gate });
  const articles = [...Array.from({ length: 11 }, (_, index) => ({ id: `01990000-0000-7000-8000-0000000011${String(index).padStart(2, "0")}`, label: `Detergente ${index + 1}` })),
    { id: bleach, label: "Lavandina 2 L" }];
  server.use(http.post("/api/forms/definitions/:id/records/filter-options/search", async ({ request }) => {
    const body = await request.json() as { fieldId?: string; search?: string };
    requests.push(body);
    if (body.search) await gate;
    const items = articles.filter(item => !body.search || item.label.toLowerCase().includes(body.search.toLowerCase()));
    return HttpResponse.json({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasPrevious: false, hasNext: false });
  }));
  menu({ page: 1, pageSize: 20 });
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Artículo" }));
  const list = await openCombo(panel, "Artículo");
  await list.findByRole("option", { name: "Detergente 1" });
  expect(await screen.findByText("12 opciones")).toBeInTheDocument();
  await userEvent.type(await screen.findByRole("combobox", { name: "Buscar en Artículo" }), "lav");
  expect(await screen.findByRole("status", { name: "Buscando…" })).toBeInTheDocument();
  expect(screen.queryByRole("option", { name: "Detergente 1" })).not.toBeInTheDocument();
  await act(async () => release());
  expect(await screen.findByRole("option", { name: "Lavandina 2 L" })).toBeInTheDocument();
  expect(requests).toContainEqual(expect.objectContaining({ fieldId: article.fieldId, search: "lav" }));
});

it("shows the first 20 options and brings the rest with «Mostrar … más», keeping the focus in the combo", async () => {
  setup();
  const options = Array.from({ length: 25 }, (_, index) => ({ id: `01990000-0000-7000-8000-0000000010${String(index).padStart(2, "0")}`, label: `Opción ${String(index + 1).padStart(2, "0")}` }));
  server.use(http.post("/api/forms/definitions/:id/records/filter-options/search", async ({ request }) => {
    const { page } = await request.json() as { page: number };
    return HttpResponse.json({ items: options.slice((page - 1) * 20, page * 20), page, pageSize: 20, totalCount: 25, totalPages: 2, hasPrevious: page > 1, hasNext: page < 2 });
  }));
  menu({ page: 1, pageSize: 20 });
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Artículo" }));
  const list = await openCombo(panel, "Artículo");
  await list.findByRole("option", { name: "Opción 20" });
  expect(list.queryByRole("option", { name: "Opción 21" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Mostrar 5 más" }));
  expect(await list.findByRole("option", { name: "Opción 25" })).toBeInTheDocument();
  expect(list.getByRole("option", { name: "Opción 01" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Mostrar/ })).not.toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Buscar en Artículo" })).toHaveFocus();
});

// Yes and no at once would be every response with an answer: it is one of two, without asking the server.
it("offers one of Sí and No for a yes/no question", async () => {
  const requests = setup();
  const apply = vi.fn();
  menu(selected, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "¿Llegó completo?" }));
  const list = await openCombo(panel, "¿Llegó completo?");
  expect(list.getAllByRole("option").map(option => option.textContent)).toEqual(["Todas", "Sí", "No"]);
  await userEvent.click(list.getByRole("option", { name: "No" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ conditions: [{ fieldId: delivered.fieldId, operator: "in", values: ["false"] }] }), undefined, undefined);
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expect(requests).toEqual([]);
});

// SP2 (2026-11-24): a filter that gets a 403 answers in its place with the embedded empty state, never the whole screen.
it("answers a 403 of a filter in its place, without drawing the whole screen inside the panel", async () => {
  setup();
  server.use(http.post("/api/forms/definitions/:id/records/filter-options/search", () => HttpResponse.json({ status: 403, title: "Forbidden" }, { status: 403 })));
  menu(selected);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Cargó" }));
  await act(async () => { filterButton(panel, "Cargó").focus(); });
  await userEvent.keyboard("{Enter}");
  expect(await panel.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
  expect(panel.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  expect(panel.queryByText(/esta pantalla/)).not.toBeInTheDocument();
});

it("filters by the people and the versions with the same list", async () => {
  setup();
  const apply = vi.fn();
  menu(selected, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Cargó" }));
  await userEvent.click(await (await openCombo(panel, "Cargó")).findByRole("option", { name: "Ana Pérez" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ states: ["Approved"], actorIds: [ana] }), undefined, { [ana]: "Ana Pérez" });
  await userEvent.keyboard("{Escape}");
  await userEvent.click(panel.getByRole("button", { name: "Versión del formulario" }));
  await userEvent.click(await (await openCombo(panel, "Versión del formulario")).findByRole("option", { name: "Versión 3" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ states: ["Approved"] }), [version3], { [version3]: "Versión 3" });
});

// «Respuesta» is gone (PL2-A): each question keeps only what filters its value.
it("does not offer Respuesta in any question", async () => {
  setup();
  menu(selected);
  const panel = await open();
  for (const name of ["Fallas", "Cantidad"]) {
    await userEvent.click(panel.getByRole("button", { name }));
    expect(within(panel.getByRole("region", { name })).queryByText("Respuesta")).not.toBeInTheDocument();
  }
});

it("says how many are applied on its button and marks them in the list", async () => {
  setup();
  menu({ ...selected, conditions: [{ fieldId: failures.fieldId, operator: "anyOf", values: [failures.options[0].id] }], versionIds: ["v2"] });
  expect(screen.getByRole("button", { name: "Filtros 2" })).toBeInTheDocument();
  const panel = await open();
  expect(panel.getByRole("button", { name: "Fallas con filtro" })).toBeInTheDocument();
  expect(panel.getByRole("button", { name: "Recibida" })).toBeInTheDocument();
});

// A typed number applies only when it is valid, a moment after the last key, so the sheet does not read with every letter.
it("applies a typed number only when it is valid", async () => {
  setup();
  const apply = vi.fn();
  menu(selected, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Cantidad" }));
  await userEvent.type(panel.getByLabelText("Desde"), "12,5x");
  expect(await panel.findByText("Ingresá un número con coma o punto decimal.")).toBeVisible();
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(apply).not.toHaveBeenCalled();
  await userEvent.type(panel.getByLabelText("Desde"), "{Backspace}");
  await waitFor(() => expect(apply).toHaveBeenCalledWith(expect.objectContaining({ conditions: [{ fieldId: quantity.fieldId, operator: "gte", values: ["12.5"] }] }), undefined, undefined));
  expect(apply).toHaveBeenCalledOnce();
});

// «Listo» right after the last key does not lose what was written: leaving applies it, unless it is not a number.
it("applies what is written when it is left before the wait ends", async () => {
  setup();
  const apply = vi.fn();
  menu(selected, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Cantidad" }));
  await userEvent.type(panel.getByLabelText("Desde"), "200");
  await userEvent.click(panel.getByRole("button", { name: "Recibida" }));
  expect(apply.mock.calls).toEqual([[expect.objectContaining({ conditions: [{ fieldId: quantity.fieldId, operator: "gte", values: ["200"] }] }), undefined, undefined]]);
  await userEvent.click(panel.getByRole("button", { name: "Cantidad" }));
  await userEvent.type(panel.getByLabelText("Hasta"), "12x");
  await userEvent.click(panel.getByRole("button", { name: "Recibida" }));
  expect(apply).toHaveBeenCalledOnce();
});

it("takes one filter away with Quitar and the dates of Recibida apply together", async () => {
  setup();
  const apply = vi.fn();
  menu({ ...selected, conditions: [{ fieldId: failures.fieldId, operator: "anyOf", values: [failures.options[0].id] }] }, apply);
  const panel = await open();
  await userEvent.click(panel.getByRole("button", { name: "Fallas con filtro" }));
  await userEvent.click(within(panel.getByRole("region", { name: "Fallas" })).getByRole("button", { name: "Quitar" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ states: ["Approved"], conditions: [] }), undefined, undefined);
  await userEvent.click(panel.getByRole("button", { name: "Recibida" }));
  fireEvent.change(panel.getByLabelText("Recibida desde"), { target: { value: "2026-10-20" } });
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ receivedFromUtc: "2026-10-20T00:00:00.000Z", receivedToUtc: undefined }), undefined, undefined);
});

// The state goes in sight with several (AB-447), in the order of the circuit whatever order they are marked in.
it("filters by several states from the bar and says them in its chip", async () => {
  setup();
  const apply = vi.fn();
  menu({ page: 1, pageSize: 20, states: ["Approved", "Rejected"] }, apply);
  expect(screen.getByRole("button", { name: "Quitar el filtro Estado" }).parentElement).toHaveTextContent("Estado: Aprobada, Rechazada");
  await act(async () => { screen.getByRole("button", { name: "Estado Aprobada, Rechazada" }).focus(); });
  await userEvent.keyboard("{Enter}");
  const list = within(await screen.findByRole("listbox", { name: "Estado" }));
  expect(list.getAllByRole("option").map(option => option.textContent)).toEqual(["Recibida", "Por aprobar", "Aprobada", "Rechazada", "Anulada"]);
  await userEvent.click(list.getByRole("option", { name: "Por aprobar" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ states: ["PendingApproval", "Approved", "Rejected"] }), undefined, undefined);
});

// On the phone the questions are rows of «Filtros» over the whole screen, each with what is chosen, and open over it (FV2-A).
it("on the phone opens each question over the rows and goes back to them", async () => {
  vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
  setup();
  const apply = vi.fn();
  menu({ ...selected, conditions: [{ fieldId: quantity.fieldId, operator: "gte", values: ["12.5"] }] }, apply);
  await userEvent.click(screen.getByRole("button", { name: "Filtros, 2 aplicados" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Filtros" }));
  expect(sheet.getByRole("button", { name: "Cantidad: Desde 12,5" })).toBeInTheDocument();
  expect(sheet.getByRole("button", { name: "Recibida: Cualquier fecha" })).toBeInTheDocument();

  await userEvent.click(sheet.getByRole("button", { name: "Fallas Todas" }));
  const list = within(await screen.findByRole("dialog", { name: "Fallas" }));
  await userEvent.click(await list.findByRole("option", { name: "Frío" }));
  expect(apply).toHaveBeenLastCalledWith(expect.objectContaining({ conditions: [{ fieldId: quantity.fieldId, operator: "gte", values: ["12.5"] },
    { fieldId: failures.fieldId, operator: "anyOf", values: [failures.options[0].id] }] }), undefined, { [failures.options[0].id]: "Frío" });
  await userEvent.click(list.getByRole("button", { name: "Volver a los filtros" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Fallas" })).not.toBeInTheDocument());
  expect(sheet.getByRole("button", { name: "Artículo Todas" })).toBeInTheDocument();
});

it("exports the same selected state without adding a state facet or another filter shape", async () => {
  setup();
  let body: unknown;
  server.use(http.post("/api/forms/definitions/:id/records/export", async ({ request }) => { body = await request.json(); return new HttpResponse(new Uint8Array([80, 75]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=visits.xlsx" } }); }));
  function Export() { const cooldown = useCountdown(0); return <ResponseExportDialog formId={responseFormId} prefix="VIS" filter={selected} total={2} ready cooldown={cooldown} columns={[]} visible={[]} applied={[{ key: "state", label: "Estado", names: ["Aprobada"] }]} onClose={vi.fn()} onForbidden={vi.fn()}/>; }
  await act(async () => { renderWithProviders(<Export/>); });
  // With a state chosen, that state already says whether the voided go.
  expect(screen.queryByRole("checkbox", { name: "Incluir las anuladas" })).not.toBeInTheDocument();
  await userEvent.click(await screen.findByRole("button", { name: "Exportar a Excel" }));
  await waitFor(() => expect(savePrivateBlob).toHaveBeenCalledOnce());
  expect(body).toEqual({ filter: selected, columns: null, catalogFields: null, resultColumns: null });
});

// CW11-A: the Excel leaves the voided out unless «Incluir las anuladas», unchecked at first, asks for them.
it("adds the voided responses to the Excel only when they are asked for", async () => {
  setup();
  let body: unknown;
  server.use(http.post("/api/forms/definitions/:id/records/export", async ({ request }) => { body = await request.json(); return new HttpResponse(new Uint8Array([80, 75]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=visits.xlsx" } }); }));
  const all: ResponseQuery = { page: 1, pageSize: 20 };
  function Export() { const cooldown = useCountdown(0); return <ResponseExportDialog formId={responseFormId} prefix="VIS" filter={all} total={2} ready cooldown={cooldown} columns={[]} visible={[]} applied={[]} onClose={vi.fn()} onForbidden={vi.fn()}/>; }
  await act(async () => { renderWithProviders(<Export/>); });
  const include = await screen.findByRole("checkbox", { name: "Incluir las anuladas" });
  expect(include).not.toBeChecked();
  await userEvent.click(include);
  await userEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
  await waitFor(() => expect(savePrivateBlob).toHaveBeenCalledOnce());
  expect(body).toEqual({ filter: all, columns: null, catalogFields: null, resultColumns: null, includeVoided: true });
});

// The export says once what always goes in the (i) next to «Columnas» (EX1-A), and its button waits with «Exportando…».
it("exports without a description, with the fixed columns in the (i) of Columnas, and says Exportando… while it works", async () => {
  setup();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  server.use(http.post("/api/forms/definitions/:id/records/export", async () => { await gate; return new HttpResponse(new Uint8Array([80, 75]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=visits.xlsx" } }); }));
  function Export() { const cooldown = useCountdown(0); return <ResponseExportDialog formId={responseFormId} prefix="VIS" filter={selected} total={2} ready cooldown={cooldown} columns={[]} visible={[]} applied={[]} onClose={vi.fn()} onForbidden={vi.fn()}/>; }
  await act(async () => { renderWithProviders(<Export/>); });
  const dialog = await screen.findByRole("dialog", { name: "Exportar respuestas a Excel" });
  expect(dialog).not.toHaveAccessibleDescription();
  const fixed = "Número, recibida, cargó, canal y estado van siempre. De los archivos van la cantidad y los nombres.";
  expect(screen.getByRole("button", { name: "Más información sobre Columnas" })).toHaveAccessibleDescription(fixed);
  for (const text of screen.getAllByText(fixed)) expect(text).not.toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
  expect(await screen.findByRole("button", { name: "Exportando…" })).toHaveAttribute("aria-busy", "true");
  await act(async () => release());
  await waitFor(() => expect(savePrivateBlob).toHaveBeenCalledOnce());
});
