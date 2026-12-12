import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import type { ChatMessage, Outgoing } from "../api/chat";
import { buildTimeline } from "../lib/timeline";
import { ChatTimeline } from "./ChatTimeline";

const operation = (state: Outgoing["state"], operatorUserId = "me"): Outgoing => ({ quickReplies: null, assistant: null, origin: "Conversation" as const,
  id: "operation", requestId: "request", state, operatorUserId, body: "Texto para recuperar",
  requestedAtUtc: "2026-10-02T12:00:00Z", waMessageId: null,
});
const message = (status: string | null): ChatMessage => ({ audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const,
  id: "message", status, body: "Mensaje del historial", direction: "Outbound", kind: "Text",
  occurredAtUtc: "2026-10-02T02:00:00Z", inboundSequence: 0, operatorUserId: null, errorCode: null,
});
async function setup(messages: ChatMessage[], outgoing: Outgoing[], canSend = true, canReuse = true, { reviewing, hasOlder = false, loadingOlder = false }: { reviewing?: string; hasOlder?: boolean; loadingOlder?: boolean } = {}) {
  const onReview = vi.fn();
  const onReuse = vi.fn();
  await act(async () => { renderWithProviders(<ChatTimeline contactId="chat-1" readOwner="test" onAudioForbidden={vi.fn()} items={buildTimeline(messages, outgoing)} actor="me" timeZone="America/Argentina/Buenos_Aires"
    canSend={canSend} canReuse={canReuse} reviewing={reviewing} onReview={onReview} onReuse={onReuse}
    atBottom onAtBottomChange={vi.fn()} hasOlder={hasOlder} loadingOlder={loadingOlder} historyError={false} loadOlder={vi.fn()} />); });
  return { onReview, onReuse };
}

