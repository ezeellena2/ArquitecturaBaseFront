import type { Chat, ChatMessage, Thread } from "@/features/whatsapp/api/chat";
import type { ChatLoadDetail } from "@/features/whatsapp/api/loads";

// CC8-A (AB-338) in the operator's chat, with the shapes of the backend: Ana loads «Reporte de incidencia» while the assistant attends
// her; Juan's load is paused because a person took the chat, with his tap on «Confirmar» only marked; Marta's was saved and waits for
// approval. No client nor activity: the form is any configurable one.
const guid = (n: number) => "01990000-0000-7000-8000-" + String(n).padStart(12, "0");
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
const at = (time: string) => `2026-12-13T${time}Z`;

export function createChatLoadVisualFixtures(language: "es" | "en") {
  const text = (spanish: string, english: string) => language === "es" ? spanish : english;
  const form = text("Reporte de incidencia", "Incident report");
  const message = (id: number, occurredAtUtc: string, overrides: Partial<ChatMessage>): ChatMessage => ({ audio: null, quickReplies: null, assistant: null,
    origin: "Conversation", id: guid(id), direction: "Inbound", kind: "Text", body: null, occurredAtUtc, inboundSequence: id, operatorUserId: null, status: null,
    errorCode: null, purpose: "Business", ...overrides });
  const chat = (id: string, name: string, userId: number, mode: Chat["mode"]): Chat => ({ id, profileName: name, phoneNumber: "+54 9 341 555-123" + userId, mode, modeRevision: 2,
    lastInboundAtUtc: at("18:06:00"), lastInboundSequence: 3, unreadCount: 0, preview: text("Confirmar", "Confirm"),
    linkedAccount: { userId: guid(900 + userId), displayName: name, email: "persona@example.com", isActive: true },
    formEligibility: { status: "NoEligibleForms", recipientCulture: language, recipientContextRevision: "context-" + userId } });
  const ana = chat("chat-ana", "Ana Martínez", 1, "Assistant");
  const juan = chat("chat-juan", "Juan Gómez", 2, "Manual");
  const marta = chat("chat-marta", "Marta Ruiz", 3, "Assistant");
  const chats = [ana, juan, marta];
  const said = message(1, at("17:52:00"), { body: text("Se rompió la persiana del depósito y no cierra, prioridad alta, pasó ayer", "The warehouse shutter broke and won't close, high priority, it happened yesterday") });
  const summary = message(2, at("17:52:20"), { direction: "Outbound", kind: "Interactive", inboundSequence: 0, origin: "Assistant", status: "Read",
    body: text(`${form} · revisá antes de confirmar`, `${form} · check before confirming`),
    quickReplies: language === "es" ? ["Confirmar", "Cambiar algo", "Cancelar"] : ["Confirm", "Change something", "Cancel"] });
  const load = (state: "InProgress" | "Paused") => ({ loadId: guid(100), revision: 1, state, form, requiredFilled: 4, requiredTotal: 4, expiresAtUtc: "2026-12-14T17:52:00Z", uncertain: false });
  const what = text("Se rompió la persiana del depósito y no cierra", "The warehouse shutter broke and won't close");
  const detail = (state: "InProgress" | "Paused"): ChatLoadDetail => ({ loadId: guid(100), revision: 1, state, form, startedAtUtc: at("17:52:00"),
    expiresAtUtc: "2026-12-14T17:52:00Z", uncertain: false, canReadFormRecords: true, questions: [
      { fieldId: guid(200), key: "que", type: "longText", label: text("Qué pasó", "What happened"), value: what },
      { fieldId: guid(201), key: "lugar", type: "shortText", label: text("Lugar", "Place"), value: text("Depósito", "Warehouse") },
      { fieldId: guid(202), key: "prioridad", type: "choice", label: text("Prioridad", "Priority"), value: { choiceId: guid(210), label: text("Alta", "High") }, section: text("Detalle", "Details"), review: true },
      { fieldId: guid(203), key: "cuando", type: "date", label: text("Cuándo pasó", "When it happened"), value: "2026-12-12", section: text("Detalle", "Details"), isDefault: true },
      { fieldId: guid(204), key: "costo", type: "decimal", label: text("Costo estimado", "Estimated cost"), value: null, section: text("Detalle", "Details") },
      { fieldId: guid(205), key: "fotos", type: "photo", label: text("Fotos", "Photos"), value: null, files: [{ receivedAtUtc: at("17:53:00") }] },
      { fieldId: guid(206), key: "comprobante", type: "document", label: text("Comprobante", "Receipt"), value: null, files: [] },
    ] });
  const thread = (contact: Chat, messages: ChatMessage[], extra: Partial<Thread>): Thread => ({ assistantSuggestion: null, assistantAvailability: { state: contact.mode === "Assistant" ? "available" : "notInstalled" }, contact,
    messages, outgoing: [], beforeAtUtc: null, beforeId: null, canReadFormRecords: true, ...extra });
  const threads: Record<string, () => Thread> = {
    "chat-ana": () => thread(ana, [said, summary], { load: load("InProgress") }),
    "chat-juan": () => thread(juan, [said, summary,
      message(3, at("18:04:00"), { direction: "Outbound", inboundSequence: 0, operatorUserId: "visual-test", status: "Read",
        body: text("Hola, soy Laura, de administración. ¿La persiana quedó abierta o cerrada?", "Hi, this is Laura from the office. Was the shutter left open or closed?") }),
      message(4, at("18:05:00"), { body: text("Cerrada, pero no traba", "Closed, but it doesn't lock") }),
      message(5, at("18:06:00"), { kind: "ButtonReply", body: text("Confirmar", "Confirm"), loadTap: { action: "confirm", summaryAtUtc: at("17:52:00") } }),
    ], { load: load("Paused") }),
    "chat-marta": () => thread(marta, [said, summary,
      message(6, at("17:53:00"), { kind: "ButtonReply", body: text("Confirmar", "Confirm"), formReply: { state: "Completed", definitionId: guid(500), versionId: guid(501), versionNumber: 2,
        name: form, recordId: guid(510), number: "INC-000042", conversational: true, approval: "PendingApproval",
        values: [{ fieldId: guid(200), key: "que", label: text("Qué pasó", "What happened"), type: "longText", value: what },
          { fieldId: guid(201), key: "lugar", label: text("Lugar", "Place"), type: "shortText", value: text("Depósito", "Warehouse") }] } }),
      message(7, at("17:53:10"), { direction: "Outbound", inboundSequence: 0, origin: "Assistant", status: "Delivered",
        body: text("Listo: guardé tu respuesta con el número 42.", "Done: I saved your response with number 42.") }),
    ], {}),
  };

  async function handle(request: Request): Promise<Response | undefined> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (!path.startsWith("/api/whatsapp/chats")) return undefined;
    if (path === "/api/whatsapp/chats") return json({ items: chats, page: 1, pageSize: 20, hasNext: false });
    const contactId = path.split("/")[4];
    if (path.endsWith("/read")) return new Response(null, { status: 204 });
    if (request.method === "GET" && path.endsWith("/messages") && threads[contactId]) return json(threads[contactId]());
    if (request.method === "GET" && path.endsWith("/load")) return json(detail(contactId === "chat-ana" ? "InProgress" : "Paused"));
    return json({ code: "General.NotFound" }, 404);
  }
  return { handle, permissions: ["whatsapp.read", "whatsapp.send", "formrecords.read"] };
}
