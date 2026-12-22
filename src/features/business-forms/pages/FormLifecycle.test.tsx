import { QueryObserver } from "@tanstack/react-query";
import { readFormDetail } from "../api/response";
import { formDetailKey } from "../hooks/useFormQueries";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { notify } from "@/shared/ui/notifications";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { cellUnder } from "@/test/utils/tableCells";
import { createFormFixtureStore, fixtureFormId, fixtureLifecycle } from "@/test/visual/formFixtures";

// Opening the editor passes the 5 s while other suites run at the same time.
vi.setConfig({ testTimeout: 15_000 });
vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/ui/notifications", async () => ({ ...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"), notify: vi.fn() }));
// The first test of a file pays the editor's lazy route; loading it beforehand keeps that wait out of the tests under load.
beforeAll(async () => { await import("./FormEditorPage"); }, 60000);
let stopOverview: (() => void) | undefined;
afterEach(() => { stopOverview?.(); stopOverview = undefined; });
function setup(scenario = "forms-lifecycle", permissions = ["formtemplates.read", "formtemplates.manage", "formtemplates.publish", "formrecords.read"]) {
 const store = createFormFixtureStore("es", scenario);
 server.use(http.all("/api/forms/*", ({ request }) => store.handle(request)), http.get("/api/me", () => HttpResponse.json({ id: "actor", displayName: "Ana", email: "ana@example.com", emailConfirmed: true, phoneNumber: null, formattedPhoneNumber: null, maskedPhoneNumber: null, phoneNumberConfirmed: false, hasGoogleLogin: false, culture: "es", timeZoneId: "America/Argentina/Buenos_Aires", lastLoginAtUtc: null, roles: [], permissions })));
 return store;
}
async function openEditorMenu() {
 await screen.findByLabelText("Nombre");
 const menu = screen.getByRole("button", { name: "Acciones del formulario" });
 act(() => menu.focus()); await userEvent.keyboard("{Enter}");
 return screen.findByRole("menu");
}
beforeEach(() => { queryClient.clear(); vi.mocked(notify).mockClear(); });
it("reads incoming suggestion impact before deactivating and keeps its unsaved draft at the confirmed revision", async () => {
 const store = setup();
 store.lifecycles.set(fixtureFormId, fixtureLifecycle(1, { responseCount: 24, pendingApprovalCount: 2, nextRecordNumber: "VIS-000025" }));
 renderRouteWithProviders("/formularios/" + fixtureFormId);
 const name = await screen.findByLabelText("Nombre");
 await userEvent.click(name); await userEvent.paste(" sin guardar");
 const menu = await openEditorMenu();
 await userEvent.click(within(menu).getByRole("menuitem", { name: /Dar de baja/ }));
 const dialog = await screen.findByRole("dialog", { name: "Dar de baja «Registrar visita»" });
 expect(await within(dialog).findByText(/Registrar entrega/)).toBeVisible();
 expect(within(within(dialog).getByRole("group", { name: "Se conserva" })).getByText("Respuestas", { selector: "dt" }).nextElementSibling).toHaveTextContent(/^24$/);
 expect(store.calls.filter(call => call.method === "POST" && call.path.endsWith("/deactivation"))).toHaveLength(0);
 await userEvent.click(within(dialog).getByRole("button", { name: "Dar de baja" }));
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita sin guardar");
 expect(screen.getByText(/Lo dio de baja /)).toBeVisible();
 expect(screen.getByRole("button", { name: "Reactivar" })).toBeEnabled();
 await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
 await waitFor(() => expect(store.writes).toHaveLength(1));
 expect(store.writes[0]).toMatchObject({ expectedRevision: 2, name: { es: "Registrar visita sin guardar" } });
});
it("keeps the deactivation decision open after a failed POST and reports the cause only once by toast", async () => {
 setup(); server.use(http.post("/api/forms/definitions/:id/deactivation", () => HttpResponse.json({ code: "Test.Save", detail: "Falló esta baja." }, { status: 500 })));
 renderRouteWithProviders("/formularios/" + fixtureFormId);
 const menu = await openEditorMenu(); await userEvent.click(within(menu).getByRole("menuitem", { name: /Dar de baja/ }));
 const dialog = await screen.findByRole("dialog", { name: "Dar de baja «Registrar visita»" });
 await userEvent.click(await within(dialog).findByRole("button", { name: "Dar de baja" }));
 await waitFor(() => expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(1));
 expect(dialog).toBeInTheDocument(); expect(screen.queryByText("Falló esta baja.")).not.toBeInTheDocument();
 expect(within(dialog).getByRole("button", { name: "Dar de baja" })).toBeEnabled();
 expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita");
});
it("reactivates through the normal saved draft check and keeps the form deactivated after acceptance", async () => {
 const store = setup("forms-lifecycle-deactivated"); renderRouteWithProviders("/formularios/" + fixtureFormId);
 await screen.findByLabelText("Nombre"); await userEvent.click(screen.getByRole("button", { name: "Reactivar" }));
 const dialog = await screen.findByRole("dialog", { name: "Reactivar «Registrar visita»" });
 await userEvent.click(await within(dialog).findByRole("button", { name: "Reactivar con la versión 2" }));
 await waitFor(() => expect(store.calls.filter(call => call.method === "POST" && call.path.endsWith("/publications"))).toHaveLength(1));
 expect(screen.getByText(/Lo dio de baja /)).toBeVisible();
 // EP1-A (2026-11-06): reactivating publishes a new version, and the label says so while it goes on.
 expect(await screen.findByText("Publicando · versión 2", { exact: true })).toBeVisible();
 expect(screen.queryByText("Dado de baja · versión 1", { exact: true })).not.toBeInTheDocument();
 expect(screen.queryByRole("button", { name: "Dar de baja" })).not.toBeInTheDocument();
 expect(store.calls.filter(call => call.method === "POST" && call.path.endsWith("/deactivation"))).toHaveLength(0);
 await waitFor(()=>expect(screen.getByRole("button",{name:"Acciones del formulario"})).toHaveFocus());
});
it("names the active version in the editor header of a deactivated form", async () => {
 setup("forms-lifecycle-deactivated"); renderRouteWithProviders("/formularios/" + fixtureFormId);
 await screen.findByLabelText("Nombre");
 expect(screen.getByText("Dado de baja · versión 1", { exact: true })).toBeVisible();
});
it("does not offer deactivation without Publish and preserves an unknown response count", async () => {
 const store=setup("forms-lifecycle", ["formtemplates.read", "formtemplates.manage"]);
 store.lifecycles.set(fixtureFormId, fixtureLifecycle(1, { responseCount: null }));
 renderRouteWithProviders("/formularios"); const table = await screen.findByRole("table");
 expect(within(table).getByRole("columnheader", { name: "Respuestas" })).toBeInTheDocument();
 expect(within(table).queryByRole("button", { name: /Dar de baja/ })).not.toBeInTheDocument();
 expect(within(table).queryByRole("button", { name: /Eliminar/ })).not.toBeInTheDocument();
 const row = within(table).getAllByRole("row")[1]; expect(cellUnder(table, row, "Respuestas")).toHaveTextContent(/^—$/);
});

