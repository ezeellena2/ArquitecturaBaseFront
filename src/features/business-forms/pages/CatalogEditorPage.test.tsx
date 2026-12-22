import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider, createMemoryRouter } from "react-router";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { currentUserQueryKey, type CurrentUser } from "@/auth/useCurrentUser";
import { AppProviders } from "@/app/providers";
import { queryClient } from "@/shared/api/queryClient";
import i18n from "@/shared/i18n";
import { server } from "@/test/mocks/server";
import { recordRequests } from "@/test/mocks/requestRecorder";
import * as notifications from "@/shared/ui/notifications";
import { notify } from "@/shared/ui/notifications";
import { hasUnsavedChanges } from "@/shared/hooks/useUnsavedChangesGuard";
import * as catalogImports from "../api/catalogImports";
import { catalogImportPreviewFixture } from "@/test/catalogImportFixtures";
import { assistantImportState } from "../assistantImport";
import { CatalogEditorPage } from "./CatalogEditorPage";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/ui/notifications", async () => ({ ...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"), notify: vi.fn() }));
// The heaviest editor of the front: alone a dozen tests take 2.3 to 3.2 s, and with the full run they went past the 5 s.
vi.setConfig({ testTimeout: 20_000 });
// Whole-value configuration cases do not exercise character-by-character search behavior.
async function pasteText(user: ReturnType<typeof userEvent.setup>, control: HTMLElement, text: string) {
  await user.click(control);
  await user.paste(text);
}
// The fields live in a modal opened from «Agregar campos» in the options header: choose one, change it and leave it with «Listo».
async function editField(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole("button", { name: /^Agregar campos/ }));
  const dialog = screen.getByRole("dialog", { name: /^Campos de/ });
  await user.click(within(dialog).getByRole("button", { name: "Editar " + name }));
  return dialog;
}
// On the phone the chosen field has «Volver a la lista», and «Listo» is in the list.
async function applyFields(user: ReturnType<typeof userEvent.setup>) {
  const dialog = screen.getByRole("dialog", { name: /^Campos de/ });
  const back = within(dialog).queryByRole("button", { name: "Volver a la lista" });
  if (back) await user.click(back);
  await user.click(within(dialog).getByRole("button", { name: "Listo" }));
}
// An option is edited in the options modal: «Agregar opción» opens it on a new one, the pencil and a failed Save on the page's.
// On the phone the chosen option has «Volver a la lista», and «Listo» is in the list; Save is behind the modal until it closes.
async function doneOptions(user: ReturnType<typeof userEvent.setup>) {
  const dialog = screen.getByRole("dialog", { name: /^(Opciones (nuevas )?de|New options for|Options of)/ });
  const back = within(dialog).queryByRole("button", { name: /^(Volver a la lista|Back to the list)$/ });
  if (back) await user.click(back);
  await user.click(within(dialog).getByRole("button", { name: /^(Listo|Done)$/ }));
}
// «Importar» opens the import dialog on «Subir un archivo»; «Pegar desde Excel» in «Desde» (the shared piece to choose,
// 2026-11-22) shows the grid, whose first cell takes the rows (2026-10-31: the options bar has no paste button).
async function pasteRows(user: ReturnType<typeof userEvent.setup>, rows: string) {
  await user.click(await screen.findByRole("button", { name: "Importar" }));
  await user.click(screen.getByRole("button", { name: "Desde Subir un archivo" }));
  await user.click(within(await screen.findByRole("listbox", { name: "Desde" })).getByRole("option", { name: "Pegar desde Excel" }));
  await pasteText(user, screen.getByRole("textbox", { name: "Pegar filas" }), rows);
}
const id = "01990000-0000-7000-8000-000000000020";
const itemId = "01990000-0000-7000-8000-000000000021";
const initial = { valueType: "Text" as const, proposal: null, id, key: id.replaceAll("-", ""), name: { es: "Clientes", en: "Customers" }, description: { es: "Visitas", en: "Visits" }, kind: "Manual", revision: 1, isActive: true, itemsCount: 1, usageCount: null, originalCulture: "es" as const, unavailableReasonCode: null, filters: null, fields: [], presentation: null, presentationCheck: { cultures: [{ culture: "es" as const, titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }, { culture: "en" as const, titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }] } };
const option = { value: null, id: itemId, code: "C1", text: { es: "Pérez", en: null }, detail: { es: null, en: null }, position: 1, isActive: true, fields: {}, fieldTexts: {} };
it.each([1, 2])("starts loading options before detail and checks the returned revision %i", async catalogRevision => {
  setup();
  let releaseDetail!: () => void;
  const detail = new Promise<void>(resolve => { releaseDetail = resolve; });
  const requests: (string | null)[] = [];
  server.use(
    http.get("/api/forms/catalogs/" + id, async () => {
      await detail;
      return HttpResponse.json(initial);
    }),
    http.get("/api/forms/catalogs/" + id + "/items", ({ request }) => {
      const includeRevision = new URL(request.url).searchParams.get("includeRevision");
      requests.push(includeRevision);
      const row = includeRevision && catalogRevision !== initial.revision ? { ...option, text: { es: "Otra revisión", en: null } } : option;
      return HttpResponse.json({ items: [row], page: 1, pageSize: 20, totalCount: 1, totalPages: 1,
        hasPrevious: false, hasNext: false, ...(includeRevision ? { catalogRevision } : {}) });
    }),
  );
  await mount("/catalogos/" + id + "?pageSize=20");
  try {
    await waitFor(() => expect(requests).toEqual(["true"]));
  } finally {
    await act(async () => releaseDetail());
  }
  await screen.findByRole("button", { name: "Editar Pérez" });
  expect(screen.queryByText("Otra revisión")).not.toBeInTheDocument();
  expect(requests).toEqual(catalogRevision === initial.revision ? ["true"] : ["true", null]);
});
function setup(permissions = ["formcatalogs.read", "formcatalogs.manage"], culture: "es" | "en" = "es") {
  server.use(http.get("/api/me", () => HttpResponse.json({ id: "actor", displayName: "Ana", email: "ana@example.com", emailConfirmed: true, phoneNumber: null, formattedPhoneNumber: null, maskedPhoneNumber: null, phoneNumberConfirmed: false, hasGoogleLogin: false, culture, timeZoneId: "America/Argentina/Buenos_Aires", lastLoginAtUtc: null, roles: [], permissions })), http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(initial)), http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [option], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })));
}
// ⋮ of the editor opens from the keyboard, as every Radix menu in jsdom: focus and Enter (AC1-A).
async function openCatalogActions() {
  const trigger = await screen.findByRole("button", { name: "Acciones del catálogo" });
  act(() => trigger.focus());
  await userEvent.keyboard("{Enter}");
  return { trigger, menu: await screen.findByRole("menu") };
}
async function mount(path: string) {
  // The route tests cover production registration; this harness focuses on editor behavior.
  const router = createMemoryRouter([{ path: "/catalogos/nuevo", Component: CatalogEditorPage }, { path: "/catalogos/:catalogId", Component: CatalogEditorPage }, { path: "/catalogos", element: <p>Catalog list</p> }], { initialEntries: [path] });
  await act(async () => { render(<AppProviders><RouterProvider router={router} /></AppProviders>); });
  return router;
}
beforeEach(async () => { queryClient.clear(); vi.mocked(notify).mockClear(); await i18n.changeLanguage("es"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); queryClient.clear(); });
describe("Manual catalog page with synthetic current DTO responses", () => {
  it("preserves a text beyond WhatsApp length and blocks saving until corrected", async () => {
    setup(); const bodies: unknown[] = [];
    server.use(http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", {name:"Editar Pérez"}));
    const text = screen.getByRole("textbox", {name:"Texto"});
    await user.clear(text); await pasteText(user, text, "123456789012345678901234567890X");
    expect(text).toHaveValue("123456789012345678901234567890X");
    expect(screen.getByText("31/30")).toBeInTheDocument();
    expect(text).toHaveAttribute("aria-invalid", "true");
    await doneOptions(user);
    await user.click(screen.getByRole("button",{name:"Guardar"}));
    // Saving opens the option again, with the focus on its marked text, and sends nothing.
    const reopened = await screen.findByRole("textbox", {name:"Texto"});
    await waitFor(() => expect(reopened).toHaveFocus());
    expect(bodies).toEqual([]); expect(reopened).toHaveValue("123456789012345678901234567890X");
    expect(screen.getByRole("textbox", {name:"Detalle"})).toHaveAttribute("maxlength", "300");
    await user.clear(reopened); await pasteText(user, reopened, "Texto corregido");
    await doneOptions(user);
    await user.click(screen.getByRole("button",{name:"Guardar"}));
    await waitFor(() => expect(bodies).toHaveLength(1));
  });

  it("creates the metadata in the menu language and one item in a single request and reloads its canonical identity", async () => {
    setup(); const bodies: Record<string, unknown>[] = [];
    server.use(http.post("/api/forms/catalogs", async ({ request }) => { const body = await request.json() as Record<string, unknown>; bodies.push(body); const items = body.items as { localId: string }[]; return HttpResponse.json({ catalog: initial, itemIdentityMap: { [items[0]!.localId]: itemId }, fieldIdentityMap: {} }, { status: 201 }); }));
    const router = await mount("/catalogos/nuevo"); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), "Clientes");
    await pasteText(user, screen.getByRole("textbox", { name: "Descripción" }), "Visitas");
    await user.click(screen.getByRole("button", { name: "Agregar opción" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Texto" }), "Pérez");
    await pasteText(user, screen.getByRole("textbox", { name: "Código" }), "C1");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/catalogos/" + id));
    await screen.findByRole("button", { name: "Editar Pérez" });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ name: { es: "Clientes" }, description: { es: "Visitas" }, items: [{ itemId: null, code: "C1", text: { es: "Pérez", en: null }, isActive: true }] });
    expect(bodies[0]!.name).not.toHaveProperty("en");
    expect(bodies[0]).toHaveProperty("requestId", expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/));
    expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "success")).toHaveLength(1);
  }, 30000);
  it("warns after «Listo» that a new field takes values once the catalog is saved, and saving takes the warning away", async () => {
    setup(); const fieldId = "01990000-0000-7000-8000-000000000030";
    server.use(http.put("/api/forms/catalogs/" + id, async ({ request }) => {
      const sent = (await request.json() as { fields: { localId: string; key: string; name: Record<string, string> }[] }).fields[0]!;
      return HttpResponse.json({ catalog: { ...initial, revision: 2, fields: [{ id: fieldId, key: sent.key, name: sent.name, type: "text", sourceCatalogId: null, required: false, unique: false, min: null, max: null, maxLength: null, role: "data", position: 1, isActive: true, valuesCount: 0, usedBy: [] }] }, itemIdentityMap: {}, fieldIdentityMap: { [sent.localId]: fieldId } });
    }));
    const dismiss = vi.spyOn(notifications, "dismissNotification");
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^Agregar campos/ }));
    await pasteText(user, within(screen.getByRole("dialog", { name: /^Campos de/ })).getByRole("textbox", { name: "Nombre" }), "Rubro");
    await applyFields(user);
    const warning = vi.mocked(notify).mock.calls.map(([notice]) => notice).find(notice => notice.kind === "warning");
    expect(warning?.message).toBe("Guardá el catálogo para cargar los valores de los campos nuevos.");
    expect(dismiss).not.toHaveBeenCalledWith(warning!.id);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "success")).toHaveLength(1));
    expect(dismiss).toHaveBeenCalledWith(warning!.id);
  });
  it("creates a catalog in the menu language without a language selector", async () => {
    setup(undefined, "en"); await i18n.changeLanguage("en"); const bodies: Record<string, unknown>[] = [];
    server.use(http.post("/api/forms/catalogs", async ({ request }) => { bodies.push(await request.json() as Record<string, unknown>); return HttpResponse.json({ catalog: { ...initial, name: { en: "Customers" }, description: { en: "Visits" }, originalCulture: "en" }, itemIdentityMap: {}, fieldIdentityMap: {} }, { status: 201 }); }));
    const router = await mount("/catalogos/nuevo"); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Name" }), "Customers");
    await pasteText(user, screen.getByRole("textbox", { name: "Description" }), "Visits");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]!.name).toEqual({ en: "Customers" });
    expect(bodies[0]!.description).toEqual({ en: "Visits" });
    await waitFor(() => expect(router.state.location.pathname).toBe("/catalogos/" + id));
    expect(screen.queryAllByRole("button", { name: /^(Español|Inglés|Spanish|English)\b/ })).toHaveLength(0);
  });
  it("shows a name error of the other language under Name", async () => {
    setup(undefined, "en"); await i18n.changeLanguage("en");
    server.use(http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Forms.Catalog.ContentInvalid", errors: { "name.es": ["Complete the name."] } }, { status: 400 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.clear(name); await pasteText(user, name, "Clients");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("In Spanish: Complete the name."));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Clients");
    expect(screen.queryAllByRole("button", { name: /^(Español|Inglés|Spanish|English)\b/ })).toHaveLength(0);
    expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "error")).toHaveLength(0);
  });
  it("does not mark a new option's empty fields until saving is attempted, then validates live", async () => {
    setup(); const bodies: unknown[] = [];
    server.use(http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    const text = screen.getByRole("textbox", { name: "Texto" }), code = screen.getByRole("textbox", { name: "Código" });
    expect(screen.queryByText("Completá este campo.")).not.toBeInTheDocument();
    expect(screen.queryByText("Revisá las opciones marcadas antes de guardar.")).not.toBeInTheDocument();
    expect(text).not.toHaveAttribute("aria-invalid", "true"); expect(code).not.toHaveAttribute("aria-invalid", "true");
    await pasteText(user, text, "Norte");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    // Trying to save marks what is empty and opens the option again.
    const empty = await screen.findByRole("textbox", { name: "Código" });
    expect(empty).toHaveAttribute("aria-invalid", "true"); expect(empty).toHaveAccessibleDescription("Completá este campo.");
    expect(screen.getByRole("textbox", { name: "Texto" })).not.toHaveAttribute("aria-invalid", "true");
    expect(bodies).toEqual([]);
    await pasteText(user, empty, "N");
    expect(empty).not.toHaveAttribute("aria-invalid", "true");
    // Another option added after the attempt starts unmarked too.
    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));
    await user.click(screen.getByRole("button", { name: "Agregar opción" }));
    expect(screen.getByRole("textbox", { name: "Texto" })).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("textbox", { name: "Código" })).not.toHaveAttribute("aria-invalid", "true");
    expect(bodies).toEqual([]);
  });
  it("marks an empty field when leaving it after touching it", async () => {
    setup(); await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    const code = screen.getByRole("textbox", { name: "Código" });
    await user.click(code);
    expect(code).not.toHaveAttribute("aria-invalid", "true");
    await user.tab();
    expect(code).toHaveAttribute("aria-invalid", "true"); expect(code).toHaveAccessibleDescription("Completá este campo.");
    // The editor put the cursor in Texto when it opened; leaving it without typing is not touching it.
    expect(screen.getByRole("textbox", { name: "Texto" })).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.queryAllByText("Completá este campo.")).toHaveLength(1);
  });
  it("opens the option with the focus on its first marked control when saving fails", async () => {
    setup(); const bodies: unknown[] = [];
    server.use(http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Texto" }), "Norte");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByRole("dialog", { name: "Opciones de «Clientes»" })).toBeInTheDocument();
    const code = screen.getByRole("textbox", { name: "Código" });
    expect(code).toHaveAccessibleDescription("Completá este campo.");
    await waitFor(() => expect(code).toHaveFocus());
    expect(bodies).toEqual([]);
  });
  it("puts back with Cancel what was written in the options modal", async () => {
    setup(); await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    const code = screen.getByRole("textbox", { name: "Código" }); await user.clear(code); await pasteText(user, code, "C2");
    // On the phone «Cancelar» is in the list, as «Listo».
    await user.click(screen.getByRole("button", { name: "Volver a la lista" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Agregar opción" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Texto" }), "Norte");
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Norte")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Editar Pérez" }));
    expect(screen.getByRole("textbox", { name: "Código" })).toHaveValue("C1");
  });
  it("keeps Generate code in place while a code is typed", async () => {
    setup(); await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Texto" }), "Norte");
    const generate = screen.getByRole("button", { name: "Generar desde el texto" });
    expect(generate).toBeEnabled();
    const code = screen.getByRole("textbox", { name: "Código" });
    await pasteText(user, code, "N");
    // The button does not appear or disappear while typing: with a code it stays in its place, only disabled.
    expect(screen.getByRole("button", { name: "Generar desde el texto" })).toBe(generate);
    expect(generate).toBeDisabled();
    await user.clear(code);
    expect(generate).toBeEnabled();
    await user.click(generate);
    expect(code).toHaveValue("NORTE");
    expect(generate).toBeDisabled();
  });
  it("creates an option written only in the menu language", async () => {
    setup(undefined, "en"); await i18n.changeLanguage("en"); const bodies: Record<string, unknown>[] = [];
    server.use(http.post("/api/forms/catalogs", async ({ request }) => { bodies.push(await request.json() as Record<string, unknown>); return HttpResponse.json({ catalog: { ...initial, name: { en: "Warehouses" }, description: {}, originalCulture: "en" }, itemIdentityMap: {}, fieldIdentityMap: {} }, { status: 201 }); }));
    await mount("/catalogos/nuevo"); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Name" }), "Warehouses");
    await user.click(screen.getByRole("button", { name: "Add option" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Text" }), "Central");
    await pasteText(user, screen.getByRole("textbox", { name: "Code" }), "D1");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]!.items).toEqual([expect.objectContaining({ itemId: null, code: "D1", text: { es: null, en: "Central" } })]);
  });
  it("marks a new option that lacks the catalog's original text under its text, with that language", async () => {
    setup(); const bodies: unknown[] = [];
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, name: { en: "Customers" }, description: { en: "Visits" }, originalCulture: "en" })),
      http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, text: { es: null, en: "Perez" } }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
      http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    const text = screen.getByRole("textbox", { name: "Texto" });
    await pasteText(user, text, "Norte");
    await pasteText(user, screen.getByRole("textbox", { name: "Código" }), "N");
    // Leaving the only text control touches the option's text in either language.
    expect(text).toHaveAccessibleDescription("En inglés: Completá este campo.");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const reopened = await screen.findByRole("textbox", { name: "Texto" });
    expect(reopened).toHaveAccessibleDescription("En inglés: Completá este campo.");
    await waitFor(() => expect(reopened).toHaveFocus());
    expect(bodies).toEqual([]);
  });
  it("removes a new option that was never saved, also one left empty, and leaves nothing to save", async () => {
    setup();
    await mount("/catalogos/" + id); const user = userEvent.setup();
    // Left empty, «Listo» does not keep it.
    await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
    await doneOptions(user);
    expect(screen.queryByRole("button", { name: /Nueva opción/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Agregar opción" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Texto" }), "Prueba");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Quitar Prueba" }));
    expect(screen.queryByRole("button", { name: "Editar Prueba" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar Pérez" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  });
  it("keeps the options of the current page in place while the next page loads", async () => {
    setup(); const pages: number[] = []; const waiting: (() => void)[] = [];
    const second = { ...option, id: "01990000-0000-7000-8000-000000000022", code: "C2", text: { es: "López", en: null }, position: 2 };
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, itemsCount: 2 })), http.get("/api/forms/catalogs/" + id + "/items", async ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get("page") ?? 1); pages.push(page);
      if (page === 2) await new Promise<void>(resolve => waiting.push(resolve));
      return HttpResponse.json({ items: [page === 1 ? option : second], page, pageSize: 1, totalCount: 2, totalPages: 2, hasPrevious: page > 1, hasNext: page === 1 });
    }));
    await mount("/catalogos/" + id + "?pageSize=1"); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Página siguiente" }));
    await waitFor(() => expect(pages).toContain(2));
    // A spinner in place of the whole block shortened the screen, and the scroll ended at its top.
    expect(screen.getByRole("button", { name: "Editar Pérez" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Página siguiente" })).toBeInTheDocument();
    // The rows that are being replaced stay dimmed and out of reach, with the line under the header (LC2-A).
    const table = () => screen.getByRole("table").closest('[data-slot="table-container"]');
    expect(table()).toHaveAttribute("aria-busy", "true");
    waiting.forEach(resolve => resolve());
    expect(await screen.findByRole("button", { name: "Editar López" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar Pérez" })).not.toBeInTheDocument();
    expect(table()).not.toHaveAttribute("aria-busy");
  });
  it("does not show the options of the previous revision while the saved one loads", async () => {
    setup(); let saved = false; const waiting: (() => void)[] = [];
    server.use(http.get("/api/forms/catalogs/" + id + "/items", async () => {
      if (saved) await new Promise<void>(resolve => waiting.push(resolve));
      return HttpResponse.json({ items: [saved ? { ...option, code: "C2" } : option], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false });
    }), http.put("/api/forms/catalogs/" + id, () => { saved = true; return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    const code = screen.getByRole("textbox", { name: "Código" }); await user.clear(code); await pasteText(user, code, "C2");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    // The saved revision starts a new baseline: the page read before saving is not shown as if it were part of it.
    await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: "Editar Pérez" })).not.toBeInTheDocument();
    waiting.forEach(resolve => resolve());
    expect(await screen.findByText("C2")).toBeInTheDocument();
  });
  // The wait in place of the options shortened the screen and the scroll ended at its top. Until the options of the saved
  // revision arrive, the blocks that show them keep their height: the presentation with the preview above, and the options.
  // jsdom does not measure, so each observed block reports the test's height.
  it("keeps the height of the blocks that show the options while the saved revision loads", async () => {
    const sizes = new Map<Element, () => void>();
    vi.stubGlobal("ResizeObserver", class {
      readonly callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) { this.callback = callback; }
      observe(target: Element) { sizes.set(target, () => this.callback([], this as unknown as ResizeObserver)); }
      unobserve() {}
      disconnect() {}
    });
    try {
      setup(); let saved = false; const waiting: (() => void)[] = [];
      server.use(http.get("/api/forms/catalogs/" + id + "/items", async () => {
        if (saved) await new Promise<void>(resolve => waiting.push(resolve));
        return HttpResponse.json({ items: [saved ? { ...option, code: "C2" } : option], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false });
      }), http.put("/api/forms/catalogs/" + id, () => { saved = true; return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
      await mount("/catalogos/" + id); const user = userEvent.setup();
      await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
      const blocks = [...document.querySelectorAll<HTMLElement>('[data-slot="keep-height"]')];
      expect(blocks).toHaveLength(2);
      blocks.forEach((block, index) => {
        Object.defineProperty(block, "offsetHeight", { configurable: true, get: () => 400 + index * 240 });
        act(() => sizes.get(block)?.());
      });
      const code = screen.getByRole("textbox", { name: "Código" }); await user.clear(code); await pasteText(user, code, "C2");
      await doneOptions(user);
      await user.click(screen.getByRole("button", { name: "Guardar" }));
      await waitFor(() => expect(waiting.length).toBeGreaterThan(0));
      blocks.forEach((block, index) => expect(block).toHaveStyle({ minHeight: 400 + index * 240 + "px" }));
      waiting.forEach(resolve => resolve());
      expect(await screen.findByText("C2")).toBeInTheDocument();
      blocks.forEach(block => expect(block.style.minHeight).toBe(""));
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("updates the existing item code while keeping its identity and submits only the changed row", async () => {
    setup(); const bodies: unknown[] = []; let savedOption = option;
    server.use(http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [savedOption], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })), http.put("/api/forms/catalogs/" + id, async ({ request }) => { const body = await request.json() as { items: { code: string }[] }; bodies.push(body); savedOption = { ...option, code: body.items[0]!.code }; return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    const code = screen.getByRole("textbox", { name: "Código" }); await user.clear(code); await pasteText(user, code, "C2");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ expectedRevision: 1, items: [{ itemId, code: "C2", text: { es: "Pérez", en: null } }] });
    await screen.findByText("C2");
    await user.click(screen.getByRole("button", { name: "Editar Pérez" }));
    expect(screen.getByRole("textbox", { name: "Código" })).toHaveValue("C2");
  });
  it("saves an edited inactive option that lacks a required value, as the server allows", async () => {
    setup(); const fieldId = "01990000-0000-7000-8000-000000000031"; const bodies: { items: { itemId: string; text: { es: string }; isActive: boolean }[] }[] = [];
    const taxId = { id: fieldId, key: "tax_id", name: { es: "CUIT" }, type: "text", sourceCatalogId: null, required: true, unique: false, min: null, max: null, maxLength: null, role: "data", position: 1, isActive: true, valuesCount: 0, usedBy: [] };
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields: [taxId] })), http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, isActive: false }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })), http.put("/api/forms/catalogs/" + id, async ({ request }) => {
      bodies.push(await request.json() as typeof bodies[number]);
      return HttpResponse.json({ catalog: { ...initial, revision: 2, fields: [taxId] }, itemIdentityMap: {}, fieldIdentityMap: {} });
    }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Reactivar Pérez" }));
    await user.click(screen.getByRole("button", { name: "Editar Pérez" }));
    const text = screen.getByRole("textbox", { name: "Texto" }); await user.clear(text); await pasteText(user, text, "Pérez Norte");
    // The state is the shared piece to choose (2026-11-22).
    await user.click(screen.getByRole("button", { name: "Estado Activa" }));
    await user.click(within(await screen.findByRole("listbox", { name: "Estado" })).getByRole("option", { name: "De baja" }));
    await doneOptions(user);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ items: [{ itemId, text: { es: "Pérez Norte" }, isActive: false }] });
  });
  const fieldId = "01990000-0000-7000-8000-000000000031";
  const savedField = (values: { key: string; name: string; type: string; sourceCatalogId?: string }) => ({ id: fieldId, key: values.key, name: { es: values.name }, type: values.type, sourceCatalogId: values.sourceCatalogId ?? null, required: false, unique: false, min: null, max: null, maxLength: null, role: "data", position: 1, isActive: true, valuesCount: 1, usedBy: [] });
  function fieldSetup(field: ReturnType<typeof savedField>, values: Record<string, string>, answer: () => Response) {
    setup(); const bodies: { fields: Record<string, unknown>[]; items: Record<string, unknown>[] }[] = [];
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields: [field] })), http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, fields: values }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })), http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json() as typeof bodies[number]); return answer(); }));
    return bodies;
  }
  async function renameOption(user: ReturnType<typeof userEvent.setup>, done = true) {
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    const text = screen.getByRole("textbox", { name: "Texto" }); await user.clear(text); await pasteText(user, text, "Pérez Norte");
    if (done) await doneOptions(user);
  }
  it("lets the server review a type change instead of blocking Save", async () => {
    const term = savedField({ key: "term", name: "Plazo", type: "text" });
    const bodies = fieldSetup(term, { [fieldId]: "30 días" }, () => HttpResponse.json({ catalog: { ...initial, revision: 2, fields: [{ ...term, type: "integer" }] }, itemIdentityMap: {}, fieldIdentityMap: {} }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(within(await editField(user, "Plazo")).getByRole("button", { name: /^Tipo / }), "Entero");
    await applyFields(user);
    await renameOption(user);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ fields: [{ id: fieldId, type: "integer" }], items: [{ itemId, text: { es: "Pérez Norte" } }] });
    expect(bodies[0]!.items[0]).not.toHaveProperty("fields");
  });
  it("lets the server count missing values when a field becomes required", async () => {
    const message = "Completá el CUIT en las opciones activas.";
    const bodies = fieldSetup(savedField({ key: "tax_id", name: "CUIT", type: "text" }), {}, () => HttpResponse.json({ code: "Forms.Catalog.FieldValuesMissing", detail: message, errors: { "fields[0].required": [message] }, missingCount: 12 }, { status: 400 }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(within(await editField(user, "CUIT")).getByRole("checkbox", { name: "Obligatorio" }));
    await applyFields(user);
    await renameOption(user);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Faltan valores en 12 opciones activas.")).toBeInTheDocument();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ fields: [{ id: fieldId, required: true }] });
    expect(bodies[0]!.items[0]).not.toHaveProperty("fields");
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
  });
  it("does not send a reformatted value when another column of the option changes", async () => {
    const amount = savedField({ key: "amount", name: "Cantidad", type: "integer" });
    const bodies = fieldSetup(amount, { [fieldId]: "1500" }, () => HttpResponse.json({ catalog: { ...initial, revision: 2, fields: [{ ...amount, type: "text" }] }, itemIdentityMap: {}, fieldIdentityMap: {} }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(within(await editField(user, "Cantidad")).getByRole("button", { name: /^Tipo / }), "Texto");
    await applyFields(user);
    await renameOption(user, false);
    expect(screen.getByRole("textbox", { name: "Cantidad" })).toHaveValue("1.500");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ fields: [{ id: fieldId, type: "text" }], items: [{ itemId, text: { es: "Pérez Norte" } }] });
    expect(bodies[0]!.items[0]).not.toHaveProperty("fields");
  });
  it("shows a saved value that is not an option yet while a change to a catalog field is pending", async () => {
    fieldSetup(savedField({ key: "zone", name: "Zona", type: "text" }), { [fieldId]: "Sur" }, () => HttpResponse.json({}, { status: 500 }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(within(await editField(user, "Zona")).getByRole("button", { name: /^Tipo / }), "Elegir de un catálogo");
    await applyFields(user);
    expect(within(await screen.findByRole("table")).getByText("Sur", { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Editar Pérez" }));
    expect(screen.getByRole("button", { name: "Zona Sur" })).toBeInTheDocument();
  });
  const sourceId = "01990000-0000-7000-8000-000000000040", southId = "01990000-0000-7000-8000-000000000041";
  // Pérez's loaded value of a field saved as an option of «Zonas» or as a yes/no, shown in «En WhatsApp» after its text.
  function savedTypeSetup(field: ReturnType<typeof savedField>, value: string, texts = {}) {
    setup(); sourceSetup();
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields: [field], presentation: { title: ["text", fieldId], description: [] } })),
      http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, fields: { [fieldId]: value }, fieldTexts: texts }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })));
  }
  // The source catalog «Zonas», with its option «Sur».
  function sourceSetup() {
    server.use(http.get("/api/forms/catalogs", () => HttpResponse.json({ items: [{ valueType: "Text", id: sourceId, name: "Zonas", description: null, origin: "Manual", optionsCount: 1, usageCount: null, state: "Active", stateReason: null, canEdit: true }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false, filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } } })),
      http.get("/api/forms/catalogs/" + sourceId, () => HttpResponse.json({ ...initial, id: sourceId, key: sourceId.replaceAll("-", ""), name: { es: "Zonas", en: "Zones" } })),
      http.get("/api/forms/catalogs/" + sourceId + "/items", () => HttpResponse.json({ items: [{ ...option, id: southId, code: "S", text: { es: "Sur", en: "South" } }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })));
  }

  it("does not read the source catalogs of two columns before opening a cell", async () => {
    viewport(true);
    setup();
    const otherSource = "01990000-0000-7000-8000-000000000042";
    const otherField = "01990000-0000-7000-8000-000000000043";
    const reads: string[] = [];
    const fields = [
      savedField({ key: "zone", name: "Zona", type: "catalog", sourceCatalogId: sourceId }),
      { ...savedField({ key: "area", name: "Área", type: "catalog", sourceCatalogId: otherSource }), id: otherField },
    ];
    server.use(
      http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields })),
      http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({
        items: [{ ...option, fields: { [fieldId]: southId, [otherField]: southId },
          fieldTexts: { [fieldId]: { es: "Sur" }, [otherField]: { es: "Centro" } } }],
        page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false,
      })),
      http.get("/api/forms/catalogs/:source", ({ params }) => {
        const source = String(params.source);
        reads.push(source);
        return HttpResponse.json({ ...initial, id: source, key: source.replaceAll("-", ""), name: { es: "Origen" } });
      }),
      http.get("/api/forms/catalogs/:source/items", ({ params }) => {
        reads.push(`${params.source}/items`);
        return HttpResponse.json({ items: [{ ...option, text: { es: "Norte" } }],
          page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false });
      }),
    );
    await mount("/catalogos/" + id);
    const cell = await screen.findByRole("button", { name: /Fila 1 · Zona/ });
    expect(screen.getByRole("button", { name: /Fila 1 · Área/ })).toHaveTextContent("Centro");
    expect(reads).toEqual([]);

    await userEvent.click(cell);
    expect(await screen.findByRole("option", { name: "Norte" })).toBeInTheDocument();
    expect(reads).toEqual([sourceId, sourceId + "/items"]);
  });

  it("shows the text of a saved option while a change to another type is pending, read-only with Clear", async () => {
    viewport(true); savedTypeSetup(savedField({ key: "zone", name: "Zona", type: "catalog", sourceCatalogId: sourceId }), southId, { [fieldId]: { es: "Sur", en: "South" } });
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(within(await editField(user, "Zona")).getByRole("button", { name: /^Tipo / }), "Texto");
    await applyFields(user);
    const cell = screen.getByRole("textbox", { name: "Fila 1 · Zona" });
    expect(cell).toHaveValue("Sur");
    expect(cell).toHaveAttribute("readonly");
    await user.click(screen.getByRole("button", { name: "Elegí una opción" }));
    expect(screen.getByRole("radio", { name: "Pérez · Sur" })).toBeInTheDocument();
    expect(screen.getAllByText("Pérez · Sur").length).toBeGreaterThan(1);
    expect(screen.queryByText(new RegExp(southId))).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue(southId)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar Fila 1 · Zona" }));
    expect(screen.getByRole("textbox", { name: "Fila 1 · Zona" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Fila 1 · Zona" })).not.toHaveAttribute("readonly");
  });
  it("shows Sí or No for a saved yes/no while a change to another type is pending, in the row and in the option editor", async () => {
    viewport(false); savedTypeSetup(savedField({ key: "gps", name: "Con GPS", type: "boolean" }), "true");
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(within(await editField(user, "Con GPS")).getByRole("button", { name: /^Tipo / }), "Texto");
    await applyFields(user);
    expect(within(screen.getByRole("row", { name: /Pérez/ })).getByText("Sí", { exact: true })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Editar Pérez" }));
    const input = screen.getByRole("textbox", { name: "Con GPS" });
    expect(input).toHaveValue("Sí");
    expect(input).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Limpiar Con GPS" })).toBeInTheDocument();
    expect(screen.getByText("Pérez · Sí")).toBeInTheDocument();
    expect(screen.queryByText(/true/)).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("true")).not.toBeInTheDocument();
  });
  it("says on the row which edited value is wrong and why, before saving", async () => {
    viewport(true); const bodies = fieldSetup(savedField({ key: "term", name: "Plazo", type: "integer" }), { [fieldId]: "30" }, () => HttpResponse.json({}, { status: 500 }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const cell = await screen.findByRole("textbox", { name: "Fila 1 · Plazo" });
    await user.clear(cell); await pasteText(user, cell, "30 días");
    expect(cell).toBeInvalid();
    expect(cell).toHaveAccessibleDescription("Fila 1 · Plazo: «30 días» no es un número entero.");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(bodies).toEqual([]); expect(cell).toBeInvalid();
  });
  const secondItemId = "01990000-0000-7000-8000-000000000022";
  const termRows = [{ ...option, fields: { [fieldId]: "30 días" } }, { ...option, id: secondItemId, code: "C2", text: { es: "Gómez", en: null }, position: 2, fields: { [fieldId]: "60 días" } }];
  function viewport(desktop: boolean) {
    vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: desktop && query === "(min-width: 640px)", media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as MediaQueryList);
  }
  // «Plazo» goes from text to integer: the first Save comes back with `invalid` on the given option, later ones succeed.
  function conversionSetup(invalid = termRows[0]!) {
    const term = savedField({ key: "term", name: "Plazo", type: "text" });
    const message = "Hay valores que no se convierten al tipo nuevo.";
    const requests: URLSearchParams[] = []; let saves = 0;
    setup();
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, itemsCount: 2, fields: [term] })),
      http.get("/api/forms/catalogs/" + id + "/items", ({ request }) => {
        const query = new URL(request.url).searchParams; requests.push(query);
        const ids = query.getAll("ids"), items = ids.length ? termRows.filter(row => ids.includes(row.id)) : termRows;
        return HttpResponse.json({ items, page: 1, pageSize: Number(query.get("pageSize")), totalCount: items.length, totalPages: 1, hasPrevious: false, hasNext: false });
      }),
      http.put("/api/forms/catalogs/" + id, () => saves++
        ? HttpResponse.json({ catalog: { ...initial, revision: 2, itemsCount: 2, fields: [{ ...term, type: "integer" }] }, itemIdentityMap: {}, fieldIdentityMap: {} })
        : HttpResponse.json({ code: "Forms.Catalog.FieldTypeNotConvertible", title: "Datos inválidos", detail: message, errors: { "fields[0].type": [message] }, convertedCount: 1, invalidCount: 1, invalidRows: [{ itemId: invalid.id, code: invalid.code, row: invalid.position, value: invalid.fields[fieldId], reason: "invalid" }] }, { status: 400, headers: { "content-type": "application/problem+json" } })));
    return requests;
  }
  async function saveTypeChange(user: ReturnType<typeof userEvent.setup>) {
    await mount("/catalogos/" + id);
    await pick(within(await editField(user, "Plazo")).getByRole("button", { name: /^Tipo / }), "Entero");
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    return screen.findByRole("dialog", { name: "Cambiar el tipo de «Plazo»" });
  }
  async function showErrorRows(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(await saveTypeChange(user)).getByRole("button", { name: "Ver la fila en la tabla" }));
    expect(await screen.findByText("Con error · 1 fila")).toBeInTheDocument();
  }
  it("opens the type change dialog from the server rows and filters the table to them", async () => {
    viewport(true); const requests = conversionSetup(); const user = userEvent.setup();
    const dialog = await saveTypeChange(user);
    // The type and the counts as the data of a record (lista de chequeo, 2026-11-11).
    expect(within(dialog).getAllByRole("term").map(term => [term.textContent, term.nextElementSibling?.textContent])).toEqual([["Tipo guardado", "Texto"], ["Tipo nuevo", "Entero"], ["Valores cargados", "2"], ["Se convierten", "1"], ["No se convierten", "1"]]);
    expect(within(dialog).getByRole("cell", { name: "«30 días» no es un número entero." })).toBeInTheDocument();
    expect(screen.queryByText(/Revisá las opciones con código/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Ver la fila en la tabla" }));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Texto de la opción 2" })).not.toBeInTheDocument());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(requests.at(-1)?.getAll("ids")).toEqual([itemId]);
    expect(requests.at(-1)?.get("pageSize")).toBe("50");
    expect(requests.at(-1)?.get("sort")).toBe("position");
    const cell = screen.getByRole("textbox", { name: "Fila 1 · Plazo" });
    expect(cell).toBeInvalid();
    expect(cell).toHaveAccessibleDescription("Fila 1 · Plazo: «30 días» no es un número entero.");
    expect(screen.getByText("Con error · 1 fila")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quitar el filtro" }));
    expect(await screen.findByRole("textbox", { name: "Texto de la opción 2" })).toBeInTheDocument();
    expect(screen.queryByText("Con error · 1 fila")).not.toBeInTheDocument();
    expect(requests.at(-1)?.getAll("ids")).toEqual([]);
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeInvalid();
    await user.clear(screen.getByRole("textbox", { name: "Fila 1 · Plazo" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Fila 1 · Plazo" }), "30");
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeValid();
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
  });
  it("marks the value that does not convert on a 390 px screen too", async () => {
    viewport(false); conversionSetup(); const user = userEvent.setup();
    await showErrorRows(user);
    await waitFor(() => expect(screen.queryByRole("row", { name: /Gómez/ })).not.toBeInTheDocument());
    expect(within(screen.getByRole("row", { name: /Pérez/ })).getByText("«30 días» no es un número entero.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quitar el filtro" }));
    expect(await screen.findByRole("row", { name: /Gómez/ })).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Pérez/ })).getByText("«30 días» no es un número entero.")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Gómez/ })).queryByText(/no es un número entero/)).not.toBeInTheDocument();
  });
  it("keeps the catalog's last option from moving down while only the rows with errors show", async () => {
    viewport(true); conversionSetup(termRows[1]); const user = userEvent.setup();
    await showErrorRows(user);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Bajar Pérez" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Bajar Gómez" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Subir Gómez" })).toBeEnabled();
  });
  it("goes back to the whole list when searching while the rows with errors show", async () => {
    viewport(true); const requests = conversionSetup(); const user = userEvent.setup();
    await showErrorRows(user);
    await user.type(screen.getByRole("searchbox", { name: "Buscar opción" }), "Gó");
    await waitFor(() => expect(screen.queryByText("Con error · 1 fila")).not.toBeInTheDocument());
    await waitFor(() => expect(requests.at(-1)?.get("search")).toBe("Gó"));
    expect(requests.at(-1)?.getAll("ids")).toEqual([]);
  });
  it("drops the marks and the filter when the field goes back to its saved type", async () => {
    viewport(true); const requests = conversionSetup(); const user = userEvent.setup();
    await showErrorRows(user);
    await pick(within(await editField(user, "Plazo")).getByRole("button", { name: /^Tipo / }), "Texto");
    await applyFields(user);
    expect(await screen.findByRole("textbox", { name: "Texto de la opción 2" })).toBeInTheDocument();
    expect(screen.queryByText("Con error · 1 fila")).not.toBeInTheDocument();
    expect(requests.at(-1)?.getAll("ids")).toEqual([]);
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeValid();
  });
  it("drops the filter when saving again", async () => {
    viewport(true); const requests = conversionSetup(); const user = userEvent.setup();
    await showErrorRows(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByText("Con error · 1 fila")).not.toBeInTheDocument());
    expect(await screen.findByRole("textbox", { name: "Texto de la opción 2" })).toBeInTheDocument();
    expect(requests.at(-1)?.getAll("ids")).toEqual([]);
  });
  it("keeps the way back to the whole list when reading the rows with errors fails", async () => {
    viewport(true); const requests = conversionSetup(); const user = userEvent.setup();
    server.use(http.get("/api/forms/catalogs/" + id + "/items", ({ request }) => {
      const query = new URL(request.url).searchParams; requests.push(query);
      return query.getAll("ids").length ? HttpResponse.json({ code: "General.Unexpected", title: "Falló", status: 500 }, { status: 500 }) : HttpResponse.json({ items: termRows, page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false });
    }));
    await user.click(within(await saveTypeChange(user)).getByRole("button", { name: "Ver la fila en la tabla" }));
    expect(await screen.findByText("No pudimos cargar las opciones.")).toBeInTheDocument();
    expect(screen.getByText("Con error · 1 fila")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Quitar el filtro" }));
    expect(await screen.findByRole("textbox", { name: "Texto de la opción 2" })).toBeInTheDocument();
    expect(screen.queryByText("No pudimos cargar las opciones.")).not.toBeInTheDocument();
    expect(requests.at(-1)?.getAll("ids")).toEqual([]);
  });
  it("keeps the focus where the person types after a type change marks an option already changed in the draft", async () => {
    viewport(true); conversionSetup(); const user = userEvent.setup();
    await mount("/catalogos/" + id);
    await pick(within(await editField(user, "Plazo")).getByRole("button", { name: /^Tipo / }), "Entero");
    await applyFields(user);
    const text = await screen.findByRole("textbox", { name: "Texto de la opción 1" });
    await user.clear(text); await pasteText(user, text, "Pérez Norte");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Cambiar el tipo de «Plazo»" })).getByRole("button", { name: "Cancelar" }));
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeInvalid();
    const code = screen.getByRole("textbox", { name: "Código de la opción 1" });
    await user.type(code, "XY");
    expect(code).toHaveFocus();
    expect(code).toHaveValue("C1XY");
    expect(screen.queryByRole("textbox", { name: "Texto" })).not.toBeInTheDocument();
  });
  // «Plazo» keeps its type and narrows a rule: the Save comes back with every saved value that breaks it, on that control.
  function rulesSetup(control: "maxLength" | "unique" | "max", reason: "length" | "invalid" | "range", rows: readonly (typeof termRows)[number][] = termRows, term = savedField({ key: "term", name: "Plazo", type: "text" })) {
    const message = "Hay valores que no cumplen las reglas del campo.";
    const requests: URLSearchParams[] = [];
    setup();
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, itemsCount: 2, fields: [term] })),
      http.get("/api/forms/catalogs/" + id + "/items", ({ request }) => {
        const query = new URL(request.url).searchParams; requests.push(query);
        const ids = query.getAll("ids"), items = ids.length ? rows.filter(row => ids.includes(row.id)) : rows;
        return HttpResponse.json({ items, page: 1, pageSize: Number(query.get("pageSize")), totalCount: items.length, totalPages: 1, hasPrevious: false, hasNext: false });
      }),
      http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Forms.Catalog.FieldValuesIncompatible", title: "Datos inválidos", detail: message, errors: { [`fields[0].${control}`]: [message] }, invalidCount: rows.length, invalidRows: rows.map(row => ({ itemId: row.id, code: row.code, row: row.position, value: row.fields[fieldId], reason })) }, { status: 400, headers: { "content-type": "application/problem+json" } })));
    return requests;
  }
  it("marks every saved value that breaks a narrowed rule and filters the table to them without the type change dialog", async () => {
    viewport(true); const requests = rulesSetup("maxLength", "length"); const user = userEvent.setup();
    await mount("/catalogos/" + id);
    await pasteText(user, within(await editField(user, "Plazo")).getByRole("spinbutton", { name: "Máximo de caracteres" }), "5");
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("2 opciones tienen valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    expect(screen.getByText("«Plazo» · Máximo de caracteres: Hay valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeInvalid();
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toHaveAccessibleDescription("Fila 1 · Plazo: «30 días» supera los 5 caracteres.");
    expect(screen.getByRole("textbox", { name: "Fila 2 · Plazo" })).toBeInvalid();
    expect(screen.getByRole("textbox", { name: "Fila 2 · Plazo" })).toHaveAccessibleDescription("Fila 2 · Plazo: «60 días» supera los 5 caracteres.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Tipo nuevo")).not.toBeInTheDocument();
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Ver los 2 en la tabla" }));
    expect(await screen.findByText("Con error · 2 filas")).toBeInTheDocument();
    await waitFor(() => expect(requests.at(-1)?.getAll("ids")).toEqual([itemId, secondItemId]));
    expect(screen.queryByRole("button", { name: "Ver los 2 en la tabla" })).not.toBeInTheDocument();
    await user.clear(within(await editField(user, "Plazo")).getByRole("spinbutton", { name: "Máximo de caracteres" }));
    await applyFields(user);
    await waitFor(() => expect(screen.queryByText("Con error · 2 filas")).not.toBeInTheDocument());
    expect(screen.getByRole("textbox", { name: "Fila 1 · Plazo" })).toBeValid();
  });
  it("says that a value is repeated when switching on «único» finds it in several options", async () => {
    viewport(true); rulesSetup("unique", "invalid", termRows.map(row => ({ ...row, fields: { [fieldId]: "30 días" } }))); const user = userEvent.setup();
    await mount("/catalogos/" + id);
    await user.click(within(await editField(user, "Plazo")).getByRole("checkbox", { name: "Único" }));
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("2 opciones tienen valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    for (const name of ["Fila 1 · Plazo", "Fila 2 · Plazo"]) expect(screen.getByRole("textbox", { name })).toHaveAccessibleDescription(name + ": «30 días» se repite en otra opción activa.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  async function removePlazo(user: ReturnType<typeof userEvent.setup>) {
    await user.click(within(screen.getByRole("dialog", { name: /^Campos de/ })).getByRole("button", { name: "Quitar campo" }));
    const dialog = await screen.findByRole("dialog", { name: "Quitar «Plazo»" });
    await user.click(within(dialog).getByRole("checkbox", { name: "Sí, quitar el campo y su valor" }));
    await user.click(within(dialog).getByRole("button", { name: "Quitar el campo" }));
  }
  it("does not offer to show in the table the rows of a rule change on a field removed in the same save", async () => {
    viewport(true); rulesSetup("maxLength", "length"); const user = userEvent.setup();
    await mount("/catalogos/" + id);
    await pasteText(user, within(await editField(user, "Plazo")).getByRole("spinbutton", { name: "Máximo de caracteres" }), "5");
    await removePlazo(user);
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("2 opciones tienen valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    // The table leaves the removed field's column out: the notice names the field, and «Revisar» opens it with the way to restore it.
    expect(screen.getByText("«Plazo»: Hay valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver los 2 en la tabla" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Revisar" }));
    expect(within(screen.getByRole("dialog", { name: /^Campos de/ })).getByRole("button", { name: "Restaurar el campo" })).toBeInTheDocument();
  });
  it("does not offer to show in the table the rows of a type change on a field removed in the same save", async () => {
    viewport(true); conversionSetup(); const user = userEvent.setup();
    await mount("/catalogos/" + id);
    await pick(within(await editField(user, "Plazo")).getByRole("button", { name: /^Tipo / }), "Entero");
    await removePlazo(user);
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const dialog = await screen.findByRole("dialog", { name: "Cambiar el tipo de «Plazo»" });
    expect(within(dialog).getByRole("cell", { name: "«30 días» no es un número entero." })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Ver la fila en la tabla" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
  });
  it("quotes the text of a repeated option, never its identity, when «único» is switched on a catalog field", async () => {
    viewport(true); sourceSetup(); const user = userEvent.setup();
    rulesSetup("unique", "invalid", termRows.map(row => ({ ...row, fields: { [fieldId]: southId }, fieldTexts: { [fieldId]: { es: "Sur", en: "South" } } })), savedField({ key: "zone", name: "Zona", type: "catalog", sourceCatalogId: sourceId }));
    await mount("/catalogos/" + id);
    await user.click(within(await editField(user, "Zona")).getByRole("checkbox", { name: "Único" }));
    await applyFields(user);
    await screen.findByRole("button", { name: "Editar Gómez" });
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("2 opciones tienen valores que no cumplen las reglas del campo.")).toBeInTheDocument();
    for (const name of ["Fila 1 · Zona", "Fila 2 · Zona"]) expect(screen.getByRole("button", { name: name + " Sur" })).toHaveAccessibleDescription(name + ": «Sur» se repite en otra opción activa.");
    expect(screen.queryByText(new RegExp(southId))).not.toBeInTheDocument();
  });
  it("quotes a saved decimal that breaks a new maximum as its cell shows it, next to the range", async () => {
    viewport(true); const user = userEvent.setup();
    rulesSetup("max", "range", [{ ...option, fields: { [fieldId]: "1500.5" } }], savedField({ key: "amount", name: "Importe", type: "decimal" }));
    await mount("/catalogos/" + id);
    await pasteText(user, within(await editField(user, "Importe")).getByRole("textbox", { name: "Máximo" }), "1.000");
    await applyFields(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("1 opción tiene un valor que no cumple las reglas del campo.")).toBeInTheDocument();
    const cell = screen.getByRole("textbox", { name: "Fila 1 · Importe" });
    expect(cell).toHaveValue("1.500,5");
    expect(cell).toHaveAccessibleDescription("Fila 1 · Importe: «1.500,5» está fuera del rango: hasta 1.000.");
  });
  it("retains a conflicted draft through reread and requires an explicit adoption without a second write", async () => {
    setup(); let writes = 0;
    server.use(http.put("/api/forms/catalogs/" + id, () => { writes++; return HttpResponse.json({ code: "Forms.Catalog.RevisionConflict" }, { status: 409 }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const name = await screen.findByRole("textbox", { name: "Nombre" }); await user.clear(name); await pasteText(user, name, "Mi catálogo");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await user.click(await screen.findByRole("button", { name: "Revisar" }));
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, revision: 2, name: { es: "Catálogo actual", en: "Current catalog" } })));
    await user.click(screen.getByRole("button", { name: "Releer" }));
    const dialog = await screen.findByRole("dialog", { name: "Revisión del catálogo" });
    expect(within(dialog).getByText("Catálogo actual", { exact: true })).toBeInTheDocument();
    expect(name).toHaveValue("Mi catálogo");
    await user.click(within(dialog).getByRole("button", { name: "Usar la revisión actual" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Catálogo actual"));
    expect(writes).toBe(1);
  });
  // Every wait shows on the control that started it (2026-10-31, LC1-A): the gerund on the button, which takes no second click.
  it("says Guardando… on Save while the catalog saves", async () => {
    setup(); let writes = 0, release: (() => void) | undefined;
    server.use(http.put("/api/forms/catalogs/" + id, async () => { writes++; await new Promise<void>(resolve => { release = resolve; }); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), " editado");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const saving = await screen.findByRole("button", { name: "Guardando…" });
    expect(saving).toHaveAttribute("aria-busy", "true"); expect(saving).toBeDisabled();
    await waitFor(() => expect(release).toBeDefined());
    expect(writes).toBe(1);
    await act(async () => { release!(); });
    expect(await screen.findByRole("button", { name: "Guardar" })).not.toHaveAttribute("aria-busy");
  });
  it("says Exportando… on Export until the file arrives", async () => {
    setup(); let done: ((file: Awaited<ReturnType<typeof catalogImports.exportCatalog>>) => void) | undefined;
    vi.spyOn(catalogImports, "exportCatalog").mockImplementation(() => new Promise(resolve => { done = resolve; }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Exportar" }));
    expect(await screen.findByRole("button", { name: "Exportando…" })).toHaveAttribute("aria-busy", "true");
    // The template, in «⋯», waits for the same download: its trigger keeps its name and does not spin.
    expect(screen.getByRole("button", { name: "Más acciones de opciones" })).not.toHaveAttribute("aria-busy");
    await act(async () => { done!({ blob: new Blob(["xlsx"]), fileName: "Clientes.xlsx", contentLanguage: "es" }); });
    expect(await screen.findByRole("button", { name: "Exportar" })).not.toHaveAttribute("aria-busy");
  });
  // LR2-A, as «Revisión del borrador» (2026-11-11): the datum once and both versions side by side, without a legend.
  it("compares the draft with the current revision side by side and rereads with Releyendo… while the current one waits in its place", async () => {
    setup();
    server.use(http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Forms.Catalog.RevisionConflict" }, { status: 409 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const nameInput = await screen.findByRole("textbox", { name: "Nombre" });
    await pasteText(user, nameInput, " editado");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await user.click(await screen.findByRole("button", { name: "Revisar" }));
    const dialog = await screen.findByRole("dialog", { name: "Revisión del catálogo" });
    expect(dialog).not.toHaveAccessibleDescription();
    expect(within(dialog).getAllByRole("columnheader").map(header => header.textContent)).toEqual(["Dato", "La revisión actual", "Tu borrador"]);
    expect(within(dialog).getAllByRole("rowheader").map(header => header.textContent)).toEqual(["Nombre", "Descripción"]);
    const versions = (datum: string) => within(within(dialog).getByRole("rowheader", { name: datum }).closest("tr")!).getAllByRole("cell").map(cell => cell.textContent);
    expect(versions("Nombre")).toEqual(["—", (nameInput as HTMLInputElement).value]);
    expect(versions("Descripción")).toEqual(["—", "Visitas"]);
    let release: (() => void) | undefined;
    server.use(http.get("/api/forms/catalogs/" + id, async () => { await new Promise<void>(resolve => { release = resolve; }); return HttpResponse.json({ ...initial, revision: 2, name: { es: "Catálogo actual", en: "Current catalog" } }); }));
    await user.click(within(dialog).getByRole("button", { name: "Releer" }));
    expect(within(dialog).getByRole("button", { name: "Releyendo…" })).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("status")).toBeInTheDocument();
    await waitFor(() => expect(release).toBeDefined());
    await act(async () => { release!(); });
    await waitFor(() => expect(versions("Nombre")).toEqual(["Catálogo actual", (nameInput as HTMLInputElement).value]));
    expect(within(dialog).getByRole("button", { name: "Releer" })).not.toHaveAttribute("aria-busy");
  });
  it("reports a source in use without entering review", async () => {
    setup(); let writes = 0; const detail = "Un campo o un dato de las personas toma sus valores de este catálogo: no se puede dar de baja.";
    server.use(http.put("/api/forms/catalogs/" + id, () => { writes++; return HttpResponse.json({ code: "Forms.Catalog.SourceInUse", detail }, { status: 409 }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(within((await openCatalogActions()).menu).getByRole("menuitem", { name: "Dar de baja" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Dar de baja" }));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([notice]) => notice.kind === "error" && notice.message === detail)).toBe(true));
    expect(writes).toBe(1);
    expect(screen.queryByText("Revisión del catálogo")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Revisar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    expect(within((await openCatalogActions()).menu).getByRole("menuitem", { name: "Reactivar" })).not.toHaveAttribute("aria-disabled");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("textbox", { name: "Nombre" })).not.toHaveAttribute("readonly");
  });
  it("shows the uses of a field that became in use and restores it without discarding the draft", async () => {
    setup(); const fieldId = "01990000-0000-7000-8000-000000000031"; const bodies: { name: { es: string }; fields: { id: string | null; isActive: boolean }[] }[] = [];
    const taxId = { id: fieldId, key: "tax_id", name: { es: "CUIT" }, type: "text", sourceCatalogId: null, required: false, unique: false, min: null, max: null, maxLength: null, role: "data", position: 1, isActive: true, valuesCount: 0, usedBy: [] };
    const message = "El campo está en uso. Sacá esos usos para quitarlo.";
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields: [taxId] })), http.put("/api/forms/catalogs/" + id, async ({ request }) => {
      const body = await request.json() as typeof bodies[number]; bodies.push(body);
      return bodies.length === 1
        ? HttpResponse.json({ code: "Forms.Catalog.FieldInUse", detail: message, errors: { "fields[0].isActive": [message] }, uses: [{ definitionId: "01990000-0000-7000-8000-000000000032", formName: "Pedir repuesto", question: "Proveedor", questionId: "01990000-0000-7000-8000-000000000033", stage: "Active" }] }, { status: 409 })
        : HttpResponse.json({ catalog: { ...initial, revision: 2, name: { es: body.name.es, en: "Customers" }, fields: [taxId] }, itemIdentityMap: {}, fieldIdentityMap: {} });
    }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const name = await screen.findByRole("textbox", { name: "Nombre" }); await user.clear(name); await pasteText(user, name, "Mi catálogo");
    await user.click(within(await editField(user, "CUIT")).getByRole("button", { name: "Quitar campo" }));
    await user.click(within(screen.getByRole("dialog", { name: "Quitar «CUIT»" })).getByRole("button", { name: "Quitar el campo" }));
    await applyFields(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("«CUIT»: " + message)).toBeInTheDocument();
    expect(screen.queryByText("Revisión del catálogo")).not.toBeInTheDocument();
    expect(vi.mocked(notify).mock.calls.filter(([notice]) => notice.kind === "error")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Revisar" }));
    const fields = screen.getByRole("dialog", { name: /^Campos de/ });
    // The use is a row: the form as the datum, the question with its stage as the value (lista de chequeo, 2026-11-11).
    const use = within(fields).getByText("Pedir repuesto", { selector: "dt" }).nextElementSibling as HTMLElement;
    expect(within(use).getByText("Proveedor")).toBeInTheDocument();
    expect(within(use).getByText("En la versión activa")).toBeInTheDocument();
    expect(within(fields).getByText(message)).toBeInTheDocument();
    await user.click(within(fields).getByRole("button", { name: "Restaurar el campo" }));
    expect(within(fields).queryByText("Pedir repuesto", { selector: "dt" })).not.toBeInTheDocument();
    await applyFields(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[0]).toMatchObject({ name: { es: "Mi catálogo" }, fields: [{ id: fieldId, isActive: false }] });
    expect(bodies[1]).toMatchObject({ name: { es: "Mi catálogo" }, fields: [{ id: fieldId, isActive: true }] });
  });
  it("allows catalog Read without form template Read and hides all writes without Manage", async () => {
    setup(["formcatalogs.read"]); await mount("/catalogos/" + id);
    expect(await screen.findByRole("textbox", { name: "Nombre" })).toHaveAttribute("readonly");
    await within(await screen.findByRole("table")).findByText("Pérez");
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Acciones del catálogo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar opción" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar Pérez" })).not.toBeInTheDocument();
  });
  it("keeps the draft read-only when Manage is revoked while Read remains", async () => {
    setup(); await mount("/catalogos/" + id); const user = userEvent.setup();
    const name = await screen.findByRole("textbox", { name: "Nombre" }); await user.clear(name); await pasteText(user, name, "Borrador conservado");
    act(() => queryClient.setQueryData<CurrentUser>(currentUserQueryKey(), previous => previous ? ({ ...previous, permissions: ["formcatalogs.read"] }) : previous));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveAttribute("readonly"));
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Borrador conservado");
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
  });
  it("preserves a failed new catalog and allows an explicit retry without a nonexistent resource review", async () => {
    setup(); let calls = 0;
    server.use(http.post("/api/forms/catalogs", async ({ request }) => { calls++; const body = await request.json() as { items: { localId: string }[] }; return calls === 1 ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json({ catalog: { ...initial, itemsCount: 0 }, itemIdentityMap: Object.fromEntries(body.items.map(item => [item.localId, itemId])), fieldIdentityMap: {} }, { status: 201 }); }));
    const router = await mount("/catalogos/nuevo"); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), "Clientes"); await pasteText(user, screen.getByRole("textbox", { name: "Descripción" }), "Visitas");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(calls).toBe(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled());
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Clientes");
    expect(screen.queryByRole("button", { name: "Revisar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Releer" })).not.toBeInTheDocument();
    expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "error")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/catalogos/" + id));
    expect(calls).toBe(2);
  });
  it("queues several persisted moves without a request and saves them together without positions", async () => {
    setup(); const secondId = "01990000-0000-7000-8000-000000000022";
    let rows = [option, { ...option, id: secondId, code: "C2", text: { es: "López", en: null }, position: 2 }];
    const bodies: Record<string, unknown>[] = [];
    server.use(http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: rows, page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false })), http.put("/api/forms/catalogs/" + id, async ({ request }) => {
      bodies.push(await request.json() as Record<string, unknown>);
      rows = [rows[1]!, rows[0]!].map((row, index) => ({ ...row, position: index + 1 }));
      return HttpResponse.json({ catalog: { ...initial, revision: 2, itemsCount: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} });
    }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Bajar Pérez" }));
    await user.click(screen.getByRole("button", { name: "Subir López" }));
    expect(bodies).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("2 movimientos pendientes");
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ expectedRevision: 1, items: [], moves: [{ itemId, direction: "down" }, { itemId: secondId, direction: "up" }] });
    await waitFor(() => expect(screen.queryByText(/movimientos pendientes/)).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Subir López" })).toBeDisabled();
    expect(bodies[0]).not.toHaveProperty("position");
  });

  it("allows reversing a queued move before saving even when the confirmed position is first", async () => {
    setup(); const bodies: unknown[] = [];
    server.use(http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [option, { ...option, id: "01990000-0000-7000-8000-000000000022", code: "C2", text: { es: "López", en: null }, position: 2 }], page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false })), http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    expect(await screen.findByRole("button", { name: "Subir Pérez" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Bajar Pérez" }));
    expect(screen.getByRole("button", { name: "Subir Pérez" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Subir Pérez" }));
    expect(bodies).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ items: [], moves: [{ itemId, direction: "down" }, { itemId, direction: "up" }] });
  });

  it("opens the invalid option and binds server validation to its fields without a duplicate toast", async () => {
    setup(); server.use(http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Validation.Failed", errors: { "items[0].code": ["Código ya usado en otra página."], "items[0].text.es": ["Revisá el texto." ] } }, { status: 400 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    await user.clear(screen.getByRole("textbox", { name: "Código" }));
    await pasteText(user, screen.getByRole("textbox", { name: "Código" }), "C99");
    await doneOptions(user);
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const code = await screen.findByRole("textbox", { name: "Código" });
    expect(code).toHaveAttribute("aria-invalid", "true");
    expect(code).toHaveAccessibleDescription("Código ya usado en otra página.");
    expect(screen.getByRole("textbox", { name: "Texto" })).toHaveAccessibleDescription("Revisá el texto.");
    expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "error")).toHaveLength(0);
  });

  it.each(["es", "en"] as const)("keeps the header without a pending draft status in %s", async culture => {
    const label = (es: string, en: string) => culture === "es" ? es : en;
    setup(undefined, culture); await i18n.changeLanguage(culture);
    server.use(http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Forms.Catalog.RevisionConflict" }, { status: 409 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const name = await screen.findByRole("textbox", { name: label("Nombre", "Name") });
    await within(await screen.findByRole("table")).findByText("Pérez");
    // Without changes Save is off; an edit turns it on, and that is what says there are changes.
    const save = () => screen.getByRole("button", { name: label("Guardar", "Save") });
    expect(save()).toBeDisabled();
    await user.clear(name); await pasteText(user, name, "Borrador");
    expect(save()).toBeEnabled();
    // Beside the title goes only the catalog's state: an enabled Save already says there are changes.
    const status = () => screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(status()).toHaveTextContent(label("Activo", "Active"));
    expect(status()).not.toHaveTextContent(label("Cambios sin guardar", "Unsaved changes"));
    expect(screen.queryByText(label("Cambios sin guardar", "Unsaved changes"))).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: label("Guardar", "Save") }));
    // The catalog review is its own surface, with Review in its band beside the title, not in its body.
    const review = await screen.findByRole("region", { name: label("Revisión del catálogo", "Catalog review") });
    const band = within(review).getByRole("heading", { name: label("Revisión del catálogo", "Catalog review") }).parentElement!;
    expect(within(band).getByRole("button", { name: label("Revisar", "Review") })).toBeInTheDocument();
    expect(status()).not.toHaveTextContent(label("Cambios sin guardar", "Unsaved changes"));
    // With a review pending Save stays off, although the draft keeps its changes.
    expect(save()).toBeDisabled();
  });
  it("lets Save mark an invalid typed value and open its option without a request", async () => {
    setup(); const bodies: unknown[] = [];
    const typed = { ...initial, valueType: "Decimal" };
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(typed)),
      http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, value: "1500" }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
      http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...typed, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
    const value = screen.getByRole("textbox", { name: "Valor · Decimal" });
    await user.clear(value); await pasteText(user, value, "mil");
    expect(value).toHaveAttribute("aria-invalid", "true");
    await doneOptions(user);
    expect(screen.queryByRole("textbox", { name: "Valor · Decimal" })).not.toBeInTheDocument();
    // Save stays enabled while the value is wrong: trying it opens the option and focuses the marked value, sending nothing.
    const save = screen.getByRole("button", { name: "Guardar" });
    expect(save).toBeEnabled();
    await user.click(save);
    const reopened = await screen.findByRole("textbox", { name: "Valor · Decimal" });
    await waitFor(() => expect(reopened).toHaveFocus());
    expect(reopened).toHaveValue("mil"); expect(reopened).toHaveAttribute("aria-invalid", "true");
    expect(bodies).toEqual([]);
    expect(screen.queryByText("Cambios sin guardar")).not.toBeInTheDocument();
  });

});

const filtersDetail = { ...initial, kind: "Filters", filters: { textColumn: "name", detailColumn: "role", conditions: [], excludeRecipient: true, sortColumn: "name", sortDescending: false }, fields: null, presentation: null, presentationCheck: null };
const filterColumns = { source: "users", columns: [
  { key: "name", dataType: "text", canDisplay: true, canFilter: true, canSort: true, operators: ["contains", "equals"], choices: null },
  { key: "role", dataType: "text", canDisplay: true, canFilter: true, canSort: true, operators: ["has"], choices: [{ key: "01990000-0000-7000-8000-000000000601", label: "Operario" }] },
  { key: "active", dataType: "boolean", canDisplay: true, canFilter: true, canSort: true, operators: ["equals"], choices: [{ key: "true", label: "Active" }, { key: "false", label: "Inactive" }] },
] };
function filterSetup(permissions = ["formcatalogs.read", "formcatalogs.manage"]) {
  setup(permissions);
  server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(filtersDetail)), http.get("/api/forms/catalog-filter-options", () => HttpResponse.json(filterColumns)),
    http.get("/api/forms/catalog-filter-samples", () => HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]))));
}
// A page of the sample people, which have their own route (R5, AB-362).
const samplePage = (items: { id: string; name: string }[], page = 1, totalCount = items.length) =>
  ({ items, page, pageSize: 20, totalCount, totalPages: Math.ceil(totalCount / 20), hasPrevious: page > 1, hasNext: page * 20 < totalCount });