describe("ChatTimeline", () => {
  // Stage 2 of the assistant authoring: a received spreadsheet with its name and the file icon, and its caption below it.
  it("shows a received spreadsheet with its name and its caption below, not as a message of another kind", async () => {
    const spreadsheet = { ...message(null), direction: "Inbound" as const, kind: "Spreadsheet", body: "Armame un catálogo con esta planilla",
      spreadsheetName: "clientes.xlsx" };
    await setup([spreadsheet], []);
    const card = screen.getByRole("region", { name: "planilla" });
    expect(within(card).getByText("clientes.xlsx")).toBeInTheDocument();
    expect(within(card).getByText("Planilla")).toBeInTheDocument();
    expect(within(card).getByText("clientes.xlsx").compareDocumentPosition(within(card).getByText("Armame un catálogo con esta planilla")))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.queryByText(/de otro tipo/)).not.toBeInTheDocument();
  });
  it("keeps a spreadsheet without caption, and one whose content expired, as a spreadsheet", async () => {
    await setup([{ ...message(null), id: "with-name", direction: "Inbound" as const, kind: "Spreadsheet", body: null, spreadsheetName: "clientes.csv" },
      { ...message(null), id: "expired", direction: "Inbound" as const, kind: "Spreadsheet", body: null }], []);
    const regions = screen.getAllByRole("region", { name: "planilla" });
    expect(regions).toHaveLength(2);
    expect(regions.find(region => within(region).queryByText("clientes.csv"))).toBeDefined();
    expect(within(regions.find(region => !within(region).queryByText("clientes.csv"))!).getByText("Ya no está disponible.")).toBeInTheDocument();
    expect(screen.queryByText(/no disponible|de otro tipo/)).not.toBeInTheDocument();
  });
  it("uses access metadata without showing or recovering the retained secret", async () => {
    const access = Object.assign(message("Failed"), { purpose: "Access", accessEventKind: "SignInCode", body: "123456 https://example.test/#t=secret" });
    await setup([access], []);
    expect(screen.getByText("Código de ingreso enviado")).toBeInTheDocument();
    expect(screen.getByText("Acceso al sistema ·")).toBeInTheDocument();
    expect(screen.queryByText(/123456|#t=secret/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar este texto en el borrador" })).not.toBeInTheDocument();
    expect(screen.getByText("No se pudo enviar")).toBeInTheDocument();
  });
  it("keeps ordinary words in the business history without inferring access", async () => {
    await setup([Object.assign(message(null), { purpose: "Business", body: "Quiero entrar, mi código es un producto" })], []);
    expect(screen.getByText("Quiero entrar, mi código es un producto")).toBeInTheDocument();
  });
  it("shows localized dates and times with honest delivery and automatic authorship", async () => {
    await setup([message(null)], [operation("Reviewed")]);
    const items = screen.getAllByRole("article", { name: "Mensaje saliente" });
    expect(within(items[0]).getByText("Estado no informado")).toBeInTheDocument();
    expect(within(items[0]).getByText("Automático ·")).toBeInTheDocument();
    expect(within(items[0]).getByLabelText("01/10/2026, 23:00")).toHaveTextContent("23:00");
    expect(screen.getByText("01/10/2026")).toBeInTheDocument();
    expect(screen.getByText("02/10/2026")).toBeInTheDocument();
    expect(within(items[1]).getByText("Revisado por el operador")).toBeInTheDocument();
    expect(screen.queryByText("Entregado")).not.toBeInTheDocument();
    expect(screen.queryByText("Leído")).not.toBeInTheDocument();
  });
  it("recovers a confirmed delivery failure into the draft without sending it", async () => {
    const { onReuse, onReview } = await setup([message("Failed")], []);
    await userEvent.click(screen.getByRole("button", { name: "Usar este texto en el borrador" }));
    expect(onReuse).toHaveBeenCalledExactlyOnceWith("Mensaje del historial");
    expect(onReview).not.toHaveBeenCalled();
  });
  // H9: a send that failed says why, by its stable code, so the operator knows which to repeat; another code keeps only the status.
  it("says why a failed send did not go out, and only for a code it knows", async () => {
    await setup([], [{ ...operation("Failed"), failureCode: "WhatsApp.Send.Undeliverable" }, { ...operation("Failed"), id: "other", failureCode: "WhatsApp.Flow.AccountUnavailable" }]);
    expect(screen.getByText("Meta no pudo entregarlo: puede que el número no tenga WhatsApp.")).toBeInTheDocument();
    expect(screen.getAllByText("No se pudo enviar")).toHaveLength(2);
  });
  it("explains a template refused before dispatch without offering the approved body as free text", async () => {
    const failures = [
      ["WhatsApp.Template.Changed", "Cambió la plantilla. Revisá el mensaje y confirmá de nuevo antes de enviar."],
      ["WhatsApp.Template.Unavailable", "Hace falta una plantilla aprobada."],
      ["WhatsApp.Template.LookupUnavailable", "No pudimos consultar la plantilla."],
      ["WhatsApp.Chat.WindowOpen", "La persona respondió. Ya podés escribirle desde el chat."],
    ] as const;
    await setup([], failures.map(([failureCode]) => ({ ...operation("Failed"), id: failureCode, requestId: failureCode, kind: "QuickReplies", quickReplies: ["Continuar"], failureCode })));
    for (const [, reason] of failures) expect(screen.getByText(reason)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar este texto en el borrador" })).not.toBeInTheDocument();
  });
  // H9: a message Meta accepted and later reported as failed in its status says why too.
  it("says why a message failed in its status after Meta accepted it", async () => {
    await setup([{ ...message("Failed"), errorCode: 131026, failureCode: "WhatsApp.Send.Undeliverable" }], []);
    expect(screen.getByText("Meta no pudo entregarlo: puede que el número no tenga WhatsApp.")).toBeInTheDocument();
  });
  it("preserves an existing draft by disabling recovery", async () => {
    const { onReuse } = await setup([], [operation("Failed")], true, false);
    expect(screen.getByRole("button", { name: "Usar este texto en el borrador" })).toBeDisabled();
    expect(onReuse).not.toHaveBeenCalled();
  });
  it("lets only the sender prepare an uncertain outcome for confirmation", async () => {
    const pending = operation("Uncertain");
    const { onReview } = await setup([], [pending]);
    await userEvent.click(screen.getByRole("button", { name: "Ya revisé el WhatsApp" }));
    expect(onReview).toHaveBeenCalledExactlyOnceWith(pending);
  });
  // H2: any operator who can send reviews another operator's uncertain send, so the chat is not stuck when that operator is away.
  it("offers the review of another operator's uncertain send and says who reviewed one", async () => {
    const pending = operation("Uncertain", "other");
    const { onReview } = await setup([], [pending, { ...operation("Reviewed", "other"), id: "reviewed", requestId: "request-r", reviewedByUserId: "me", reviewedAtUtc: "2026-10-02T12:05:00Z" },
      { ...operation("Reviewed"), id: "theirs", requestId: "request-t", requestedAtUtc: "2026-10-02T12:02:00Z", reviewedByUserId: "other", reviewedAtUtc: "2026-10-02T12:06:00Z" },
      { ...operation("Reviewed", "other"), id: "older", requestId: "request-o", requestedAtUtc: "2026-10-02T12:03:00Z" }]);
    expect(screen.getByText("Envío sin confirmar")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ya revisé el WhatsApp" }));
    expect(onReview).toHaveBeenCalledExactlyOnceWith(pending);
    expect(screen.getByText("Lo revisaste vos")).toBeInTheDocument();
    expect(screen.getByText("Lo revisó otro operador")).toBeInTheDocument();
    // One reviewed before anyone kept who did it says what it said.
    expect(screen.getByText("Revisado por el operador")).toBeInTheDocument();
  });
  it("keeps recovery and review unavailable in read-only mode", async () => {
    await setup([message("Failed")], [operation("Uncertain")], false);
    expect(screen.queryByRole("button", { name: "Ya revisé el WhatsApp" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar este texto en el borrador" })).not.toBeInTheDocument();
  });
  it("does not offer unavailable retained content as a draft", async () => {
    await setup([{ ...message("Failed"), body: null }], []);
    expect(screen.getByText("Texto no disponible")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar este texto en el borrador" })).not.toBeInTheDocument();
  });
  it("names an unsupported message by its type without a product note", async () => {
    await setup([{ ...message(null), direction: "Inbound", kind: "Media", body: null }], []);
    expect(screen.getByText("Mensaje archivo")).toBeInTheDocument();
    expect(screen.queryByText(/vista de archivos pendiente/)).not.toBeInTheDocument();
  });
  it("shows that earlier messages are loading in their button", async () => {
    await setup([message(null)], [], true, true, { hasOlder: true, loadingOlder: true });
    const loading = screen.getByRole("button", { name: "Cargando mensajes…" });
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Cargar mensajes anteriores" })).not.toBeInTheDocument();
  });
  it("shows the review in progress only on the bubble being reviewed", async () => {
    await setup([], [{ ...operation("Uncertain"), id: "first", requestId: "request-a" }, { ...operation("Uncertain"), id: "second", requestId: "request-b", requestedAtUtc: "2026-10-02T12:01:00Z" }], true, true, { reviewing: "first" });
    const working = screen.getByRole("button", { name: "Confirmando…" });
    expect(working).toHaveAttribute("aria-busy", "true");
    const other = screen.getByRole("button", { name: "Ya revisé el WhatsApp" });
    expect(other).toBeDisabled();
    expect(other).not.toHaveAttribute("aria-busy");
  });
});

const receivedReply: NonNullable<ChatMessage['formReply']> = { state: 'Completed', definitionId: 'definition-old', versionId: 'version-old', versionNumber: 1,
  name: 'Historical English form', recordId: 'record-a', number: 'VIS-000001', values: [
    { fieldId: 'bool', key: 'confirmed', type: 'boolean', label: 'Historical question', value: false },
    { fieldId: 'zero', key: 'returned', type: 'decimal', label: 'Historical quantity', value: '0' },
  ] };
it('presents an authorized received form inside the common bubble without exposing or reusing its raw body', async () => {
  await setup([{ ...message(null), direction: 'Inbound', kind: 'FlowReply', body: 'private raw reply', formReply: receivedReply }], []);
  expect(screen.getByText('VIS-000001').parentElement).toHaveTextContent('Guardada como VIS-000001');
  expect(screen.getByText('Historical English form')).toBeInTheDocument();
  expect(screen.getByText('No')).toBeInTheDocument();
  expect(screen.getByText('0')).toBeInTheDocument();
  expect(screen.queryByText('private raw reply')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Usar este texto en el borrador' })).not.toBeInTheDocument();
});
it('keeps the received receipt readable without answer permission', async () => {
  await setup([{ ...message(null), direction: 'Inbound', kind: 'FlowReply', formReply: { ...receivedReply, values: null } }], [], false);
  expect(screen.getByText('VIS-000001').parentElement).toHaveTextContent('Guardada como VIS-000001');
  expect(screen.getByText('No tenés permiso para ver las respuestas de este formulario.')).toBeInTheDocument();
  expect(screen.queryByText('Historical question')).not.toBeInTheDocument();
});
it('uses a quiet metadata-free fallback for a received invalid projection without claiming saved or rejected', async () => {
  await setup([{ ...message(null), direction: 'Inbound', kind: 'FlowReply', body: 'private raw reply', formReply: null }], []);
  expect(screen.getByText('No se pudieron mostrar las respuestas.')).toBeInTheDocument();
  expect(screen.queryByText('private raw reply')).not.toBeInTheDocument();
  expect(screen.queryByText(/Guardada como|No se guardó/)).not.toBeInTheDocument();
});

it("labels automatic form actions and never reuses or manually reviews them in chat",async ()=>{await setup([{...message("Failed"),origin:"FormAction",kind:"Document",body:"PDF sent after approval"}],[{...operation("Uncertain"),origin:"FormAction",operatorUserId:null}]);expect(screen.getAllByText("Acción del formulario")).toHaveLength(2);expect(screen.getAllByText("Automático ·")).toHaveLength(2);expect(screen.getByText("PDF sent after approval")).toBeInTheDocument();expect(screen.queryByRole("button",{name:"Usar este texto en el borrador"})).not.toBeInTheDocument();expect(screen.queryByRole("button",{name:"Ya revisé el WhatsApp"})).not.toBeInTheDocument();});
it("withdraws automatic captions immediately when form values are revoked",async()=>{await act(async()=>{renderWithProviders(<ChatTimeline contactId="chat-1" readOwner="test" onAudioForbidden={vi.fn()} items={buildTimeline([{...message("Delivered"),origin:"FormAction",kind:"Document",body:"private receipt caption"}],[])} actor="me" canSend={false} canReuse={false} onReview={vi.fn()} onReuse={vi.fn()} atBottom onAtBottomChange={vi.fn()} hasOlder={false} loadingOlder={false} historyError={false} loadOlder={vi.fn()} formValuesRevoked/>);});expect(screen.getByText("Acción del formulario")).toBeInTheDocument();expect(screen.queryByText("private receipt caption")).not.toBeInTheDocument();});

it("shows Assistant author and keeps its automatic uncertainty and failure out of manual controls", async () => {
  const failed = { ...message("Failed"), origin: "Assistant" as const, body: "Pregunta del asistente" };
  const uncertain = { ...operation("Uncertain"), origin: "Assistant" as const, operatorUserId: null };
  const { onReview, onReuse } = await setup([failed], [uncertain]);
  expect(screen.getAllByText("Asistente ·")).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Usar este texto en el borrador" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Ya revisé el WhatsApp" })).not.toBeInTheDocument();
  expect(onReview).not.toHaveBeenCalled(); expect(onReuse).not.toHaveBeenCalled();
});

it("shows captured reasons and proposed display values without querying current assistant configuration", async () => {
  const captured = Object.assign(message("Sent"), { origin: "Assistant" as const, kind: "Flow", assistant: { reason: "Informó una visita terminada", proposedFields: [{ fieldId: "field", label: "Cliente", displayValue: "Pérez Hnos." }] } });
  await setup([captured], []);
  expect(screen.getByText("Por qué lo mandó")).toBeInTheDocument();
  expect(screen.getByText("Informó una visita terminada")).toBeInTheDocument();
  expect(screen.getByText("Pérez Hnos.")).toBeInTheDocument();
  // Board LR1: the proposed data read in two columns, without «Cliente:» glued to its value.
  expect(screen.getByText("Pérez Hnos.").closest("dd")?.previousElementSibling).toHaveTextContent(/^Cliente$/);
  expect(screen.getByText("Pérez Hnos.").closest("dl")).toHaveAttribute("data-slot", "data-list");
  expect(screen.getByText("Asistente ·")).toBeInTheDocument();
});

it("shows captured quick-reply choices as read-only history rather than operator send controls", async () => {
 const clarification = Object.assign(message("Sent"), { kind: "Interactive", body: "¿Visita o entrega?", origin: "Assistant" as const, quickReplies: ["Visita", "Entrega"] });
 await setup([clarification], []);
 const choices = screen.getByRole("list", { name: "Opciones de respuesta" });
 expect(within(choices).getAllByRole("listitem").map(item => item.textContent)).toEqual(["Visita", "Entrega"]);
 expect(within(choices).queryByRole("button")).not.toBeInTheDocument();
});

for (const original of ["es", "en"] as const) for (const secondaryText of [undefined, ""]) {
  it("keeps original " + original + " form cards in pending and confirmed history with " + (secondaryText === undefined ? "absent" : "empty") + " secondary", async () => {
    const secondary = original === "es" ? "en" : "es";
    const name = { [original]: original === "es" ? "Visita histórica" : "Historical visit", ...(secondaryText === undefined ? {} : { [secondary]: secondaryText }) };
    const form = { definitionId: "019abcde-1000-7000-8000-000000000001", versionId: "019abcde-1000-7000-8000-000000000002", versionNumber: 1, name, culture: original };
    await setup([{ ...message("Sent"), kind: "Flow", form }], [{ ...operation("Pending"), kind: "Flow", form }]);
    expect(screen.getAllByText(name[original])).toHaveLength(2);
    expect(screen.getAllByText(original === "es" ? /Abrir formulario/ : /Open form/)).toHaveLength(2);
  });
}