it("returns focus to the editor action menu after cancelling deactivation", async () => {
 setup(); renderRouteWithProviders("/formularios/"+fixtureFormId);
 const menu=await openEditorMenu(); await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/}));
 const dialog=await screen.findByRole("dialog",{name:"Dar de baja «Registrar visita»"});
 await userEvent.click(within(dialog).getByRole("button",{name:"Cancelar"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Acciones del formulario"})).toHaveFocus());
});
it("opens row reactivation in the existing editor without accepting automatically and retains its uncertain publication", async () => {
 const store=setup("forms-lifecycle-deactivated");
 server.use(http.post("/api/forms/definitions/:id/publications",()=>HttpResponse.error()));
 const {router}=renderRouteWithProviders("/formularios?publicationFilter=Deactivated");
 await userEvent.click(await screen.findByRole("button",{name:"Reactivar Registrar visita"}));
 await waitFor(()=>expect(router.state.location.pathname).toBe("/formularios/"+fixtureFormId));
 const dialog=await screen.findByRole("dialog",{name:"Reactivar «Registrar visita»"});
 expect(store.calls.filter(call=>call.method==="POST"&&call.path.endsWith("/publications"))).toHaveLength(0);
 await waitFor(()=>expect(router.state.location.state).toBeNull());
 await userEvent.click(within(dialog).getByRole("button",{name:"Cancelar"}));
 const primary=screen.getByRole("button",{name:"Reactivar"});
 await waitFor(()=>expect(primary).toHaveFocus());
 await userEvent.click(primary);
 const reopened=await screen.findByRole("dialog",{name:"Reactivar «Registrar visita»"});
 await userEvent.click(await within(reopened).findByRole("button",{name:"Reactivar con la versión 2"}));
 await screen.findByRole("button",{name:"Consultar publicación"});
 expect(screen.getByText(/Lo dio de baja /)).toBeVisible();
 expect(screen.getByText("Publicación sin confirmar",{exact:true})).toBeVisible();
});

it("waits for the current deactivated detail before consuming a row intent when an active detail was cached",async()=>{
 const store=setup("forms-lifecycle-deactivated");
 const previous=createFormFixtureStore("es","forms-lifecycle");
 const stale=readFormDetail(await(await previous.handle(new Request("http://localhost/api/forms/definitions/"+fixtureFormId))).json());
 queryClient.setQueryData(formDetailKey({actorId:"actor",culture:"es",permissions:["formtemplates.read","formtemplates.manage","formtemplates.publish","formrecords.read"]},fixtureFormId),stale);
 let release!:()=>void;const pending=new Promise<void>(resolve=>{release=resolve;});const requested=vi.fn();
 server.use(http.get("/api/forms/definitions/"+fixtureFormId,async({request})=>{requested();await pending;return store.handle(request);}));
 const {router}=renderRouteWithProviders("/formularios?publicationFilter=Deactivated");
 await userEvent.click(await screen.findByRole("button",{name:"Reactivar Registrar visita"}));
 await waitFor(()=>expect(requested).toHaveBeenCalledOnce());
 expect(router.state.location.state).toEqual({reactivateFormId:fixtureFormId});
 expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
 release();
 await screen.findByRole("dialog",{name:"Reactivar «Registrar visita»"});
 await waitFor(()=>expect(router.state.location.state).toBeNull());
 expect(store.calls.filter(call=>call.method==="POST"&&call.path.endsWith("/publications"))).toHaveLength(0);
});

it("shows the last open send expiry in the profile time zone only when supplied",async()=>{
 const store=setup();store.lifecycles.set(fixtureFormId,fixtureLifecycle(1,{lastOpenSessionExpiresAtUtc:"2026-10-21T18:00:00Z"}));
 renderRouteWithProviders("/formularios/"+fixtureFormId);
 const menu=await openEditorMenu();await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/}));
 const dialog=await screen.findByRole("dialog",{name:"Dar de baja «Registrar visita»"});
 expect(await within(dialog).findByText("En WhatsApp no se deshace. El último envío abierto vence el 21/10/2026, 15:00; después se deprecan sus Flows. Para volver a usarlo, se reactiva con una versión nueva.")).toBeVisible();
 expect(within(dialog).queryByText("2026-10-21T18:00:00Z")).not.toBeInTheDocument();
});

