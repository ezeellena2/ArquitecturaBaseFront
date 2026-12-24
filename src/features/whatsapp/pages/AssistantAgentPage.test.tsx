import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { queryClient } from "@/shared/api/queryClient";
import { emitLiveNoticeForTest } from "@/shared/api/liveNotices";
import { currentUser, systemPresentation } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { AgentAction, AgentTestResult, AssistantAgent, AssistantAgentSaveRequest } from "../api/assistantAgent";

vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));
// Choosing in the lists of the editor takes several steps: with the machine busy, a whole case passes the 5 s.
vi.setConfig({ testTimeout: 15_000 });

const none: AgentAction = { kind: "NoReply", formDefinitionId: null, text: null, instructions: null, question: null, buttons: null, handoffReason: null };
const visit = "0199a0c0-0000-7000-8000-0000000000f1", part = "0199a0c0-0000-7000-8000-0000000000f2";
const ids = ["0199a0c0-0000-7000-8000-000000000001", "0199a0c0-0000-7000-8000-000000000002", "0199a0c0-0000-7000-8000-000000000003"];
const juan = "0199a0c0-0000-7000-8000-0000000000c1";
const allowed = ["SendForm", "ExactText", "DraftedReply", "AskButtons", "Handoff", "NoReply"] as const;
let current: AssistantAgent;
let writes: AssistantAgentSaveRequest[];
let permissions: string[];

// The account is the only piece to choose (DS1-A): its list opens with the keyboard and searches inside.
async function chooseRecipient(panel: HTMLElement, name: RegExp = /Juan Gómez/) {
  const trigger = within(panel).getByRole("button", { name: /^Como si escribiera/ });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  await userEvent.click(await within(await screen.findByRole("listbox", { name: "Como si escribiera" })).findByRole("option", { name }));
}
// «Qué hacer» is the only piece to choose too (2026-11-22): its button opens the list of the allowed actions.
async function chooseAction(editor: HTMLElement, name: string) {
  await userEvent.click(within(editor).getByRole("button", { name: /^Qué hacer/ }));
  await userEvent.click(within(await screen.findByRole("listbox", { name: "Qué hacer" })).getByRole("option", { name }));
}
function saved(): AssistantAgent {
  return {
    revision: 3, originalCulture: "es",
    profile: { name: "Asistente", introduction: "Soy el asistente.", tone: "Breve", does: "", doesNot: "", handoffMessage: { es: "Te paso con una persona.", en: null } },
    cases: [
      { id: ids[0]!, when: "Pide hablar con una persona.", inputType: "Any", isActive: true, action: { ...none, kind: "Handoff", handoffReason: "Pide hablar con una persona." } },
      { id: ids[1]!, when: "Pregunta el horario.", inputType: "Any", isActive: true, action: { ...none, kind: "ExactText", text: { es: "De 8 a 17.", en: null } } },
      { id: ids[2]!, when: "Dice que pasó por un cliente.", inputType: "Text", isActive: false, action: { ...none, kind: "AskButtons", question: { es: "¿Visita o entrega?", en: null },
        buttons: [{ title: { es: "Visita", en: null }, destination: "SendForm", formDefinitionId: visit, text: null }, { title: { es: "Otra cosa", en: null }, destination: "Handoff", formDefinitionId: null, text: null }] } },
    ],
    limits: { blockedTopics: ["Precios"], cannotPromise: "", maxReplyLength: 400, dailyReplyLimit: 10, dailyOfferLimit: 2, allowedActions: [...allowed],
      maxSpreadsheetLoads: 3, maxDocumentPages: 10, declinedReofferDays: null, maxLoadInterpreted: 20 },
    forms: [{ definitionId: visit, name: "Registrar visita", offerWhen: "Cuando avisa que terminó una visita." }, { definitionId: part, name: "Pedir repuesto", offerWhen: null }],
    knowledge: { availability: "Available", revision: 2, unansweredQuestions: 1, sections: [
      { key: "Details", state: "Loaded", facts: [{ id: "details.name", label: "Nombre", text: "Tu negocio" }] },
      { key: "Location", state: "LegacyUnreviewed", facts: [] },
      { key: "Hours", state: "Empty", facts: [] },
      { key: "Services", state: "Empty", facts: [] },
      { key: "Answers", state: "Loaded", facts: [{ id: "faq.1", label: "¿Hacen envíos?", text: "Sí, al interior." }] },
    ] },
    assistantAvailability: { state: "available" },
  };
}
const asSaved = (request: AssistantAgentSaveRequest): AssistantAgent => ({ ...current, revision: current.revision + 1, originalCulture: request.originalCulture, profile: request.profile, cases: request.cases, limits: request.limits });

beforeEach(() => {
  queryClient.clear(); writes = []; current = saved();
  permissions = ["whatsapp.read", "whatsapp.configureassistant", "ai.business.manage", "formtemplates.manage"];
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/whatsapp/assistant-agent", () => HttpResponse.json(current)),
    http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      const body = await request.json() as AssistantAgentSaveRequest; writes.push(body);
      current = asSaved(body);
      return HttpResponse.json(current);
    }));
});
afterEach(() => { queryClient.clear(); toast.dismiss(); vi.restoreAllMocks(); });

const open = async (path = "/whatsapp/asistente") => {
  const rendered = renderRouteWithProviders(path);
  await screen.findByRole("tablist", { name: "Partes del agente principal" });
  return rendered;
};
const header = () => screen.getByRole("heading", { level: 1, name: "Agente principal" }).closest("header") as HTMLElement;
const save = () => within(header()).getByRole("button", { name: "Guardar" });
const tab = (name: RegExp | string) => screen.getByRole("tab", { name });
const ownCases = () => within(screen.getByRole("list", { name: /^Casos propios/ })).getAllByRole("listitem");

