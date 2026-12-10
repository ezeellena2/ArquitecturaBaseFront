import realPublishedList from "@/test/fixtures/forms-http/published/list-es.json";
import realFailedDetail from "@/test/fixtures/forms-http/failed/detail-es.json";
import realFailedStatus from "@/test/fixtures/forms-http/failed/status-es.json";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/shared/i18n";
import { queryClient } from "@/shared/api/queryClient";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { cellUnder } from "@/test/utils/tableCells";
import { formatDateInZone } from "@/shared/lib/dateTime";
import { server } from "@/test/mocks/server";
import { createFormFixtureStore, fixtureFormId, fixtureLifecycle } from "@/test/visual/formFixtures";
import { notify } from "@/shared/ui/notifications";

// The editor cases pass the 5 s while other suites run at the same time.
vi.setConfig({ testTimeout: 15_000 });

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/ui/notifications", async () => ({ ...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"), notify: vi.fn() }));
// These cases verify complete draft values; pasting avoids a full-page render for every character.
async function pasteText(control: HTMLElement, text: string) {
  const user = userEvent.setup();
  await user.click(control);
  await user.paste(text);
}
// The menu language is the account's: a translation is edited with the menu in that language.
function setup(scenario = "", permissions = ["formtemplates.read", "formtemplates.manage"], culture: "es" | "en" = "es") {
  const store = createFormFixtureStore("es", scenario);
  server.use(http.all("/api/forms/*", ({ request }) => store.handle(request)),
    http.get("/api/me", () => Response.json({ id: "actor", displayName: "Ana", email: "ana@example.com", emailConfirmed: true,
      phoneNumber: null, formattedPhoneNumber: null, maskedPhoneNumber: null, phoneNumberConfirmed: false, hasGoogleLogin: false,
      culture, timeZoneId: "America/Argentina/Buenos_Aires", lastLoginAtUtc: null, roles: [], permissions })));
  return store;
}
beforeEach(() => { queryClient.clear(); vi.mocked(notify).mockClear(); });
// The state of the forms is the button of the bar of the only piece to choose (2026-11-22): «Estado» and the chosen one, and its
// list without counts. With the keyboard, for the known mismatch of userEvent with the `pointerdown` of Radix.
async function openStates(current = "Activos") {
  const trigger = await screen.findByRole("button", { name: `Estado ${current}` });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox", { name: "Estado" });
}
async function chooseState(option: string, current?: string) {
  await userEvent.click(within(await openStates(current)).getByRole("option", { name: option }));
}
afterEach(async () => { await act(() => i18n.changeLanguage("es")); });
describe("Forms routes", () => {
  it("closes confirmation as acceptance starts and shows progress instead of a misleading Cancel action", async () => {
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    let release: () => void = () => {};
    const pending = new Promise<void>(resolve => { release = resolve; });
    server.use(http.post("/api/forms/definitions/:id/publications", async ({ request }) => { await pending; return store.handle(request); }));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    // The first test of the file pays the screen's lazy load: with other suites running it takes longer than the usual second.
    await screen.findByLabelText("Nombre", {}, { timeout: 15000 });
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Aceptando publicación…", { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText("Prefijo de numeración")).toHaveAttribute("readonly");
    release();
    await screen.findByText("Publicando · versión 1", { exact: true });
  }, 30000);

  it("routes a publication revision conflict to explicit draft review with one feedback owner", async () => {
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    let accepts = 0;
    server.use(http.post("/api/forms/definitions/:id/publications", () => {
      accepts++;
      const old = store.definitions.get(fixtureFormId)!;
      store.definitions.set(fixtureFormId, { ...old, revision: 2, name: { ...old.name, es: "Otra persona guardó" } });
      return Response.json({ code: "Forms.Draft.RevisionConflict", traceId: "publication-conflict" }, { status: 409 });
    }));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Nombre");
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
    const review = await screen.findByRole("button", { name: "Revisar" });
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita");
    expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
    await userEvent.click(review);
    const comparison = await screen.findByRole("dialog", { name: "Revisión del borrador" });
    expect(within(comparison).getByText("Otra persona guardó", { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita");
    expect(accepts).toBe(1);
    expect(vi.mocked(notify).mock.calls.filter(([message]) => message.description?.includes("publication-conflict"))).toHaveLength(1);
  });

  it("accepts a saved version with Publish and no Manage, while 202 remains pending", async () => {
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.publish"]);
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Nombre");
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
    await screen.findByText("Publicando · versión 1", { exact: true });
    expect(screen.queryByText("Publicado · versión 1")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Prefijo de numeración")).toHaveAttribute("readonly");
    expect(store.definitions.get(fixtureFormId)?.prefixLocked).toBe(true);
    expect(store.definitions.get(fixtureFormId)?.revision).toBe(1);
    expect(store.calls.filter(call => call.path.endsWith("/publications") && call.method === "POST")).toHaveLength(1);
    expect(store.calls.filter(call => call.method === "PUT")).toHaveLength(0);
  });
  // EP1-A (2026-11-06): while it goes on there is nothing to consult by hand; the app consults on its own and the label changes.
  it("shows confirmed progression while preserving a newer unsaved draft", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
    const store = setup("forms-publication-progress", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Nombre");
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
    await screen.findByText("Publicando · versión 1", { exact: true });
    expect(screen.queryByRole("button", { name: "Consultar publicación" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Enviada a WhatsApp|sigue activa/)).not.toBeInTheDocument();
    await pasteText(screen.getByLabelText("Nombre"), " nuevo borrador");
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await waitFor(() => expect(store.calls.filter(call => call.method === "GET" && call.path.includes("/publications/"))).toHaveLength(1));
    expect(screen.getByText("Publicando · versión 1", { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita nuevo borrador");
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    await screen.findByText("Publicado · versión 1", { exact: true });
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita nuevo borrador");
    expect(screen.getByLabelText("Prefijo de numeración")).toHaveValue("VIS");
    expect(store.definitions.get(fixtureFormId)?.revision).toBe(1);
    expect(store.calls.filter(call => call.path.endsWith("/publications") && call.method === "POST")).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });
  it("checks the newly saved revision after an explicit Save without accepting automatically", async () => {
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await pasteText(await screen.findByLabelText("Nombre"), " editado");
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const first = await screen.findByRole("dialog", { name: "Primero guardá los cambios" });
    await userEvent.click(within(first).getByRole("button", { name: "Guardar borrador" }));
    const checked = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
    await waitFor(() => expect(within(checked).getByRole("button", { name: "Publicar versión 1" })).toBeEnabled());
    expect(store.definitions.get(fixtureFormId)?.revision).toBe(2);
    expect(store.calls.filter(call => call.path.endsWith("/publication-checks"))).toHaveLength(1);
    expect(store.calls.filter(call => call.path.endsWith("/publications"))).toHaveLength(0);
    await userEvent.click(within(checked).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita editado");
  });

  it("allows the original with Read and Publish without offering translation editing", async () => {
    // With the menu in English, only the missing Manage permission withholds the completion action.
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.publish"], "en");
    await act(() => i18n.changeLanguage("en"));
    const current = store.definitions.get(fixtureFormId)!;
    store.definitions.set(current.id, { ...current, draft: { ...current.draft, fields: current.draft.fields.map(field => field.type === "longText" ? { ...field, help: { es: "Contá lo que pasó." } } : field) } });
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Name");
    await userEvent.click(screen.getByRole("button", { name: "Publish on WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish version 1 on WhatsApp" });
    // What is missing in English has its own row of «What is published» (DL, 2026-11-11).
    expect((await within(dialog).findByText("Without English", { selector: "dt" })).nextElementSibling).toHaveTextContent(/^1 text missing/);
    expect(within(dialog).getByRole("button", { name: "What is missing in English" })).toHaveAccessibleDescription(/Notes · help/);
    expect(within(dialog).getByRole("button", { name: "Publish version 1" })).toBeEnabled();
    expect(within(dialog).queryByRole("button", { name: "Complete English" })).not.toBeInTheDocument();
    expect(store.calls.filter(call => call.path.endsWith("/publication-checks"))).toHaveLength(1);
    expect(store.writes).toHaveLength(0);
  });
  it("returns from optional translation completion to its exact control in the menu language without changing the draft", async () => {
    const store = setup("forms-publication-ready", ["formtemplates.read", "formtemplates.publish", "formtemplates.manage"], "en");
    await act(() => i18n.changeLanguage("en"));
    const current = store.definitions.get(fixtureFormId)!;
    store.definitions.set(current.id, { ...current, draft: { ...current.draft, fields: current.draft.fields.map(field => field.type === "longText" ? { ...field, help: { es: "Contá lo que pasó." } } : field) } });
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Name");
    await userEvent.click(screen.getByRole("button", { name: "Publish on WhatsApp" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByRole("button", { name: "Complete English" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Help for the employee (optional)")).toHaveFocus());
    expect(screen.getByLabelText("Help for the employee (optional)")).toHaveValue("");
    expect(screen.getByLabelText("Help for the employee (optional)")).toHaveAccessibleDescription("Original (Spanish): Contá lo que pasó.");
    expect(store.writes).toHaveLength(0);
    expect(store.definitions.get(current.id)?.revision).toBe(current.revision);
  });
  it("requires a saved draft before checking and never saves merely by opening publication", async () => {
    const store = setup("", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    let checks = 0;
    server.use(http.post("/api/forms/definitions/:id/publication-checks", () => { checks++; return Response.json({}); }));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await pasteText(await screen.findByLabelText("Nombre"), " editado");
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Primero guardá los cambios" });
    expect(within(dialog).getByRole("button", { name: "Guardar borrador" })).toBeEnabled();
    expect(checks).toBe(0);
    expect(store.calls.filter(call => call.method === "PUT" || call.method === "POST")).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar visita editado");
  });

  it("edits the translation in the menu language without substituting original text or changing identities", async () => {
    const store = setup("", undefined, "en");
    await act(() => i18n.changeLanguage("en"));
    const original = store.definitions.get(fixtureFormId)!;
    store.definitions.set(fixtureFormId, { ...original, name: { es: original.name.es, en: "" }, draft: { ...original.draft, fields: original.draft.fields.map(q => q.type === "decimal" ? { ...q, label: { ...q.label, en: "" } } : q) } });
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    const name = await screen.findByLabelText("Name");
    expect(name).toHaveValue("");
    expect(name).toHaveAttribute("placeholder", "Untranslated");
    expect(screen.getByLabelText("Numbering prefix")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Numbering prefix")).toHaveAccessibleDescription("The prefix is shared. Edit it in the original language.");
    expect(screen.getByText(/Number with decimals · Required · 1 untranslated/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Importe cobrado" }));
    expect(screen.getByLabelText("Question")).toHaveValue("");
    expect(screen.getByText("Original (Spanish): Importe cobrado")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Preview" })).getByRole("radio", { name: "No" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Preview" })).getByRole("radio", { name: "Sí" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Preview" })).queryByRole("radio", { name: "Yes" })).not.toBeInTheDocument();
    await pasteText(name, "Visit report");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(store.definitions.get(fixtureFormId)?.revision).toBe(2));
    const saved = store.definitions.get(fixtureFormId)!;
    expect(saved.name).toEqual({ es: "Registrar visita", en: "Visit report" });
    expect(saved.draft.culture).toBe("es");
    expect(saved.draft.fields.find(q => q.type === "decimal")?.label).toEqual({ es: "Importe cobrado", en: "" });
    expect(saved.draft.fields.find(q => q.type === "longText")?.help).toEqual({ es: "Contá lo que pasó." });
    expect(saved.draft.fields.map(q => q.fieldId)).toEqual(original.draft.fields.map(q => q.fieldId));
  });
  it("shows an error of the original under the translated field, with focus and without an extra toast", async () => {
    setup("", undefined, "en");
    await act(() => i18n.changeLanguage("en"));
    server.use(http.put("/api/forms/definitions/:id/draft", () => Response.json({ code: "Validation.Failed", errors: { "name.es": ["Ingresá un nombre original."] } }, { status: 400 })));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    const name = await screen.findByLabelText("Name");
    await pasteText(screen.getByRole("textbox", { name: "When the assistant offers it" }), "When visiting a customer");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(name).toHaveAccessibleDescription("In Spanish: Ingresá un nombre original."));
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveValue("Register visit");
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
  });
  it("keeps visible validation at the field and reports an unmapped error once with its trace", async () => {
    setup();
    server.use(http.put("/api/forms/definitions/:id/draft", () => Response.json({
      code: "Validation.Failed", traceId: "trace-form", errors: {
        "draft.fields[0].label.es": ["Ingresá la pregunta."],
        "draft.fields[0].fieldId": ["La identidad no está disponible."],
      },
    }, { status: 400 })));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await pasteText(await screen.findByLabelText("Nombre"), " editado");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    expect(await screen.findByText("Ingresá la pregunta.")).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(1));
    expect(vi.mocked(notify).mock.calls.find(([notice]) => notice.kind === "error")?.[0]).toMatchObject({ description: "Código para reportar: trace-form" });
    expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeEnabled();
  });
  it("reports a failed detail load once while keeping a recovery surface", async () => {
    setup();
    server.use(http.get("/api/forms/definitions/:id", () => Response.json({ code: "General.Unexpected", traceId: "trace-read" }, { status: 500 })));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    expect(await screen.findByText("No pudimos cargar el formulario.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(1));
  });

  it("creates nothing before save, confirms once, remains in the editor and rereads the saved record", async () => {
    const store = setup("forms-empty");
    const { router } = renderRouteWithProviders("/formularios/nuevo");
    await screen.findByLabelText("Nombre");
    expect(store.calls.filter(call => call.method === "POST")).toHaveLength(0);
    await pasteText(screen.getByLabelText("Nombre"), "Registrar entrega");
    expect(screen.getByLabelText("Prefijo de numeración")).toHaveValue("ENT");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/formularios\/0199/));
    expect(await screen.findByLabelText("Nombre")).toHaveValue("Registrar entrega");
    expect(store.calls.filter(call => call.method === "POST")).toHaveLength(1);
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "success")).toHaveLength(1);
    await act(() => router.navigate("/formularios"));
    await screen.findByRole("table");
    await userEvent.click(within(screen.getByRole("table")).getByRole("link", { name: "Registrar entrega" }));
    expect(await screen.findByLabelText("Nombre")).toHaveValue("Registrar entrega");
    expect(store.calls.some(call => call.method === "GET" && call.path.includes("/definitions/0199"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Publicar en WhatsApp" })).not.toBeInTheDocument();
  });
  it("keeps the lifecycle filter in the URL", async () => {
    setup();
    const { router } = renderRouteWithProviders("/formularios");
    await screen.findByRole("table");
    expect(screen.getByRole("columnheader", { name: "Respuestas" })).toBeInTheDocument();
    await chooseState("Publicados");
    await waitFor(() => expect(router.state.location.search).toContain("publicationFilter=Published"));
    expect(screen.getByRole("button", { name: "Estado Publicados" })).toHaveFocus();
    expect(await screen.findByText("Sin coincidencias")).toBeInTheDocument();
    expect(screen.queryByText("Respuestas", { exact: true })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
  it("preserves a draft through conflict and requires explicit decisions without an automatic write", async () => {
    const store = setup("forms-conflict");
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await userEvent.clear(await screen.findByLabelText("Nombre"));
    await pasteText(screen.getByLabelText("Nombre"), "Mis cambios");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    // The pending review is its own titled surface, with Review in its band.
    const pending = await screen.findByRole("region", { name: "Revisión del borrador" });
    await userEvent.click(within(within(pending).getByRole("heading", { name: "Revisión del borrador" }).parentElement!).getByRole("button", { name: "Revisar" }));
    const review = await screen.findByRole("dialog", { name: "Revisión del borrador" });
    expect(within(review).getByRole("cell", { name: "Mis cambios" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Mis cambios");
    await userEvent.click(within(review).getByRole("button", { name: "Conservar mis cambios" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Cambios de la otra revisión para revisar")).toBeInTheDocument();
    // The changes speak for themselves: no note on what the choices did not save (2026-10-31).
    expect(screen.queryByText(/Ninguna opción guarda/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Mis cambios");
    expect(store.calls.filter(call => call.method === "PUT")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() => expect(store.definitions.get(fixtureFormId)?.revision).toBe(3));
    expect(store.definitions.get(fixtureFormId)?.name.es).toBe("Mis cambios");
  });
  // «Usar borrador actual» leaves nothing to save, so «Guardar borrador» is off: the focus goes to a usable control, not to body.
  it("returns the focus to a usable control after using the current draft from the review", async () => {
    setup("forms-conflict");
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await userEvent.clear(await screen.findByLabelText("Nombre"));
    await pasteText(screen.getByLabelText("Nombre"), "Mis cambios");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    const pending = await screen.findByRole("region", { name: "Revisión del borrador" });
    await userEvent.click(within(within(pending).getByRole("heading", { name: "Revisión del borrador" }).parentElement!).getByRole("button", { name: "Revisar" }));
    const review = await screen.findByRole("dialog", { name: "Revisión del borrador" });
    await userEvent.click(within(review).getByRole("button", { name: "Usar borrador actual" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(document.activeElement).not.toBeNull();
    expect((document.activeElement as HTMLElement).matches(":disabled")).toBe(false);
  });
  it("keeps a confirmed locked prefix selectable and readonly even with no active publication", async () => {
    setup("forms-prefix");
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    const prefix = await screen.findByLabelText("Prefijo de numeración");
    expect(prefix).toHaveAttribute("readonly"); expect(prefix).not.toBeDisabled();
    // Why it cannot change is the tooltip of the lock next to its label and the description of the field, not a text under it.
    const reason = "El prefijo quedó fijo cuando se aceptó la primera publicación, aunque después no se haya completado.";
    expect(prefix).toHaveAccessibleDescription(reason);
    expect(screen.getAllByText(reason).every(node => node.closest("[hidden]"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Más información sobre Prefijo de numeración" })).not.toBeInTheDocument();
    await userEvent.hover(screen.getByRole("button", { name: reason }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
    // The locked prefix does not lock the draft: the rest is still edited and saved.
    await pasteText(screen.getByLabelText("Nombre"), " editado");
    expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeEnabled();
  });
  it("does not interpret a missing receipt as rollback and recovers without creating another form", async () => {
    const store = setup("forms-uncertain");
    renderRouteWithProviders("/formularios/nuevo");
    await pasteText(await screen.findByLabelText("Nombre"), "Registrar entrega");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await userEvent.click(await screen.findByRole("button", { name: "Consultar guardado" }));
    const replay = await screen.findByRole("button", { name: "Repetir el mismo intento" });
    expect(replay).toBeEnabled(); expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled();
    expect(screen.getByLabelText("Nombre")).toHaveValue("Registrar entrega");
    await userEvent.click(screen.getByRole("button", { name: "Consultar guardado" }));
    await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.kind === "success")).toBe(true));
    expect(store.calls.filter(call => call.method === "POST")).toHaveLength(1);
  });
  it("keeps the editor status to the form state while there are unsaved changes", async () => {
    setup("forms-uncertain");
    renderRouteWithProviders("/formularios/nuevo");
    await pasteText(await screen.findByLabelText("Nombre"), "Registrar entrega");
    // The status beside the title is the form's state; unsaved changes and an unconfirmed save are not states of the form.
    const status = () => screen.getByRole("heading", { level: 1, name: "Registrar entrega" }).parentElement!;
    expect(status()).toHaveTextContent("Borrador");
    expect(status()).not.toHaveTextContent("Cambios sin guardar");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    const unconfirmed = await screen.findByRole("region", { name: "Guardado sin confirmar" });
    expect(status()).toHaveTextContent("Borrador");
    expect(status()).not.toHaveTextContent("Guardado sin confirmar");
    // The unconfirmed save is its own surface, with its actions in the band beside its title.
    const band = within(unconfirmed).getByRole("heading", { name: "Guardado sin confirmar" }).parentElement!;
    expect(within(band).getByRole("button", { name: "Consultar guardado" })).toBeInTheDocument();
    expect(within(unconfirmed).getByText("No pudimos confirmar el guardado. Consultá antes de volver a guardar.")).toBeInTheDocument();
  });
  it("enables Save draft on a saved form only while it has changes, and on a new form from the start", async () => {
    const store = setup();
    const { unmount } = renderRouteWithProviders("/formularios/" + fixtureFormId);
    const name = await screen.findByLabelText("Nombre");
    // An enabled Save is what says there are unsaved changes: with nothing to save it stays off.
    const save = () => screen.getByRole("button", { name: "Guardar borrador" });
    expect(save()).toBeDisabled();
    await pasteText(name, " editado");
    expect(save()).toBeEnabled();
    await userEvent.click(save());
    await waitFor(() => expect(store.calls.filter(call => call.method === "PUT")).toHaveLength(1));
    await waitFor(() => expect(save()).toBeDisabled());
    unmount();
    // Nothing exists before the first save, so a new form can be saved as it is (and is validated on the attempt).
    renderRouteWithProviders("/formularios/nuevo");
    await screen.findByLabelText("Nombre");
    expect(save()).toBeEnabled();
  });
  it("leads Save to an invalid file range without a request", async () => {
    const store = setup("forms-files");
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Nombre");
    await userEvent.click(screen.getByRole("button", { name: "Editar Fotos de la obra" }));
    await userEvent.clear(screen.getByRole("spinbutton", { name: "Máximo" }));
    expect(screen.getByRole("spinbutton", { name: "Máximo" })).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(screen.queryByRole("spinbutton", { name: "Máximo" })).not.toBeInTheDocument();
    // Save stays enabled: trying it opens the question with the range and focuses its first marked control, without sending.
    const save = screen.getByRole("button", { name: "Guardar borrador" });
    expect(save).toBeEnabled();
    await userEvent.click(save);
    const minimum = await screen.findByRole("spinbutton", { name: "Mínimo" });
    await waitFor(() => expect(minimum).toHaveFocus());
    expect(minimum).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("spinbutton", { name: "Máximo" })).toHaveValue(null);
    expect(store.writes).toHaveLength(0);
    expect(store.calls.filter(call => call.method === "PUT")).toHaveLength(0);
  });
  it("sends Save for an optional multiple question without options and shows the server error under its options", async () => {
    setup();
    let sent = 0;
    server.use(http.post("/api/forms/definitions", () => { sent++; return HttpResponse.json({ code: "Validation.Failed", errors: { "draft.fields[0].options": ["Agregá entre 1 y 20 opciones."] } }, { status: 400 }); }));
    renderRouteWithProviders("/formularios/nuevo");
    await pasteText(await screen.findByLabelText("Nombre"), "Registrar entrega");
    await userEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }));
    await pick(/^Tipo de respuesta /, "Elegir de una lista");
    await userEvent.click(screen.getByRole("checkbox", { name: "Permitir elegir varias" }));
    await userEvent.click(screen.getByRole("button", { name: "Quitar Opción 1" }));
    expect(screen.queryByRole("textbox", { name: "Opción 1" })).not.toBeInTheDocument();
    // The own option count is not a marked range: like a single choice without options, Save sends and the error stays under the options.
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Agregá entre 1 y 20 opciones.");
    expect(sent).toBe(1);
  });
  it("offers Save in the publication dialog with an invalid file range and leads it to the marked control without a request", async () => {
    const store = setup("forms-files", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await screen.findByLabelText("Nombre");
    await userEvent.click(screen.getByRole("button", { name: "Editar Fotos de la obra" }));
    await userEvent.clear(screen.getByRole("spinbutton", { name: "Máximo" }));
    await userEvent.click(screen.getByRole("button", { name: "Listo" }));
    await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
    const dialog = await screen.findByRole("dialog", { name: "Primero guardá los cambios" });
    // Save is not hidden by the range: like the one in the header, it closes the dialog, opens the question and focuses its marked control.
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const minimum = await screen.findByRole("spinbutton", { name: "Mínimo" });
    await waitFor(() => expect(minimum).toHaveFocus());
    expect(minimum).toHaveAttribute("aria-invalid", "true");
    expect(store.writes).toHaveLength(0);
  });
  it("tells the wait after a 429 as the reason of the disabled check, without a text above the page", async () => {
    setup();
    server.use(http.put("/api/forms/definitions/:id/draft", () => HttpResponse.json({ code: "RateLimit.Exceeded", retryAfter: 30 }, { status: 429 })));
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    await pasteText(await screen.findByLabelText("Nombre"), " editado");
    await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    const check = await screen.findByRole("button", { name: "Consultar guardado" });
    expect(check).toHaveAttribute("aria-disabled", "true");
    expect(check).toHaveAccessibleDescription(/^Esperá \d+ segundos para volver a intentar\.$/);
    // The wait is only the reason of the control: nothing is drawn as a paragraph on the page.
    expect(screen.getAllByText(/Esperá \d+ segundos para volver a intentar\./).every(node => node.closest("[hidden]"))).toBe(true);
  });
  it("tells the question limit as the reason of the disabled Add question, without a text under the list", async () => {
    const store = setup();
    const current = store.definitions.get(fixtureFormId)!;
    const fieldId = (index: number) => "01990000-0000-7000-8000-" + String(100 + index).padStart(12, "0");
    store.definitions.set(fixtureFormId, { ...current, draft: { ...current.draft, fields: Array.from({ length: 40 }, (_, index) => ({
      fieldId: fieldId(index), key: "field_" + fieldId(index).replaceAll("-", ""), type: "shortText" as const,
      label: { es: "Pregunta " + (index + 1), en: "Question " + (index + 1) }, help: null, required: false, maxLength: 80,
    })) } });
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    const add = await screen.findByRole("button", { name: "Agregar pregunta" });
    expect(add).toHaveAttribute("aria-disabled", "true");
    expect(add).toHaveAccessibleDescription("Podés agregar hasta 40 preguntas. Quitá una para agregar otra.");
    expect(screen.getByText("Podés agregar hasta 40 preguntas. Quitá una para agregar otra.").closest("[hidden]")).not.toBeNull();
  });
  it("omits writes for read-only permissions while retaining the detail and preview", async () => {
    setup("forms-read", ["formtemplates.read"]);
    renderRouteWithProviders("/formularios/" + fixtureFormId);
    expect(await screen.findByLabelText("Nombre")).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "Cuándo lo ofrece el asistente" })).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Guardar borrador" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar pregunta" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Vista previa" })).toBeInTheDocument();
  });
});

it.each([null,1])("shows Failed independently of previous active version %s",async activeVersionNumber=>{
 setup();
 server.use(http.get("/api/forms/definitions",()=>Response.json({items:[{id:fixtureFormId,name:{es:"Visita",en:"Visit"},prefix:"VIS",questionCount:6,activeVersionNumber,displayState:"Failed",lastChangedAtUtc:"2026-10-10T12:00:00Z",lastChangedBy:null,canEdit:true,lifecycle:fixtureLifecycle()}],page:1,pageSize:20,totalCount:1,totalPages:1,hasNext:false,hasPrevious:false})));
 renderRouteWithProviders("/formularios");
 await screen.findByText("No se pudo publicar",{exact:true});
 expect(screen.queryByText(/^No se pudo publicar · versión/)).not.toBeInTheDocument();
 // The version that stays active goes in its own column, not in a grey line under the state (UD2).
 const table=screen.getByRole("table"),row=within(table).getByRole("link",{name:"Visita"}).closest("tr")!;
 expect(cellUnder(table,row,"Estado")).toHaveTextContent(/^No se pudo publicar$/);
 expect(cellUnder(table,row,"Versión activa")).toHaveTextContent(activeVersionNumber?/^1$/:/^—$/);
 expect(screen.queryByText(/sigue activa/)).not.toBeInTheDocument();
});

it("puts the last change and who made it in two columns, and the active version apart from the state (UD2)", async () => {
  setup();
  renderRouteWithProviders("/formularios");
  const table = await screen.findByRole("table");
  const row = (await within(table).findByRole("link", { name: "Registrar visita" })).closest("tr")!;
  expect(cellUnder(table, row, "Último cambio")).toHaveTextContent(new RegExp("^" + formatDateInZone("2026-10-10T12:00:00Z", "es", "America/Argentina/Buenos_Aires") + "$"));
  expect(cellUnder(table, row, "Cambió")).toHaveTextContent(/^Ana Pérez$/);
  expect(cellUnder(table, row, "Estado")).not.toHaveTextContent(/versión/);
  expect(within(table).getByRole("columnheader", { name: "Versión activa" })).toHaveClass("text-right");
  expect(within(table).queryByRole("columnheader", { name: "Deprecación" })).not.toBeInTheDocument();
});

it("returns focus to a neighboring row after confirmed question removal", async () => {
  setup();
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByLabelText("Nombre");
  await userEvent.click(screen.getByRole("button", { name: "Quitar Cliente" }));
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(within(dialog).getByRole("button", { name: "Quitar pregunta" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Editar Contacto" })).toHaveFocus();
});

it("leaves a clean draft directly when Discard is chosen", async () => {
  setup();
  const { router } = renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByLabelText("Nombre");
  await userEvent.click(screen.getByRole("button", { name: "Descartar" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/formularios"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("disables Discard while acceptance is pending and while its result is unconfirmed", async () => {
  const store = setup("forms-publication-uncertain", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
  let release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  server.use(http.post("/api/forms/definitions/:id/publications", async ({ request }) => { await pending; return store.handle(request); }));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByLabelText("Nombre");
  await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
  const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
  await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
  try { expect(screen.getByRole("button", { name: "Descartar" })).toBeDisabled(); } finally { release(); }
  await screen.findByText("Publicación sin confirmar", { exact: true });
  expect(screen.getByRole("button", { name: "Descartar" })).toBeDisabled();
});
// Leaving with an unconfirmed publication offers to consult it: the confirmation stays open with «Consultando…» and its
// ring until the answer arrives, and the person stays in the editor (inventory of waits, 2026-11-01).
it("keeps the leave confirmation open with «Consultando…» while it consults the unconfirmed publication", async () => {
  const store = setup("forms-publication-uncertain", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
  const { router } = renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByLabelText("Nombre");
  await userEvent.click(screen.getByRole("button", { name: "Publicar en WhatsApp" }));
  const dialog = await screen.findByRole("dialog", { name: "Publicar la versión 1 en WhatsApp" });
  await userEvent.click(await within(dialog).findByRole("button", { name: "Publicar versión 1" }));
  await screen.findByText("Publicación sin confirmar", { exact: true });
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/forms/definitions/:id/publications/:requestId", async ({ request }) => { await held; return store.handle(request); }));
  act(() => { void router.navigate("/formularios"); });
  const leave = await screen.findByRole("dialog", { name: "Publicación sin confirmar" });
  await userEvent.click(within(leave).getByRole("button", { name: "Consultar publicación" }));
  try {
    expect(within(leave).getByRole("button", { name: "Consultando…" })).toHaveAttribute("aria-busy", "true");
  } finally { release(); }
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Publicación sin confirmar" })).not.toBeInTheDocument());
  expect(router.state.location.pathname).toBe("/formularios/" + fixtureFormId);
});

it("aligns the counts of questions and responses to the right, as every column of numbers", async () => {
  setup();
  renderRouteWithProviders("/formularios");
  const table = await screen.findByRole("table");
  const questions = within(table).getByRole("columnheader", { name: "Preguntas" });
  for (const header of [questions, within(table).getByRole("columnheader", { name: "Respuestas" })]) expect(header).toHaveClass("text-right");
  const [first] = within(table).getAllByRole("row").slice(1);
  expect(within(first!).getAllByRole("cell")[(questions as HTMLTableCellElement).cellIndex]).toHaveClass("text-right");
  expect(within(table).getByRole("columnheader", { name: "Formulario" })).not.toHaveClass("text-right");
});
it("reports the common server cause and trace for a failed initial list", async () => {
  setup();
  server.use(http.get("/api/forms/definitions", () => Response.json({ traceId: "trace-list" }, { status: 500 })));
  renderRouteWithProviders("/formularios");
  await screen.findByRole("button", { name: "Reintentar" });
  await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.message.includes("trace-list"))).toBe(true));
  expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(1);
});
it("shows a missing form without an operational error toast", async () => {
  setup();
  server.use(http.get("/api/forms/definitions/:id", () => Response.json({ code: "Forms.Definition.NotFound", traceId: "missing-form" }, { status: 404 })));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByRole("button", { name: "Reintentar" });
  expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
});

it("retains the table and sort focus through loading and failure without opening the facets", async () => {
  const store = setup();
  let reads = 0, release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/forms/definitions", async ({ request }) => {
    reads++;
    if (reads === 1) return store.handle(request);
    await pending;
    return Response.json({ traceId: "sort-refresh" }, { status: 500 });
  }));
  renderRouteWithProviders("/formularios");
  await screen.findByRole("table");
  const sort = screen.getByRole("button", { name: "Formulario" });
  await userEvent.click(sort);
  await waitFor(() => expect(reads).toBe(2));
  try {
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(sort).toHaveFocus();
  } finally { release(); }
  await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.message.includes("sort-refresh"))).toBe(true));
  expect(screen.getByRole("link", { name: "Registrar visita" })).toBeInTheDocument();
  expect(sort).toHaveFocus();
  expect(store.calls.filter(call => call.path.endsWith("/facets"))).toHaveLength(0);
});

it("shows Forbidden without issuing form reads when Read is absent", async () => {
  const store = setup("", ["formtemplates.manage"]);
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByRole("heading", { name: "No tenés permiso" });
  expect(store.calls.filter(call => call.path !== "/api/forms/menu")).toHaveLength(0);
});
it("keeps the read-only list navigable without write actions", async () => {
  setup("forms-read", ["formtemplates.read"]);
  renderRouteWithProviders("/formularios");
  const table = await screen.findByRole("table");
  expect(within(table).getByRole("link", { name: "Registrar visita" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Nuevo formulario" })).not.toBeInTheDocument();
  expect(within(table).queryByRole("button", { name: /Editar/ })).not.toBeInTheDocument();
});

it("shows Published and, in its own column, its version from an actual backend list response", async () => {
  setup();
  server.use(http.get("/api/forms/definitions", () => Response.json(realPublishedList)));
  renderRouteWithProviders("/formularios");
  const table = await screen.findByRole("table");
  const row = (await within(table).findByRole("link", { name: "Contract fixture published" })).closest("tr")!;
  expect(cellUnder(table, row, "Estado")).toHaveTextContent(/^Publicado$/);
  expect(cellUnder(table, row, "Versión activa")).toHaveTextContent(/^1$/);
  expect(cellUnder(table, row, "Cambió")).toHaveTextContent(/^—$/);
});
it("marks the affected question and names the language of its error from actual Failed HTTP diagnostics", async () => {
  setup("", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
  const { definitionId, requestId } = realFailedStatus;
  server.use(http.get("/api/forms/definitions/" + definitionId, () => Response.json(realFailedDetail)),
    http.get("/api/forms/definitions/" + definitionId + "/publications/" + requestId, () => Response.json(realFailedStatus)));
  renderRouteWithProviders("/formularios/" + definitionId);
  await screen.findByText("No se pudo publicar · versión 1", { exact: true });
  // EP1-A (2026-11-06): the problems go in «Problemas», with the rows of the check before publishing.
  await userEvent.click(await within(await screen.findByRole("region", { name: "Problemas" })).findByRole("button", { name: "Ir a la pregunta" }));
  const label = await screen.findByLabelText("Pregunta");
  await waitFor(() => expect(label).toHaveFocus());
  expect(label).toHaveAttribute("aria-invalid", "true");
  expect(label).toHaveAccessibleDescription("En inglés: " + realFailedStatus.issues[0]!.message);
});

// Opening the editor confirms the last publication by its own link. A finished one keeps Publish off only until the answer, without
// saying a publication is in progress; when consulting is no longer needed, the focus moves to Publish.
it("confirms a finished publication on opening without saying one is in progress, and keeps the focus on Publish", async () => {
  setup("", ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"]);
  const { definitionId, requestId } = realFailedStatus;
  let reads = 0;
  server.use(http.get("/api/forms/definitions/" + definitionId, () => Response.json(realFailedDetail)),
    http.get("/api/forms/definitions/" + definitionId + "/publications/" + requestId, () => ++reads === 1 ? Response.json({ traceId: "status-read" }, { status: 500 }) : Response.json(realFailedStatus)));
  renderRouteWithProviders("/formularios/" + definitionId);
  const consult = await screen.findByRole("button", { name: "Consultar publicación" });
  const publish = screen.getByRole("button", { name: "Publicar en WhatsApp" });
  expect(publish).toBeDisabled();
  expect(publish).not.toHaveAccessibleDescription(/en curso/);
  await userEvent.click(consult);
  await waitFor(() => expect(screen.queryByRole("button", { name: /Consultar publicación|Consultando…/ })).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole("button", { name: "Publicar en WhatsApp" })).toHaveFocus());
  expect(reads).toBe(2);
});

it("preserves unsaved text and focus when a detail refresh fails", async () => {
  setup();
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const name = await screen.findByLabelText("Nombre");
  await userEvent.clear(name);
  await pasteText(name, "Mi cambio sin guardar");
  server.use(http.get("/api/forms/definitions/:id", () => Response.json({ traceId: "detail-refresh" }, { status: 500 })));
  await act(() => queryClient.invalidateQueries({ predicate: query => query.queryKey.includes("detail") }));
  await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.message.includes("detail-refresh"))).toBe(true));
  expect(name).toHaveValue("Mi cambio sin guardar");
  expect(name).toHaveFocus();
  expect(screen.queryByText("No pudimos cargar el formulario.")).not.toBeInTheDocument();
});
it("reports the common network cause for a failed detail read", async () => {
  setup();
  server.use(http.get("/api/forms/definitions/:id", () => HttpResponse.error()));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByRole("button", { name: "Reintentar" }, { timeout: 5000 });
  await waitFor(() => expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(1));
  expect(vi.mocked(notify).mock.calls.find(([notice]) => notice.kind === "error")?.[0].message).toBe("No pudimos conectarnos. Revisá tu conexión.");
});
it("offers only Stay when navigation is attempted during an unresolved save", async () => {
  const store = setup();
  let release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  server.use(http.put("/api/forms/definitions/:id/draft", async ({ request }) => { await pending; return store.handle(request); }));
  const { router } = renderRouteWithProviders("/formularios/" + fixtureFormId);
  await pasteText(await screen.findByLabelText("Nombre"), " cambio");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  await act(() => router.navigate("/formularios"));
  try {
    const dialog = await screen.findByRole("dialog", { name: "Guardando…" });
    // It waits with the save: its state is a region with the spinner, not a description under the title.
    expect(within(dialog).getByRole("status")).toHaveTextContent("Estamos guardando el borrador. Esperá el resultado antes de salir.");
    expect(dialog).not.toHaveAccessibleDescription();
    expect(within(dialog).getByRole("button", { name: "Seguir editando" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Revisar" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Descartar" })).not.toBeInTheDocument();
  } finally { release(); }
});

it("creates a catalog question, reports its missing selection, then saves the selected catalog", async () => {
  const store = setup("forms-empty", ["formtemplates.read","formtemplates.manage","formcatalogs.read"]);
  const catalogId = "01990000-0000-7000-8000-000000000080";
  const sent: unknown[] = [];
  server.use(http.get("/api/forms/catalogs", () => Response.json({items:[{ valueType: "Text" as const,id:catalogId,name:"Clientes",description:null,origin:"Manual",optionsCount:1,usageCount:0,state:"Active",stateReason:null,canEdit:false}],page:1,pageSize:20,totalCount:1,totalPages:1,hasPrevious:false,hasNext:false,filterCounts:{byKind:{all:1,manual:1,filters:0}}})),
    http.post("/api/forms/definitions", async ({request}) => {
      const body = await request.clone().json() as {draft:{fields:{source:{catalog:string|null}}[]}}; sent.push(body);
      if (sent.length===1) {
        expect(body.draft.fields[0]!.source.catalog).toBeNull();
        return Response.json({code:"Validation.Failed",errors:{"draft.fields[0].source.catalog":["Elegí un catálogo."]}},{status:400});
      }
      return store.handle(request);
    }));
  const {router} = renderRouteWithProviders("/formularios/nuevo");
  await pasteText(await screen.findByLabelText("Nombre"),"Visita catálogo");
  await userEvent.click(screen.getByRole("button",{name:"Agregar pregunta"}));
  await pasteText(screen.getAllByRole("textbox",{name:"Pregunta"})[0]!,"Cliente");
  await pick(/^Tipo de respuesta /,"Elegir de un catálogo");
  await userEvent.click(screen.getByRole("button",{name:"Guardar borrador"}));
  expect(await screen.findByText("Elegí un catálogo.")).toBeInTheDocument();
  const catalog = screen.getByRole("button",{name:/^Catálogo/});
  expect(catalog).toHaveAttribute("aria-invalid","true");
  // The catalog is the only piece to choose (DS1-A): its list shows the first catalogs when it opens.
  await userEvent.click(await within(await openList(catalog)).findByRole("option",{name:"Clientes"}));
  await userEvent.click(screen.getByRole("button",{name:"Guardar borrador"}));
  await waitFor(()=>expect(router.state.location.pathname).toMatch(/^\/formularios\/0199/));
  expect(sent).toHaveLength(2);
});

it("keeps rule changes under the editor's existing leave guard without changing the form draft", async () => {
  const store = setup("", ["formtemplates.read", "formrules.manage"]);
  const draftWrites = vi.fn();
  server.use(http.get("/api/forms/definitions/:id/rules", () => HttpResponse.json({ id: null, definitionId: fixtureFormId, revision: 0, originalCulture: "es", rules: [], createdAtUtc: null, author: null })),
    http.get("/api/forms/definitions/:id/rules/options", () => HttpResponse.json({ definitionId: fixtureFormId, name: { es: "Registrar visita" }, originalCulture: "es", questions: [], conditionChoices: {}, roles: [] })),
    http.get("/api/forms/definitions/:id/rules/revisions", () => HttpResponse.json({ items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false })),
    http.put("/api/forms/definitions/:id/draft", ({ request }) => { draftWrites(); return store.handle(request); }));
  const { router } = renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByLabelText("Nombre");
  await userEvent.click(await screen.findByRole("button", { name: "Agregar regla" }));
  expect(screen.getByLabelText("Nombre")).toHaveAttribute("readonly");
  await act(async () => { await router.navigate("/perfil"); });
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(within(dialog).getByRole("button", { name: "Seguir editando" }));
  expect(router.state.location.pathname).toBe("/formularios/" + fixtureFormId);
  expect(screen.getByRole("button", { name: "Agregar acción" })).toBeInTheDocument();
  expect(draftWrites).not.toHaveBeenCalled();
});

it("saves one monolingual offer instruction without publishing", async () => {
  const store = setup();
  const writes: Record<string, unknown>[] = [];
  server.use(http.put("/api/forms/definitions/:id/draft", async ({ request }) => {
    writes.push(await request.clone().json() as Record<string, unknown>); return store.handle(request);
  }));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const offer = await screen.findByRole("textbox", { name: "Cuándo lo ofrece el asistente" });
  await pasteText(offer, "Cuando visita a un cliente");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ offerWhen: "Cuando visita a un cliente", expectedRevision: 1 });
  expect(writes[0].draft).not.toHaveProperty("offerWhen");
  // Saved, nothing is left to save.
  await waitFor(() => expect(screen.getByRole("button", { name: "Guardar borrador" })).toBeDisabled());
  expect(offer).toHaveValue("Cuando visita a un cliente");
  expect(queryClient.getMutationCache().getAll().some(mutation => JSON.stringify(mutation.state.variables).includes("Cuando visita"))).toBe(false);
});

it("preserves the offer instruction through 409 review and saves only with the reread revision", async () => {
  const store = setup("forms-conflict");
  const writes: { expectedRevision: number; offerWhen: string | null }[] = [];
  server.use(http.put("/api/forms/definitions/:id/draft", async ({ request }) => { writes.push(await request.clone().json() as (typeof writes)[number]); return store.handle(request); }));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await pasteText(await screen.findByRole("textbox", { name: "Cuándo lo ofrece el asistente" }), "Cuando visita a un cliente");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  await userEvent.click(await screen.findByRole("button", { name: "Revisar" }));
  const review = await screen.findByRole("dialog", { name: "Revisión del borrador" });
  expect(within(review).getByRole("cell", { name: "Cuando visita a un cliente" })).toBeInTheDocument();
  expect(within(review).getByRole("cell", { name: "No lo ofrece el asistente" })).toBeInTheDocument();
  await userEvent.click(within(review).getByRole("button", { name: "Conservar mis cambios" }));
  expect(writes).toHaveLength(1);
  expect(screen.getByRole("textbox", { name: "Cuándo lo ofrece el asistente" })).toHaveValue("Cuando visita a un cliente");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  await waitFor(() => expect(store.definitions.get(fixtureFormId)?.revision).toBe(3));
  expect(writes.map(write => write.expectedRevision)).toEqual([1, 2]);
  expect(store.definitions.get(fixtureFormId)?.offerWhen).toBe("Cuando visita a un cliente");
});

it("keeps offer validation at its monolingual field, with focus and without a duplicate toast", async () => {
  setup();
  server.use(http.put("/api/forms/definitions/:id/draft", () => HttpResponse.json({ code: "Validation.Failed", errors: { offerWhen: ["Usá hasta 1000 caracteres."] } }, { status: 400 })));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const offer = await screen.findByRole("textbox", { name: "Cuándo lo ofrece el asistente" });
  await pasteText(offer, "Texto que se conserva");
  expect(offer).toHaveAttribute("maxlength", "1000");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  expect(await screen.findByText("Usá hasta 1000 caracteres.")).toBeInTheDocument();
  await waitFor(() => expect(offer).toHaveFocus());
  expect(offer).toHaveValue("Texto que se conserva");
  expect(offer).toHaveAttribute("aria-invalid", "true");
  expect(vi.mocked(notify)).not.toHaveBeenCalled();
});

it("edits a form whose original is English in Spanish as its optional translation", async () => {
  const store = setup();
  const original = store.definitions.get(fixtureFormId)!;
  store.definitions.set(fixtureFormId, { ...original, name: { ...original.name, es: "" }, draft: { ...original.draft, culture: "en" } });
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const name = await screen.findByLabelText("Nombre");
  expect(screen.queryAllByRole("button", { name: /^(Español|Inglés|Spanish|English)\b/ })).toHaveLength(0);
  expect(name).toHaveValue("");
  expect(name).toHaveAttribute("placeholder", "Sin traducir");
  expect(name).toHaveAccessibleDescription("Original (Inglés): Register visit");
  expect(screen.getByLabelText("Prefijo de numeración")).toHaveAttribute("readonly");
});

 it("labels the default lifecycle scope as Active and offers the others without counts, and choosing the one it has changes nothing", async () => {
  setup();
  const { router } = renderRouteWithProviders("/formularios");
  await screen.findByRole("table");
  const list = await openStates("Activos");
  expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Activos", "Publicados", "Borradores", "Dados de baja"]);
  expect(within(list).getByRole("option", { name: "Activos" })).toHaveAttribute("aria-selected", "true");
  const before = router.state.location.search;
  await userEvent.click(within(list).getByRole("option", { name: "Activos" }));
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Estado Activos" })).toHaveFocus();
  expect(router.state.location.search).toBe(before);
 });

// The list keeps its rows while it reads again for a filter, a search, a sort or a page (2026-10-31): the table runs its line
// and dims its rows until the answer arrives, instead of showing the old rows as if they were the new ones.
it("shows that the list reads again while the filter changes", async () => {
  const store = setup();
  let reads = 0, release = () => {};
  const pending = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/forms/definitions", async ({ request }) => { reads++; if (reads > 1) await pending; return store.handle(request); }));
  renderRouteWithProviders("/formularios");
  const container = () => screen.getByRole("table").closest('[data-slot="table-container"]');
  await screen.findByRole("table");
  expect(container()).not.toHaveAttribute("aria-busy");
  await chooseState("Publicados");
  await waitFor(() => expect(reads).toBe(2));
  expect(container()).toHaveAttribute("aria-busy", "true");
  expect(within(screen.getByRole("table")).getAllByRole("rowgroup")[1]).toHaveAttribute("inert");
  await act(async () => release());
  await waitFor(() => expect(screen.queryByRole("table") === null || !container()?.hasAttribute("aria-busy")).toBe(true));
});

// An empty list says only that there are no forms: «Nuevo formulario» is already the way to start (2026-10-31).
it("says only that there are no forms yet, without an instruction", async () => {
  setup("forms-empty");
  renderRouteWithProviders("/formularios");
  expect(await screen.findByText("Todavía no hay formularios")).toBeInTheDocument();
  expect(screen.queryByText("Creá el primero para empezar.")).not.toBeInTheDocument();
});

// No notes in «El formulario» (2026-10-31): the final button, the numbering and the offer explain themselves in their (i).
it("explains the form fields in their (i) instead of notes", async () => {
  setup();
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const submit = await screen.findByRole("textbox", { name: "Texto del botón final" });
  expect(submit).toHaveAccessibleDescription("Es lo que toca el empleado al terminar.");
  const prefix = screen.getByRole("textbox", { name: "Prefijo de numeración" });
  expect(prefix).toHaveAccessibleDescription("Las respuestas se numeran VIS-000001. Podés cambiar el prefijo hasta iniciar la primera publicación. El ejemplo no reserva nada.");
  expect(screen.getByRole("button", { name: "Más información sobre Prefijo de numeración" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Cuándo lo ofrece el asistente" })).toHaveAccessibleDescription(/^El asistente lee el mensaje/);
  for (const note of ["Es lo que toca el empleado al terminar.", "El asistente lee el mensaje y, si coincide con esto, ofrece el formulario. Sin este texto no lo ofrece. No guarda nada sin que la persona confirme."])
    expect(screen.queryByText(note, { ignore: "script, style, [hidden]" })).not.toBeInTheDocument();
  expect(screen.queryByText(/^Las respuestas se numeran/, { ignore: "script, style, [hidden]" })).not.toBeInTheDocument();
});

// Every action that takes time shows it on its own control (2026-10-31).
it("shows on Save draft that it saves", async () => {
  const store = setup();
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  server.use(http.put("/api/forms/definitions/:id/draft", async ({ request }) => { await gate; return store.handle(request); }));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await pasteText(await screen.findByLabelText("Nombre"), " editado");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  const saving = await screen.findByRole("button", { name: "Guardando…" });
  expect(saving).toHaveAttribute("aria-busy", "true");
  await act(async () => release());
  await waitFor(() => expect(screen.getByRole("button", { name: "Guardar borrador" })).not.toHaveAttribute("aria-busy"));
});

it("shows on Review that it reads the current draft", async () => {
  const store = setup("forms-conflict");
  let release = () => {}, hold = false;
  const gate = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/forms/definitions/:id", async ({ request }) => { if (hold) await gate; return store.handle(request); }));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await userEvent.clear(await screen.findByLabelText("Nombre"));
  await pasteText(screen.getByLabelText("Nombre"), "Mis cambios");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  const pending = await screen.findByRole("region", { name: "Revisión del borrador" });
  hold = true;
  await userEvent.click(within(pending).getByRole("button", { name: "Revisar" }));
  const reviewing = await within(pending).findByRole("button", { name: "Revisando…" });
  expect(reviewing).toHaveAttribute("aria-busy", "true");
  await act(async () => release());
  expect(await screen.findByRole("dialog", { name: "Revisión del borrador" })).toBeInTheDocument();
});

it("keeps the unconfirmed save in sight with its own sign while it checks the save and repeats the attempt", async () => {
  const store = setup("forms-uncertain");
  let releaseCheck = () => {};
  const check = new Promise<void>(resolve => { releaseCheck = resolve; });
  server.use(http.get("/api/forms/draft-changes/:id", async ({ request }) => { await check; return store.handle(request); }));
  renderRouteWithProviders("/formularios/nuevo");
  await pasteText(await screen.findByLabelText("Nombre"), "Registrar entrega");
  await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
  const surface = await screen.findByRole("region", { name: "Guardado sin confirmar" });
  await userEvent.click(within(surface).getByRole("button", { name: "Consultar guardado" }));
  const checking = await within(surface).findByRole("button", { name: "Consultando guardado…" });
  expect(checking).toHaveAttribute("aria-busy", "true");
  await act(async () => releaseCheck());
  const replay = await within(surface).findByRole("button", { name: "Repetir el mismo intento" });
  let releaseReplay = () => {};
  const repeat = new Promise<void>(resolve => { releaseReplay = resolve; });
  server.use(http.post("/api/forms/definitions", async ({ request }) => { await repeat; return store.handle(request); }));
  await userEvent.click(replay);
  const current = screen.getByRole("region", { name: "Guardado sin confirmar" });
  const repeating = await within(current).findByRole("button", { name: "Repitiendo el intento…" });
  expect(repeating).toHaveAttribute("aria-busy", "true");
  expect(within(current).getByRole("button", { name: "Consultar guardado" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Guardar borrador" })).not.toHaveAttribute("aria-busy");
  await act(async () => releaseReplay());
  // The same attempt was kept by the server: the save is confirmed and the surface leaves with its sign.
  await waitFor(() => expect(screen.queryByRole("region", { name: "Guardado sin confirmar" })).not.toBeInTheDocument());
  expect(screen.queryByRole("button", { name: "Repitiendo el intento…" })).not.toBeInTheDocument();
  await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.kind === "success")).toBe(true));
});

// The Picker opens with the keyboard, like the other Radix lists in the tests; its button says the label and the chosen one.
async function openList(trigger: string | RegExp | HTMLElement) {
  const button = trigger instanceof HTMLElement ? trigger : screen.getByRole("button", { name: trigger });
  await act(async () => { button.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox");
}
async function pick(trigger: string | RegExp | HTMLElement, option: string | RegExp) {
  await userEvent.click(within(await openList(trigger)).getByRole("option", { name: option }));
}

// OT1-C (2026-11-22): every column with a datum orders in the server, by its header and by «Ordenar por», with the same `sort`.
describe("Forms order", () => {
  const withResponses = ["formtemplates.read", "formtemplates.manage", "formrecords.read"];
  function sortRequests(permissions = withResponses) {
    setup("", permissions); const requests: URLSearchParams[] = [];
    server.use(http.get("/api/forms/definitions", ({ request }) => { requests.push(new URL(request.url).searchParams); return Response.json(realPublishedList); }));
    return requests;
  }
  const header = (name: string) => within(screen.getByRole("table")).getByRole("columnheader", { name });

  it("orders by a header in its useful direction, back on the first page, keeping the search and the filter", async () => {
    const requests = sortRequests();
    const { router } = renderRouteWithProviders("/formularios?page=2&pageSize=20&search=contract&publicationFilter=Published");
    await screen.findByRole("table");
    // Without an order chosen, the server's usual one is the name: its arrow shows, and the first touch inverts it.
    expect(requests.at(-1)?.has("sort")).toBe(false);
    expect(header("Formulario")).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("button", { name: "Ordenar por: Formulario, de la A a la Z" })).toBeVisible();

    await userEvent.click(within(header("Estado")).getByRole("button", { name: "Estado" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("displayState"));
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get("sort")).toBe("displayState");
    expect(params.has("page")).toBe(false);
    expect(params.get("search")).toBe("contract");
    expect(params.get("publicationFilter")).toBe("Published");
    expect(requests.at(-1)?.get("page")).toBe("1");
    expect(header("Estado")).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("button", { name: "Ordenar por: Estado, según el circuito" })).toBeVisible();

    await userEvent.click(within(header("Respuestas")).getByRole("button", { name: "Respuestas" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-responseCount"));
  });

  it.each([
    ["Formulario", "-name"], ["Preguntas", "-questionCount"], ["Estado", "displayState"], ["Dónde se completa", "completedIn"],
    ["Versión activa", "-activeVersion"], ["Respuestas", "-responseCount"], ["Último cambio", "-lastChangedAtUtc"], ["Cambió", "lastChangedBy"],
  ])("orders «%s» by the server field %s", async (name, sort) => {
    const requests = sortRequests();
    renderRouteWithProviders("/formularios");
    await screen.findByRole("table");
    await userEvent.click(within(header(name)).getByRole("button", { name }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe(sort));
  });

  it("does not order «Respuestas» without «Ver respuestas», where every row says «—», and leaves that order out", async () => {
    const requests = sortRequests(["formtemplates.read", "formtemplates.manage"]);
    renderRouteWithProviders("/formularios?sort=-responseCount");
    await screen.findByRole("table");
    expect(within(header("Respuestas")).queryByRole("button")).not.toBeInTheDocument();
    expect(requests.at(-1)?.has("sort")).toBe(false);
    expect(header("Formulario")).toHaveAttribute("aria-sort", "ascending");
  });

  it("does not order «Estado» nor «Deprecación» among the deactivated, and leaves the order by state out", async () => {
    const requests = sortRequests();
    renderRouteWithProviders("/formularios?publicationFilter=Deactivated&sort=displayState");
    await screen.findByRole("table");
    expect(within(header("Estado")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(header("Deprecación")).queryByRole("button")).not.toBeInTheDocument();
    expect(requests.at(-1)?.has("sort")).toBe(false);
    expect(screen.getByRole("button", { name: "Ordenar por: Formulario, de la A a la Z" })).toBeVisible();
    // The order shown is the usual one, by name: the first touch on «Formulario» inverts it, as without an order chosen.
    await userEvent.click(within(header("Formulario")).getByRole("button", { name: "Formulario" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-name"));
  });

  // FU2-A shows «Por aprobar» to whoever decides: it orders like every number, the most waiting first. «Con algo por aprobar»
  // mixes active and deactivated forms, so «Estado» does not order there, as among the deactivated.
  const deciding = [...withResponses, "formapprovals.decide"];
  it("orders «Por aprobar» for whoever decides, the most waiting first", async () => {
    const requests = sortRequests(deciding);
    renderRouteWithProviders("/formularios?publicationFilter=Pending");
    await screen.findByRole("table");
    await userEvent.click(within(header("Por aprobar")).getByRole("button", { name: "Por aprobar" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-pendingDecisionCount"));
  });

  it("leaves the order by «Por aprobar» out for whoever does not decide, who does not see it", async () => {
    const requests = sortRequests();
    renderRouteWithProviders("/formularios?sort=-pendingDecisionCount");
    await screen.findByRole("table");
    expect(within(screen.getByRole("table")).queryByRole("columnheader", { name: "Por aprobar" })).not.toBeInTheDocument();
    expect(requests.at(-1)?.has("sort")).toBe(false);
  });

  it("does not order «Estado» in «Con algo por aprobar», which mixes deactivated forms, and leaves that order out", async () => {
    const requests = sortRequests(deciding);
    renderRouteWithProviders("/formularios?publicationFilter=Pending&sort=displayState");
    await screen.findByRole("table");
    expect(within(header("Estado")).queryByRole("button")).not.toBeInTheDocument();
    expect(requests.at(-1)?.has("sort")).toBe(false);
  });

  it("changes the order from «Ordenar por», last in the bar, and the actions do not order", async () => {
    const requests = sortRequests();
    const { router } = renderRouteWithProviders("/formularios?sort=lastChangedBy&publicationFilter=Published");
    await screen.findByRole("table");
    expect(requests.at(-1)?.get("sort")).toBe("lastChangedBy");
    expect(within(header("Acciones")).queryByRole("button")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Ordenar por: Cambió, de la A a la Z" });
    expect(screen.getByRole("button", { name: "Estado Publicados" }).compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => trigger.focus());
    await userEvent.keyboard("{Enter}");
    await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "Versión activa" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-activeVersion"));
    expect(new URLSearchParams(router.state.location.search).get("publicationFilter")).toBe("Published");
    await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "De menor a mayor" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("activeVersion"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(header("Versión activa")).toHaveAttribute("aria-sort", "ascending");
  });
});