async function selectSample() { await pick(await screen.findByRole("button", { name: /^Como si lo recibiera/ }), "Ana"); }
// The sample people are the only piece to choose (DS1-A): its list opens with the keyboard and searches inside.
async function openSamples() {
  const trigger = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
  await waitFor(() => expect(trigger).toBeEnabled());
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox", { name: "Como si lo recibiera" });
}
describe("Filters editor connected to current DTOs", () => {
  it("edits conditions, previews explicitly and saves only configuration", async () => {
    filterSetup(); const previews: unknown[] = []; const writes: unknown[] = [];
    server.use(http.post("/api/forms/catalog-previews", async ({ request }) => { previews.push(await request.json()); return HttpResponse.json({ items: [{ id, text: "Beatriz", detail: "Operario", canSend:true }], totalCount: 1, exceedsLimit: false }); }), http.put("/api/forms/catalogs/" + id + "/filters", async ({ request }) => { const body = await request.json() as { filters: typeof filtersDetail.filters }; writes.push(body); return HttpResponse.json({ catalog: { ...filtersDetail, filters: body.filters, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Agregar condición" })); await pick(screen.getByRole("button", { name: /^Columna de la condición 1 / }), "Rol");
    expect(screen.getByRole("button", { name: "Comparación de la condición 1 Tiene el rol" })).toBeInTheDocument(); expect(writes).toHaveLength(0);
    await selectSample(); await user.click(screen.getByRole("button", { name: "Probar" })); await screen.findByText("Beatriz");
    await user.click(screen.getByRole("button", { name: "Guardar" })); await waitFor(() => expect(writes).toHaveLength(1));
    expect(previews).toHaveLength(2); expect(writes[0]).toMatchObject({ expectedRevision: 1, filters: { conditions: [{ column: "role", operator: "has", value: "01990000-0000-7000-8000-000000000601" }] } });
    expect(writes[0]).not.toHaveProperty("sampleUserId"); expect(writes[0]).not.toHaveProperty("items");
  });
  it("creates Filters from the new-catalog route and reloads the saved kind", async () => {
    filterSetup(); const writes: unknown[] = [];
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })), http.post("/api/forms/catalogs/filters", async ({ request }) => { writes.push(await request.json()); return HttpResponse.json({ catalog: filtersDetail, itemIdentityMap: {}, fieldIdentityMap: {} }, { status: 201 }); }));
    const router = await mount("/catalogos/nuevo?kind=Filters"); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), "Clientes"); await pasteText(user, screen.getByRole("textbox", { name: "Descripción" }), "Visitas");
    await selectSample(); await user.click(screen.getByRole("button", { name: "Guardar" })); await waitFor(() => expect(router.state.location.pathname).toBe("/catalogos/" + id));
    expect(writes).toHaveLength(1); expect(writes[0]).toMatchObject({ name: { es: "Clientes" }, description: { es: "Visitas" } }); expect((writes[0] as { name: object }).name).not.toHaveProperty("en"); expect(writes[0]).not.toHaveProperty("expectedRevision");
    await screen.findByRole("button", { name: "Agregar condición" }); expect(screen.queryByRole("button", { name: "Agregar opción" })).not.toBeInTheDocument();
  });
  it("keeps the unsaved conditions and texts when the menu language changes", async () => {
    filterSetup(); const writes: unknown[] = [];
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })),
      http.put("/api/forms/catalogs/" + id + "/filters", async ({ request }) => { writes.push(await request.json()); return HttpResponse.json({ catalog: { ...filtersDetail, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), " editado");
    await user.click(screen.getByRole("button", { name: "Agregar condición" })); await pick(screen.getByRole("button", { name: /^Columna de la condición 1 / }), "Rol");
    expect(hasUnsavedChanges()).toBe(false);
    await act(() => i18n.changeLanguage("en"));
    const name = await screen.findByRole("textbox", { name: "Name" });
    expect(name).toHaveValue("Customers");
    expect(name).toHaveAccessibleDescription("Original (Spanish): Clientes editado");
    expect(await screen.findByRole("button", { name: "Column for condition 1 Role" })).toBeInTheDocument();
    await pick(await screen.findByRole("button", { name: /^As if received by/ }), "Ana");
    await user.click(screen.getByRole("button", { name: "Save" })); await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ name: { es: "Clientes editado", en: "Customers" }, filters: { conditions: [{ column: "role", operator: "has" }] } });
  });
  it("takes the focus to the first field the server marks after a failed save", async () => {
    filterSetup();
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })),
      http.put("/api/forms/catalogs/" + id + "/filters", () => HttpResponse.json({ code: "Validation.Failed", errors: { "name.es": ["Completá el nombre."] } }, { status: 400 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Descripción" }), " editada");
    await selectSample(); await user.click(screen.getByRole("button", { name: "Guardar" }));
    const name = screen.getByRole("textbox", { name: "Nombre" });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute("aria-invalid", "true");
  });
  it("renders permitted configuration read-only without sample identities or preview writes", async () => {
    filterSetup(["formcatalogs.read"]); await mount("/catalogos/" + id);
    expect(await screen.findByRole("button", { name: /^Texto de cada opción / })).toBeDisabled(); expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: /^Como si lo recibiera/ })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: "Probar" })).not.toBeInTheDocument();
    // Without Manage there is nothing to test: no preview, and no text saying so (2026-10-31).
    expect(screen.queryByRole("region", { name: "Vista previa" })).not.toBeInTheDocument();
    expect(screen.queryByText(/para probar esta vista/)).not.toBeInTheDocument();
  });
  it("binds filter errors to the field and retains the conditions without a duplicate toast", async () => {
    filterSetup(); server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ code: "Validation.Failed", errors: { "filters.conditions[0]": ["Revisá la condición."] } }, { status: 400 })));
    await mount("/catalogos/" + id); const user = userEvent.setup(); await user.click(await screen.findByRole("button", { name: "Agregar condición" })); await selectSample(); await user.click(screen.getByRole("button", { name: "Probar" }));
    const value = await screen.findByRole("textbox", { name: "Valor de la condición 1" }); await waitFor(() => expect(value).toHaveAccessibleDescription("Revisá la condición.")); expect(value).toHaveAttribute("aria-invalid", "true"); expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "error")).toHaveLength(0);
  });
  it("asks for a sample person when saving an active filters catalog instead of disabling save", async () => {
    filterSetup(); const previews: unknown[] = []; const writes: unknown[] = [];
    server.use(http.post("/api/forms/catalog-previews", async ({ request }) => { previews.push(await request.json()); return HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false }); }),
      http.put("/api/forms/catalogs/" + id + "/filters", async ({ request }) => { writes.push(await request.json()); return HttpResponse.json({ catalog: { ...filtersDetail, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const sample = await screen.findByRole("button", { name: /^Como si lo recibiera/ });
    await pasteText(user, screen.getByRole("textbox", { name: "Nombre" }), " editado");
    // Without a sample person Save stays enabled: trying it marks the person and takes the focus there, sending nothing.
    const save = screen.getByRole("button", { name: "Guardar" });
    expect(save).toBeEnabled(); expect(sample).not.toHaveAttribute("aria-invalid");
    await user.click(save);
    await waitFor(() => expect(sample).toHaveFocus());
    expect(sample).toHaveAttribute("aria-invalid", "true");
    expect(sample).toHaveAccessibleDescription("Elegí una persona de ejemplo para guardar.");
    // The focus does not open the list of people, which would cover the error under the field.
    expect(sample).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(previews).toEqual([]); expect(writes).toEqual([]);
    // From then on it validates live: choosing the person clears the mark, and Save tests and saves.
    await selectSample();
    expect(sample).not.toHaveAttribute("aria-invalid");
    // Nothing under the person explains the test (2026-10-31): the line under it is only for its error.
    expect(sample).not.toHaveAccessibleDescription();
    await user.click(save); await waitFor(() => expect(writes).toHaveLength(1));
    expect(previews).toHaveLength(1);
  });
  it("says Guardando… on Save while it tests and saves an active filters catalog", async () => {
    filterSetup(); let release: (() => void) | undefined;
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })),
      http.put("/api/forms/catalogs/" + id + "/filters", async () => { await new Promise<void>(resolve => { release = resolve; }); return HttpResponse.json({ catalog: { ...filtersDetail, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pasteText(user, await screen.findByRole("textbox", { name: "Nombre" }), " editado");
    await selectSample(); await user.click(screen.getByRole("button", { name: "Guardar" }));
    const saving = await screen.findByRole("button", { name: "Guardando…" });
    expect(saving).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(release).toBeDefined());
    await act(async () => { release!(); });
    expect(await screen.findByRole("button", { name: "Guardar" })).not.toHaveAttribute("aria-busy");
  });
  it("keeps only the catalog state beside the title and Review and Test in the bands of their surfaces", async () => {
    filterSetup();
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })),
      http.put("/api/forms/catalogs/" + id + "/filters", () => HttpResponse.json({ code: "Forms.Catalog.RevisionConflict" }, { status: 409 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    const preview = await screen.findByRole("region", { name: "Vista previa" });
    const previewBand = within(preview).getByRole("heading", { name: "Vista previa" }).parentElement!;
    // Why Test is off is its help, not a text in the preview (2026-10-31).
    const choose = "Elegí una persona para probar antes de guardar.";
    expect(within(previewBand).getByRole("button", { name: "Probar" })).toHaveAttribute("aria-disabled", "true");
    expect(within(previewBand).getByRole("button", { name: "Probar" })).toHaveAccessibleDescription(choose);
    expect(screen.getAllByText(choose).every(node => node.closest("[hidden]"))).toBe(true);
    // Without changes Save is off; an edit turns it on, and that is what says there are changes.
    const save = screen.getByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();
    await pasteText(user, screen.getByRole("textbox", { name: "Nombre" }), " editado");
    expect(save).toBeEnabled();
    const status = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(status).toHaveTextContent("Activo"); expect(status).not.toHaveTextContent("Cambios sin guardar");
    expect(screen.queryByText("Cambios sin guardar")).not.toBeInTheDocument();
    await selectSample(); expect(within(previewBand).getByRole("button", { name: "Probar" })).toBeEnabled();
    await user.click(save);
    const review = await screen.findByRole("region", { name: "Revisión del catálogo" });
    const band = within(review).getByRole("heading", { name: "Revisión del catálogo" }).parentElement!;
    expect(within(band).getByRole("button", { name: "Revisar" })).toBeInTheDocument();
    expect(save).toBeDisabled();
  });
  // The same dialog as the Manual editor (lista de chequeo, 2026-11-11), with the filters in their own row and «Cerrar».
  it("reviews a conflict with the filters of both versions side by side and closes with Cerrar", async () => {
    filterSetup();
    server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })),
      http.put("/api/forms/catalogs/" + id + "/filters", () => HttpResponse.json({ code: "Forms.Catalog.RevisionConflict" }, { status: 409 })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await pick(await screen.findByRole("button", { name: /^Detalle / }), "Activo");
    await selectSample();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    const reviewButton = await screen.findByRole("button", { name: "Revisar" });
    await user.click(reviewButton);
    const dialog = await screen.findByRole("dialog", { name: "Revisión del catálogo" });
    expect(dialog).not.toHaveAccessibleDescription();
    expect(within(dialog).getAllByRole("columnheader").map(header => header.textContent)).toEqual(["Dato", "La revisión actual", "Tu borrador"]);
    expect(within(dialog).getAllByRole("rowheader").map(header => header.textContent)).toEqual(["Nombre", "Descripción", "Filtros"]);
    const filters = () => within(within(dialog).getByRole("rowheader", { name: "Filtros" }).closest("tr")!).getAllByRole("cell");
    const detail = (cell: HTMLElement) => within(cell).getByText("Detalle", { selector: "dt" }).nextElementSibling?.textContent;
    expect(detail(filters()[1]!)).toBe("Activo");
    expect(filters()[0]).toHaveTextContent(/^—$/);
    server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...filtersDetail, revision: 2 })));
    await user.click(within(dialog).getByRole("button", { name: "Releer" }));
    await waitFor(() => expect(filters()[0]).not.toHaveTextContent(/^—$/));
    expect(detail(filters()[0]!)).toBe("Rol");
    await user.click(within(dialog.querySelector<HTMLElement>("[data-slot='dialog-footer']")!).getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(reviewButton).toHaveFocus();
  });
});