describe("the screen «Asistente»", () => {
  it("opens in Casos with the own cases in order and the forms block, with nothing after them", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 1, name: "Agente principal" })).toBeInTheDocument();
    expect(screen.getByText("Atiende todas las conversaciones en modo Asistente")).toBeInTheDocument();
    // Three own cases and one form with «Cuándo lo ofrece».
    expect(tab(/Casos/)).toHaveAttribute("aria-selected", "true");
    expect(tab(/Casos/)).toHaveAccessibleName("Casos 4");
    expect(ownCases().map(item => item.textContent)).toEqual([
      expect.stringContaining("Pide hablar con una persona."), expect.stringContaining("Pregunta el horario."), expect.stringContaining("Dice que pasó por un cliente.")]);
    // The configuration in grey under the action, without «Motivo:»; a paused case is only its box.
    const [first, , third] = ownCases();
    expect(within(first!).getByText("Derivar a una persona")).toBeInTheDocument();
    expect(within(first!).getByText("«Pide hablar con una persona.»")).toBeInTheDocument();
    expect(first).not.toHaveTextContent("Motivo");
    expect(within(third!).getByRole("checkbox", { name: "Caso 3 · Activo" })).not.toBeChecked();
    expect(third).not.toHaveTextContent("Pausado");
    expect(within(third!).getByText("«¿Visita o entrega?» · Visita → Registrar visita · Otra cosa → Derivar a una persona")).toBeInTheDocument();
    const forms = screen.getByRole("list", { name: "De los formularios · 1" });
    expect(within(forms).getByText("Cuando avisa que terminó una visita.")).toBeInTheDocument();
    expect(within(forms).getByText("Mandar Registrar visita")).toBeInTheDocument();
    expect(within(forms).getByRole("link", { name: "Editar en el formulario Registrar visita" })).toHaveAttribute("href", "/formularios/" + visit);
    expect(screen.queryByText(/Arrastrá/)).not.toBeInTheDocument();
    // Without changes, Guardar is off with nothing next to it.
    expect(save()).toBeDisabled();
    expect(screen.getByRole("link", { name: "Asistente" })).toHaveAttribute("href", "/whatsapp/asistente");
  });

  it("opens a new agent in Perfil with the notice that it does what it does today until it is set up", async () => {
    current = { ...saved(), revision: 0, profile: { name: "", introduction: "", tone: "", does: "", doesNot: "", handoffMessage: { es: null, en: null } }, cases: [] };
    const { router } = await open();
    expect(tab("Perfil")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("status")).toHaveTextContent("El agente principal todavía no tiene perfil. Hasta que lo configures, el asistente hace lo de hoy");
    expect(screen.getByRole("textbox", { name: "Nombre del asistente" })).toHaveValue("");
    await userEvent.click(tab(/Casos/));
    expect(router.state.location.search).toBe("?pestana=casos");
    expect(screen.getByText("Todavía no hay casos propios.")).toBeInTheDocument();
  });

  it("keeps the tab in the address", async () => {
    const { router } = await open("/whatsapp/asistente?pestana=limites");
    expect(tab("Límites")).toHaveAttribute("aria-selected", "true");
    await userEvent.click(tab("Perfil"));
    expect(router.state.location.search).toBe("?pestana=perfil");
    await userEvent.click(tab(/Casos/));
    expect(router.state.location.search).toBe("");
  });

  // TO1-A (2026-11-21): how many forms it offers a day is set in Límites, under the reply limit, and saved with the rest.
  // CC9-A: the cap of a load shows only where loading by conversation is installed; without it, it goes back as read.
  it("edits the cap of a conversational load where that capability is installed", async () => {
    server.use(http.get("/api/settings/presentation", () => HttpResponse.json({ ...systemPresentation, installedFeatures: [...systemPresentation.installedFeatures, "form-conversation"] })));
    await open("/whatsapp/asistente?pestana=limites");
    const cap = await screen.findByRole("spinbutton", { name: /Tope de una carga conversando/ });
    expect(cap).toHaveValue(20);
    expect(screen.getByText("mensajes por carga")).toBeInTheDocument();
    await userEvent.clear(cap);
    await userEvent.type(cap, "101");
    await userEvent.click(save());
    await waitFor(() => expect(cap).toHaveAccessibleDescription(expect.stringContaining("Elegí un número entre 1 y 100.")));
    expect(writes).toHaveLength(0);
    await userEvent.clear(cap);
    await userEvent.type(cap, "35");
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.limits.maxLoadInterpreted).toBe(35);
  });

  it("hides the cap of a conversational load without the capability and sends it back as read", async () => {
    current = { ...current, limits: { ...current.limits, maxLoadInterpreted: 33 } };
    await open("/whatsapp/asistente?pestana=limites");
    const offers = screen.getByRole("spinbutton", { name: /Tope de ofrecimientos de formularios/ });
    expect(screen.queryByRole("spinbutton", { name: /Tope de una carga conversando/ })).not.toBeInTheDocument();
    await userEvent.clear(offers);
    await userEvent.type(offers, "4");
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.limits.maxLoadInterpreted).toBe(33);
  });

  it("edits the form offer limit in Límites and saves it with the other limits", async () => {
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      const body = await request.json() as AssistantAgentSaveRequest; writes.push(body);
      current = asSaved(body);
      return HttpResponse.json(current);
    }));
    await open("/whatsapp/asistente?pestana=limites");
    const offers = screen.getByRole("spinbutton", { name: /Tope de ofrecimientos de formularios/ });
    expect(offers).toHaveValue(2);
    await userEvent.clear(offers);
    await userEvent.type(offers, "51");
    await userEvent.click(save());
    await waitFor(() => expect(offers).toHaveAccessibleDescription(expect.stringContaining("Elegí un número entre 1 y 50.")));
    expect(writes).toHaveLength(0);
    await userEvent.clear(offers);
    await userEvent.type(offers, "4");
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.limits).toStrictEqual({ ...saved().limits, dailyOfferLimit: 4 });
  });

  // RC2-B (2026-11-22): whether a declined form is offered again, under the offers, and «Planillas y documentos» with the forms a
  // spreadsheet sends and the pages of a PDF it reads; all saved with the rest of the limits.
  it("edits the reoffer of a declined form and the limits of spreadsheets and documents, and saves them with the rest", async () => {
    await open("/whatsapp/asistente?pestana=limites");
    const files = screen.getByRole("region", { name: "Planillas y documentos" });
    const loads = within(files).getByRole("spinbutton", { name: /Formularios por planilla/ });
    const pages = within(files).getByRole("spinbutton", { name: /Páginas de un PDF/ });
    expect(loads).toHaveValue(3);
    expect(pages).toHaveValue(10);
    // «Nunca», as before, has no number of days; «A los N días» brings it with 7.
    const reoffer = screen.getByRole("button", { name: "Volver a ofrecer un formulario rechazado Nunca" });
    expect(screen.queryByRole("spinbutton", { name: "Días para volver a ofrecerlo" })).not.toBeInTheDocument();
    await act(async () => { reoffer.focus(); });
    await userEvent.keyboard("{Enter}");
    await userEvent.click(within(await screen.findByRole("listbox", { name: "Volver a ofrecer un formulario rechazado" })).getByRole("option", { name: "A los N días" }));
    const reofferDays = screen.getByRole("spinbutton", { name: "Días para volver a ofrecerlo" });
    expect(reofferDays).toHaveValue(7);
    // The pages of a PDF stop at 10, the most the reading takes.
    await userEvent.clear(pages);
    await userEvent.type(pages, "11");
    await userEvent.click(save());
    await waitFor(() => expect(pages).toHaveAccessibleDescription(expect.stringContaining("Elegí un número entre 1 y 10.")));
    expect(writes).toHaveLength(0);
    await userEvent.clear(pages);
    await userEvent.type(pages, "5");
    await userEvent.clear(loads);
    await userEvent.type(loads, "6");
    await userEvent.clear(reofferDays);
    await userEvent.type(reofferDays, "30");
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.limits).toStrictEqual({ ...saved().limits, maxSpreadsheetLoads: 6, maxDocumentPages: 5, declinedReofferDays: 30 });
  });

  it("saves the four tabs with the revision read and only what each action uses", async () => {
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      const body = await request.json() as AssistantAgentSaveRequest; writes.push(body);
      await held;
      current = asSaved(body);
      return HttpResponse.json(current);
    }));
    await open("/whatsapp/asistente?pestana=perfil");
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre del asistente" }), " nuevo");
    await userEvent.click(save());
    // While it saves, the button says so and the tab cannot be edited.
    expect(await within(header()).findByRole("button", { name: "Guardando…" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Nombre del asistente" })).toBeDisabled();
    await act(async () => release());
    await waitFor(() => expect(writes).toHaveLength(1));
    const { profile, cases, limits, revision, originalCulture } = saved();
    expect(writes[0]).toEqual({ expectedRevision: revision, originalCulture, profile: { ...profile, name: "Asistente nuevo" }, cases, limits });
    expect(await screen.findByText("Guardamos el asistente.")).toBeInTheDocument();
    await waitFor(() => expect(save()).toBeDisabled());
  });

  it("asks before leaving or discarding what was changed", async () => {
    const { router } = await open("/whatsapp/asistente?pestana=perfil");
    const name = screen.getByRole("textbox", { name: "Nombre del asistente" });
    await userEvent.type(name, " nuevo");
    await userEvent.click(within(screen.getByRole("navigation", { name: "Navegación principal" })).getByRole("link", { name: "Inicio" }));
    let dialog = await screen.findByRole("dialog", { name: "¿Descartar los cambios?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Seguir editando" }));
    expect(router.state.location.pathname).toBe("/whatsapp/asistente");
    expect(name).toHaveValue("Asistente nuevo");
    await userEvent.click(within(header()).getByRole("button", { name: "Descartar" }));
    dialog = await screen.findByRole("dialog", { name: "¿Descartar los cambios?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Descartar" }));
    expect(screen.getByRole("textbox", { name: "Nombre del asistente" })).toHaveValue("Asistente");
    expect(save()).toBeDisabled();
  });

  it("solves a conflict as Información del negocio: it reads what is saved and keeps what was edited", async () => {
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      const body = await request.json() as AssistantAgentSaveRequest; writes.push(body);
      if (body.expectedRevision !== current.revision) return HttpResponse.json({ code: "WhatsApp.AssistantAgent.RevisionConflict" }, { status: 409 });
      current = asSaved(body);
      return HttpResponse.json(current);
    }));
    await open("/whatsapp/asistente?pestana=perfil");
    current = { ...current, revision: 4, profile: { ...current.profile, tone: "Cercano" } };
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre del asistente" }), " nuevo");
    await userEvent.click(save());
    const review = await screen.findByRole("region", { name: "Revisar cambios de otra persona" });
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(save()).toHaveAccessibleDescription("Primero revisá los cambios de la otra persona.");
    await userEvent.click(within(review).getByRole("button", { name: "Revisar cambios" }));
    const table = await within(review).findByRole("table");
    expect(within(table).getByText("Nombre del asistente")).toBeInTheDocument();
    expect(within(table).getByText("Tono")).toBeInTheDocument();
    await userEvent.click(within(review).getByRole("button", { name: "Conservar mis cambios" }));
    expect(screen.queryByRole("region", { name: "Revisar cambios de otra persona" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nombre del asistente" })).toHaveValue("Asistente nuevo");
    expect(screen.getByRole("textbox", { name: "Tono" })).toHaveValue("Cercano");
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]).toMatchObject({ expectedRevision: 4, profile: { name: "Asistente nuevo", tone: "Cercano" } });
  });

  it("puts each problem of the server in its field and marks the case that has it", { timeout: 15000 }, async () => {
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      writes.push(await request.json() as AssistantAgentSaveRequest);
      return HttpResponse.json({ code: "Validation.Failed", errors: { "profile.name": ["Ese nombre no sirve."], "cases[1].action.text": ["Ese texto no sirve."] } }, { status: 400 });
    }));
    await open();
    await userEvent.click(within(ownCases()[0]!).getByRole("checkbox", { name: "Caso 1 · Activo" }));
    await userEvent.click(save());
    // The first problem is in Perfil: the tab changes and its field takes the focus.
    const name = await screen.findByRole("textbox", { name: "Nombre del asistente" });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleDescription(expect.stringContaining("Ese nombre no sirve."));
    expect(tab(/Perfil/)).toHaveTextContent("Tiene datos para revisar");
    await userEvent.click(tab(/Casos/));
    const second = ownCases()[1]!;
    expect(within(second).getByText("Revisá este caso")).toBeInTheDocument();
    expect(within(ownCases()[0]!).queryByText("Revisá este caso")).not.toBeInTheDocument();
    await userEvent.click(within(second).getByRole("button", { name: "Editar el caso 2" }));
    const editor = await screen.findByRole("dialog", { name: "Caso 2" });
    const text = within(editor).getByRole("textbox", { name: "Texto" });
    expect(text).toHaveAccessibleDescription(expect.stringContaining("Ese texto no sirve."));
    await userEvent.click(text);
    await userEvent.paste(" Sábados de 9 a 13.");
    expect(within(editor).queryByText("Ese texto no sirve.")).not.toBeInTheDocument();
    await userEvent.click(within(editor).getByRole("button", { name: "Listo" }));
    expect(within(ownCases()[1]!).queryByText("Revisá este caso")).not.toBeInTheDocument();
  });

  it("moves own cases with the arrows, keeps the focus on the moved one and says its place", async () => {
    await open();
    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Bajar el caso 1" }));
    expect(ownCases().map(item => item.textContent)).toEqual([expect.stringContaining("Pregunta el horario."), expect.stringContaining("Pide hablar con una persona."), expect.stringContaining("Dice que pasó por un cliente.")]);
    expect(document.activeElement).toBe(within(ownCases()[1]!).getByRole("button", { name: "Bajar el caso 2" }));
    expect(screen.getByText("Ahora es el caso 2 de 3.")).toBeInTheDocument();
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.cases.map(item => item.id)).toEqual([ids[1], ids[0], ids[2]]);
  });

  it("edits a case at the side: Listo takes it to the list, Cancelar leaves it and Quitar caso removes it", { timeout: 15000 }, async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Nuevo caso" }));
    let editor = await screen.findByRole("dialog", { name: "Nuevo caso" });
    await userEvent.click(within(editor).getByRole("textbox", { name: "Cuándo" }));
    await userEvent.paste("Manda un currículum.");
    await chooseAction(editor, "Responder con un texto exacto");
    await userEvent.click(within(editor).getByRole("textbox", { name: "Texto" }));
    await userEvent.paste("Gracias por escribir.");
    // The removal goes apart, on the left; a new case does not have it yet.
    expect(within(editor).queryByRole("button", { name: "Quitar caso" })).not.toBeInTheDocument();
    await userEvent.click(within(editor).getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(ownCases()).toHaveLength(4));
    expect(within(ownCases()[3]!).getByText("«Gracias por escribir.»")).toBeInTheDocument();

    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Editar el caso 1" }));
    editor = await screen.findByRole("dialog", { name: "Caso 1" });
    const footer = within(editor).getByRole("button", { name: "Listo" }).parentElement!.parentElement!;
    expect(within(footer).getAllByRole("button").map(button => button.textContent)).toEqual(["Quitar caso", "Cancelar", "Listo"]);
    await userEvent.clear(within(editor).getByRole("textbox", { name: "Cuándo" }));
    await userEvent.click(within(editor).getByRole("button", { name: "Cancelar" }));
    expect(within(ownCases()[0]!).getByText("Pide hablar con una persona.")).toBeInTheDocument();

    await userEvent.click(within(ownCases()[1]!).getByRole("button", { name: "Editar el caso 2" }));
    editor = await screen.findByRole("dialog", { name: "Caso 2" });
    await userEvent.click(within(editor).getByRole("button", { name: "Quitar caso" }));
    await waitFor(() => expect(ownCases()).toHaveLength(3));
    expect(screen.queryByText("Pregunta el horario.")).not.toBeInTheDocument();
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.cases.map(item => item.when)).toEqual(["Pide hablar con una persona.", "Dice que pasó por un cliente.", "Manda un currículum."]);
    expect(writes[0]!.cases[2]!.action).toEqual({ ...none, kind: "ExactText", text: { es: "Gracias por escribir.", en: null } });
  });

  // DS1-A: the input type (three fixed ones, there since 2026-11-22) and where a button leads go in the only piece to choose.
  it("chooses the input type and where each button leads in the only piece to choose", { timeout: 15000 }, async () => {
    await open();
    await userEvent.click(within(ownCases()[2]!).getByRole("button", { name: "Editar el caso 3" }));
    const editor = await screen.findByRole("dialog", { name: "Caso 3" });
    // The input type goes in the shared piece for choosing (DS1-A, 2026-11-22).
    await userEvent.click(within(editor).getByRole("button", { name: "Tipo de entrada Texto" }));
    const types = await screen.findByRole("listbox", { name: "Tipo de entrada" });
    expect(within(types).getAllByRole("option").map(option => option.querySelector("[id$='-label']")?.textContent)).toEqual(["Cualquier entrada", "Texto", "Audio"]);
    expect(within(types).getByRole("option", { name: "Texto" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(within(types).getByRole("option", { name: "Audio" }));
    expect(within(editor).getByRole("button", { name: "Tipo de entrada Audio" })).toBeInTheDocument();
    expect(within(editor).getByRole("button", { name: "A dónde lleva el botón 1 Mandar Registrar visita" })).toBeInTheDocument();
    const second = within(editor).getByRole("button", { name: "A dónde lleva el botón 2 Derivar a una persona" });
    await act(async () => { second.focus(); });
    await userEvent.keyboard("{Enter}");
    const list = await screen.findByRole("listbox", { name: "A dónde lleva el botón 2" });
    expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Mandar Registrar visita", "Mandar Pedir repuesto", "Responder con un texto exacto", "Derivar a una persona"]);
    expect(within(list).getByRole("option", { name: "Derivar a una persona" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(within(list).getByRole("option", { name: "Mandar Pedir repuesto" }));
    expect(within(editor).getByRole("button", { name: "A dónde lleva el botón 2 Mandar Pedir repuesto" })).toBeInTheDocument();
    await userEvent.click(within(editor).getByRole("button", { name: "Listo" }));
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.cases[2]).toMatchObject({ inputType: "Audio", action: { kind: "AskButtons", buttons: [{ destination: "SendForm", formDefinitionId: visit }, { destination: "SendForm", formDefinitionId: part }] } });
  });

  it("puts first the form a case sends that is no longer offered, named as not available", async () => {
    current.cases = [{ id: ids[0]!, when: "Pide un formulario.", inputType: "Any", isActive: true, action: { ...none, kind: "SendForm", formDefinitionId: "0199a0c0-0000-7000-8000-0000000000f9" } }];
    await open();
    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Editar el caso 1" }));
    const editor = await screen.findByRole("dialog", { name: "Caso 1" });
    const form = within(editor).getByRole("button", { name: "Formulario Formulario no disponible" });
    await act(async () => { form.focus(); });
    await userEvent.keyboard("{Enter}");
    const list = await screen.findByRole("listbox", { name: "Formulario" });
    expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Formulario no disponible", "Registrar visita", "Pedir repuesto"]);
    await userEvent.click(within(list).getByRole("option", { name: "Pedir repuesto" }));
    expect(within(editor).getByRole("button", { name: "Formulario Pedir repuesto" })).toBeInTheDocument();
    await userEvent.click(within(editor).getByRole("button", { name: "Listo" }));
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.cases[0]!.action).toEqual({ ...none, kind: "SendForm", formDefinitionId: part });
  });

  // «Cualquier otra cosa» was removed on 2026-12-21, at the request of the owner; a message that fits no case is answered
  // with what the assistant can do (CO4-B). Casos has no «Siempre al final» and Guardar sends no fallback.
  it("shows no «Siempre al final» and saves the cases without a fallback", async () => {
    await open();
    expect(screen.queryByText("Siempre al final")).not.toBeInTheDocument();
    expect(screen.queryByText("Cualquier otra cosa")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cualquier otra cosa/ })).not.toBeInTheDocument();
    expect(document.getElementById("agent-case-fallback")).toBeNull();
    await userEvent.click(within(ownCases()[2]!).getByRole("checkbox", { name: "Caso 3 · Activo" }));
    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.cases[2]!.isActive).toBe(true);
    expect(writes[0]).not.toHaveProperty("fallback");
  });

  // CO4-B: without a case it answers what it can, and it hands off only when asked or when a case or a topic says so.
  it("explains in the help of Casos and Límites that it answers without a case and that it says so when it does not know", async () => {
    await open();
    const cases = screen.getByRole("button", { name: "Más información sobre Casos" });
    expect(cases).toHaveAccessibleDescription(expect.stringContaining("Si no encaja ninguno, responde"));
    expect(cases).not.toHaveAccessibleDescription(expect.stringContaining("no responde"));
    await userEvent.click(screen.getByRole("tab", { name: "Límites" }));
    const limits = screen.getByRole("button", { name: "Más información sobre Límites" });
    expect(limits).toHaveAccessibleDescription(expect.stringContaining("si no sabe, lo dice"));
    expect(limits).not.toHaveAccessibleDescription(expect.stringContaining("deriva"));
  });

  // «Qué hacer» goes in the only piece to choose (2026-11-22): the help of each action is the grey line under its name, and
  // choosing the action it already has changes nothing.
  it("chooses what to do in the only piece to choose, with the help of each action under its name", { timeout: 15000 }, async () => {
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      writes.push(await request.json() as AssistantAgentSaveRequest);
      return HttpResponse.json({ code: "Validation.Failed", errors: { "cases[0].action.kind": ["Esa acción no sirve."] } }, { status: 400 });
    }));
    await open();
    await userEvent.click(within(ownCases()[0]!).getByRole("checkbox", { name: "Caso 1 · Activo" }));
    await userEvent.click(save());
    await waitFor(() => expect(within(ownCases()[0]!).getByText("Revisá este caso")).toBeInTheDocument());
    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Editar el caso 1" }));
    const editor = await screen.findByRole("dialog", { name: "Caso 1" });
    const field = within(editor).getByRole("button", { name: "Qué hacer Derivar a una persona" });
    expect(field).toHaveAccessibleDescription("Esa acción no sirve.");
    await userEvent.click(field);
    let list = await screen.findByRole("listbox", { name: "Qué hacer" });
    expect(within(list).getAllByRole("option").map(option => option.querySelector("[id$='-label']")?.textContent)).toEqual([
      "Mandar un formulario", "Responder con un texto exacto", "Responder con la información del negocio", "Preguntar con botones", "Derivar a una persona", "No responder"]);
    expect(within(list).getByRole("option", { name: "Derivar a una persona" })).toHaveAttribute("aria-selected", "true");
    expect(within(list).getByRole("option", { name: "Mandar un formulario" })).toHaveAccessibleDescription("El que elijas, prellenado con lo que diga el mensaje, como hoy.");
    expect(within(list).getByRole("option", { name: "No responder" })).toHaveAccessibleDescription("No manda nada; en el chat queda «Sin respuesta del asistente», con el caso que eligió.");
    await userEvent.click(within(list).getByRole("option", { name: "Derivar a una persona" }));
    expect(field).toHaveFocus();
    expect(within(editor).getByText("Esa acción no sirve.")).toBeInTheDocument();
    await userEvent.click(field);
    list = await screen.findByRole("listbox", { name: "Qué hacer" });
    await userEvent.click(within(list).getByRole("option", { name: "Responder con un texto exacto" }));
    expect(within(editor).getByRole("button", { name: "Qué hacer Responder con un texto exacto" })).toHaveFocus();
    expect(within(editor).queryByText("Esa acción no sirve.")).not.toBeInTheDocument();
    expect(within(editor).getByRole("textbox", { name: "Texto" })).toBeInTheDocument();
  });

  it("takes a turned-off action out of the editor and marks the case that uses it when saving", async () => {
    await open("/whatsapp/asistente?pestana=limites");
    const actions = screen.getByRole("group", { name: "Acciones que puede usar" });
    await userEvent.click(within(actions).getByRole("checkbox", { name: "Derivar a una persona" }));
    await userEvent.click(tab(/Casos/));
    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Editar el caso 1" }));
    let editor = await screen.findByRole("dialog", { name: "Caso 1" });
    // Nothing is chosen: the field asks for an action and its list does not offer the turned-off one.
    await userEvent.click(within(editor).getByRole("button", { name: "Qué hacer Elegí qué hacer" }));
    const options = await screen.findByRole("listbox", { name: "Qué hacer" });
    expect(within(options).queryByRole("option", { name: "Derivar a una persona" })).not.toBeInTheDocument();
    expect(within(options).getAllByRole("option").every(option => option.getAttribute("aria-selected") === "false")).toBe(true);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(editor).getByRole("button", { name: "Cancelar" }));
    await userEvent.click(save());
    // The second case's buttons lead to a hand-off too: both rows are marked, and the focus goes to the first.
    await waitFor(() => expect(ownCases()[0]).toHaveFocus());
    expect(writes).toHaveLength(0);
    expect(within(ownCases()[0]!).getByText("Revisá este caso")).toBeInTheDocument();
    await userEvent.click(within(ownCases()[0]!).getByRole("button", { name: "Editar el caso 1" }));
    editor = await screen.findByRole("dialog", { name: "Caso 1" });
    expect(within(editor).getByRole("alert")).toHaveTextContent("Esta acción está apagada en Límites.");
  });

  it("reads the knowledge with the zones of Información del negocio and their state", async () => {
    await open("/whatsapp/asistente?pestana=conocimiento");
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map(header => header.textContent)).toEqual(["Zona", "Estado", "Qué dice"]);
    expect(within(table).getAllByRole("rowheader").map(header => header.textContent)).toEqual(["Datos del negocio", "Ubicación y zona de atención", "Horario de atención", "Servicios y condiciones", "Preguntas frecuentes"]);
    expect(within(table).getByText("Texto anterior, sin revisar")).toBeInTheDocument();
    expect(within(table).getByText("¿Hacen envíos?")).toBeInTheDocument();
    expect(within(table).getByText("1 pregunta sin respuesta")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Editar en Información del negocio" })).toHaveAttribute("href", "/configuracion/negocio");
  });

  it("hides the knowledge without the module and its edition without managing the business information", async () => {
    permissions = ["whatsapp.configureassistant"];
    await open("/whatsapp/asistente?pestana=conocimiento");
    expect(screen.queryByRole("link", { name: "Editar en Información del negocio" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Editar en el formulario/ })).not.toBeInTheDocument();
  });

  it("does not offer the knowledge tab without its module", async () => {
    current = { ...saved(), knowledge: { availability: "NotInstalled", revision: 0, unansweredQuestions: 0, sections: [] } };
    await open("/whatsapp/asistente?pestana=conocimiento");
    expect(screen.queryByRole("tab", { name: "Conocimiento" })).not.toBeInTheDocument();
    expect(tab(/Casos/)).toHaveAttribute("aria-selected", "true");
  });

  // SO71-A (AB-251): without supportCase, neither «De Soporte · 1» nor «Pedir al soporte» in «Qué hacer» is shown.
  it("hides «De Soporte · 1» and «Pedir al soporte» when supportCase does not arrive", async () => {
    await open();
    expect(screen.queryByRole("list", { name: "De Soporte · 1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Viene con Soporte" })).not.toBeInTheDocument();
    expect(tab(/Casos/)).toHaveAccessibleName("Casos 4");

    await userEvent.click(screen.getByRole("button", { name: "Nuevo caso" }));
    const editor = await screen.findByRole("dialog", { name: "Nuevo caso" });
    await userEvent.click(within(editor).getByRole("button", { name: /^Qué hacer/ }));
    const list = await screen.findByRole("listbox", { name: "Qué hacer" });
    expect(within(list).queryByRole("option", { name: "Pedir al soporte" })).not.toBeInTheDocument();
  });

  // SO71-A (AB-251): «De Soporte · 1» after «De los formularios», last since «Siempre al final» was removed (2026-12-21), with the
  // lock, its count and «Activo» saved on Guardar, and «Pedir al soporte» last in «Qué hacer» of an own case, without extra fields.
  it("shows «De Soporte · 1» after the forms, saves its «Activo» and offers «Pedir al soporte» last in «Qué hacer»", { timeout: 15000 }, async () => {
    current = { ...saved(), supportCase: { when: "Cuenta un problema con la app o pide una mejora.", isActive: true } };
    server.use(http.put("/api/whatsapp/assistant-agent", async ({ request }) => {
      const body = await request.json() as AssistantAgentSaveRequest & { supportCaseActive?: boolean };
      writes.push(body);
      current = {
        ...asSaved(body),
        supportCase: current.supportCase ? { ...current.supportCase, isActive: body.supportCaseActive ?? current.supportCase.isActive } : undefined,
      };
      return HttpResponse.json(current);
    }));

    await open();
    expect(tab(/Casos/)).toHaveAccessibleName("Casos 5");

    const forms = screen.getByRole("list", { name: "De los formularios · 1" });
    const support = screen.getByRole("list", { name: "De Soporte · 1" });
    expect(forms.compareDocumentPosition(support)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByText("Siempre al final")).not.toBeInTheDocument();

    expect(within(support).getByRole("img", { name: "Viene con Soporte" })).toBeInTheDocument();
    expect(within(support).getByText("Cuenta un problema con la app o pide una mejora.")).toBeInTheDocument();
    expect(within(support).getByText("Cualquier entrada")).toBeInTheDocument();
    expect(within(support).getByText("Pedir al soporte")).toBeInTheDocument();
    expect(within(support).queryByRole("button")).not.toBeInTheDocument();

    const active = within(support).getByRole("checkbox", { name: "De Soporte · Activo" });
    expect(active).toBeChecked();
    await userEvent.click(active);
    expect(active).not.toBeChecked();
    expect(save()).toBeEnabled();

    // «Pedir al soporte» is the last option of «Qué hacer» in an own case, with no extra fields.
    await userEvent.click(screen.getByRole("button", { name: "Nuevo caso" }));
    const editor = await screen.findByRole("dialog", { name: "Nuevo caso" });
    await userEvent.click(within(editor).getByRole("textbox", { name: "Cuándo" }));
    await userEvent.paste("Pide ayuda urgente por una pantalla que no abre.");
    await userEvent.click(within(editor).getByRole("button", { name: /^Qué hacer/ }));
    const list = await screen.findByRole("listbox", { name: "Qué hacer" });
    expect(within(list).getAllByRole("option").map(option => option.querySelector("[id$='-label']")?.textContent)).toEqual([
      "Mandar un formulario",
      "Responder con un texto exacto",
      "Responder con la información del negocio",
      "Preguntar con botones",
      "Derivar a una persona",
      "No responder",
      "Pedir al soporte",
    ]);
    await userEvent.click(within(list).getByRole("option", { name: "Pedir al soporte" }));
    expect(within(editor).queryByRole("heading", { level: 3, name: "Pedir al soporte" })).not.toBeInTheDocument();
    await userEvent.click(within(editor).getByRole("button", { name: "Listo" }));

    await waitFor(() => expect(ownCases()).toHaveLength(4));
    expect(tab(/Casos/)).toHaveAccessibleName("Casos 6");
    expect(within(ownCases()[3]!).getByText("Pedir al soporte")).toBeInTheDocument();

    await userEvent.click(save());
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({
      supportCaseActive: false,
      cases: expect.arrayContaining([
        expect.objectContaining({
          when: "Pide ayuda urgente por una pantalla que no abre.",
          action: { ...none, kind: "SupportRequest" },
        }),
      ]),
    });
  });
});