it.each(["Pending","Uncertain","Deprecated","NeedsAttention"] as const)("shows authoritative %s in the deactivated list and omits it from active rows",async state=>{
 const store=setup("forms-lifecycle-deactivated");
 store.lifecycles.set(fixtureFormId,fixtureLifecycle(1,{deactivatedAtUtc:"2026-10-20T12:00:00Z",deprecationState:state,lastOpenSessionExpiresAtUtc:state==="Pending"?"2026-10-22T18:00:00Z":null,deprecatedAtUtc:state==="Deprecated"?"2026-10-21T18:00:00Z":null}));
 const view=renderRouteWithProviders("/formularios?publicationFilter=Deactivated");
 const table=await screen.findByRole("table");
 // How the withdrawal goes in WhatsApp and its date, each in its own column (UD2).
 const row=(await within(table).findByRole("link",{name:"Registrar visita"})).closest("tr")!;
 expect(cellUnder(table,row,"Estado")).toHaveTextContent({Pending:/^Pendiente$/,Uncertain:/^Sin confirmar$/,NeedsAttention:/^Requiere atención$/,Deprecated:/^Deprecado$/}[state]);
 expect(cellUnder(table,row,"Deprecación")).toHaveTextContent(state==="Pending"?/^22\/10\/2026, 15:00$/:state==="Deprecated"?/^21\/10\/2026, 15:00$/:/^—$/);
 expect(cellUnder(table,row,"Versión activa")).toHaveTextContent(/^1$/);
 expect(within(table).queryByText(/· versión/)).not.toBeInTheDocument();
 view.unmount();queryClient.clear();
 store.lifecycles.set(fixtureFormId,fixtureLifecycle(1,{deprecationState:state,lastOpenSessionExpiresAtUtc:state==="Pending"?"2026-10-22T18:00:00Z":null,deprecatedAtUtc:state==="Deprecated"?"2026-10-21T18:00:00Z":null}));
 renderRouteWithProviders("/formularios");
 const active=await screen.findByRole("table");
 expect(within(active).queryByText(/^(Pendiente|Sin confirmar|Requiere atención|Deprecado)$/)).not.toBeInTheDocument();
 expect(within(active).queryByRole("columnheader",{name:"Deprecación"})).not.toBeInTheDocument();
});
it("omits WhatsApp deprecation claims from the impact preview when the channel has no confirmed Flows",async()=>{
 const store=setup();store.lifecycles.set(fixtureFormId,fixtureLifecycle(1,{deprecationState:null,deprecatedAtUtc:null,lastOpenSessionExpiresAtUtc:null}));
 renderRouteWithProviders("/formularios/"+fixtureFormId);
 const menu=await openEditorMenu();await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/}));
 const dialog=await screen.findByRole("dialog",{name:"Dar de baja «Registrar visita»"});
 await within(dialog).findByText(/Registrar entrega/);
 expect(within(dialog).queryByText("Envíos abiertos y WhatsApp")).not.toBeInTheDocument();
 expect(within(dialog).queryByText(/se deprecan sus Flows/)).not.toBeInTheDocument();
});