it("edits fixed Users filters without source availability flags", async () => {
  filterSetup();
  server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [{ id: itemId, text: "Beatriz", detail: null, canSend:true }], totalCount: 1, exceedsLimit: false })));
  await mount("/catalogos/" + id);
  expect(await screen.findByRole("button", { name: /^Texto de cada opción / })).toBeEnabled();
  expect(screen.getByRole("button", { name: /^Como si lo recibiera/ })).toBeEnabled();
  await selectSample();
  expect(screen.getByRole("button", { name: "Probar" })).toBeEnabled();
  await userEvent.setup().click(screen.getByRole("button", { name: "Probar" }));
  expect(await screen.findByText("Beatriz", { exact: true })).toBeInTheDocument();
  // Save follows the changes, not the availability of the source.
  await pick(screen.getByRole("button", { name: /^Detalle / }), "Activo");
  expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
});

// R5 (AB-362): the columns arrive with the page; the sample people, twenty at a time and only once their list opens.
it("asks for the sample people only when their list opens, twenty at a time", async () => {
  filterSetup(); const asked: string[] = [];
  server.use(
    http.get("/api/forms/catalog-filter-options", ({ request }) => { asked.push("options" + new URL(request.url).search); return HttpResponse.json(filterColumns); }),
    http.get("/api/forms/catalog-filter-samples", ({ request }) => {
      const params = new URL(request.url).searchParams;
      asked.push("samples " + params.get("page") + "/" + params.get("pageSize"));
      return HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]));
    }));
  await mount("/catalogos/" + id);
  await screen.findByRole("button", { name: /^Texto de cada opción / });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(asked).toEqual(["options"]);
  const list = await openSamples();
  expect(await within(list).findByRole("option", { name: "Ana" })).toBeInTheDocument();
  expect(asked).toEqual(["options", "samples 1/20"]);
});

