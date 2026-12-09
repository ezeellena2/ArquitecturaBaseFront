import { MemoryRouter } from "react-router";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { expect, it, vi } from "vitest";
import i18n from "@/shared/i18n";
import { renderRouteWithProviders, renderWithProviders } from "@/test/utils/renderWithProviders";
import { cellUnder } from "@/test/utils/tableCells";
import { server } from "@/test/mocks/server";
import { currentUser } from "@/test/mocks/handlers";
import { UserDataSectionContext } from "@/shared/hooks/userDataSectionContext";
import { PersonDataPage } from "./PersonDataPage";
// The catalog is the only piece to choose (DS1-A): its list opens with the keyboard and searches inside.
async function openPicker(trigger: HTMLElement) {
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox");
}
// The type is chosen with the shared piece (2026-11-22): its button says «Tipo» and the chosen one.
async function chooseType(dialog: ReturnType<typeof within>, option: string) {
  await userEvent.click(within(await openPicker(dialog.getByRole("button", { name: /^Tipo / }))).getByRole("option", { name: option }));
}
vi.mock("react-oidc-context", async () => { const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"); return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }; });
const id = "01990000-0000-7000-8000-000000000001", userId = "01990000-0000-7000-8000-000000000002";
const attribute = { id, key: "branch", name: { es: "Sucursal", en: "Branch" }, originalCulture: "es", type: "Text", sourceCatalogId: null, sourceCatalogName: null, position: 1, isActive: true, revision: 1, usedBy: [] };
const people = { items: [{ userId, displayName: "Juan Gómez", values: { [id]: { value: "Centro", text: "Centro" } } }], page: 1, pageSize: 20, totalCount: 1, missing: [{ attributeId: id, count: 0 }], totalPages: 1, hasPrevious: false, hasNext: false };
async function mount(permissions: string[], items: unknown[] = [attribute]) {
 let reads = 0;
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })), http.get("/api/forms/person-attributes", () => HttpResponse.json({ items })), http.get("/api/forms/person-data", () => { reads++; return HttpResponse.json(people); }));
 await act(async () => { renderWithProviders(<MemoryRouter><PersonDataPage /></MemoryRouter>); });
 return () => reads;
}
it("puts the state and the source catalog of a datum in their own columns (UD5)", async () => {
 const zone = { ...attribute, id: "01990000-0000-7000-8000-000000000009", key: "zone", name: { es: "Zona", en: "Zone" }, type: "Catalog", sourceCatalogId: "01990000-0000-7000-8000-000000000010", sourceCatalogName: "Zonas", position: 2, isActive: false };
 await mount(["formpersondata.manage"], [attribute, zone]);
 const table = await screen.findByRole("table");
 const zoneRow = (await within(table).findByText("Zona")).closest("tr")!;
 // A state never goes in grey under the name, not even with exception A: it has its column.
 expect(cellUnder(table, zoneRow, "Dato")).toHaveTextContent(/^Zona$/);
 expect(cellUnder(table, zoneRow, "Estado")).toHaveTextContent(/^Dado de baja$/);
 expect(cellUnder(table, zoneRow, "Tipo")).toHaveTextContent(/^Elegir de un catálogo$/);
 expect(cellUnder(table, zoneRow, "Catálogo")).toHaveTextContent(/^Zonas$/);
 const branchRow = within(table).getByText("Sucursal").closest("tr")!;
 expect(cellUnder(table, branchRow, "Estado")).toHaveTextContent(/^Activo$/);
 expect(cellUnder(table, branchRow, "Tipo")).toHaveTextContent(/^Texto$/);
 expect(cellUnder(table, branchRow, "Catálogo")).toHaveTextContent(/^—$/);
});
it("shows the dedicated people table with field values when both read permissions are present", async () => {
 await mount(["formpersondata.manage", "users.read"]);
 const table = (await screen.findByRole("heading", { name: "Personas" })).closest("section")!;
 expect(await within(table).findByText("Juan Gómez")).toBeInTheDocument();
 expect(within(table).getByText("Centro")).toBeInTheDocument();
 // A wide table: its scroll is a region with its name, reachable with the keyboard.
 expect(within(table).getByRole("region", { name: "Personas" })).toHaveAttribute("tabindex", "0");
 expect(screen.getByRole("button", { name: "Agregar dato" })).toBeEnabled();
});
it("summarizes how many people match and how many lack each attribute used by a filter", async () => {
 const zoneId = "01990000-0000-7000-8000-000000000007";
 const zone = { ...attribute, id: zoneId, key: "zone", name: { es: "Zona", en: "Zone" }, position: 0, usedBy: [{ definitionId: "01990000-0000-7000-8000-000000000008", name: "Pedir repuesto" }] };
 const pages: URL[] = [], summaries: URL[] = [];
 server.use(
  http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formpersondata.manage", "users.read"] })),
  http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [zone, attribute] })),
  http.get("/api/forms/person-data", ({ request }) => {
   const url = new URL(request.url);
   pages.push(url);
   const page = Number(url.searchParams.get("page") ?? 1);
   return HttpResponse.json({ ...people, page, totalCount: 26, totalPages: 2, hasNext: page === 1, hasPrevious: page > 1, missing: [] });
  }),
  http.get("/api/forms/person-data/missing", ({ request }) => {
   summaries.push(new URL(request.url));
   return HttpResponse.json([{ attributeId: zoneId, count: 2 }]);
  }),
 );
 await act(async () => { renderWithProviders(<MemoryRouter><PersonDataPage /></MemoryRouter>); });
 const table = (await screen.findByRole("heading", { name: "Personas" })).closest("section")!;
 expect(await within(table).findByText("26 personas · 2 sin Zona")).toBeInTheDocument();
 expect(within(table).queryByText(/sin Sucursal/)).not.toBeInTheDocument();
 await userEvent.click(within(table).getByRole("button", { name: "Página siguiente" }));
 await waitFor(() => expect(pages.at(-1)?.searchParams.get("page")).toBe("2"));
 expect(pages.every(url => url.searchParams.get("includeMissing") === "false")).toBe(true);
 expect(summaries).toHaveLength(1);
 expect(within(table).getByText("26 personas · 2 sin Zona")).toBeInTheDocument();
});
it("shows an attribute named only in the other language with that name in both tables", async () => {
 await mount(["formpersondata.manage", "users.read"], [{ ...attribute, name: { en: "Zone" }, originalCulture: "en" }]);
 const definitions = (await screen.findByRole("heading", { name: "Datos" })).closest("section")!;
 expect(await within(definitions).findByRole("cell", { name: "Zone" })).toBeInTheDocument();
 expect(within(definitions).getByRole("button", { name: "Editar Zone" })).toBeInTheDocument();
 const table = (await screen.findByRole("heading", { name: "Personas" })).closest("section")!;
 expect(await within(table).findByRole("columnheader", { name: "Zone" })).toBeInTheDocument();
});
it("keeps attribute administration available without requesting people who cannot be read", async () => {
 const reads = await mount(["formpersondata.manage"]);
 expect(await screen.findByText("Sucursal")).toBeInTheDocument();
 expect(screen.getByText("Para ver las personas necesitás Ver usuarios.")).toBeInTheDocument();
 expect(reads()).toBe(0);
 expect(screen.queryByText("Juan Gómez")).not.toBeInTheDocument();
});
it("refreshes the people table after the user editor closes", async () => {
 const opened: { userId: string; onClosed?: () => void }[] = [];
 let reads = 0;
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formpersondata.manage", "users.read", "users.manage"] })), http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [attribute] })), http.get("/api/forms/person-data", () => HttpResponse.json({ ...people, items: [{ ...people.items[0], displayName: reads++ === 0 ? "Juan Gómez" : "Juan Carlos Gómez" }] })));
 const extension = { Section: () => null, openUser: (opener: string, onClosed?: () => void) => { opened.push({ userId: opener, onClosed }); } };
 await act(async () => { renderWithProviders(<MemoryRouter><UserDataSectionContext.Provider value={extension}><PersonDataPage /></UserDataSectionContext.Provider></MemoryRouter>); });
 await userEvent.click(await screen.findByRole("button", { name: "Editar a Juan Gómez" }));
 expect(opened.map(entry => entry.userId)).toEqual([userId]);
 await act(async () => { opened[0].onClosed?.(); });
 expect(await screen.findByText("Juan Carlos Gómez")).toBeInTheDocument();
});
it("reloads an attribute after a revision conflict and saves with the current revision", async () => {
 const conflict = "Otra persona cambió el dato. Volvé a cargarlo.";
 const saved = { ...attribute, name: { es: "Zona de atención", en: "Branch" }, revision: 2 };
 const bodies: unknown[] = [];
 let current: unknown = attribute;
 await mount(["formpersondata.manage"]);
 server.use(
  http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [current] })),
  http.put(`/api/forms/person-attributes/${id}`, async ({ request }) => {
   bodies.push(await request.json());
   if (bodies.length === 1) { current = saved; return HttpResponse.json({ type: "https://tools.ietf.org/html/rfc9110#section-15.5.10", title: "Conflict", status: 409, detail: conflict, traceId: "trace", code: "Forms.PersonAttribute.RevisionConflict" }, { status: 409 }); }
   return HttpResponse.json({ ...saved, revision: 3 });
  }));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 const name = dialog.getByRole("textbox", { name: "Nombre" });
 await userEvent.clear(name);
 await userEvent.type(name, "Sucursal central");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 expect(await dialog.findByRole("alert")).toHaveTextContent(conflict);
 expect(dialog.getByRole("button", { name: "Guardar" })).toBeDisabled();
 await userEvent.click(dialog.getByRole("button", { name: "Volver a cargar el dato" }));
 const reloaded = () => within(screen.getByRole("dialog", { name: "Editar dato" }));
 await waitFor(() => expect(reloaded().getByRole("textbox", { name: "Nombre" })).toHaveValue("Zona de atención"));
 expect(reloaded().queryByRole("alert")).not.toBeInTheDocument();
 await userEvent.click(reloaded().getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dato" })).not.toBeInTheDocument());
 expect(bodies).toEqual([
  { expectedRevision: 1, name: { es: "Sucursal central", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true },
  { expectedRevision: 2, name: { es: "Zona de atención", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true },
 ]);
 await waitFor(() => expect(screen.getByRole("button", { name: "Editar Zona de atención" })).toHaveFocus());
});
// Point 26: rereading the attribute after a conflict shows that it is working and, if it fails, says so in the dialog, keeps
// the conflict and offers the reload again; the focus does not move to Name as if it had been reloaded.
it("shows the wait and the failure of reloading an attribute after a revision conflict", async () => {
 const conflict = "Otra persona cambió el dato. Volvé a cargarlo.";
 let release!: () => void;
 await mount(["formpersondata.manage"]);
 const edit = await screen.findByRole("button", { name: "Editar Sucursal" });
 server.use(
  http.get("/api/forms/person-attributes", async () => {
   await new Promise<void>(resolve => { release = resolve; });
   return HttpResponse.json({ title: "Error", status: 500, traceId: "trace-reload" }, { status: 500 });
  }),
  http.put(`/api/forms/person-attributes/${id}`, () => HttpResponse.json({ title: "Conflict", status: 409, detail: conflict, traceId: "trace", code: "Forms.PersonAttribute.RevisionConflict" }, { status: 409 })));
 await userEvent.click(edit);
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), " central");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 expect(await dialog.findByRole("alert")).toHaveTextContent(conflict);
 const reload = dialog.getByRole("button", { name: "Volver a cargar el dato" });
 await userEvent.click(reload);
 await waitFor(() => expect(reload).toBeDisabled());
 // While it rereads, the button says so with its ring (LC1-A).
 expect(dialog.getByRole("button", { name: "Volviendo a cargar…" })).toHaveAttribute("aria-busy", "true");
 await act(async () => { release(); });
 await waitFor(() => expect(dialog.getByRole("alert")).toHaveTextContent("Ocurrió un error inesperado. Si el problema continúa, informá el código trace-reload."));
 expect(dialog.getByRole("button", { name: "Volver a cargar el dato" })).toBeEnabled();
 expect(dialog.getByRole("button", { name: "Guardar" })).toBeDisabled();
 expect(dialog.getByRole("textbox", { name: "Nombre" })).toHaveValue("Sucursal central");
 expect(dialog.getByRole("textbox", { name: "Nombre" })).not.toHaveFocus();
});
// While it saves, «Guardar» says so with its ring (LC1-A, inventory of legends, 2026-11-01).
it("says «Guardando…» with its ring while it saves an attribute", async () => {
 let release!: () => void;
 await mount(["formpersondata.manage"]);
 server.use(http.put(`/api/forms/person-attributes/${id}`, async () => { await new Promise<void>(resolve => { release = resolve; }); return HttpResponse.json({ ...attribute, name: { es: "Sucursal central", en: "Branch" }, revision: 2 }); }));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), " central");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 const saving = await dialog.findByRole("button", { name: "Guardando…" });
 expect(saving).toBeDisabled();
 expect(saving).toHaveAttribute("aria-busy", "true");
 await act(async () => { release(); });
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dato" })).not.toBeInTheDocument());
});
// While a typed search is on its way, the catalog dropdown says «Buscando…» instead of the previous catalogs.
it("says «Buscando…» in the catalog dropdown while a search is on its way", async () => {
 const catalogs = (name: string) => ({ items: [{ valueType: "Text", id: "01990000-0000-7000-8000-000000000031", name, description: null, origin: "Manual", optionsCount: 3, usageCount: null, state: "Active", stateReason: null, canEdit: true }],
  page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } } });
 let release: (() => void) | undefined;
 await mount(["formpersondata.manage", "formcatalogs.read"]);
 server.use(http.get("/api/forms/catalogs", async ({ request }) => {
  const search = new URL(request.url).searchParams.get("search") ?? "";
  if (search) await new Promise<void>(resolve => { release = resolve; });
  return HttpResponse.json(catalogs(search ? "Zonas norte" : "Zonas"));
 }));
 await userEvent.click(await screen.findByRole("button", { name: "Agregar dato" }));
 const dialog = within(screen.getByRole("dialog", { name: "Agregar dato" }));
 const list = await openPicker(dialog.getByRole("button", { name: /^Catálogo/ }));
 expect(await within(list).findByRole("option", { name: "Zonas" })).toHaveAccessibleDescription("3 opciones");
 await userEvent.type(screen.getByRole("combobox", { name: "Buscar en Catálogo" }), "nor");
 await waitFor(() => expect(screen.getByRole("status", { name: "Buscando…" })).toBeInTheDocument());
 expect(within(list).queryByRole("option")).not.toBeInTheDocument();
 await waitFor(() => expect(release).toBeTypeOf("function"));
 await act(async () => { release!(); });
 expect(await within(list).findByRole("option", { name: "Zonas norte" })).toBeInTheDocument();
});
it("creates a text attribute with an immutable key and without reading catalogs", async () => {
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage"]);
 server.use(http.post("/api/forms/person-attributes", async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ ...attribute, id: "01990000-0000-7000-8000-000000000003", key: "site", name: { es: "Sede" }, revision: 1 }); }));
 await screen.findByText("Sucursal");
 await userEvent.click(screen.getByRole("button", { name: "Agregar dato" }));
 const dialog = within(screen.getByRole("dialog", { name: "Agregar dato" }));
 await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Sede");
 // Edited by hand, the key no longer follows the name.
 const key = dialog.getByRole("textbox", { name: "Clave" });
 await userEvent.clear(key); await userEvent.type(key, "site");
 await chooseType(dialog, "Texto");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(bodies).toEqual([{ key: "site", name: { es: "Sede" }, type: "Text", sourceCatalogId: null }]));
});
// Saving validates on the attempt and then live (decision V28): Save is not turned off by empty fields.
it("marks the empty fields of a new attribute when saving and clears each one as it is filled", async () => {
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage"]);
 server.use(http.post("/api/forms/person-attributes", async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ ...attribute, id: "01990000-0000-7000-8000-000000000003", key: "site", name: { es: "Sede" }, revision: 1 }); }));
 await screen.findByText("Sucursal");
 await userEvent.click(screen.getByRole("button", { name: "Agregar dato" }));
 const dialog = within(screen.getByRole("dialog", { name: "Agregar dato" }));
 const save = dialog.getByRole("button", { name: "Guardar" });
 expect(save).toBeEnabled();
 const name = dialog.getByRole("textbox", { name: "Nombre" }), key = dialog.getByRole("textbox", { name: "Clave" });
 expect(name).not.toHaveAttribute("aria-invalid", "true");
 // Without permission to read catalogs, why the catalog cannot be chosen is its help, not a text under it.
 const noRead = "Necesitás permiso para leer catálogos y elegir uno.";
 expect(dialog.getByRole("textbox", { name: "Catálogo" })).toHaveAccessibleDescription(noRead);
 expect(dialog.queryByText(noRead, { selector: "p" })).not.toBeInTheDocument();
 await userEvent.click(save);
 expect(bodies).toEqual([]);
 for (const control of [name, key, dialog.getByRole("textbox", { name: "Catálogo" })]) {
  expect(control).toHaveAttribute("aria-invalid", "true");
  expect(control).toHaveAccessibleDescription(expect.stringContaining("Completá este campo."));
 }
 expect(name).toHaveFocus();
 await userEvent.type(name, "Sede");
 expect(name).not.toHaveAttribute("aria-invalid", "true");
 // The key follows the name, so it is filled too.
 expect(key).toHaveValue("sede");
 expect(key).not.toHaveAttribute("aria-invalid", "true");
 await chooseType(dialog, "Texto");
 await userEvent.click(save);
 await waitFor(() => expect(bodies).toEqual([{ key: "sede", name: { es: "Sede" }, type: "Text", sourceCatalogId: null }]));
});
it("creates a person attribute named only in the menu language", async () => {
 const zones = "01990000-0000-7000-8000-000000000004";
 const bodies: unknown[] = [];
 server.use(
  http.get("/api/me", () => HttpResponse.json({ ...currentUser, culture: "en", permissions: ["formpersondata.manage", "formcatalogs.read"] })),
  http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [attribute] })),
  http.get("/api/forms/catalogs", () => HttpResponse.json({ items: [{ valueType: "Text", id: zones, name: "Zones", description: null, origin: "Manual", optionsCount: 2, usageCount: null, state: "Active", stateReason: null, canEdit: true }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } } })),
  http.post("/api/forms/person-attributes", async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ ...attribute, id: "01990000-0000-7000-8000-000000000003", key: "zone", name: { en: "Zone" }, originalCulture: "en", type: "Catalog", sourceCatalogId: zones, sourceCatalogName: "Zones", revision: 1 }); }));
 await i18n.changeLanguage("en");
 try {
  await act(async () => { renderWithProviders(<MemoryRouter><PersonDataPage /></MemoryRouter>); });
  await screen.findByText("Branch");
  await userEvent.click(screen.getByRole("button", { name: "Add attribute" }));
  const dialog = within(screen.getByRole("dialog", { name: "Add attribute" }));
  expect(dialog.queryByRole("textbox", { name: "Name in English" })).not.toBeInTheDocument();
  await userEvent.type(dialog.getByRole("textbox", { name: "Name" }), "Zone");
  expect(dialog.getByRole("textbox", { name: "Key" })).toHaveValue("zone");
  await userEvent.click(await within(await openPicker(dialog.getByRole("button", { name: /^Catalog/ }))).findByRole("option", { name: "Zones" }));
  await userEvent.click(dialog.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(bodies).toEqual([{ key: "zone", name: { en: "Zone" }, type: "Catalog", sourceCatalogId: zones }]));
 } finally {
  await i18n.changeLanguage("es");
 }
});
it("fills a new attribute's key from its name, without repeating another attribute's, until it is edited by hand", async () => {
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage"]);
 server.use(http.post("/api/forms/person-attributes", async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ ...attribute, id: "01990000-0000-7000-8000-000000000003", key: "sede", name: { es: "Branch norte" }, revision: 1 }); }));
 await screen.findByText("Sucursal");
 await userEvent.click(screen.getByRole("button", { name: "Agregar dato" }));
 const dialog = within(screen.getByRole("dialog", { name: "Agregar dato" }));
 const name = dialog.getByRole("textbox", { name: "Nombre" }), key = dialog.getByRole("textbox", { name: "Clave" });
 await userEvent.type(name, "Sede central");
 expect(key).toHaveValue("sede_central");
 // «branch» is the key of «Sucursal».
 await userEvent.clear(name); await userEvent.type(name, "Branch");
 expect(key).toHaveValue("branch_2");
 // Edited by hand, it stays as written.
 await userEvent.clear(key); await userEvent.type(key, "sede");
 await userEvent.type(name, " norte");
 expect(key).toHaveValue("sede");
 await chooseType(dialog, "Texto");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(bodies).toEqual([{ key: "sede", name: { es: "Branch norte" }, type: "Text", sourceCatalogId: null }]));
 // A saved attribute keeps its key.
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 await userEvent.click(screen.getByRole("button", { name: "Editar Sucursal" }));
 const saved = within(screen.getByRole("dialog", { name: "Editar dato" }));
 await userEvent.type(saved.getByRole("textbox", { name: "Nombre" }), " sur");
 expect(saved.getByRole("textbox", { name: "Clave" })).toHaveValue("branch");
});
it("chooses the catalog in a dropdown, without its description, a separate search or the dialog's notes", async () => {
 const zones = "01990000-0000-7000-8000-000000000004";
 const row = (catalogId: string, name: string, description: string | null) => ({ valueType: "Text", id: catalogId, name, description, origin: "Manual", optionsCount: 2, usageCount: null, state: "Active", stateReason: null, canEdit: true });
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage", "formcatalogs.read"]);
 server.use(
  http.get("/api/forms/catalogs", () => HttpResponse.json({ items: [row(zones, "Zonas", "Zonas de reparto"), row("01990000-0000-7000-8000-000000000005", "Regiones", null)], page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 2, manual: 2, filters: 0 } } })),
  http.post("/api/forms/person-attributes", async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ ...attribute, id: "01990000-0000-7000-8000-000000000003", key: "zona", name: { es: "Zona" }, type: "Catalog", sourceCatalogId: zones, sourceCatalogName: "Zonas", revision: 1 }); }));
 await screen.findByText("Sucursal");
 await userEvent.click(screen.getByRole("button", { name: "Agregar dato" }));
 const dialog = within(screen.getByRole("dialog", { name: "Agregar dato" }));
 // No notes in the dialog: the key's help is the tooltip of its (i).
 const keyHelp = "La usan la plantilla, la importación y lo guardado. No cambia después de guardar.";
 expect(dialog.queryByText("Los datos que tiene cada persona eligen de un catálogo o son un texto. Los valores se cargan en Editar usuario.")).not.toBeInTheDocument();
 // The help is the hidden description of the (i) (`InfoTip`), never a visible note.
 for (const text of dialog.queryAllByText(keyHelp)) expect(text).not.toBeVisible();
 await userEvent.hover(dialog.getByRole("button", { name: "Qué es la clave" }));
 expect(await screen.findByRole("tooltip")).toHaveTextContent(keyHelp);
 await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Zona");
 // The same list as a catalog field: the first catalogs when it opens, without a search or a list of its own beside it.
 expect(dialog.queryByRole("searchbox", { name: "Buscar catálogo" })).not.toBeInTheDocument();
 expect(dialog.queryByRole("link", { name: "Ver el catálogo" })).not.toBeInTheDocument();
 const catalog = dialog.getByRole("button", { name: /^Catálogo/ });
 const list = await openPicker(catalog);
 expect(await within(list).findByRole("option", { name: "Regiones" })).toHaveAccessibleDescription("2 opciones");
 await userEvent.click(within(list).getByRole("option", { name: "Zonas" }));
 expect(catalog).toHaveAccessibleName("Catálogo Zonas");
 expect(dialog.queryByText("Zonas de reparto")).not.toBeInTheDocument();
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(bodies).toEqual([{ key: "zona", name: { es: "Zona" }, type: "Catalog", sourceCatalogId: zones }]));
});
it("translates a person attribute name with its original as reference and keeps the original", async () => {
 const spanish = { ...attribute, name: { es: "Sucursal" } };
 const bodies: unknown[] = [];
 server.use(
  http.get("/api/me", () => HttpResponse.json({ ...currentUser, culture: "en", permissions: ["formpersondata.manage"] })),
  http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [spanish] })),
  http.put(`/api/forms/person-attributes/${id}`, async ({ request }) => {
   bodies.push(await request.json());
   return bodies.length === 1
    ? HttpResponse.json({ status: 400, detail: "Invalid", code: "Forms.PersonAttribute.AttributeInvalid", traceId: "trace", errors: { "name.es": ["Enter the name."] } }, { status: 400 })
    : HttpResponse.json({ ...spanish, name: { es: "Sucursal", en: "Branch" }, revision: 2 });
  }));
 await i18n.changeLanguage("en");
 try {
  await act(async () => { renderWithProviders(<MemoryRouter><PersonDataPage /></MemoryRouter>); });
  // Without a translation the name shows in its original.
  await userEvent.click(await screen.findByRole("button", { name: "Edit Sucursal" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit attribute" }));
  const name = dialog.getByRole("textbox", { name: "Name" });
  expect(dialog.getByText("Name", { selector: "label" })).toHaveTextContent(/^Name$/);
  expect(name).toHaveValue("");
  expect(name).toHaveAttribute("placeholder", "Untranslated");
  expect(name).toHaveAccessibleDescription("Original (Spanish): Sucursal");
  await userEvent.type(name, "Branch");
  await userEvent.click(dialog.getByRole("button", { name: "Save" }));
  // An error of the original shows under the same field, naming its language.
  await waitFor(() => expect(dialog.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("In Spanish: Enter the name."));
  await userEvent.click(dialog.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit attribute" })).not.toBeInTheDocument());
  expect(bodies).toEqual([
   { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true },
   { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true },
  ]);
 } finally {
  await i18n.changeLanguage("es");
 }
});
it("asks to confirm clearing stored values when the type changes and resends with the confirmation", async () => {
 const zone = { ...attribute, type: "Catalog", sourceCatalogId: "01990000-0000-7000-8000-000000000004", sourceCatalogName: "Zonas" };
 const notConfirmed = "Confirmá que querés cambiar el dato y borrar los valores que tienen cargados las personas.";
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage"], [zone]);
 server.use(http.put(`/api/forms/person-attributes/${id}`, async ({ request }) => {
  bodies.push(await request.json());
  return bodies.length === 1
   ? HttpResponse.json({ status: 400, detail: notConfirmed, code: "Forms.PersonAttribute.ValueRemovalNotConfirmed", traceId: "trace", errors: { type: [notConfirmed] }, count: 3 }, { status: 400 })
   : HttpResponse.json({ ...zone, type: "Text", sourceCatalogId: null, sourceCatalogName: null, revision: 2 });
 }));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 await chooseType(dialog, "Texto");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 const confirm = await dialog.findByRole("checkbox", { name: "Sí, cambiar el dato y borrar los valores de 3 personas" });
 expect(dialog.getByText(notConfirmed)).toBeInTheDocument();
 await userEvent.click(confirm);
 expect(confirm).toBeChecked();
 // Choosing the same type again is not a change: the box stays checked.
 await chooseType(dialog, "Texto");
 expect(confirm).toBeChecked();
 // Checking it answers the request: Tipo is no longer marked (validated live after the first error, point 7).
 expect(dialog.getByRole("button", { name: "Tipo Texto" })).not.toHaveAccessibleDescription();
 expect(dialog.queryByText(notConfirmed)).not.toBeInTheDocument();
 // Back to the saved type nothing is cleared: neither the request nor the box stay.
 await chooseType(dialog, "Elegir de un catálogo");
 expect(dialog.queryByRole("checkbox", { name: "Sí, cambiar el dato y borrar los valores de 3 personas" })).not.toBeInTheDocument();
 expect(dialog.queryByText(notConfirmed)).not.toBeInTheDocument();
 // Changing it again shows the box unchecked, with the request until it is checked.
 await chooseType(dialog, "Texto");
 const again = dialog.getByRole("checkbox", { name: "Sí, cambiar el dato y borrar los valores de 3 personas" });
 expect(again).not.toBeChecked();
 expect(dialog.getByText(notConfirmed)).toBeInTheDocument();
 await userEvent.click(again);
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dato" })).not.toBeInTheDocument());
 expect(bodies).toEqual([
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true },
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true, confirmValueRemoval: true },
 ]);
});
it("asks to confirm clearing stored values under the catalog when only the source changes and unchecks it on another catalog", async () => {
 const zones = "01990000-0000-7000-8000-000000000004", regions = "01990000-0000-7000-8000-000000000005", branches = "01990000-0000-7000-8000-000000000006";
 const zone = { ...attribute, type: "Catalog", sourceCatalogId: zones, sourceCatalogName: "Zonas" };
 const notConfirmed = "Confirmá que querés cambiar el dato y borrar los valores que tienen cargados las personas.";
 const row = (catalogId: string, name: string) => ({ valueType: "Text", id: catalogId, name, description: null, origin: "Manual", optionsCount: 2, usageCount: null, state: "Active", stateReason: null, canEdit: true });
 const bodies: unknown[] = [];
 await mount(["formpersondata.manage", "formcatalogs.read"], [zone]);
 server.use(
  http.get("/api/forms/catalogs", () => HttpResponse.json({ items: [row(zones, "Zonas"), row(regions, "Regiones"), row(branches, "Sucursales")], page: 1, pageSize: 20, totalCount: 3, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 3, manual: 3, filters: 0 } } })),
  http.put(`/api/forms/person-attributes/${id}`, async ({ request }) => {
   bodies.push(await request.json());
   return bodies.length === 1
    ? HttpResponse.json({ status: 400, detail: notConfirmed, code: "Forms.PersonAttribute.ValueRemovalNotConfirmed", traceId: "trace", errors: { sourceCatalogId: [notConfirmed] }, count: 1 }, { status: 400 })
    : HttpResponse.json({ ...zone, sourceCatalogId: branches, sourceCatalogName: "Sucursales", revision: 2 });
  }));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 const catalog = dialog.getByRole("button", { name: /^Catálogo/ });
 const choose = async (option: string) => { await userEvent.click(await within(await openPicker(catalog)).findByRole("option", { name: option })); };
 await waitFor(() => expect(catalog).toHaveAccessibleName("Catálogo Zonas"));
 await choose("Regiones");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 const confirm = await dialog.findByRole("checkbox", { name: "Sí, cambiar el dato y borrar el valor que tiene cargado una persona" });
 expect(catalog).toHaveAccessibleDescription(notConfirmed);
 await userEvent.click(confirm);
 expect(confirm).toBeChecked();
 await choose("Sucursales");
 expect(confirm).not.toBeChecked();
 await userEvent.click(confirm);
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dato" })).not.toBeInTheDocument());
 expect(bodies).toEqual([
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Catalog", sourceCatalogId: regions, position: 1, isActive: true },
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Catalog", sourceCatalogId: branches, position: 1, isActive: true, confirmValueRemoval: true },
 ]);
});
it("keeps the value removal confirmation visible while the confirmed save runs and after it fails", async () => {
 const zone = { ...attribute, type: "Catalog", sourceCatalogId: "01990000-0000-7000-8000-000000000004", sourceCatalogName: "Zonas" };
 const notConfirmed = "Confirmá que querés cambiar el dato y borrar los valores que tienen cargados las personas.";
 const bodies: unknown[] = [];
 let release!: () => void;
 const gate = new Promise<void>(resolve => { release = resolve; });
 await mount(["formpersondata.manage"], [zone]);
 server.use(http.put(`/api/forms/person-attributes/${id}`, async ({ request }) => {
  bodies.push(await request.json());
  if (bodies.length === 1) return HttpResponse.json({ status: 400, detail: notConfirmed, code: "Forms.PersonAttribute.ValueRemovalNotConfirmed", traceId: "trace", errors: { type: [notConfirmed] }, count: 3 }, { status: 400 });
  if (bodies.length === 2) { await gate; return HttpResponse.json({ status: 500, title: "Failed save", code: "General.Unexpected", traceId: "trace" }, { status: 500 }); }
  return HttpResponse.json({ ...zone, type: "Text", sourceCatalogId: null, sourceCatalogName: null, revision: 2 });
 }));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = within(screen.getByRole("dialog", { name: "Editar dato" }));
 await chooseType(dialog, "Texto");
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 const confirmName = "Sí, cambiar el dato y borrar los valores de 3 personas";
 await userEvent.click(await dialog.findByRole("checkbox", { name: confirmName }));
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(bodies).toHaveLength(2));
 expect(dialog.getByRole("checkbox", { name: confirmName })).toBeDisabled();
 expect(dialog.getByRole("checkbox", { name: confirmName })).toBeChecked();
 release();
 await waitFor(() => expect(dialog.getByRole("button", { name: "Guardar" })).toBeEnabled());
 expect(dialog.getByRole("checkbox", { name: confirmName })).toBeEnabled();
 expect(dialog.getByRole("checkbox", { name: confirmName })).toBeChecked();
 await userEvent.click(dialog.getByRole("button", { name: "Guardar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dato" })).not.toBeInTheDocument());
 expect(bodies.slice(1)).toEqual([
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true, confirmValueRemoval: true },
  { expectedRevision: 1, name: { es: "Sucursal", en: "Branch" }, type: "Text", sourceCatalogId: null, position: 1, isActive: true, confirmValueRemoval: true },
 ]);
});
// The limit is the reason of the disabled Add attribute: tooltip and accessible description.
it("explains the limit of attributes on the disabled Add attribute", async () => {
 await mount(["formpersondata.manage"], Array.from({ length: 20 }, (_, index) => ({ ...attribute, id: "01990000-0000-7000-8000-0000000001" + String(index).padStart(2, "0"), key: "data_" + index, name: { es: "Dato " + index }, position: index })));
 await screen.findByText("Dato 19");
 const add = screen.getByRole("button", { name: "Agregar dato" });
 expect(add).toHaveAttribute("aria-disabled", "true");
 expect(add).toHaveAccessibleDescription("Se pueden definir hasta 20 datos.");
 await userEvent.hover(add);
 expect(await screen.findByRole("tooltip")).toHaveTextContent("Se pueden definir hasta 20 datos.");
});
// Point 11: without formtemplates.read the forms are not named; the attribute shows only that it is blocked and by how many.
// DL (2026-11-11): «Se usa en» is its row of a DataList, without bullets, and why the type and the state are off is their
// reason (MA1-A), never a sentence in the dialog.
const inUseReason = "Mientras se use, no se puede cambiar su tipo o catálogo ni darlo de baja.";
/// The value next to a datum of a `DataList`.
const valueOf = (scope: HTMLElement, label: string) => within(scope).getByText(label, { selector: "dt" }).nextElementSibling;
it.each([
 ["named", [{ definitionId: "01990000-0000-7000-8000-000000000008", name: "Pedir repuesto" }, { definitionId: "01990000-0000-7000-8000-000000000009", name: "Control" }], "Pedir repuesto, Control", "Pedir repuesto, Control"],
 ["redacted", [{ definitionId: null, name: null }, { definitionId: null, name: null }], "En uso en 2 formularios", "2 formularios"],
] as const)("shows an attribute in use with %s forms in the table and in its dialog", async (_variant, usedBy, usage, usedIn) => {
 await mount(["formpersondata.manage"], [{ ...attribute, usedBy }]);
 const definitions = (await screen.findByRole("heading", { name: "Datos" })).closest("section")!;
 expect(await within(definitions).findByRole("cell", { name: usage })).toBeInTheDocument();
 await userEvent.click(within(definitions).getByRole("button", { name: "Editar Sucursal" }));
 const dialog = await screen.findByRole("dialog", { name: "Editar dato" });
 expect(valueOf(dialog, "Se usa en")).toHaveTextContent(new RegExp("^" + usedIn + "$"));
 expect(within(dialog).queryByRole("list")).not.toBeInTheDocument();
 expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
 // While in use its type cannot change: the field is off and the reason describes its wrapper (MA1-A).
 expect(within(dialog).getByRole("button", { name: "Tipo Texto" })).toBeDisabled();
 expect(within(dialog).getByRole("group", { name: "Tipo" })).toHaveAccessibleDescription(inUseReason);
 const active = within(dialog).getByRole("checkbox", { name: "Dato activo" });
 expect(active).toHaveAttribute("aria-disabled", "true");
 expect(active).toHaveAccessibleDescription(inUseReason);
 for (const text of within(dialog).getAllByText(inUseReason)) expect(text).not.toBeVisible();
 await userEvent.hover(within(dialog).getByRole("group", { name: "Tipo" }));
 expect(await screen.findByRole("tooltip")).toHaveTextContent(inUseReason);
});
it("gives why the catalog of an attribute in use is off as its reason", async () => {
 const zones = "01990000-0000-7000-8000-000000000004";
 const zone = { ...attribute, type: "Catalog", sourceCatalogId: zones, sourceCatalogName: "Zonas", usedBy: [{ definitionId: "01990000-0000-7000-8000-000000000008", name: "Pedir repuesto" }] };
 await mount(["formpersondata.manage", "formcatalogs.read"], [zone]);
 server.use(http.get("/api/forms/catalogs", () => HttpResponse.json({ items: [{ valueType: "Text", id: zones, name: "Zonas", description: null, origin: "Manual", optionsCount: 2, usageCount: null, state: "Active", stateReason: null, canEdit: true }],
  page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } } })));
 await userEvent.click(await screen.findByRole("button", { name: "Editar Sucursal" }));
 const dialog = await screen.findByRole("dialog", { name: "Editar dato" });
 await waitFor(() => expect(within(dialog).getByRole("button", { name: /^Catálogo/ })).toHaveAccessibleName("Catálogo Zonas"));
 expect(within(dialog).getByRole("button", { name: /^Catálogo/ })).toBeDisabled();
 expect(within(dialog).getByRole("group", { name: "Catálogo" })).toHaveAccessibleDescription(inUseReason);
 expect(valueOf(dialog, "Se usa en")).toHaveTextContent(/^Pedir repuesto$/);
});
it("counts a single redacted use in the singular in English", async () => {
 await act(() => i18n.changeLanguage("en"));
 try {
  await mount(["formpersondata.manage"], [{ ...attribute, usedBy: [{ definitionId: null, name: null }] }]);
  expect(await screen.findByRole("cell", { name: "In use in 1 form" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Edit Branch" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit attribute" });
  expect(valueOf(dialog, "Used in")).toHaveTextContent(/^1 form$/);
  expect(within(dialog).getByRole("checkbox", { name: "Active attribute" })).toHaveAccessibleDescription("While in use, its type and source cannot change and it cannot be deactivated.");
 } finally { await act(() => i18n.changeLanguage("es")); }
});

// What the data are goes in the (i) of the «Datos» title, not in a line above its table (2026-10-31).
it("explains the data in the (i) of their title", async () => {
 await mount(["formpersondata.manage"]);
 const hint = "Los datos que tiene cada persona eligen de un catálogo o son un texto. Los valores se cargan en Editar usuario.";
 const definitions = (await screen.findByRole("heading", { name: "Datos" })).closest("section")!;
 expect(within(definitions).queryByText(hint, { ignore: "script, style, [hidden]" })).not.toBeInTheDocument();
 expect(within(definitions).getByRole("button", { name: "Más información sobre Datos" })).toHaveAccessibleDescription(hint);
});

// OT1-C (F11): the people order in the server by their name or by a datum, from the header and from «Ordenar por», last in the
// bar. The address keeps it, a datum as `sort=attribute` with its id in `sortAttributeId`; whoever lacks the datum goes last.
const zoneId = "01990000-0000-7000-8000-000000000007";
const zone = { ...attribute, id: zoneId, key: "zone", name: { es: "Zona", en: "Zone" }, position: 0 };
function mountPeople(path = "/datos-de-personas", permissions = ["formpersondata.manage", "users.read"]) {
 const requests: URLSearchParams[] = [];
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })), http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [zone, attribute] })),
  http.get("/api/forms/person-data", ({ request }) => { requests.push(new URL(request.url).searchParams); return HttpResponse.json(people); }));
 return { requests, ...renderRouteWithProviders(path) };
}
const peopleTable = async () => within((await screen.findByRole("heading", { name: "Personas" }, { timeout: 10_000 })).closest("section")!).findByRole("table");
const personHeader = (table: HTMLElement, name: string) => within(table).getByRole("columnheader", { name });
const sortedBy = (requests: URLSearchParams[]) => Object.fromEntries([...requests.at(-1)!].filter(([key]) => key.startsWith("sort")));
it("orders the people by name from the header, back on the first page and keeping the search", async () => {
 const { requests, router } = mountPeople("/datos-de-personas?page=2&search=juan");
 const table = await peopleTable();
 // Without an order chosen, by name from A to Z: its arrow and «Ordenar por» say so.
 expect(sortedBy(requests)).toEqual({ sort: "displayName" });
 expect(personHeader(table, "Persona")).toHaveAttribute("aria-sort", "ascending");
 expect(screen.getByRole("button", { name: "Ordenar por: Persona, de la A a la Z" })).toBeVisible();
 await userEvent.click(within(personHeader(table, "Persona")).getByRole("button", { name: "Persona" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "-displayName" }));
 expect(requests.at(-1)?.get("page")).toBe("1");
 const params = new URLSearchParams(router.state.location.search);
 expect(params.get("sort")).toBe("-displayName");
 expect(params.has("page")).toBe(false);
 expect(params.get("search")).toBe("juan");
 expect(personHeader(await peopleTable(), "Persona")).toHaveAttribute("aria-sort", "descending");
});
it("orders the people by a datum with its id in the address and in the request", async () => {
 const { requests, router } = mountPeople();
 let table = await peopleTable();
 await userEvent.click(within(personHeader(table, "Zona")).getByRole("button", { name: "Zona" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "attribute", sortAttributeId: zoneId }));
 expect(Object.fromEntries([...new URLSearchParams(router.state.location.search)].filter(([key]) => key.startsWith("sort")))).toEqual({ sort: "attribute", sortAttributeId: zoneId });
 table = await peopleTable();
 expect(personHeader(table, "Zona")).toHaveAttribute("aria-sort", "ascending");
 expect(personHeader(table, "Persona")).toHaveAttribute("aria-sort", "none");
 await userEvent.click(within(personHeader(table, "Zona")).getByRole("button", { name: "Zona" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "-attribute", sortAttributeId: zoneId }));
 await userEvent.click(within(personHeader(await peopleTable(), "Persona")).getByRole("button", { name: "Persona" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "displayName" }));
 expect(new URLSearchParams(router.state.location.search).has("sortAttributeId")).toBe(false);
});
it("changes the order of the people from «Ordenar por», last in the bar, which moves the arrow of the header", async () => {
 const { requests } = mountPeople();
 await peopleTable();
 const trigger = screen.getByRole("button", { name: "Ordenar por: Persona, de la A a la Z" });
 expect(within(trigger.closest<HTMLElement>('[data-slot="filter-bar"]')!).getAllByRole("button").at(-1)).toBe(trigger);
 act(() => trigger.focus());
 await userEvent.keyboard("{Enter}");
 await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "Sucursal" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "attribute", sortAttributeId: id }));
 // The list stays open: the table behind it is out of the accessibility tree until it closes.
 await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "De la Z a la A" }));
 await waitFor(() => expect(sortedBy(requests)).toEqual({ sort: "-attribute", sortAttributeId: id }));
 await userEvent.keyboard("{Escape}");
 await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
 expect(personHeader(await peopleTable(), "Sucursal")).toHaveAttribute("aria-sort", "descending");
 expect(screen.getByRole("button", { name: "Ordenar por: Sucursal, de la Z a la A" })).toHaveFocus();
});
it.each([
 ["?sort=-attribute&sortAttributeId=" + zoneId, { sort: "-attribute", sortAttributeId: zoneId }],
 ["?sort=attribute&sortAttributeId=zona", { sort: "displayName" }],
 ["?sort=secret", { sort: "displayName" }],
])("reads the order of a shared link %s", async (search, expected) => {
 const { requests } = mountPeople("/datos-de-personas" + search);
 await peopleTable();
 expect(sortedBy(requests)).toEqual(expected);
});
it("does not order the actions of a person", async () => {
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formpersondata.manage", "users.read", "users.manage"] })), http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [attribute] })), http.get("/api/forms/person-data", () => HttpResponse.json(people)));
 await act(async () => { renderWithProviders(<MemoryRouter><UserDataSectionContext.Provider value={{ Section: () => null, openUser: () => undefined }}><PersonDataPage /></UserDataSectionContext.Provider></MemoryRouter>); });
 const table = await peopleTable();
 expect(await within(table).findByRole("button", { name: "Editar a Juan Gómez" })).toBeInTheDocument();
 expect(within(personHeader(table, "Acciones")).queryByRole("button")).not.toBeInTheDocument();
 expect(within(personHeader(table, "Persona")).getByRole("button", { name: "Persona" })).toBeInTheDocument();
});