for (const source of ["row", "editor"] as const) {
 it("refreshes the observed overview after deactivation from the " + source, async () => {
  const store=setup(); const navigation=vi.fn();
  // Synthetic observed projection; the decoder and exported HTTP contracts are tested separately.
  const observer = new QueryObserver(queryClient, { queryKey: ["form-overview", "actor:es:formrecords.read,formtemplates.manage,formtemplates.publish,formtemplates.read", { state: "Active" }], gcTime: 0, queryFn: async () => {
    navigation(); const exists = store.definitions.has(fixtureFormId); const inactive = !!store.lifecycles.get(fixtureFormId)?.deactivatedAtUtc;
    const active = exists && !inactive;
    return { forms: { items: active ? [{ id: fixtureFormId, name: "Registrar visita", prefix: "VIS", deactivatedAtUtc: null, pendingApprovalCount: null, responseCount: 0, lastResponse: null }] : [], page: 1, pageSize: 20, totalCount: active ? 1 : 0, totalPages: active ? 1 : 0, hasPrevious: false, hasNext: false },
      filterCounts: { active: active ? 1 : 0, deactivated: exists && inactive ? 1 : 0, deactivatedPending: null } };
  } });
  stopOverview = observer.subscribe(() => {});
  renderRouteWithProviders(source==="row"?"/formularios":"/formularios/"+fixtureFormId);
  await waitFor(()=>expect(navigation).toHaveBeenCalledOnce());
  if(source==="row") await userEvent.click(await screen.findByRole("button",{name:"Dar de baja Registrar visita"}));
  else { const menu=await openEditorMenu();await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/})); }
  const dialog=await screen.findByRole("dialog",{name:"Dar de baja «Registrar visita»"});
  await userEvent.click(await within(dialog).findByRole("button",{name:"Dar de baja"}));
  await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await waitFor(()=>expect(navigation).toHaveBeenCalledTimes(2));
  const nav=queryClient.getQueryCache().getAll().find(query=>query.queryKey[0]==="form-overview");
  expect(nav?.state.data).toMatchObject({forms:{items:[],totalCount:0},filterCounts:{active:0,deactivated:1}});
  if(source==="row") {expect(screen.queryByRole("link",{name:"Registrar visita"})).not.toBeInTheDocument();expect(screen.getByRole("button",{name:"Estado Activos"})).toBeVisible();await waitFor(()=>expect(screen.getByRole("searchbox")).toHaveFocus());}
 });
}