it("keeps sample search focused and enabled while its next page is loading", async () => {
  filterSetup();
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let searches = 0;
  server.use(http.get("/api/forms/catalog-filter-samples", async ({ request }) => {
    if (!new URL(request.url).searchParams.get("search")) return HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]));
    searches++; await gate;
    return HttpResponse.json(samplePage([{ id: itemId, name: "Persona buscada" }]));
  }));
  await mount("/catalogos/" + id); const user = userEvent.setup(); const list = await openSamples();
  const input = screen.getByRole("combobox", { name: "Buscar en Como si lo recibiera" });
  try {
    // The editor under the open list stays (hidden from the reader while the list is open).
    await user.type(input, "Persona"); await waitFor(() => expect(searches).toBeGreaterThan(0)); expect(input).toBeEnabled(); expect(input).toHaveFocus(); expect(screen.getByRole("button", { name: /^Texto de cada opción /, hidden: true })).toBeInTheDocument(); expect(searches).toBe(1);
    // While it searches, the open list says so instead of showing the previous people.
    expect(screen.getByRole("status", { name: "Buscando…" })).toBeInTheDocument();
    expect(within(list).queryByRole("option")).not.toBeInTheDocument();
  }
  finally { release(); }
  expect(await within(list).findByRole("option", { name: "Persona buscada" })).toBeInTheDocument();
  expect(screen.queryByRole("status", { name: "Buscando…" })).not.toBeInTheDocument();
});

