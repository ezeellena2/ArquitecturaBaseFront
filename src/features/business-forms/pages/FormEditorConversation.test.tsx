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

it("names the saved questions that are not loaded conversing, with why, while the conversation is checked", async () => {
  const definition = store.definitions.get(fixtureFormId)!;
  const detail = await (await store.handle(new Request("http://localhost/api/forms/definitions/" + fixtureFormId))).json();
  const fieldId = definition.draft.fields[0]!.fieldId;
  server.use(http.get("/api/forms/definitions/" + fixtureFormId, () => HttpResponse.json({ ...detail,
    definition: { ...wireDefinition(definition), conversationProblems: [{ fieldId, code: "Forms.Conversation.Rows" }] } })));
  renderRouteWithProviders("/formularios/" + fixtureFormId);
  const group = await screen.findByRole("group", { name: "Por WhatsApp, se completa" });
  expect(within(group).queryByRole("status")).not.toBeInTheDocument();
  await userEvent.click(within(group).getByRole("checkbox", { name: "Conversando con el asistente" }));
  const notice = within(group).getByRole("status");
  expect(notice).toHaveTextContent("1 pregunta no se puede cargar conversando");
  expect(notice).toHaveTextContent("tiene renglones.");
  expect(notice).toHaveTextContent("Se publica igual: el asistente ofrece el formulario de WhatsApp.");
  await userEvent.click(within(group).getByRole("checkbox", { name: "En el formulario de WhatsApp" }));
  expect(notice).toHaveTextContent("no se puede publicar");
});