it("refreshes observed deactivation without adopting its revision or losing an unsaved draft",async()=>{
 const store=setup();const writes=vi.fn();
 server.use(http.post("/api/forms/definitions/:id/deactivation",async({request})=>{await store.handle(request);return HttpResponse.error();}),http.put("/api/forms/definitions/:id/draft",async({request})=>{writes(await request.clone().json());return store.handle(request);}));
 renderRouteWithProviders("/formularios/"+fixtureFormId);const name=await screen.findByLabelText("Nombre");await userEvent.click(name);await userEvent.paste(" privado");const menu=await openEditorMenu();await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/}));const dialog=await screen.findByRole("dialog");await userEvent.click(await within(dialog).findByRole("button",{name:"Dar de baja"}));
 await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());expect(screen.getByText(/Lo dio de baja /)).toBeVisible();expect(name).toHaveValue("Registrar visita privado");expect(vi.mocked(notify).mock.calls.some(([notice])=>notice.kind==="success")).toBe(false);
 await userEvent.click(screen.getByRole("button",{name:"Guardar borrador"}));await waitFor(()=>expect(writes).toHaveBeenCalledOnce());expect(writes).toHaveBeenCalledWith(expect.objectContaining({expectedRevision:1,name:expect.objectContaining({es:"Registrar visita privado"})}));expect(await screen.findByRole("button",{name:"Revisar"})).toBeVisible();
});
it("routes a deactivation revision conflict to explicit draft review without replacing private edits",async()=>{
 const store=setup();server.use(http.post("/api/forms/definitions/:id/deactivation",()=>{const definition=store.definitions.get(fixtureFormId)!;store.definitions.set(fixtureFormId,{...definition,revision:2});return HttpResponse.json({code:"Forms.Draft.RevisionConflict"},{status:409});}));
 renderRouteWithProviders("/formularios/"+fixtureFormId);const name=await screen.findByLabelText("Nombre");await userEvent.click(name);await userEvent.paste(" privado");const menu=await openEditorMenu();await userEvent.click(within(menu).getByRole("menuitem",{name:/Dar de baja/}));const dialog=await screen.findByRole("dialog");await userEvent.click(await within(dialog).findByRole("button",{name:"Dar de baja"}));await userEvent.click(await within(dialog).findByRole("button",{name:"Revisar"}));
 await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());expect(name).toHaveValue("Registrar visita privado");expect(screen.getByRole("button",{name:"Guardar borrador"})).toBeDisabled();expect(screen.getByRole("button",{name:"Revisar"})).toBeVisible();
});