it("says in their list that the sample people failed and reads them again with «Reintentar»", async () => {
  filterSetup(); let fail = false, release: (() => void) | undefined;
  server.use(http.get("/api/forms/catalog-filter-samples", async ({ request }) => {
    if (!new URL(request.url).searchParams.get("search")) return HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]));
    if (fail) return HttpResponse.json({}, { status: 503 });
    await new Promise<void>(resolve => { release = resolve; });
    return HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]));
  }));
  await mount("/catalogos/" + id); const user = userEvent.setup(); const list = await openSamples();
  fail = true; await user.type(screen.getByRole("combobox", { name: "Buscar en Como si lo recibiera" }), "Ana");
  expect(await screen.findByText("No se pudieron traer las opciones.")).toBeInTheDocument();
  fail = false; await user.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByRole("status", { name: "Buscando…" })).toBeInTheDocument();
  await waitFor(() => expect(release).toBeDefined());
  await act(async () => { release!(); });
  await waitFor(() => expect(within(list).getAllByRole("option").length).toBeGreaterThan(0));
  expect(screen.queryByRole("status", { name: "Buscando…" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
});

 it("preserves the filters editor and its draft when sample search fails", async () => {
  filterSetup();
  server.use(http.get("/api/forms/catalog-filter-samples", ({ request }) => new URL(request.url).searchParams.get("search")
    ? HttpResponse.json({}, { status: 503 }) : HttpResponse.json(samplePage([{ id: itemId, name: "Ana" }]))));
  await mount("/catalogos/" + id); const user = userEvent.setup();
  const text = await screen.findByRole("button", { name: /^Texto de cada opción / });
  const detail = screen.getByRole("button", { name: /^Detalle / });
  await pick(detail, "Activo");
  await openSamples();
  await user.type(screen.getByRole("combobox", { name: "Buscar en Como si lo recibiera" }), "Sin respuesta");
  await waitFor(() => expect(vi.mocked(notify).mock.calls.some(([message]) => message.kind === "error")).toBe(true));
  expect(screen.getByRole("combobox", { name: "Buscar en Como si lo recibiera" })).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: /^Texto de cada opción / })).toBe(text);
  expect(text).toHaveAccessibleName("Texto de cada opción Nombre");
  expect(screen.getByRole("button", { name: /^Detalle / })).toBe(detail);
  expect(detail).toHaveAccessibleName("Detalle Activo");
  expect(screen.getByRole("button", { name: /^Como si lo recibiera/ })).toHaveFocus();
 });

