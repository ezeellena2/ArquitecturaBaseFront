import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { createFormFixtureStore, fixtureFormId, wireDefinition } from "@/test/visual/formFixtures";
vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));

// CC1-A: «Por WhatsApp, se completa», with its two checkboxes, only while a channel carries the conversation.
// The first test of a file pays the editor's lazy route; loading it beforehand keeps that wait out of the tests under load.
beforeAll(async () => { await import("./FormEditorPage"); }, 60000);
let store: ReturnType<typeof createFormFixtureStore>;
const presentation = (installedFeatures?: string[]) => http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance,
  defaultCulture: "es", defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, ...installedFeatures ? { installedFeatures } : {} }));
beforeEach(() => {
  queryClient.clear();
  store = createFormFixtureStore("es");
  server.use(
    http.all("/api/forms/*", ({ request }) => store.handle(request)),
    http.get("/api/me", () => HttpResponse.json({ id: "actor", displayName: "Ana", email: "ana@example.com", emailConfirmed: true, phoneNumber: null, formattedPhoneNumber: null, maskedPhoneNumber: null, phoneNumberConfirmed: false, hasGoogleLogin: false, culture: "es", timeZoneId: "America/Argentina/Buenos_Aires", lastLoginAtUtc: null, roles: [], permissions: ["formtemplates.read", "formtemplates.manage", "formtemplates.publish", "formcatalogs.read"] })),
    presentation(["forms", "form-channels", "form-conversation"]));
});

it("has no checkboxes while no channel carries the conversation", async () => {
  server.use(presentation(["forms", "form-channels"]));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  await screen.findByRole("button", { name: "Dónde se completa En la app y por WhatsApp" });
  expect(screen.queryByRole("group", { name: "Por WhatsApp, se completa" })).not.toBeInTheDocument();
});

it("checks the conversation and saves both modes, then the conversation alone, which publishes without Meta", async () => {
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  const form = within(group).getByRole("checkbox", { name: "En el formulario de WhatsApp" });
  const chat = within(group).getByRole("checkbox", { name: "Conversando con el asistente" });
  expect(form).toBeChecked();
  expect(chat).not.toBeChecked();
  await userEvent.click(chat);
  await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" })); });
  expect(store.writes.at(-1)?.draft.channelModes).toEqual(["channelForm", "conversation"]);
  expect(screen.getByRole("button", { name: "Publicar en WhatsApp" })).toBeInTheDocument();
  await userEvent.click(form);
  expect(screen.getByRole("button", { name: "Publicar" })).toBeInTheDocument();
  await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" })); });
  expect(store.writes.at(-1)?.draft.channelModes).toEqual(["conversation"]);
});

it("requires at least one of the two before saving", async () => {
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  await userEvent.click(within(group).getByRole("checkbox", { name: "En el formulario de WhatsApp" }));
  const writes = store.writes.length;
  await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" })); });
  expect(within(group).getByRole("alert")).toHaveTextContent("Marcá al menos una.");
  expect(store.writes).toHaveLength(writes);
});

it("names a question that does not load by chatting before saving, and keeps «Publicar» off with the conversation alone", async () => {
  const definition = store.definitions.get(fixtureFormId)!;
  const detail = await (await store.handle(new Request("http://localhost/api/forms/definitions/" + fixtureFormId))).json();
  const fieldId = definition.draft.fields[0]!.fieldId;
  const stored = { ...definition, draft: { ...definition.draft, channelModes: ["conversation" as const] } };
  server.use(http.get("/api/forms/definitions/" + fixtureFormId, () => HttpResponse.json({ ...detail,
    definition: { ...wireDefinition(stored), conversationProblems: [{ fieldId, code: "Forms.Conversation.ReadingTooLarge" }] } })));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  const notice = within(group).getByRole("status");
  expect(notice).toHaveTextContent("hace que el formulario lleno no entre en la lectura del asistente");
  expect(notice).toHaveTextContent("Con el formulario de WhatsApp marcado, se publica igual");
  expect(screen.getByRole("button", { name: "Publicar" })).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByRole("button", { name: "Publicar" })).toHaveAccessibleDescription("Marcá «En el formulario de WhatsApp» o cambiá las preguntas que no se cargan conversando.");
});

it("shows a reason of type as soon as the question is edited, before saving", async () => {
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  await userEvent.click(within(group).getByRole("checkbox", { name: "Conversando con el asistente" }));
  expect(within(group).queryByRole("status")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Agregar bloque" }));
  expect(within(group).getByRole("status")).toHaveTextContent("tiene renglones.");
});

it("leaves no modes when «Sólo en la app» is chosen", async () => {
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  await userEvent.click(within(group).getByRole("checkbox", { name: "Conversando con el asistente" }));
  const button = screen.getByRole("button", { name: "Dónde se completa En la app y por WhatsApp" });
  await act(async () => { button.focus(); });
  await userEvent.keyboard("{Enter}");
  await userEvent.click(within(await screen.findByRole("listbox")).getByRole("option", { name: "Sólo en la app" }));
  await act(async () => { await userEvent.click(screen.getByRole("button", { name: "Guardar borrador" })); });
  expect(store.writes.at(-1)?.draft.appOnly).toBe(true);
  expect(store.writes.at(-1)?.draft).not.toHaveProperty("channelModes");
});