it("applies the server Publish capability consistently to the main action and lifecycle menu",async()=>{
 const store=setup("forms-lifecycle-deactivated");store.lifecycles.set(fixtureFormId,{...store.lifecycles.get(fixtureFormId)!,responseCount:0,canDelete:true,deletionUnavailableReason:null});server.use(http.get("/api/forms/definitions/:id",async({request})=>{const result=await(await store.handle(request)).json() as ReturnType<typeof readFormDetail>;return HttpResponse.json({...result,publication:{...result.publication,currentOperation:null},capabilities:{...result.capabilities,canPublish:false}});}));
 renderRouteWithProviders("/formularios/"+fixtureFormId);await screen.findByLabelText("Nombre");expect(screen.queryByRole("button",{name:"Reactivar"})).not.toBeInTheDocument();const menu=await openEditorMenu();expect(within(menu).queryByRole("menuitem",{name:/Reactivar/})).not.toBeInTheDocument();expect(within(menu).getByRole("menuitem",{name:/Eliminar/})).toBeInTheDocument();
});
it("puts «Carpetas…» first in the editor ⋮ and returns the focus to ⋮ when its dialog closes (AC1-A, CP2-A)", async () => {
 setup(); renderRouteWithProviders("/formularios/" + fixtureFormId);
 await screen.findByLabelText("Nombre");
 expect(screen.queryByRole("button", { name: "Carpetas…" })).not.toBeInTheDocument();
 const menu = await openEditorMenu();
 const first = within(menu).getAllByRole("menuitem")[0];
 expect(first).toHaveTextContent("Carpetas…");
 await userEvent.keyboard("{Home}"); await waitFor(() => expect(first).toHaveFocus());
 await userEvent.keyboard("{Enter}");
 expect(await screen.findByRole("dialog", { name: "Carpetas de «Registrar visita»" })).toBeVisible();
 await userEvent.keyboard("{Escape}");
 await waitFor(() => expect(screen.getByRole("button", { name: "Acciones del formulario" })).toHaveFocus());
});
it("saves «Ícono…» from the editor ⋮ outside the draft and opens it again with the saved one (IW1-B)", async () => {
 setup(); server.use(http.put(`/api/forms/definitions/${fixtureFormId}/icon`, async ({ request }) => HttpResponse.json({ icon: (await request.json() as { icon: string }).icon })));
 renderRouteWithProviders("/formularios/" + fixtureFormId);
 const name = await screen.findByLabelText("Nombre"); await userEvent.type(name, " nueva");
 await userEvent.click(within(await openEditorMenu()).getByRole("menuitem", { name: "Ícono…" }));
 const dialog = await screen.findByRole("dialog", { name: /^Ícono de «/ });
 await userEvent.click(await within(dialog).findByRole("radio", { name: "martillo", hidden: true }));
 await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toMatch(/ nueva$/);
 await userEvent.click(within(await openEditorMenu()).getByRole("menuitem", { name: "Ícono…" }));
 expect(await within(await screen.findByRole("dialog", { name: /^Ícono de «/ })).findByRole("radio", { name: "martillo", hidden: true })).toBeChecked();
});
it("leaves «Carpetas…» and «Ícono…» out of the editor ⋮ for whoever cannot manage forms", async () => {
 setup("forms-lifecycle", ["formtemplates.read", "formtemplates.publish", "formrecords.read"]); renderRouteWithProviders("/formularios/" + fixtureFormId);
 const menu = await openEditorMenu();
 expect(within(menu).getByRole("menuitem", { name: /Dar de baja/ })).toBeInTheDocument();
 expect(within(menu).queryByRole("menuitem", { name: /Carpetas…|Ícono…/ })).not.toBeInTheDocument();
});