it.each([false, true])("saves and reloads deactivation and reactivation for Filters=%s", async filters => {
  if (filters) filterSetup(); else setup();
  let detail = filters ? filtersDetail : initial; const bodies: unknown[] = [];
  server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(detail)),
    http.put("/api/forms/catalogs/" + id + (filters ? "/filters" : ""), async ({ request }) => {
      const body = await request.json() as { isActive: boolean; expectedRevision: number }; bodies.push(body);
      detail = { ...detail, isActive: body.isActive, revision: body.expectedRevision + 1 };
      return HttpResponse.json({ catalog: detail, itemIdentityMap: {}, fieldIdentityMap: {} });
    }), http.post("/api/forms/catalog-previews", () => HttpResponse.json({ items: [], totalCount: 0, exceedsLimit: false })));
  await mount("/catalogos/" + id); const user = userEvent.setup();
  await user.click(within((await openCatalogActions()).menu).getByRole("menuitem", { name: "Dar de baja" }));
  expect(within(screen.getByRole("dialog")).getByText(/tampoco se podrán mandar los formularios publicados/)).toBeInTheDocument();
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Dar de baja" }));
  expect(bodies).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(detail.isActive).toBe(false));
  expect(await screen.findByText("Dado de baja", { exact: true })).toBeInTheDocument();
  cleanup(); queryClient.clear(); await mount("/catalogos/" + id);
  await user.click(within((await openCatalogActions()).menu).getByRole("menuitem", { name: "Reactivar" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reactivar" }));
  if (filters) await selectSample();
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(detail.isActive).toBe(true));
  expect(bodies).toMatchObject([{ expectedRevision: 1, isActive: false }, { expectedRevision: 2, isActive: true }]);
});

// AC1-A (2026-11-11): the task of the editor stays in sight (Descartar and Guardar); the folders of the catalog and
// deactivating or reactivating it are something else done with it, so they wait in ⋮ after them, as in the form editor.
describe("«Carpetas…», «Dar de baja» and «Reactivar» in ⋮ (AC1-A)", () => {
  it.each([false, true])("puts them after Descartar and Guardar, opens the confirmation from the keyboard and gives the focus back to ⋮ for Filters=%s", async filters => {
    if (filters) filterSetup(); else setup();
    await mount("/catalogos/" + id); const user = userEvent.setup();
    // The open menu hides the rest of the page from the accessibility tree: the header is read before opening it.
    const actions = await screen.findByRole("button", { name: "Acciones del catálogo" });
    expect(screen.queryByRole("button", { name: "Dar de baja" })).not.toBeInTheDocument();
    for (const name of ["Descartar", "Guardar"]) expect(screen.getByRole("button", { name }).compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const { trigger, menu } = await openCatalogActions();
    expect(within(menu).getAllByRole("menuitem").map(item => item.textContent)).toEqual(["Carpetas…", "Ícono…", "Dar de baja"]);
    // Neither is destructive: in the editors only deleting is red.
    expect(within(menu).queryByRole("separator")).not.toBeInTheDocument();
    const deactivate = within(menu).getByRole("menuitem", { name: "Dar de baja" });
    expect(deactivate).not.toHaveAttribute("data-variant", "destructive");
    await user.keyboard("{End}");
    await waitFor(() => expect(deactivate).toHaveFocus());
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Dar de baja" });
    expect(dialog).toHaveAccessibleDescription(/tampoco se podrán mandar los formularios publicados/);
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    // Closing the menu without choosing also leaves the focus on ⋮.
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    // Confirming stages the change for Save, and ⋮ then offers to reactivate.
    await user.keyboard("{Enter}");
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Dar de baja" }));
    await user.click(within(await screen.findByRole("dialog", { name: "Dar de baja" })).getByRole("button", { name: "Dar de baja" }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.getByRole("button", { name: "Guardar" })).toBeEnabled();
    expect(within((await openCatalogActions()).menu).getByRole("menuitem", { name: "Reactivar" })).toBeInTheDocument();
  });
  it.each([false, true])("opens «Carpetas…» from ⋮ with the keyboard and gives the focus back to ⋮ when its dialog closes for Filters=%s", async filters => {
    if (filters) filterSetup(); else setup();
    server.use(http.get("/api/forms/catalogs/" + id + "/folders", () => HttpResponse.json({ folderIds: [] })));
    await mount("/catalogos/" + id); const user = userEvent.setup();
    await screen.findByRole("button", { name: "Acciones del catálogo" });
    expect(screen.queryByRole("button", { name: "Carpetas…" })).not.toBeInTheDocument();
    const { trigger, menu } = await openCatalogActions();
    const folders = within(menu).getByRole("menuitem", { name: "Carpetas…" });
    await waitFor(() => expect(folders).toHaveFocus());
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Carpetas de «Clientes»" });
    expect(await within(dialog).findByText("Todavía no hay carpetas.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it.each([false, true])("has no ⋮ without Manage for Filters=%s", async filters => {
    if (filters) filterSetup(["formcatalogs.read"]); else setup(["formcatalogs.read"]);
    await mount("/catalogos/" + id);
    expect(await screen.findByRole("textbox", { name: "Nombre" })).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Acciones del catálogo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dar de baja" })).not.toBeInTheDocument();
  });
});

it("marks the complete unrepresentable person in the filter preview", async () => {
  filterSetup(); const longName = "Una persona con nombre que supera treinta caracteres";
  server.use(http.post("/api/forms/catalog-previews", () => HttpResponse.json({items:[{id,text:longName,detail:null,canSend:false}],totalCount:1,exceedsLimit:false})));
  await mount("/catalogos/" + id);
  await selectSample();
  await userEvent.click(screen.getByRole("button", {name:"Probar"}));
  expect(await screen.findByText(longName)).toBeInTheDocument();
  expect(screen.getByText("No entra en WhatsApp: máximo 30 caracteres de texto y 300 de detalle.")).toBeInTheDocument();
});

it.each([false,true].flatMap(filters=>["network",500,503].map(failure=>({filters,failure}))))("offers explicit save after $failure for Filters=$filters", async ({filters,failure}) => {
  if(filters)filterSetup();else setup();
  const detail={...(filters?filtersDetail:initial),isActive:false}; let writes=0;
  server.use(http.get("/api/forms/catalogs/"+id,()=>HttpResponse.json(detail)),
    http.put("/api/forms/catalogs/"+id+(filters?"/filters":""),()=>++writes===1?(failure==="network"?HttpResponse.error():HttpResponse.json({traceId:"catalog-save"},{status:Number(failure)})):HttpResponse.json({catalog:{...detail,revision:2},itemIdentityMap:{}, fieldIdentityMap: {}})));
  await mount("/catalogos/"+id);
  await pasteText(userEvent.setup(), await screen.findByRole("textbox",{name:"Nombre"})," editado");
  await userEvent.click(screen.getByRole("button",{name:"Guardar"}));
  await waitFor(()=>expect(vi.mocked(notify).mock.calls.some(([notice])=>notice.kind==="error"&&notice.message.includes("Volvé a guardar."))).toBe(true));
  expect(screen.queryByRole("button",{name:"Revisar"})).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button",{name:"Guardar"}));
  await waitFor(()=>expect(writes).toBe(2));
});

it("keeps the sample people of the next page when its initial search is unchanged", async () => {
  filterSetup();
  server.use(http.get("/api/forms/catalog-filter-samples", ({request}) => {
    const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
    return HttpResponse.json(samplePage([{id:page===1 ? itemId : "01990000-0000-7000-8000-000000000999",name:page===1 ? "Primera persona" : "Segunda persona"}], page, 21));
  }));
  await mount("/catalogos/" + id);
  const list = await openSamples();
  await userEvent.click(await screen.findByRole("button", {name:"Mostrar 20 más"}));
  expect(await within(list).findByRole("option", {name:"Segunda persona"})).toBeInTheDocument();
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)); });
  expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Primera persona", "Segunda persona"]);
});

