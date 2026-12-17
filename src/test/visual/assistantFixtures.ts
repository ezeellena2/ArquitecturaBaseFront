import type {
  AssistantAccepted,
  AssistantBootstrap,
  AssistantConversation,
  AssistantConversationSummary,
  AssistantSubmit,
  AssistantTurn,
} from "@/features/artificial-intelligence/api/assistant";
import { spreadsheetProposalScene } from "./assistantSpreadsheetFixtures";
import { documentProposalScene } from "./assistantDocumentFixtures";
declare global {
  interface Window { assistantHistoryTestState: { reads: string[]; writes: number; completeTurn?: () => void } }
}
export const assistantFixtureConversationId =
  "0199a0c0-0000-7000-8000-000000000111";
const fixtureId = (group: number, index: number) =>
  `0199a0c0-0000-7000-800${group}-${String(index).padStart(12, "0")}`;
const evidenceId = "0199a0c0-0000-7000-8000-000000000444";
const acceptedOf = (value: AssistantTurn): AssistantAccepted => ({
  conversationId: value.conversationId,
  requestId: value.requestId,
  conversationRevision: value.conversationRevision,
  turnRevision: value.turnRevision,
  state: value.state,
  stage: value.stage,
  submittedAtUtc: value.submittedAtUtc,
  serverNowUtc: value.serverNowUtc,
  pollingAfterSeconds: value.pollingAfterSeconds,
});
export function createAssistantVisualFixtures(
  language: "es" | "en",
  scenario: string,
) {
  const traffic = { reads: [] as string[], writes: 0 };
  window.assistantHistoryTestState = traffic;
  const en = language === "en";
  const date = "2026-10-04T12:00:00Z";
  const bootstrap: AssistantBootstrap = {
    availability:
      scenario === "assistant-paused"
        ? "paused"
        : scenario === "assistant-missing"
          ? "notConfigured"
          : scenario === "assistant-model"
            ? "modelNotQualified"
            : "available",
    connectionRevision: 7,
    configurationDestination: "aiConfiguration",
    audio: scenario.startsWith("assistant-audio"),
    attachments: scenario.startsWith("assistant-attachment"),
    // Etapa 3 de la IA: whoever designs forms and manages catalogs, in an installation that reads documents, attaches every kind.
    ...(scenario === "assistant-proposal-document" ? { attachments: true, documents: true, documentReading: true } : {}),
    limits: { questionMaxLength: 4000, turnTimeoutSeconds: 225 },
    suggestions: [
      {
        id: "users.summary",
        question: en
          ? "How many active and inactive users are there?"
          : "¿Cuántos usuarios activos e inactivos hay?",
      },
      {
        id: "roles.list",
        question: en ? "What roles exist?" : "¿Qué roles hay?",
      },
      {
        id: "roles.permissions",
        question: en
          ? "What permissions does Support have?"
          : "¿Qué permisos tiene Soporte?",
      },
      {
        id: "business.information",
        question: en
          ? "What are our business hours?"
          : "¿Qué horario tenemos cargado?",
      },
      {
        id: "system.help",
        question: en
          ? "How do I assign permissions to a role?"
          : "¿Cómo asigno permisos a un rol?",
      },
    ],
  };
  const running =
    scenario === "assistant-running" ||
    scenario === "assistant-cancel-requested" ||
    scenario === "assistant-scroll";
  let turn: AssistantTurn = {
    turnId: "0199a0c0-0000-7000-8000-000000000222",
    requestId: "0199a0c0-0000-7000-8000-000000000333",
    conversationId: assistantFixtureConversationId,
    ordinal: 1,
    conversationRevision: 2,
    turnRevision: 2,
    state: running
      ? "running"
      : scenario === "assistant-uncertain"
        ? "uncertain"
        : scenario === "assistant-failed"
          ? "failed"
          : "completed",
    // Like the backend: an active turn has its stage and a terminal one is always finished.
    stage: running ? "consulting" : "finished",
    cancelRequestedAtUtc:
      scenario === "assistant-cancel-requested" ? date : null,
    contentAccess: scenario === "assistant-blocked" ? "blocked" : "allowed",
    question: bootstrap.suggestions[0].question,
    answer: {
      kind: "answer",
      text: en
        ? "There are 3 active users and 1 inactive user. The counts cover all accounts your access permits."
        : "Hay 3 usuarios activos y 1 inactivo. El conteo abarca todas las cuentas que tu acceso permite consultar.",
      evidenceIds: [evidenceId],
    },
    evidences: [
      {
        id: evidenceId,
        sourceId: "users.summary",
        sourceVersion: 1,
        observedAtUtc: date,
        revision: null,
        destination: "users",
        requiredPermissions: ["users.read"],
        isComplete: true,
        rows: [
          {
            id: null,
            values: [
              { label: en ? "Active" : "Activos", value: "3" },
              { label: en ? "Inactive" : "Inactivos", value: "1" },
            ],
          },
        ],
      },
    ],
    failure: null,
    usage: null,
    culture: language,
    timeZoneId: "America/Argentina/Buenos_Aires",
    submittedAtUtc: date,
    serverNowUtc: date,
    pollingAfterSeconds: 2,
  };
  if (turn.state !== "completed")
    turn = {
      ...turn,
      answer: null,
      evidences: [],
      failure:
        turn.state === "uncertain" || turn.state === "failed"
          ? {
              code: "Ai.Assistant.ProviderUnavailable",
              detail: en
                ? "The provider response could not be confirmed."
                : "No pudimos confirmar la respuesta del proveedor.",
              recovery:
                turn.state === "uncertain" ? "reviewUncertainty" : "newAttempt",
            }
          : null,
    };
  if (turn.contentAccess === "blocked")
    turn = { ...turn, question: null, answer: null, evidences: [] };
  // IA4 (2026-11-04): a dictated question without typed text, with what the server heard in it.
  if (scenario === "assistant-audio")
    turn = { ...turn, question: "", audio: { requestId: "0199a0c0-0000-7000-8000-000000000555",
      transcript: en ? "Tell me how many users are active and how many are not." : "Decime cuántos usuarios están activos y cuántos no." } };
  // Stage 2: a spreadsheet sent without text, shown in its message with its rows, and the question that comes back.
  if (scenario === "assistant-attachment")
    turn = { ...turn, question: "", evidences: [], attachment: { name: en ? "contractors.xlsx" : "contratistas.xlsx", kind: "xlsx", rows: 86, size: 24 * 1024 },
      answer: { kind: "clarification", evidenceIds: [], text: en
        ? "What do you want me to do with this spreadsheet? I can make a new catalog with it or import it into one that already exists."
        : "¿Qué querés que haga con esta planilla? Puedo armar un catálogo nuevo con ella o importarla en uno que ya existe." } };
  // TC4-A (2026-11-25): a source of several rows with the same data goes in a table inside its card, the number to the right.
  if (scenario === "assistant-answer-roles") {
    const role = (index: number, name: string, description: string, accounts: string) => ({ id: fixtureId(6, index), values: [
      { label: en ? "Role" : "Rol", value: name }, { label: en ? "Description" : "Descripción", value: description },
      { label: en ? "Assigned accounts" : "Cuentas asignadas", value: accounts }] });
    turn = { ...turn, question: en ? "What roles are there?" : "¿Qué roles hay?",
      answer: { kind: "answer", evidenceIds: [evidenceId], text: en ? "There are 3 roles: Administrator, Support and Operator."
        : "Hay 3 roles: Administrador, Soporte y Operador." },
      evidences: [{ ...turn.evidences[0], sourceId: "roles.list", destination: "roles", requiredPermissions: ["roles.read"], rows: [
        role(1, en ? "Administrator" : "Administrador", en ? "Manages the whole account" : "Administra la cuenta entera", "1"),
        role(2, en ? "Support" : "Soporte", en ? "Answers questions" : "Atiende consultas", "2"),
        role(3, en ? "Operator" : "Operador", en ? "Fills in the forms" : "Carga los formularios", en ? "1,250" : "1.250")] }] };
  }
  const conversation = (): AssistantConversation => ({
    conversationId: assistantFixtureConversationId,
    title: turn.contentAccess === "allowed" ? bootstrap.suggestions[0].question : en ? "Private conversation" : "Conversación privada",
    revision: turn.conversationRevision,
    contentAccess: turn.contentAccess,
    activeRequestId:
      turn.state === "running" || turn.state === "pending"
        ? turn.requestId
        : null,
    lastActivityAtUtc: date,
  });
  const summary = (): AssistantConversationSummary => {
    const { activeRequestId: _, ...value } = conversation();
    return value;
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  const pageOf = (items: unknown[]) => ({
    items,
    page: 1,
    pageSize: 20,
    totalCount: items.length,
    totalPages: items.length ? 1 : 0,
    hasPrevious: false,
    hasNext: false,
  });
  const receipts = new Map<string, AssistantSubmit>();
  const previousTurns =
    scenario === "assistant-scroll"
      ? Array.from({ length: 10 }, (_, index): AssistantTurn => ({
          ...turn,
          turnId: fixtureId(1, index),
          requestId: fixtureId(2, index),
          ordinal: index + 1,
          state: "completed",
          stage: "finished",
          question: `Earlier question ${index + 1}`,
          answer: {
            kind: "answer",
            text: `Earlier confirmed answer ${index + 1}. `.repeat(30),
            evidenceIds: [],
          },
          evidences: [],
        }))
      : [];
  if (previousTurns.length) turn = { ...turn, ordinal: 11 };
  // IA1-A (2026-11-04): a form proposal replaced by its adjustment, and a catalog proposal that already created its catalog.
  // Stage 2: `assistant-proposal-sheet` and `assistant-proposal-import`, the spreadsheet proposals; Stage 3,
  // `assistant-proposal-document`, the form proposed from a PDF.
  const scene = scenario === "assistant-proposal" ? proposalScene(turn, en)
    : scenario === "assistant-proposal-document" ? documentProposalScene(turn, en)
    : scenario.startsWith("assistant-proposal-") ? spreadsheetProposalScene(turn, en, scenario) : null;
  if (scene) { previousTurns.push(...scene.previous); turn = scene.current; }
  if (scenario === "assistant-scroll") {
    window.assistantHistoryTestState.completeTurn = () => {
      turn = {
        ...turn,
        state: "completed",
        stage: "finished",
        answer: {
          kind: "answer",
          text: "New confirmed result. ".repeat(80),
          evidenceIds: [],
        },
        evidences: [],
        turnRevision: 3,
      };
      const { emitVisualLiveNotice } = window as unknown as { emitVisualLiveNotice: (type: string, id: string) => void };
      emitVisualLiveNotice("ai.turn", turn.requestId);
    };
  }
  let quotaReached = scenario === "assistant-429";
  let removed = false;
  return async (request: Request): Promise<Response | undefined> => {
    const path = new URL(request.url).pathname;
    if (scene && path.startsWith("/api/forms/definitions/assistant-proposals/"))
      return json({ proposalId: path.split("/").at(-1), definitionId: null });
    if (scene && path.startsWith("/api/forms/catalogs/assistant-proposals/"))
      return json({ proposalId: path.split("/").at(-1), catalogId: scene.createdCatalogId });
    if (!path.startsWith("/api/ai/assistant")) return undefined;
    if (request.method === "GET") traffic.reads.push(request.url); else traffic.writes++;
    if (path.endsWith("/bootstrap"))
      return scenario === "assistant-load-error"
        ? json({ code: "Unexpected", traceId: "assistant-visual" }, 500)
        : json(bootstrap);
    // A photo or a PDF goes up by XMLHttpRequest (the scene answers it with a route); its reading stays running here.
    if (path.startsWith("/api/ai/assistant/documents/"))
      return json({ requestId: path.split("/").at(-1), state: "running", document: null, failure: null, pollingAfterSeconds: 2 });
    if (path.endsWith("/conversations") && scenario === "assistant-history") {
      const all = Array.from({ length: 24 }, (_, index) => ({ ...summary(), conversationId: index === 0 ? assistantFixtureConversationId : fixtureId(3, index),
        title: index === 0 ? bootstrap.suggestions[0].question : `${index + 1}. ${bootstrap.suggestions[index % 5].question}`,
        lastActivityAtUtc: index < 2 ? date : index < 4 ? "2026-10-03T12:00:00Z" : "2026-09-30T12:00:00Z",
      }));
      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? 1);
      const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
      return json({ items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: all.length, totalPages: Math.ceil(all.length / pageSize), hasPrevious: page > 1, hasNext: page * pageSize < all.length });
    }
    if (path.endsWith("/conversations"))
      return json(
        pageOf(
          removed || scenario === "assistant-empty" ? [] : [summary()],
        ),
      );
    if (path.endsWith("/turns") && request.method === "POST") {
      const body = (await request.json()) as AssistantSubmit;
      if (quotaReached) {
        quotaReached = false;
        return json(
          {
            code: "Ai.Assistant.QuotaExceeded",
            detail: en
              ? "Wait before continuing."
              : "Esperá antes de continuar.",
            retryAfter: 42,
          },
          429,
        );
      }
      receipts.set(body.requestId, body);
      turn = {
        ...turn,
        requestId: body.requestId,
        question: body.question,
        conversationRevision: turn.conversationRevision + 1,
        ordinal: turn.ordinal + 1,
      };
      if (scenario === "assistant-acceptance")
        throw new TypeError("Simulated lost acceptance");
      return json(acceptedOf(turn), 202);
    }
    if (path.endsWith("/cancel")) {
      turn = {
        ...turn,
        state: "canceled",
        stage: "finished",
        cancelRequestedAtUtc: turn.cancelRequestedAtUtc ?? date,
        answer: null,
        evidences: [],
        failure: {
          code: "Ai.Assistant.Canceled",
          detail: en ? "Cancellation confirmed." : "Cancelación confirmada.",
          recovery: "newAttempt",
        },
        turnRevision: turn.turnRevision + 1,
      };
      return json(turn);
    }
    if (request.method === "DELETE") {
      removed = true;
      return new Response(null, { status: 204 });
    }
    if (path.includes("/conversations/") && path.endsWith("/turns"))
      return json(
        pageOf(
          turn.contentAccess === "allowed" ? [...previousTurns, turn] : [],
        ),
      );
    if (path.includes("/conversations/"))
      return removed ? json({}, 404) : json(conversation());
    if (path.includes("/turns/")) {
      if (
        scenario === "assistant-acceptance" &&
        !receipts.has(path.split("/").at(-1)!)
      )
        return json({}, 404);
      return json(turn);
    }
    throw new Error(
      `Missing assistant visual fixture for ${request.method} ${path}`,
    );
  };
}
// IA1-A (2026-11-04): the first form proposal, a catalog proposal that already created its catalog and the adjustment that
// replaces the first one, with its new question.
function proposalScene(base: AssistantTurn, en: boolean) {
  const ids = (index: number) => `0199a0c0-0000-7000-8004-${String(index).padStart(12, "0")}`;
  const culture = en ? "en" : "es";
  const plate = { label: en ? "License plate" : "Patente", type: "shortText", required: true, options: [], catalog: null };
  const field = { label: en ? "Customer" : "Cliente", type: "catalog", required: true, options: [], catalog: { id: ids(90), name: en ? "Customers" : "Clientes" } };
  const carrier = { label: en ? "Carrier company" : "Empresa de transporte", type: "shortText", required: false, options: [], catalog: null };
  const tare = { label: en ? "Tare" : "Tara", type: "number", required: true, options: [], catalog: null };
  const net = { label: en ? "Net kilos" : "Kilos netos", type: "number", required: true, options: [], catalog: null };
  const form = (id: number, questions: readonly unknown[]) => ({ id: ids(id), capability: "forms.authoring.propose-form", version: 1,
    content: { culture, name: en ? "Truck load control" : "Control de carga de camiones", prefix: "CCC", submitLabel: en ? "Submit" : "Enviar", questions } });
  const turnOf = (ordinal: number, question: string, text: string, proposal: AssistantTurn["proposal"]): AssistantTurn => ({
    ...base, turnId: ids(ordinal), requestId: ids(10 + ordinal), ordinal, state: "completed", stage: "finished", question,
    answer: { kind: "proposal", text, evidenceIds: [] }, evidences: [], proposal });
  return {
    createdCatalogId: ids(99),
    previous: [
      turnOf(1, en ? "Make me a form to control truck loads." : "Armame un formulario para controlar la carga de camiones.",
        en ? "I used the Customers catalog, which already exists; the carrier company stays as text. If you want, I can also make a catalog of carriers."
          : "Usé el catálogo Clientes, que ya existe; la empresa de transporte quedó como texto. Si querés, armo también un catálogo de transportistas.",
        form(21, [plate, field, carrier, tare])),
      turnOf(2, en ? "Yes, make the catalog of carriers." : "Sí, armá el catálogo de transportistas.",
        en ? "This is the catalog of carriers: the code is the tax ID and each option, the company name."
          : "Este es el catálogo de transportistas: el código es el CUIT y cada opción, la razón social.",
        { id: ids(22), capability: "forms.authoring.propose-catalog", version: 1, content: { culture, name: en ? "Carriers" : "Transportistas",
          description: en ? "Companies that bring the load" : "Empresas que traen la carga", valueType: "text", code: en ? "Tax ID" : "CUIT",
          option: en ? "Company name" : "Razón social", fields: [{ name: en ? "Phone" : "Teléfono", type: "text" }] } }),
    ],
    current: turnOf(3, en ? "Remove the tare and add the net kilos." : "Sacá la tara y agregá los kilos netos.",
      en ? "I removed the tare and added the net kilos, required." : "Saqué la tara y agregué los kilos netos, obligatorios.",
      form(23, [plate, field, carrier, net])),
  };
}