describe("loading, waiting and permissions", () => {
  it("draws the form while it reads and offers Retry when the read fails", async () => {
    let fail = true;
    server.use(http.get("/api/whatsapp/assistant-agent", () => fail ? HttpResponse.json({ code: "Server.Error" }, { status: 500 }) : HttpResponse.json(current)));
    renderRouteWithProviders("/whatsapp/asistente");
    expect(await screen.findByText("No pudimos cargar el asistente.")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("tablist", { name: "Partes del agente principal" })).toBeInTheDocument();
  });

  it("gives the wait of a 429 as the reason of Guardar", async () => {
    server.use(http.put("/api/whatsapp/assistant-agent", () => HttpResponse.json({ code: "RateLimit.Exceeded", detail: "Demasiados pedidos.", retryAfter: 30 }, { status: 429 })));
    await open("/whatsapp/asistente?pestana=perfil");
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre del asistente" }), " nuevo");
    await userEvent.click(save());
    await waitFor(() => expect(save()).toHaveAttribute("aria-disabled", "true"));
    expect(save()).toHaveAccessibleDescription(/Esperá \d+ segundos para volver a guardar\./);
  });

  it("shows a 403 of its read as «No tenés permiso» in place", async () => {
    server.use(http.get("/api/whatsapp/assistant-agent", () => HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 })));
    const { router } = renderRouteWithProviders("/whatsapp/asistente");
    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/whatsapp/asistente");
  });

  it("denies the route, and does not show its entry, without «Configurar el asistente»", async () => {
    const read = vi.fn(() => HttpResponse.json(current));
    permissions = ["whatsapp.read"];
    server.use(http.get("/api/whatsapp/assistant-agent", read),
      http.get("/api/whatsapp/chats", () => HttpResponse.json({ items: [], page: 1, pageSize: 20, hasNext: false })));
    const { router } = renderRouteWithProviders("/whatsapp/asistente");
    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/whatsapp/asistente");
    expect(read).not.toHaveBeenCalled();
    await act(() => router.navigate("/whatsapp/chat"));
    expect(await screen.findByRole("link", { name: "Chat" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Asistente" })).not.toBeInTheDocument();
  });
});

describe("Probar", () => {
  const result = (requestId: string, state: AgentTestResult["state"]): AgentTestResult => ({ requestId, state, failureCode: null, actions: state !== "completed" ? [] : [
    { kind: "DraftedReply", caseSource: "Fallback", caseTitle: null, reason: "Saluda: no encaja en ningún caso propio.", used: ["El perfil y los dos mensajes."], text: "¡Hola! Ya te paso el formulario.", buttons: null, form: null, handoffReasonCode: null, handoffReason: null },
    { kind: "SendForm", caseSource: "Form", caseTitle: "Registrar visita", reason: "Encaja con su «Cuándo lo ofrece».", used: ["El mensaje."], text: null, buttons: null,
      form: { name: "Registrar visita", fields: [{ label: "Sucursal", value: "Centro" }] }, handoffReasonCode: null, handoffReason: null },
  ] });

  it("tests what is saved as a linked account: pending, then the actions in order with why and how the person would see them", { timeout: 15000 }, async () => {
    const started: { requestId: string }[] = [];
    let reads = 0;
    server.use(http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: "juan@example.com" }] })),
      http.post("/api/whatsapp/assistant-agent/tests", async ({ request }) => {
        const body = await request.json() as { requestId: string };
        started.push(body);
        return HttpResponse.json({ requestId: body.requestId, state: "pending", turnTimeoutSeconds: 225 }, { status: 202 });
      }),
      http.get("/api/whatsapp/assistant-agent/tests/:id", ({ params }) => HttpResponse.json(result(String(params.id), ++reads < 2 ? "pending" : "completed"))));
    await open("/whatsapp/asistente?pestana=perfil");
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre del asistente" }), " nuevo");
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    expect(within(panel).getByRole("status")).toHaveTextContent("Tenés cambios sin guardar: la prueba usa lo guardado.");
    // Without an account or messages, Probar marks its fields and sends nothing.
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    const recipient = within(panel).getByRole("button", { name: "Como si escribiera Elegí una cuenta vinculada" });
    expect(recipient).toHaveAccessibleDescription(expect.stringContaining("Elegí una cuenta."));
    await waitFor(() => expect(recipient).toHaveFocus());
    expect(started).toHaveLength(0);
    await chooseRecipient(panel);
    // The list says the account by its name, with its e-mail in grey; the field, by its name.
    expect(recipient).toHaveAccessibleName("Como si escribiera Juan Gómez");
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("Hola\n\nSe rompió la heladera");
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    expect(await within(panel).findByRole("button", { name: "Probando…" })).toBeDisabled();
    expect(started).toEqual([{ requestId: expect.any(String), contactId: juan, messages: ["Hola", "Se rompió la heladera"] }]);
    const test = await within(panel).findByRole("article", { name: "Prueba como Juan Gómez" });
    await waitFor(() => expect(reads).toBe(1));
    emitLiveNoticeForTest({ type: "ai.turn", id: juan });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1700)); });
    expect(reads).toBe(1);
    emitLiveNoticeForTest({ type: "ai.turn", id: started[0].requestId });
    expect(await within(test).findByText("Acciones, en orden (2)", undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(reads).toBe(2);
    expect(started).toHaveLength(1);
    // NS1-A (2026-12-24): a reply without a case («Fallback») says «Responder» and that none matched; one of a form says its case.
    const terms = within(test).getAllByRole("term").map(term => term.textContent);
    expect(terms.slice(0, 6)).toEqual(["Caso", "Por qué", "Usó", "Caso", "Por qué", "Usó"]);
    expect(within(test).getAllByText("Caso", { selector: "dt" }).map(term => term.nextElementSibling?.textContent)).toEqual(["Ninguno encajó", "Registrar visita"]);
    expect(within(test).getByText("Responder")).toBeInTheDocument();
    expect(within(test).queryByText("Responder con la información del negocio")).not.toBeInTheDocument();
    expect(within(test).queryByText("Cualquier otra cosa")).not.toBeInTheDocument();
    expect(within(test).getByText("¡Hola! Ya te paso el formulario.")).toBeInTheDocument();
    expect(within(test).getByText("Mandar Registrar visita")).toBeInTheDocument();
    expect(within(test).getByText("Abrir formulario")).toBeInTheDocument();
    expect(within(test).getByText("Centro")).toBeInTheDocument();
    expect(within(test).queryByText("No se mandó nada.")).not.toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Probar" })).toBeEnabled();
    // Closing forgets the results and keeps the account and the messages.
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const again = await screen.findByRole("dialog", { name: "Probar el asistente" });
    expect(within(again).queryByRole("article")).not.toBeInTheDocument();
    expect(within(again).getByRole("textbox", { name: "Mensajes" })).toHaveValue("Hola\n\nSe rompió la heladera");
    expect(within(again).getByRole("button", { name: /^Como si escribiera/ })).toHaveAccessibleName("Como si escribiera Juan Gómez");
  });

  it("keeps a manual check available after losing the acceptance and never repeats the test", async () => {
    let writes = 0;
    const reads: string[] = [];
    server.use(
      http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: null }] })),
      http.post("/api/whatsapp/assistant-agent/tests", () => { writes++; return HttpResponse.error(); }),
      http.get("/api/whatsapp/assistant-agent/tests/:id", ({ params }) => {
        reads.push(String(params.id));
        return HttpResponse.json(result(String(params.id), reads.length === 1 ? "pending" : "completed"));
      }),
    );
    await open();
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    await chooseRecipient(panel);
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("Hola");
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    await userEvent.click(await within(panel).findByRole("button", { name: "Consultar de nuevo" }));
    expect(await within(panel).findByText("Acciones, en orden (2)")).toBeInTheDocument();
    expect(reads).toEqual([expect.any(String), reads[0]]);
    expect(writes).toBe(1);
  });

  it("shows a hand-off with its reason and a test the server could not finish", async () => {
    server.use(http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: null }] })),
      http.post("/api/whatsapp/assistant-agent/tests", async ({ request }) =>
        HttpResponse.json({ requestId: (await request.json() as { requestId: string }).requestId, state: "pending" }, { status: 202 })),
      http.get("/api/whatsapp/assistant-agent/tests/:id", ({ params }) => HttpResponse.json({ requestId: params.id, state: "completed", failureCode: null, actions: [
        { kind: "Handoff", caseSource: "Own", caseTitle: "Pide hablar con una persona.", reason: "Pide una persona.", used: [], text: "Te paso con una persona.", buttons: null, form: null, handoffReasonCode: "dailyReplyLimit", handoffReason: null }] })));
    await open();
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    await chooseRecipient(panel);
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("Quiero hablar con alguien");
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    const test = await within(panel).findByRole("article", { name: "Prueba como Juan Gómez" });
    expect(await within(test).findByText("Necesita una persona")).toBeInTheDocument();
    expect(within(test).getByText("Llegó al tope de respuestas del día")).toBeInTheDocument();
    expect(within(test).getByText("Te paso con una persona.")).toBeInTheDocument();
  });

  // NS1-A (2026-12-24): only what goes without a case changes, and a handoff without one says its reason instead of «Caso».
  it("says that no case matched for a fixed text and for no reply, and leaves «Caso» out of a handoff without a case", async () => {
    const none = { caseSource: "Fallback", caseTitle: null, used: [], text: null, buttons: null, form: null, handoffReasonCode: null, handoffReason: null };
    server.use(http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: null }] })),
      http.post("/api/whatsapp/assistant-agent/tests", async ({ request }) =>
        HttpResponse.json({ requestId: (await request.json() as { requestId: string }).requestId, state: "pending" }, { status: 202 })),
      http.get("/api/whatsapp/assistant-agent/tests/:id", ({ params }) => HttpResponse.json({ requestId: params.id, state: "completed", failureCode: null, actions: [
        { ...none, kind: "ExactText", reason: "Pregunta por el partido.", text: "No sé contestarte sobre eso." },
        { ...none, kind: "NoReply", reason: "Agradece." },
        { ...none, kind: "Handoff", reason: "Pide una persona.", text: "Te paso con una persona.", handoffReasonCode: "requested" }] })));
    await open();
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    await chooseRecipient(panel);
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("¿Quién ganó?");
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    const test = await within(panel).findByRole("article", { name: "Prueba como Juan Gómez" });
    expect(await within(test).findByText("Pidió hablar con una persona")).toBeInTheDocument();
    expect(within(test).getAllByRole("term").map(term => term.textContent)).toEqual(["Caso", "Por qué", "Usó", "Caso", "Por qué", "Usó", "Por qué", "Usó"]);
    expect(within(test).getAllByText("Ninguno encajó")).toHaveLength(2);
    expect(within(test).getByText("Responder")).toBeInTheDocument();
    expect(within(test).queryByText("Responder con un texto exacto")).not.toBeInTheDocument();
    expect(within(test).getByText("No responder")).toBeInTheDocument();
    expect(within(test).getByText("Derivar a una persona")).toBeInTheDocument();
  });

  it("turns Probar off with its reason when the AI is not available", async () => {
    current = { ...saved(), assistantAvailability: { state: "notConfigured" } };
    await open();
    const button = within(header()).getByRole("button", { name: "Probar" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("El asistente no está disponible: falta configurar la conexión de IA.");
    await userEvent.click(button);
    expect(screen.queryByRole("dialog", { name: "Probar el asistente" })).not.toBeInTheDocument();
  });

  // PP1-A (AB-329): the test runs on the saved agent, so an agent never saved turns Probar off and says why.
  it("turns Probar off with its reason while the main agent has not been saved", async () => {
    current = { ...saved(), revision: 0, profile: { name: "", introduction: "", tone: "", does: "", doesNot: "", handoffMessage: { es: null, en: null } }, cases: [] };
    await open();
    const button = within(header()).getByRole("button", { name: "Probar" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Guardá el perfil del agente para probarlo.");
    await userEvent.click(button);
    expect(screen.queryByRole("dialog", { name: "Probar el asistente" })).not.toBeInTheDocument();
  });

  // H4: without reading responses, the server leaves out why and what a form would fill, and the test says so in their place.
  it("says where it leaves out why and what a form would fill for someone who does not read responses", async () => {
    server.use(http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: null }] })),
      http.post("/api/whatsapp/assistant-agent/tests", async ({ request }) =>
        HttpResponse.json({ requestId: (await request.json() as { requestId: string }).requestId, state: "pending" }, { status: 202 })),
      http.get("/api/whatsapp/assistant-agent/tests/:id", ({ params }) => HttpResponse.json({ requestId: params.id, state: "completed", failureCode: null, actions: [
        { kind: "SendForm", caseSource: "Form", caseTitle: "Registrar visita", reason: "", used: [], text: null, buttons: null,
          form: { name: "Registrar visita", fields: [] }, handoffReasonCode: null, handoffReason: null }] })));
    await open();
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    await chooseRecipient(panel);
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("Pasé por Juan");
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    const test = await within(panel).findByRole("article", { name: "Prueba como Juan Gómez" });
    expect(await within(test).findAllByText("No tenés permiso para ver las respuestas de los formularios.")).toHaveLength(2);
  });

  // H4: a 403 of Probar after reading chats went away closes the panel and keeps the page, with Probar off and its reason.
  it("keeps the page and turns Probar off when a test answers 403 and the assistant can still be configured", async () => {
    server.use(http.get("/api/whatsapp/assistant-agent/test-recipients", () => HttpResponse.json({ items: [{ contactId: juan, name: "Juan Gómez", email: null }] })),
      http.post("/api/whatsapp/assistant-agent/tests", () => new HttpResponse(null, { status: 403 })));
    await open();
    await userEvent.click(within(header()).getByRole("button", { name: "Probar" }));
    const panel = await screen.findByRole("dialog", { name: "Probar el asistente" });
    await chooseRecipient(panel);
    await userEvent.click(within(panel).getByRole("textbox", { name: "Mensajes" }));
    await userEvent.paste("Hola");
    permissions = ["whatsapp.configureassistant", "ai.business.manage", "formtemplates.manage"];
    await userEvent.click(within(panel).getByRole("button", { name: "Probar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Probar el asistente" })).not.toBeInTheDocument());
    expect(within(header()).getByRole("button", { name: "Probar" })).toHaveAccessibleDescription("Para probar el asistente hace falta poder ver los chats de WhatsApp.");
  });

  // H4: the assistant reads the real chat of the account, so Probar is for someone who reads WhatsApp chats.
  it("turns Probar off with its reason for someone who does not read WhatsApp chats", async () => {
    permissions = ["whatsapp.configureassistant", "ai.business.manage", "formtemplates.manage"];
    await open();
    const button = within(header()).getByRole("button", { name: "Probar" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Para probar el asistente hace falta poder ver los chats de WhatsApp.");
    await userEvent.click(button);
    expect(screen.queryByRole("dialog", { name: "Probar el asistente" })).not.toBeInTheDocument();
  });
});