it("says it loads on «Mostrar N más» while the next sample people are read", async () => {
  filterSetup(); let release: (() => void) | undefined;
  server.use(http.get("/api/forms/catalog-filter-samples", async ({ request }) => {
    const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
    if (page === 2) await new Promise<void>(resolve => { release = resolve; });
    return HttpResponse.json(samplePage([{ id: page === 1 ? itemId : "01990000-0000-7000-8000-000000000999", name: page === 1 ? "Primera persona" : "Segunda persona" }], page, 21));
  }));
  await mount("/catalogos/" + id);
  const list = await openSamples();
  await userEvent.click(await screen.findByRole("button", { name: "Mostrar 20 más" }));
  await waitFor(() => expect(release).toBeDefined());
  expect(screen.getByRole("button", { name: "Cargando…" })).toBeInTheDocument();
  expect(within(list).getByRole("option", { name: "Primera persona" })).toBeInTheDocument();
  await act(async () => { release!(); });
  expect(await within(list).findByRole("option", { name: "Segunda persona" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Cargando…" })).not.toBeInTheDocument();
});

it.each(["es", "en"] as const)("edits an exact typed value in %s, retains invalid input and never changes the persisted type", async language => {
  setup(undefined, language); await i18n.changeLanguage(language);
  const typed = { ...initial, valueType: "Decimal" };
  const bodies: Record<string, unknown>[] = [];
  server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(typed)),
    http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, value: "9007199254740993.0123" }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
    http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json() as Record<string, unknown>); return HttpResponse.json({ catalog: { ...typed, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
  await mount("/catalogos/" + id + "?valueType=Date");
  const user = userEvent.setup();
  expect(await screen.findByText(language === "es" ? "Escritas a mano · Decimal" : "Written manually · Decimal", { exact: true })).toBeInTheDocument();
  await user.click(await screen.findByRole("button", { name: language === "es" ? "Editar Pérez" : "Edit Pérez" }));
  const value = screen.getByRole("textbox", { name: language === "es" ? "Valor · Decimal" : "Value · Decimal" });
  expect(value).toHaveValue(language === "es" ? "9.007.199.254.740.993,0123" : "9,007,199,254,740,993.0123");
  // What the value takes is in the (i) next to its label, not a line under it, and it is the value's description (2026-10-31).
  const takes = language === "es" ? "Número decimal, sin redondeos." : "Decimal number, without rounding.";
  expect(value).toHaveAccessibleDescription(takes);
  expect(screen.getByRole("button", { name: language === "es" ? "Más información sobre Valor · Decimal" : "More about Value · Decimal" })).toHaveAccessibleDescription(takes);
  expect(screen.queryByText(takes, { selector: "p" })).not.toBeInTheDocument();
  await user.clear(value); await pasteText(user, value, "mil");
  expect(value).toHaveValue("mil"); expect(value).toHaveAttribute("aria-invalid", "true");
  const save = () => screen.getByRole("button", { name: language === "es" ? "Guardar" : "Save" });
  await doneOptions(user);
  await user.click(save());
  // Saving opens the option again with what was written, sending nothing.
  const reopened = await screen.findByRole("textbox", { name: language === "es" ? "Valor · Decimal" : "Value · Decimal" });
  expect(reopened).toHaveValue("mil"); expect(reopened).not.toHaveAttribute("readonly"); expect(bodies).toEqual([]);
  await user.clear(reopened); await pasteText(user, reopened, language === "es" ? "1.500,50" : "1,500.50");
  await doneOptions(user);
  await user.click(save());
  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).not.toHaveProperty("valueType");
  expect(bodies[0]).toMatchObject({ expectedRevision: 1, items: [{ itemId, value: "1500.5", code: "C1" }] });
});

// Translating is changing the menu language and editing the same catalog: what is unsaved stays, with its values written in
// the new language's format, and the menu does not ask.
it("keeps the unsaved catalog when the menu language changes and shows the other translation", async () => {
  setup();
  const typed = { ...initial, valueType: "Decimal" };
  const bodies: Record<string, unknown>[] = [];
  server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json(typed)),
    http.get("/api/forms/catalogs/" + id + "/items", () => HttpResponse.json({ items: [{ ...option, value: "1500.5" }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
    http.put("/api/forms/catalogs/" + id, async ({ request }) => { bodies.push(await request.json() as Record<string, unknown>); return HttpResponse.json({ catalog: { ...typed, revision: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
  await mount("/catalogos/" + id); const user = userEvent.setup();
  const name = await screen.findByRole("textbox", { name: "Nombre" });
  await user.clear(name); await pasteText(user, name, "Clientes editado");
  await user.click(await screen.findByRole("button", { name: "Editar Pérez" }));
  const value = screen.getByRole("textbox", { name: "Valor · Decimal" });
  await user.clear(value); await pasteText(user, value, "2.500,75");
  await doneOptions(user);
  expect(hasUnsavedChanges()).toBe(false);
  await act(() => i18n.changeLanguage("en"));
  const english = await screen.findByRole("textbox", { name: "Name" });
  expect(english).toHaveValue("Customers");
  expect(english).toHaveAccessibleDescription("Original (Spanish): Clientes editado");
  await user.click(await screen.findByRole("button", { name: "Edit Pérez" }));
  expect(await screen.findByRole("textbox", { name: "Value · Decimal" })).toHaveValue("2,500.75");
  await doneOptions(user);
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(bodies).toHaveLength(1));
  expect(bodies[0]).toMatchObject({ name: { es: "Clientes editado", en: "Customers" }, items: [{ itemId, value: "2500.75" }] });
});

// The page header is sticky: a save error under a field out of view must take the focus there, which also scrolls to it.
it("takes the focus to the first field the server marks after a failed save", async () => {
  setup();
  server.use(http.put("/api/forms/catalogs/" + id, () => HttpResponse.json({ code: "Validation.Failed", errors: { "name.es": ["Completá el nombre."] } }, { status: 400 })));
  await mount("/catalogos/" + id); const user = userEvent.setup();
  await pasteText(user, await screen.findByRole("textbox", { name: "Descripción" }), " editada");
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  const name = screen.getByRole("textbox", { name: "Nombre" });
  await waitFor(() => expect(name).toHaveFocus());
  expect(name).toHaveAttribute("aria-invalid", "true");
  expect(name).toHaveAccessibleDescription("Completá el nombre.");
});

it("sends the chosen type only on creation and binds a value error to its unchanged item identity", async () => {
  setup(); const bodies: Record<string, unknown>[] = [];
  server.use(http.post("/api/forms/catalogs", async ({ request }) => {
    const body = await request.json() as Record<string, unknown>; bodies.push(body);
    return HttpResponse.json({ code: "Validation.Failed", errors: { "items[0].value": ["Revisá el valor decimal."] } }, { status: 400 });
  }));
  await mount("/catalogos/nuevo?valueType=Decimal"); const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Agregar opción" }));
  const text = screen.getByRole("textbox", { name: "Texto" }); await pasteText(user, text, "GBA");
  await pasteText(user, screen.getByRole("textbox", { name: "Código" }), "Z-GBA");
  await pasteText(user, screen.getByRole("textbox", { name: "Valor · Decimal" }), "1.500,50");
  await doneOptions(user);
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  const value = await screen.findByRole("textbox", { name: "Valor · Decimal" });
  await waitFor(() => expect(value).toHaveAccessibleDescription(expect.stringContaining("Revisá el valor decimal.")));
  expect(value).toHaveValue("1.500,50");
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ valueType: "Decimal", items: [{ itemId: null, text: { es: "GBA" }, value: "1500.5" }] });
  expect(vi.mocked(notify).mock.calls.filter(([message]) => message.kind === "error")).toHaveLength(0);
});


it("blocks a duplicate code on either row but keeps duplicate labels as a warning", async () => {
  setup(); const other = { ...option, id:"01990000-0000-7000-8000-000000000022", code:"C2", text:{es:"Otro",en:null},position:2 }; const bodies: unknown[] = [];
  server.use(http.get("/api/forms/catalogs/"+id+"/items",()=>HttpResponse.json({items:[option,other],page:1,pageSize:20,totalCount:2,totalPages:1,hasNext:false,hasPrevious:false})), http.put("/api/forms/catalogs/"+id, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json({ catalog: { ...initial, revision: 2, itemsCount: 2 }, itemIdentityMap: {}, fieldIdentityMap: {} }); }));
  await mount("/catalogos/"+id); const user=userEvent.setup();
  await user.click(await screen.findByRole("button",{name:"Editar Otro"}));
  const code=screen.getByRole("textbox",{name:"Código"}); await user.clear(code); await pasteText(user,code,"c1");
  expect(code).toHaveAttribute("aria-invalid","true");
  expect(code).toHaveAccessibleDescription(expect.stringContaining("fila 1"));
  await doneOptions(user);
  await user.click(screen.getByRole("button",{name:"Guardar"}));
  expect(bodies).toEqual([]);
  // Saving opens the option with the repeated code again.
  const reopened=await screen.findByRole("textbox",{name:"Código"}); await user.clear(reopened);await pasteText(user,reopened,"C2");
  const text=screen.getByRole("textbox",{name:"Texto"});await user.clear(text);await pasteText(user,text,"Pérez");
  expect(text).toHaveAccessibleDescription(expect.stringContaining("fila 1"));
  expect(text).not.toHaveAttribute("aria-invalid","true");
  await doneOptions(user);
  await user.click(screen.getByRole("button",{name:"Guardar"}));
  await waitFor(() => expect(bodies).toHaveLength(1));
});


it("requires a clean saved catalog to import, while Read still offers export",async()=>{
 setup();await mount("/catalogos/"+id);const user=userEvent.setup();
 const name=await screen.findByRole("textbox",{name:"Nombre"});
 expect(await screen.findByRole("button",{name:"Importar"})).toBeEnabled();
 await pasteText(user,name," editado");
 expect(screen.getByRole("button",{name:"Importar"})).toHaveAttribute("aria-disabled", "true");
 expect(screen.getByRole("button",{name:"Importar"})).toHaveAccessibleDescription("Guardá o descartá los cambios antes de importar.");
 expect(screen.getByRole("button",{name:"Exportar"})).toBeEnabled();
 cleanup();queryClient.clear();setup(["formcatalogs.read"]);await mount("/catalogos/"+id);
 await screen.findByRole("textbox",{name:"Nombre"});expect(await screen.findByRole("button",{name:"Exportar"})).toBeEnabled();
 expect(screen.queryByRole("button",{name:"Importar"})).not.toBeInTheDocument();
});
// Two options, so «Bajar Pérez» stays on until an order is pending.
function twoOptions(detail:Record<string,unknown>={}){const second={...option,id:"01990000-0000-7000-8000-000000000062",code:"C2",text:{es:"Gómez",en:null},position:2};
 server.use(http.get("/api/forms/catalogs/"+id,()=>HttpResponse.json({...initial,itemsCount:2,...detail})),http.get("/api/forms/catalogs/"+id+"/items",()=>HttpResponse.json({items:[option,second],page:1,pageSize:20,totalCount:2,totalPages:1,hasPrevious:false,hasNext:false})));}
// «Ordenar por…» (OR1-A) of ⋮ in «Opciones» opens the dialog; «Ordenar» leaves the order pending until Save.
async function sortBy(user:ReturnType<typeof userEvent.setup>){const more=await screen.findByRole("button",{name:"Más acciones de opciones"});act(()=>more.focus());await user.keyboard("{Enter}");
 await user.click(await screen.findByRole("menuitem",{name:"Ordenar por…"}));return {more,dialog:await screen.findByRole("dialog",{name:"Ordenar las opciones"})};}
it("saves the order chosen in «Ordenar por…» as a single command and no movements",async()=>{
 setup();twoOptions();const bodies:Record<string,unknown>[]=[];server.use(http.put("/api/forms/catalogs/"+id,async({request})=>{bodies.push(await request.json() as Record<string,unknown>);return HttpResponse.json({catalog:{...initial,revision:2},itemIdentityMap:{}, fieldIdentityMap: {}});}));
 await mount("/catalogos/"+id);const user=userEvent.setup();expect(await screen.findByRole("button",{name:"Bajar Pérez"})).toBeEnabled();
 const {more,dialog}=await sortBy(user);
 await pick(within(dialog).getByRole("button",{name:"Columna Texto"}),"Código");await pick(within(dialog).getByRole("button",{name:"Orden De la A a la Z"}),"De la Z a la A");
 await user.click(within(dialog).getByRole("button",{name:"Ordenar"}));await waitFor(()=>expect(more).toHaveFocus());
 expect(screen.getByRole("status")).toHaveTextContent("Se ordenará por «Código», de la Z a la A, al guardar.");expect(bodies).toEqual([]);
 expect(screen.getByRole("button",{name:"Bajar Pérez"})).toBeDisabled();
 await user.click(screen.getByRole("button",{name:"Guardar"}));await waitFor(()=>expect(bodies).toHaveLength(1));
 expect(bodies[0]).toMatchObject({expectedRevision:1,sort:{column:"code",descending:true},items:[]});expect(bodies[0]).not.toHaveProperty("moves");
});
it("names a pending order by a field in its words, opens again with it and cancels it with «Cancelar orden»",async()=>{
 const stock={id:"01990000-0000-7000-8000-000000000061",key:"stock",name:{es:"Stock mínimo",en:"Minimum stock"},type:"integer",sourceCatalogId:null,required:false,unique:false,min:null,max:null,maxLength:null,role:"data",position:1,isActive:true,valuesCount:1,usedBy:[]};
 setup();twoOptions({fields:[stock]});await mount("/catalogos/"+id);const user=userEvent.setup();await screen.findByRole("button",{name:"Bajar Pérez"});
 const {dialog}=await sortBy(user);
 await pick(within(dialog).getByRole("button",{name:"Columna Texto"}),"Stock mínimo");
 await pick(within(dialog).getByRole("button",{name:"Orden De menor a mayor"}),"De mayor a menor");await user.click(within(dialog).getByRole("button",{name:"Ordenar"}));
 expect(await screen.findByRole("status")).toHaveTextContent("Se ordenará por «Stock mínimo», de mayor a menor, al guardar.");
 const {dialog:again}=await sortBy(user);
 expect(within(again).getByRole("button",{name:"Columna Stock mínimo"})).toBeInTheDocument();expect(within(again).getByRole("button",{name:"Orden De mayor a menor"})).toBeInTheDocument();
 await user.click(within(again).getByRole("button",{name:"Cancelar"}));await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 await user.click(screen.getByRole("button",{name:"Cancelar orden"}));
 expect(screen.queryByText(/Se ordenará por/)).not.toBeInTheDocument();expect(screen.getByRole("button",{name:"Bajar Pérez"})).toBeEnabled();
});
it("applies an explicitly reviewed paste and adopts the returned clean baseline without saving the draft",async()=>{
 setup();const base=catalogImportPreviewFixture();const check=vi.spyOn(catalogImports,"previewCatalogImport").mockResolvedValue({...base,revision:1,mode:"Append",counts:{...base.counts,errorRows:0,deactivated:0},issues:[],deactivated:[],confirmations:{deactivations:0,emptySheet:false,manyErrors:false}});
 const apply=vi.spyOn(catalogImports,"applyCatalogImport").mockResolvedValue({catalog:{...initial,kind:"Manual",revision:2},itemIdentityMap:{}, fieldIdentityMap: {}});
 await mount("/catalogos/"+id);const user=userEvent.setup();
 await pasteRows(user,"Code\tText\nN\tNorte");
 await user.click(screen.getByRole("button",{name:"Revisar"}));
 expect(await screen.findByRole("button",{name:"Aplicar"})).toBeEnabled();expect(apply).not.toHaveBeenCalled();
 await user.click(screen.getByRole("button",{name:"Aplicar"}));
 await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());expect(apply).toHaveBeenCalledOnce();expect(check).toHaveBeenCalledOnce();
 expect(screen.queryByText("Cambios sin guardar",{exact:true})).not.toBeInTheDocument();expect(queryClient.getMutationCache().getAll()).toEqual([]);
 await pasteRows(user,"Code\tText\nN\tNorte");
 await user.click(screen.getByRole("button",{name:"Revisar"}));await waitFor(()=>expect(check).toHaveBeenCalledTimes(2));expect(check.mock.calls[1]![1].expectedRevision).toBe(2);
});
it("imports with the fields saved in this session instead of the ones loaded on entry", async () => {
  setup(); const fieldId = "01990000-0000-7000-8000-000000000031";
  const taxId = { id: fieldId, key: "tax_id", name: { es: "CUIT" }, type: "text", sourceCatalogId: null, required: false, unique: false, min: null, max: null, maxLength: null, role: "data", position: 1, isActive: true, valuesCount: 0, usedBy: [] };
  server.use(http.put("/api/forms/catalogs/" + id, async ({ request }) => {
    const body = await request.json() as { fields: { localId: string }[] };
    return HttpResponse.json({ catalog: { ...initial, revision: 2, fields: [taxId] }, itemIdentityMap: {}, fieldIdentityMap: { [body.fields[0]!.localId]: fieldId } });
  }));
  const base = catalogImportPreviewFixture();
  vi.spyOn(catalogImports, "previewCatalogImport").mockResolvedValue({ ...base, revision: 2, mode: "Append", counts: { ...base.counts, errorRows: 0, deactivated: 0, changed: 1 }, issues: [], deactivated: [], confirmations: { deactivations: 0, emptySheet: false, manyErrors: false },
    added: [{ row: 2, code: "N", text: "Norte", value: null, fields: { [fieldId]: "20-1" } }], changed: [{ row: 3, itemId, code: "C1", changes: [{ column: fieldId, before: null, after: "20-2" }] }] });
  await mount("/catalogos/" + id); const user = userEvent.setup();
  await screen.findByRole("textbox", { name: "Nombre" });
  // Without fields, «Agregar campos» opens on a new one with the cursor in its name.
  await user.click(await screen.findByRole("button", { name: "Agregar campos" }));
  await user.paste("CUIT");
  await applyFields(user);
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Importar" })).toBeEnabled());
  await pasteRows(user, "Code\tText\ttax_id\nN\tNorte\t20-1");
  await user.click(screen.getByRole("button", { name: "Revisar" }));
  const dialog = await screen.findByRole("dialog");
  // The grid also has a «CUIT» column: the review is the tab panel.
  expect(within(await within(dialog).findByRole("tabpanel")).getByRole("columnheader", { name: "CUIT" })).toBeInTheDocument();
  expect(within(dialog).queryByText(fieldId, { exact: false })).not.toBeInTheDocument();
  act(() => within(dialog).getByRole("tab", { name: /^Cambios/ }).focus()); await user.keyboard("{Enter}");
  const change = (await within(within(dialog).getByRole("tabpanel")).findByRole("rowheader", { name: "CUIT" })).closest("tr")!;
  expect(within(change).getAllByRole("cell").slice(-2).map(cell => cell.textContent)).toEqual(["—", "20-2"]);
});
it("warns about long titles with the check of the applied import instead of the one loaded on entry", async () => {
  setup(); const entryTitle = "Pérez · Distribuidora del Litoral Norte", importedTitle = "Norte · Ferretería Industrial del Centro";
  const english = { culture: "en" as const, titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] };
  server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, presentationCheck: { cultures: [{ culture: "es", titleTooLongCount: 1, titleExamples: [{ itemId, title: entryTitle }], descriptionTooLongCount: 0, descriptionExamples: [] }, english] } })));
  const base = catalogImportPreviewFixture();
  vi.spyOn(catalogImports, "previewCatalogImport").mockResolvedValue({ ...base, revision: 1, mode: "Append", counts: { ...base.counts, errorRows: 0, deactivated: 0 }, issues: [], deactivated: [], confirmations: { deactivations: 0, emptySheet: false, manyErrors: false } });
  const importedExamples = [{ itemId, title: importedTitle }, { itemId: "01990000-0000-7000-8000-0000000007a1", title: "Sur · Ferretería Industrial del Centro" }, { itemId: "01990000-0000-7000-8000-0000000007a2", title: "Oeste · Ferretería Industrial del Centro" }];
  vi.spyOn(catalogImports, "applyCatalogImport").mockResolvedValue({ catalog: { ...initial, kind: "Manual", revision: 2, presentationCheck: { cultures: [{ culture: "es", titleTooLongCount: 4, titleExamples: importedExamples, descriptionTooLongCount: 0, descriptionExamples: [] }, english] } }, itemIdentityMap: {}, fieldIdentityMap: {} });
  await mount("/catalogos/" + id); const user = userEvent.setup();
  expect(await screen.findByText("1 opción supera los 30 caracteres del título.")).toBeInTheDocument();
  expect(screen.getByText(entryTitle)).toBeInTheDocument();
  await pasteRows(user, "Code\tText\nN\tNorte");
  await user.click(screen.getByRole("button", { name: "Revisar" }));
  await user.click(await screen.findByRole("button", { name: "Aplicar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(await screen.findByText("4 opciones superan los 30 caracteres del título.")).toBeInTheDocument();
  expect(screen.getByText(importedTitle)).toBeInTheDocument();
  expect(screen.getByText("y 1 más")).toBeInTheDocument();
  expect(screen.queryByText(entryTitle)).not.toBeInTheDocument();
});

it.each(["es", "en"] as const)("localizes discard cancellation and preserves the unsaved catalog in %s", async culture => {
  const label = (es: string, en: string) => culture === "es" ? es : en;
  setup(["formcatalogs.read", "formcatalogs.manage"], culture);
  await act(async () => { await i18n.changeLanguage(culture); });
  const router = await mount("/catalogos/nuevo?valueType=Decimal");
  const user = userEvent.setup();
  const name = await screen.findByRole("textbox", { name: label("Nombre", "Name") });
  await pasteText(user, name, "Catálogo pendiente");
  const previousLocation = router.state.location;
  const discard = screen.getByRole("button", { name: label("Descartar", "Discard") });
  await user.click(discard);
  const dialog = await screen.findByRole("dialog", { name: label("¿Descartar los cambios?", "Discard changes?") });
  const stay = within(dialog).getByRole("button", { name: label("Seguir editando", "Keep editing") });
  expect(within(dialog).queryByRole("button", { name: "keepEditing" })).not.toBeInTheDocument();
  await user.click(stay);
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(name).toHaveValue("Catálogo pendiente");
  expect(router.state.location.pathname).toBe(previousLocation.pathname);
  expect(router.state.location.search).toBe(previousLocation.search);
  expect(new URLSearchParams(router.state.location.search).get("valueType")).toBe("Decimal");
  await waitFor(() => expect(discard).toHaveFocus());
});

// IA2 and IA4: the import of a proposal's spreadsheet opens by itself, from the card, from WhatsApp's link or from the pending import.
describe("the import of a proposal's spreadsheet", () => {
  const requestId = "01990000-0000-7000-8000-000000000051", proposalId = "01990000-0000-7000-8000-000000000052";
  const chatPreview = () => ({ ...catalogImportPreviewFixture(), catalogId: id, revision: 1 });
  const routes = [{ path: "/catalogos/:catalogId", Component: CatalogEditorPage }, { path: "/catalogos", element: <p>Catalog list</p> }];
  async function mountAt(entry: string | { pathname: string; state: unknown }) {
    const router = createMemoryRouter(routes, { initialEntries: [entry] });
    await act(async () => { render(<AppProviders><RouterProvider router={router} /></AppProviders>); });
    return router;
  }
  const chatDialog = () => screen.findByRole("dialog", { name: "Importar opciones a «Clientes»" });

  it("opens from the card's navigation state, reviewed, and takes it out of the state so reloading does not open it again", async () => {
    setup();
    const check = vi.spyOn(catalogImports, "previewAssistantCatalogImport").mockResolvedValue(chatPreview());
    const pending = vi.spyOn(catalogImports, "fetchAssistantCatalogImport");
    const router = await mountAt({ pathname: "/catalogos/" + id, state: assistantImportState({ requestId, proposalId, fileName: "contratistas.xlsx", rowCount: 86 }) });
    const dialog = await chatDialog();
    expect(within(dialog).getByRole("button", { name: "Desde La planilla del chat: contratistas.xlsx (86 filas)" })).toBeInTheDocument();
    await within(dialog).findByText("Repetido: también está en otra fila.");
    expect(check).toHaveBeenCalledExactlyOnceWith(id, { requestId, proposalId, expectedRevision: 1 }, expect.any(AbortSignal));
    expect(pending).not.toHaveBeenCalled();
    expect([router.state.location.pathname, router.state.location.state, router.state.historyAction]).toEqual(["/catalogos/" + id, null, "REPLACE"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(check).toHaveBeenCalledOnce();
  });

  it("opens from WhatsApp's link and takes its parameters out of the address without a new entry", async () => {
    setup();
    const check = vi.spyOn(catalogImports, "previewAssistantCatalogImport").mockResolvedValue(chatPreview());
    const router = await mountAt("/catalogos/" + id + "?pedido=" + requestId.replaceAll("-", "") + "&propuesta=" + proposalId.replaceAll("-", ""));
    const dialog = await chatDialog();
    expect(within(dialog).getByRole("button", { name: "Desde La planilla del chat" })).toBeInTheDocument();
    await within(dialog).findByText("Repetido: también está en otra fila.");
    expect(check).toHaveBeenCalledExactlyOnceWith(id, { requestId, proposalId, expectedRevision: 1 }, expect.any(AbortSignal));
    // The resolved page size stays in the address, as always; the link's parameters leave it.
    await waitFor(() => expect(["pedido", "propuesta"].filter(key => new URLSearchParams(router.state.location.search).has(key))).toEqual([]));
    expect([router.state.location.pathname, router.state.historyAction]).toEqual(["/catalogos/" + id, "REPLACE"]);
  });

  it("opens from the import still pending once per load, and only for whoever manages catalogs", async () => {
    setup();
    vi.spyOn(catalogImports, "previewAssistantCatalogImport").mockResolvedValue(chatPreview());
    const pending = vi.spyOn(catalogImports, "fetchAssistantCatalogImport").mockResolvedValue({ requestId, proposalId, fileName: "contratistas.xlsx", rowCount: 86 });
    await mountAt("/catalogos/" + id);
    const dialog = await chatDialog();
    expect(within(dialog).getByRole("button", { name: "Desde La planilla del chat: contratistas.xlsx (86 filas)" })).toBeInTheDocument();
    expect(pending).toHaveBeenCalledExactlyOnceWith(id, expect.any(AbortSignal));
    await within(dialog).findByText("Repetido: también está en otra fila.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Opened by hand afterwards, it is the import of always.
    await userEvent.click(screen.getByRole("button", { name: "Importar" }));
    await userEvent.click(within(await chatDialog()).getByRole("button", { name: "Desde Subir un archivo" }));
    const origins = await screen.findByRole("listbox", { name: "Desde" });
    expect(within(origins).queryByRole("option", { name: /La planilla del chat/ })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(pending).toHaveBeenCalledOnce();
    cleanup(); vi.restoreAllMocks(); queryClient.clear();
    // Reading catalogs only: neither the pending import nor the link opens anything, and the link still leaves the address.
    setup(["formcatalogs.read"]);
    const reader = vi.spyOn(catalogImports, "fetchAssistantCatalogImport");
    const router = await mountAt("/catalogos/" + id + "?pedido=" + requestId.replaceAll("-", "") + "&propuesta=" + proposalId.replaceAll("-", ""));
    await screen.findByRole("heading", { name: "Clientes" });
    await waitFor(() => expect(["pedido", "propuesta"].filter(key => new URLSearchParams(router.state.location.search).has(key))).toEqual([]));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(reader).not.toHaveBeenCalled();
  });

  it("opens nothing when nothing is pending", async () => {
    setup();
    const pending = vi.spyOn(catalogImports, "fetchAssistantCatalogImport").mockResolvedValue(null);
    await mountAt("/catalogos/" + id);
    await waitFor(() => expect(pending).toHaveBeenCalledOnce());
    await screen.findByRole("button", { name: "Importar" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

// The Picker opens with the keyboard, like the other Radix lists in the tests; its button says the label and the chosen one.
async function pick(trigger: HTMLElement, option: string) {
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  await userEvent.click(within(await screen.findByRole("listbox")).getByRole("option", { name: option }));
}
describe("Requests that do not grow with the catalog's fields (R2)", () => {
  // Each catalog field reads its source only when its control opens: fifteen fields cost the same requests as two.
  it("opens a catalog with fifteen catalog fields with the same requests as with two", async () => {
    const requestsFor = async (count: number) => {
      queryClient.clear();
      setup();
      const fields = Array.from({ length: count }, (_, index) => {
        const suffix = String(index).padStart(2, "0");
        return { id: `01990000-0000-7000-8000-0000000003${suffix}`, key: `zone_${suffix}`, name: { es: `Zona ${suffix}` }, type: "catalog",
          sourceCatalogId: `01990000-0000-7000-8000-0000000004${suffix}`, required: false, unique: false, min: null, max: null, maxLength: null,
          role: "data", position: index + 1, isActive: true, valuesCount: 0, usedBy: [] };
      });
      server.use(http.get("/api/forms/catalogs/" + id, () => HttpResponse.json({ ...initial, fields })));
      const recorder = recordRequests();
      try {
        await mount("/catalogos/" + id);
        await screen.findByRole("button", { name: "Editar Pérez" });
        await waitFor(() => expect(queryClient.isFetching()).toBe(0));
        return recorder.byRoute();
      } finally {
        recorder.stop();
        cleanup();
      }
    };

    const few = await requestsFor(2);
    const many = await requestsFor(15);

    expect(many).toEqual(few);
  });
});
