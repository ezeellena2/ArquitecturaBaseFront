import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { currentUserQueryKey } from "@/auth/useCurrentUser";
import { emitLiveNoticeForTest, resetLiveNoticesForTest } from "@/shared/api/liveNotices";
import { queryClient } from "@/shared/api/queryClient";
import * as chatApi from "../api/chat";
import type { Chat, Outgoing, Thread } from "../api/chat";

vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));
let contact: Chat;
let thread: Thread;
let requests: { requestId: string; body: string }[];
const pending = (requestId: string, body: string): Outgoing => ({ quickReplies: null, assistant: null, origin: "Conversation" as const, id: "pending-1", requestId, body, state: "Pending", operatorUserId: currentUser.id, requestedAtUtc: "2026-10-02T12:00:00Z", waMessageId: null });
const inbox = (items = [contact, { ...contact, id: "chat-2", profileName: "Luis" }]) => ({ page: { items, totalCount: items.length, page: 1, pageSize: 20, totalPages: 1 }, allCount: 2, unreadCount: 1 });
// A response held until the test releases it, to see what the screen shows while it waits.
function held() {
  let release!: () => void;
  const answer = new Promise<void>(resolve => { release = resolve; });
  return { answer, release: () => act(async () => release()) };
}
beforeEach(() => {
  queryClient.clear(); requests = [];
  contact = { id: "chat-1", profileName: "Ana", phoneNumber: "+54 9 351 555-1234", mode: "Manual", modeRevision: 2, lastInboundAtUtc: new Date().toISOString(), lastInboundSequence: 1, unreadCount: 1, preview: "Hola" };
  thread = { assistantSuggestion: null, assistantAvailability: { state: "notInstalled" }, contact, messages: [{ audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const, id: "message-1", direction: "Inbound", body: "Hola", kind: "Text", occurredAtUtc: contact.lastInboundAtUtc, inboundSequence: 1, operatorUserId: null, status: null, errorCode: null }], outgoing: [], beforeAtUtc: null, beforeId: null };
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "whatsapp.send", "whatsapp.configureassistant"] })),
    http.get("/api/whatsapp/chats", () => HttpResponse.json(inbox())),
    http.get("/api/whatsapp/chats/:id/messages", () => HttpResponse.json(thread)),
    http.put("/api/whatsapp/chats/:id/read", () => new HttpResponse(null, { status: 204 })),
    http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => { const body = await request.json() as typeof requests[number]; requests.push(body); thread.outgoing = [pending(body.requestId, body.body)]; return HttpResponse.json(thread.outgoing[0], { status: 202 }); }));
});
afterEach(() => { resetLiveNoticesForTest(); queryClient.clear(); toast.dismiss(); vi.restoreAllMocks(); });
const open = async () => { renderRouteWithProviders("/whatsapp/chat"); await userEvent.click(await screen.findByRole("button", { name: "Ana" })); return contact.mode === "Assistant" ? screen.findByRole("region", { name: "Asistente" }) : screen.findByLabelText("Respuesta al cliente"); };

function expectPrivateSendOutsideMutationCache(request: typeof requests[number]) {
  const states = JSON.stringify(queryClient.getMutationCache().getAll().map(mutation => mutation.state));
  expect(states).not.toContain(request.body);
  expect(states).not.toContain(request.requestId);
}

it("keeps the frozen text and identity outside MutationCache while sending and guards a second submit", async () => {
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
    const body = await request.json() as typeof requests[number]; requests.push(body);
    await response;
    thread.outgoing = [pending(body.requestId, body.body)];
    return HttpResponse.json(thread.outgoing[0], { status: 202 });
  }));
  const input = await open(); fireEvent.change(input, { target: { value: "Texto privado durante el envío" } });
  const send = screen.getByRole("button", { name: "Enviar" });
  try {
    act(() => { fireEvent.click(send); fireEvent.click(send); fireEvent.keyDown(input, { key: "Enter", ctrlKey: true }); });
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(input).toBeDisabled();
    // While it saves, the button shows that it works (board LC1-A), and a second click does nothing.
    expect(screen.getByRole("button", { name: "Guardando…" })).toHaveAttribute("aria-busy", "true");
    expectPrivateSendOutsideMutationCache(requests[0]);
  } finally { await act(async () => release()); }
  await waitFor(() => expect(input).toHaveValue(""));
  expect(requests).toHaveLength(1);
});

it("keeps confirmed text and identity outside MutationCache after accepting the send", async () => {
  const input = await open(); fireEvent.change(input, { target: { value: "Texto privado del recibo confirmado" } });
  await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
  await waitFor(() => expect(input).toHaveValue(""));
  expectPrivateSendOutsideMutationCache(requests[0]);
});

for (const failure of ["network", "500", "400"] as const) it("keeps the draft outside MutationCache after a " + failure + " send result", async () => {
  server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
    const body = await request.json() as typeof requests[number]; requests.push(body);
    return failure === "network" ? HttpResponse.error() : HttpResponse.json({ code: "Test.SendFailed", detail: "No se pudo enviar." }, { status: Number(failure) });
  }));
  const input = await open(); fireEvent.change(input, { target: { value: "Texto privado conservado ante el fallo" } });
  await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
  if (failure === "400") await waitFor(() => expect(screen.getByRole("button", { name: "Enviar" })).toBeEnabled());
  else await screen.findAllByRole("button", { name: "Consultar envío" });
  expect(input).toHaveValue("Texto privado conservado ante el fallo");
  expect(input).toHaveProperty("disabled", failure !== "400");
  expectPrivateSendOutsideMutationCache(requests[0]);
  expect(requests).toHaveLength(1);
});

it("replaces the visible composer with the primary manual attention control in Assistant mode", async () => {
  contact.mode = "Assistant";
  renderRouteWithProviders("/whatsapp/chat");
  await userEvent.click(await screen.findByRole("button", { name: "Ana" }));
  const controls = await screen.findByRole("region", { name: "Asistente" });
  expect(within(controls).getByText("El asistente atiende esta conversación. Para escribirle vos, tomá la atención manual.")).toBeVisible();
  expect(within(controls).getByRole("button", { name: "Tomar atención manual" })).toHaveAttribute("data-variant", "default");
  expect(screen.queryByRole("textbox", { name: "Respuesta al cliente" })).not.toBeInTheDocument();
  expect(within(screen.getByRole("heading", { name: "Ana" }).closest("header")!).getByText("Asistente", { selector: '[data-slot="badge"]' })).toBeInTheDocument();
});

// In Manual, why Assistant cannot be enabled is the reason of its disabled button, not a fixed notice (2026-11-01).
it("gives assistant unavailability as the reason of the disabled Assistant switch across refresh and reopening without notifications", async () => {
  const warnings = vi.spyOn(toast, "warning");
  thread.assistantAvailability = { state: "paused" };
  await open();
  const enable = screen.getByRole("button", { name: "Pasar a modo Asistente" });
  expect(enable).toHaveAttribute("aria-disabled", "true");
  expect(enable).toHaveAccessibleDescription("El asistente está pausado.");
  for (const text of screen.getAllByText("El asistente está pausado.")) expect(text).not.toBeVisible();
  expect(screen.queryByText("La conversación sigue en atención manual.")).not.toBeInTheDocument();
  await act(async () => { await queryClient.invalidateQueries({ queryKey: chatApi.chatKey }); });
  await userEvent.click(screen.getByRole("button", { name: "Luis" }));
  await userEvent.click(screen.getByRole("button", { name: "Ana" }));
  await screen.findByRole("textbox", { name: "Respuesta al cliente" });
  expect(screen.getByRole("button", { name: "Pasar a modo Asistente" })).toHaveAccessibleDescription("El asistente está pausado.");
  expect(warnings).not.toHaveBeenCalled();
});

// In Assistant nobody answers while it is unavailable: the reason goes in the notice of the composer, next to taking manual attention.
it("tells an unavailable Assistant in the notice of the composer, next to taking manual attention", async () => {
  contact.mode = "Assistant";
  thread.assistantAvailability = { state: "paused" };
  const controls = await open();
  expect(within(controls).getByText("El asistente está pausado.")).toBeVisible();
  expect(within(controls).getByText("El asistente atiende esta conversación. Para escribirle vos, tomá la atención manual.")).toBeVisible();
  expect(within(controls).getByRole("button", { name: "Tomar atención manual" })).toBeEnabled();
  expect(screen.getAllByText("El asistente está pausado.")).toHaveLength(1);
  expect(screen.queryByText("La conversación sigue en atención manual.")).not.toBeInTheDocument();
});

it("tells only that the phone number is missing in the header and why it cannot reply above the composer", async () => {
  contact.phoneNumber = null;
  await open();
  const header = screen.getByRole("heading", { name: "Ana" }).closest("header")!;
  expect(within(header).getByText("Sin número")).toBeVisible();
  expect(screen.getAllByText("WhatsApp no informó un número al que podamos responder.")).toHaveLength(1);
  expect(within(header).queryByText("WhatsApp no informó un número al que podamos responder.")).not.toBeInTheDocument();
});

it("asks only to choose a conversation in the empty panel", async () => {
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Ana" });
  expect(screen.getByText("Elegí una conversación.")).toBeInTheDocument();
});

it("marks the open conversation in the inbox with the brand tint and a bar at its start", async () => {
  // OE1-A (2026-11-03): la abierta sólo tomaba un gris claro, el mismo del mouse encima. Ahora, como una lista con detalle.
  await open();
  const chosen = screen.getByRole("button", { name: "Ana" });
  expect(chosen).toHaveAttribute("aria-pressed", "true");
  expect(chosen.parentElement).toHaveClass("bg-[var(--color-brand-50)]", "shadow-[inset_3px_0_0_var(--color-brand-600)]");
  expect(screen.getByRole("button", { name: "Luis" }).parentElement).not.toHaveClass("bg-[var(--color-brand-50)]");
});

it("shows that Actualizar reads the inbox again until it answers, keeping the conversations in sight", async () => {
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Ana" });
  const wait = held();
  server.use(http.get("/api/whatsapp/chats", async () => { await wait.answer; return HttpResponse.json(inbox()); }));
  try {
    await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    const working = await screen.findByRole("button", { name: "Actualizando…" });
    expect(working).toHaveAttribute("aria-busy", "true");
    expect(working).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ana" })).toBeVisible();
  } finally { await wait.release(); }
  expect(await screen.findByRole("button", { name: "Actualizar" })).toBeEnabled();
});

// «Mostrar» is the button of the bar of the only piece to choose (2026-11-22): it says the chosen one, and its list has no counts.
// With the keyboard, for the known mismatch of userEvent with the `pointerdown` of Radix.
async function openShow(current = "Todos") {
  const trigger = screen.getByRole("button", { name: "Mostrar " + current });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox", { name: "Mostrar" });
}
async function chooseShow(option: string, current?: string) {
  await userEvent.click(within(await openShow(current)).getByRole("option", { name: option }));
}

it("chooses between all and unread conversations in the bar's button, which says the chosen one", async () => {
  // OE1-A (2026-11-03): eran dos botones sueltos que no decían cuál estaba elegido; desde el 2026-11-22, la pieza para elegir.
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Ana" });
  const list = await openShow();
  expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Todos", "Sin leer", "Necesita una persona"]);
  expect(within(list).getByRole("option", { name: "Todos" })).toHaveAttribute("aria-selected", "true");
  await userEvent.click(within(list).getByRole("option", { name: "Sin leer" }));
  expect(await screen.findByRole("button", { name: "Mostrar Sin leer" })).toHaveFocus();
});

it("keeps the conversations while a filter reads again, with a loading status", async () => {
  renderRouteWithProviders("/whatsapp/chat");
  await screen.findByRole("button", { name: "Luis" });
  const wait = held();
  server.use(http.get("/api/whatsapp/chats", async ({ request }) => {
    if (new URL(request.url).searchParams.get("unreadOnly") !== "true") return HttpResponse.json(inbox());
    await wait.answer;
    return HttpResponse.json(inbox([contact]));
  }));
  try {
    await chooseShow("Sin leer");
    const loading = await screen.findByText("Cargando conversaciones…");
    expect(loading.closest('[role="status"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Luis" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mostrar Sin leer" })).toBeInTheDocument();
  } finally { await wait.release(); }
  await waitFor(() => expect(screen.queryByRole("button", { name: "Luis" })).not.toBeInTheDocument());
  expect(screen.queryByText("Cargando conversaciones…")).not.toBeInTheDocument();
});

it("shows the conversation loading under a header with Chats until the thread answers", async () => {
  const wait = held();
  server.use(http.get("/api/whatsapp/chats/:id/messages", async () => { await wait.answer; return HttpResponse.json(thread); }));
  renderRouteWithProviders("/whatsapp/chat");
  try {
    await userEvent.click(await screen.findByRole("button", { name: "Ana" }));
    const loading = await screen.findByText("Cargando la conversación…");
    expect(loading.closest('[role="status"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Chats" })).toBeInTheDocument();
    expect(screen.queryByText("Cargando conversaciones…")).not.toBeInTheDocument();
  } finally { await wait.release(); }
  expect(await screen.findByLabelText("Respuesta al cliente")).toBeInTheDocument();
});

it("shows that it retries a failed conversation load until the thread answers", async () => {
  let reads = 0;
  const wait = held();
  server.use(http.get("/api/whatsapp/chats/:id/messages", async () => {
    if (++reads === 1) return HttpResponse.json({ code: "General.Unexpected" }, { status: 500 });
    await wait.answer;
    return HttpResponse.json(thread);
  }));
  renderRouteWithProviders("/whatsapp/chat");
  await userEvent.click(await screen.findByRole("button", { name: "Ana" }));
  const retry = await screen.findByRole("button", { name: "Reintentar" });
  expect(screen.getByText("No se pudo cargar el chat.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Chats" })).toBeInTheDocument();
  try {
    await userEvent.click(retry);
    const working = await screen.findByRole("button", { name: "Reintentando…" });
    expect(working).toHaveAttribute("aria-busy", "true");
    expect(working).toBeDisabled();
  } finally { await wait.release(); }
  expect(await screen.findByLabelText("Respuesta al cliente")).toBeInTheDocument();
});

it("says only that a refresh failed and shows that it retries it, keeping the history in sight", async () => {
  await open();
  let failing = true;
  const wait = held();
  server.use(http.get("/api/whatsapp/chats/:id/messages", async () => {
    if (failing) return HttpResponse.json({ code: "General.Unexpected" }, { status: 500 });
    await wait.answer;
    return HttpResponse.json(thread);
  }));
  await act(async () => { await queryClient.refetchQueries({ queryKey: chatApi.chatKey, predicate: query => query.queryKey.at(-1) === "thread" }); });
  expect(await screen.findByText("No se pudo actualizar.")).toBeVisible();
  expect(screen.queryByText(/Se conserva el historial visible/)).not.toBeInTheDocument();
  failing = false;
  try {
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("button", { name: "Reintentando…" })).toHaveAttribute("aria-busy", "true");
    expect(within(screen.getByLabelText("Historial de mensajes")).getByText("Hola")).toBeInTheDocument();
  } finally { await wait.release(); }
  await waitFor(() => expect(screen.queryByText("No se pudo actualizar.")).not.toBeInTheDocument());
});

it("keeps the manual attention confirmation open with its progress until the change answers", async () => {
  contact.mode = "Assistant";
  const wait = held();
  server.use(http.put("/api/whatsapp/chats/:id/mode", async () => {
    await wait.answer; contact.mode = "Manual"; contact.modeRevision++;
    return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: false });
  }));
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Tomar atención manual" }));
  const dialog = screen.getByRole("dialog");
  try {
    await userEvent.click(within(dialog).getByRole("button", { name: "Tomar atención manual" }));
    const working = await within(dialog).findByRole("button", { name: "Tomando la atención…" });
    expect(working).toHaveAttribute("aria-busy", "true");
    expect(working).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toBe(dialog);
  } finally { await wait.release(); }
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("textbox", { name: "Respuesta al cliente" })).toBeEnabled();
});

it("keeps the Assistant confirmation open with its progress until the change answers", async () => {
  thread.assistantAvailability = { state: "available" };
  const wait = held();
  server.use(http.put("/api/whatsapp/chats/:id/mode", async () => {
    await wait.answer; contact.mode = "Assistant"; contact.modeRevision++;
    return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: false });
  }));
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Pasar a modo Asistente" }));
  const dialog = screen.getByRole("dialog", { name: "Pasar a modo Asistente" });
  // One sentence with what changes, without telling how the assistant works (lista de chequeo, 2026-11-11).
  expect(dialog).toHaveAccessibleDescription(/^El asistente atiende la conversación con .+ hasta que tomes la atención manual\.$/);
  try {
    await userEvent.click(within(dialog).getByRole("button", { name: "Pasar a Asistente" }));
    expect(await within(dialog).findByRole("button", { name: "Pasando a Asistente…" })).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
  } finally { await wait.release(); }
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByRole("region", { name: "Asistente" })).toBeInTheDocument();
});

it("keeps the review confirmation open with its progress until the review answers", async () => {
  thread.outgoing = [{ ...pending("request-review", "Resultado externo incierto"), state: "Uncertain" }];
  const wait = held();
  server.use(http.post("/api/whatsapp/chats/:id/outgoing-messages/:outgoingId/review", async () => {
    await wait.answer; thread.outgoing[0].state = "Reviewed";
    return new HttpResponse(null, { status: 204 });
  }));
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Ya revisé el WhatsApp" }));
  const dialog = screen.getByRole("dialog", { name: "Confirmar revisión del envío" });
  // What confirming does, in one sentence and without instructions (lista de chequeo, 2026-11-11).
  expect(dialog).toHaveAccessibleDescription("Habilita nuevas respuestas, sin volver a enviar este mensaje ni marcarlo como entregado.");
  try {
    await userEvent.click(within(dialog).getByRole("button", { name: "Confirmar que revisé" }));
    expect(await within(dialog).findByRole("button", { name: "Confirmando…" })).toHaveAttribute("aria-busy", "true");
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
  } finally { await wait.release(); }
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByText("Revisado por el operador")).toBeInTheDocument();
});

it("shows that it checks an uncertain send until the lookup answers, without posting again", async () => {
  const wait = held();
  server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
    const body = await request.json() as typeof requests[number]; requests.push(body); thread.outgoing = [pending(body.requestId, body.body)];
    return HttpResponse.json({ code: "General.Unexpected", traceId: "chat-trace" }, { status: 500 });
  }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", async () => { await wait.answer; return HttpResponse.json(thread.outgoing[0]); }));
  const input = await open(); fireEvent.change(input, { target: { value: "Respuesta conservada" } });
  await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
  try {
    await userEvent.click((await screen.findAllByRole("button", { name: "Consultar envío" }))[0]);
    const working = await screen.findByRole("button", { name: "Consultando…" });
    expect(working).toHaveAttribute("aria-busy", "true");
    expect(working).toBeDisabled();
  } finally { await wait.release(); }
  await waitFor(() => expect(input).toHaveValue(""));
  expect(requests).toHaveLength(1);
});

describe("WhatsAppChatPage", () => {
  it("opens a conversation linked from a form response without sending anything", async () => {
    const id = "0199a0c0-0000-7000-8000-000000000061";
    contact.id = id;
    renderRouteWithProviders("/whatsapp/chat?conversacion=" + id);
    expect(await screen.findByLabelText("Respuesta al cliente")).toHaveValue("");
    expect(requests).toHaveLength(0);
  });
  it("keeps manual attention without offering the retired login bot", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Activar bot" })).not.toBeInTheDocument();
  });
  it("uses a safe localized preview for an access event", async () => {
    Object.assign(contact, { previewPurpose: "Access", previewAccessEventKind: "Invitation", preview: "secreto 123456" });
    await open();
    expect(screen.getAllByText("Invitación enviada")).toHaveLength(2);
    expect(screen.queryByText(/secreto 123456/)).not.toBeInTheDocument();
  });
  it("preserves drafts across conversations and prevents a second send while delivery is pending", async () => {
    const input = await open(); fireEvent.change(input, { target: { value: "Te confirmo el pedido" } });
    await userEvent.click(screen.getByRole("button", { name: "Luis" }));
    expect(await screen.findByLabelText("Respuesta al cliente")).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "Ana" }));
    expect(await screen.findByLabelText("Respuesta al cliente")).toHaveValue("Te confirmo el pedido");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(requests).toHaveLength(1));
    await waitFor(() => expect(screen.getByLabelText("Respuesta al cliente")).toHaveValue(""));
    expect(await screen.findByText("En cola", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
  });
  it("looks up an uncertain committed request without posting again", async () => {
    server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
      const body = await request.json() as typeof requests[number]; requests.push(body); thread.outgoing = [pending(body.requestId, body.body)];
      return HttpResponse.json({ code: "General.Unexpected", traceId: "chat-trace" }, { status: 500 });
    }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", () => HttpResponse.json(thread.outgoing[0])));
    const input = await open(); fireEvent.change(input, { target: { value: "Respuesta conservada" } });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    const check = (await screen.findAllByRole("button", { name: "Consultar envío" }))[0];
    expect(input).toHaveValue("Respuesta conservada"); expect(input).toBeDisabled();
    await userEvent.click(check);
    await waitFor(() => expect(input).toHaveValue(""));
    expect(requests).toHaveLength(1);
  });
  it("recovers an uncertain send from the notification action without posting again", async () => {
    const lookups = vi.fn(() => HttpResponse.json(thread.outgoing[0]));
    server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
      const body = await request.json() as typeof requests[number]; requests.push(body);
      thread.outgoing = [pending(body.requestId, body.body)];
      return HttpResponse.error();
    }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", lookups));
    const input = await open(); fireEvent.change(input, { target: { value: "Respuesta conservada" } });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    const notifications = within(screen.getByRole("region", { name: "Notificaciones alt+T" }));
    await userEvent.click(await notifications.findByRole("button", { name: "Consultar envío" }));
    await waitFor(() => expect(lookups).toHaveBeenCalledOnce());
    await waitFor(() => expect(input).toHaveValue(""));
    expect(requests).toHaveLength(1);
  });
  it("keeps the focus on the reply button when a send becomes uncertain", async () => {
    server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
      const body = await request.json() as typeof requests[number]; requests.push(body);
      thread.outgoing = [pending(body.requestId, body.body)];
      return HttpResponse.error();
    }));
    const input = await open(); fireEvent.change(input, { target: { value: "Respuesta conservada" } });
    const send = screen.getByRole("button", { name: "Enviar" });
    await userEvent.click(send);
    await within(screen.getByRole("region", { name: "Notificaciones alt+T" })).findByRole("button", { name: "Consultar envío" });
    // The same button turns into «Consultar envío»: the keyboard keeps its place instead of falling back to the page.
    expect(send).toBeInTheDocument();
    expect(send).toHaveAccessibleName("Consultar envío");
    expect(send).toHaveFocus();
  });
  it("repeats the same identity and frozen body after lookup returns not found", async () => {
    server.use(http.post("/api/whatsapp/chats/:id/messages", async ({ request }) => {
      const body = await request.json() as typeof requests[number]; requests.push(body);
      return requests.length === 1 ? HttpResponse.error() : HttpResponse.json(pending(body.requestId, body.body), { status: 202 });
    }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", () => new HttpResponse(null, { status: 404 })));
    const input = await open(); fireEvent.change(input, { target: { value: "Mismo pedido" } });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await userEvent.click((await screen.findAllByRole("button", { name: "Consultar envío" }))[0]);
    await userEvent.click(await screen.findByRole("button", { name: "Repetir el mismo pedido" }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toEqual(requests[0]);
  });
  it("requires confirmation and sends the current revision when taking manual attention", async () => {
    contact.mode = "Assistant";
    const changes: unknown[] = [];
    server.use(http.put("/api/whatsapp/chats/:id/mode", async ({ request }) => { changes.push(await request.json()); contact.mode = "Manual"; contact.modeRevision++; return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: false }); }));
    await open(); expect(screen.queryByRole("textbox", { name: "Respuesta al cliente" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tomar atención manual" }));
    expect(changes).toEqual([]);
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tomar atención manual" }));
    await waitFor(() => expect(changes).toEqual([{ mode: "Manual", expectedRevision: 2 }]));
    expect(await screen.findByRole("textbox", { name: "Respuesta al cliente" })).toBeEnabled();
  });
  it("denies the route before reading messages when the read permission is missing", async () => {
    const list = vi.fn(() => HttpResponse.json({}));
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: [] })), http.get("/api/whatsapp/chats", list));
    const { router } = renderRouteWithProviders("/whatsapp/chat");
    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/whatsapp/chat");
    expect(list).not.toHaveBeenCalled();
  });
  it("keeps the visible inbox when a refresh fails and tells it only in a notification, not next to the title", async () => {
    const errors = vi.spyOn(toast, "error");
    renderRouteWithProviders("/whatsapp/chat");
    await screen.findByRole("button", { name: "Ana" });
    server.use(http.get("/api/whatsapp/chats", () => HttpResponse.json({ code: "General.Unexpected" }, { status: 500 })));
    await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(errors).toHaveBeenCalledTimes(1));
    // Page.status shows only the state of the object; the conversations stay as they were.
    expect(screen.queryByText("No se pudo actualizar.")).not.toBeInTheDocument();
    expect(screen.queryByText("No se pudo cargar el chat.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ana" })).toBeVisible();
  });
  it("requires confirmation to review its own uncertainty without repeating or marking it delivered", async () => {
    thread.outgoing = [{ ...pending("request-review", "Resultado externo incierto"), state: "Uncertain" }];
    const reviews: string[] = [];
    server.use(http.post("/api/whatsapp/chats/:id/outgoing-messages/:outgoingId/review", ({ params }) => {
      reviews.push(params.outgoingId as string);
      thread.outgoing[0].state = "Reviewed";
      return new HttpResponse(null, { status: 204 });
    }));
    const input = await open();
    expect(input).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Ya revisé el WhatsApp" }));
    expect(reviews).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar que revisé" }));
    await waitFor(() => expect(reviews).toEqual(["pending-1"]));
    expect(await screen.findByText("Revisado por el operador")).toBeInTheDocument();
    await waitFor(() => expect(input).toBeEnabled());
    expect(requests).toEqual([]);
    expect(screen.queryByText("Entregado")).not.toBeInTheDocument();
    expect(screen.queryByText("Leído")).not.toBeInTheDocument();
  });
  it("prepares a confirmed failed message as a draft without overwriting or sending", async () => {
    thread.messages.push({ ...thread.messages[0], id: "failed", direction: "Outbound", body: "Texto fallido conservado", status: "Failed", operatorUserId: currentUser.id });
    const input = await open();
    fireEvent.change(input, { target: { value: "Borrador que estoy escribiendo" } });
    expect(screen.getByRole("button", { name: "Usar este texto en el borrador" })).toBeDisabled();
    expect(input).toHaveValue("Borrador que estoy escribiendo");
    fireEvent.change(input, { target: { value: "" } });
    await userEvent.click(screen.getByRole("button", { name: "Usar este texto en el borrador" }));
    expect(input).toHaveValue("Texto fallido conservado");
    expect(requests).toEqual([]);
  });
  it("reports a lost review response once and keeps the uncertain send blocked", async () => {
    const errors = vi.spyOn(toast, "error");
    thread.outgoing = [{ ...pending("request-review", "Resultado externo incierto"), state: "Uncertain" }];
    server.use(http.post("/api/whatsapp/chats/:id/outgoing-messages/:outgoingId/review", () => HttpResponse.error()));
    const input = await open();
    await userEvent.click(screen.getByRole("button", { name: "Ya revisé el WhatsApp" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar que revisé" }));
    await waitFor(() => expect(errors).toHaveBeenCalledTimes(1));
    expect(errors.mock.calls[0][0]).toBe("No se pudo confirmar la revisión. Actualizá el chat y revisá el estado del envío antes de volver a intentarlo.");
    expect(input).toBeDisabled();
    expect(requests).toEqual([]);
    expect(screen.getByText("Envío sin confirmar")).toBeInTheDocument();
  });
});


it("removes inbox and thread payloads on permission changes without discarding the private text draft", async () => {
  contact.preview = "obsolete inbox marker";
  thread.messages[0].body = "obsolete thread marker";
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "whatsapp.send", "formrecords.read"] })));
  const input = await open();
  fireEvent.change(input, { target: { value: "Private draft kept" } });
  expect(JSON.stringify(queryClient.getQueryCache().getAll().map(q => q.state.data))).toContain("obsolete inbox marker");
  contact.preview = "Allowed inbox"; thread.messages[0].body = "Allowed history";
  act(() => { queryClient.setQueryData(currentUserQueryKey(), { ...currentUser, permissions: ["whatsapp.read", "whatsapp.send"] }); });
  await waitFor(() => expect(screen.queryByText("obsolete thread marker")).not.toBeInTheDocument());
  await waitFor(() => expect(JSON.stringify(queryClient.getQueryCache().getAll().map(q => q.state.data))).not.toContain("obsolete"));
  expect(await screen.findByLabelText("Respuesta al cliente")).toHaveValue("Private draft kept");
  expect(await screen.findByText("Allowed history")).toBeInTheDocument();
});


it("cancels an in-flight inbox query and refuses its old result after form record permission is revoked", async () => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "formrecords.read"] })));
  let resolve!: (value: Awaited<ReturnType<typeof chatApi.listChats>>) => void;
  const safe = { page: { items: [{ ...contact, preview: "Authorized inbox" }], totalCount: 1, page: 1, pageSize: 20, totalPages: 1 }, allCount: 1, unreadCount: 0, needsPersonCount: 0 };
  const reads = vi.spyOn(chatApi, "listChats").mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockResolvedValue(safe);
  renderRouteWithProviders("/whatsapp/chat");
  await waitFor(() => expect(reads).toHaveBeenCalledOnce());
  const oldSignal = reads.mock.calls[0][3]!;
  act(() => { queryClient.setQueryData(currentUserQueryKey(), { ...currentUser, permissions: ["whatsapp.read"] }); });
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
  expect(oldSignal.aborted).toBe(true);
  await act(async () => { resolve({ ...safe, page: { ...safe.page, items: [{ ...contact, preview: "revoked inbox marker" }] } }); });
  expect(JSON.stringify(queryClient.getQueryCache().getAll().map(q => q.state.data))).not.toContain("revoked inbox marker");
  expect(await screen.findByText("Authorized inbox")).toBeInTheDocument();
});

it("takes manual attention with Send alone and reports only the observed assistant send in progress", async () => {
  contact.mode = "Assistant";
  contact.lastInboundAtUtc = "2020-01-01T00:00:00Z";
  thread.outgoing = [{ ...pending("assistant-pending", "Ya empezó"), origin: "Assistant", operatorUserId: null, state: "Sending" }];
  const changes: unknown[] = [];
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "whatsapp.send"] })),
    http.put("/api/whatsapp/chats/:id/mode", async ({ request }) => {
      changes.push(await request.json()); contact.mode = "Manual"; contact.modeRevision++;
      return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: true });
    }));
  await open();
  const take = screen.getByRole("button", { name: "Tomar atención manual" });
  expect(take).toBeEnabled();
  await userEvent.click(take);
  expect(changes).toEqual([]);
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tomar atención manual" }));
  await waitFor(() => expect(changes).toEqual([{ mode: "Manual", expectedRevision: 2 }]));
  expect(await screen.findByText(/El asistente estaba mandando un formulario/)).toBeInTheDocument();
});

it("retires the manual mode confirmation immediately when Send is revoked", async () => {
  contact.mode = "Assistant";
  const change = vi.fn(() => HttpResponse.json({ mode: "Manual", modeRevision: 3, assistantSendInProgress: false }));
  server.use(http.put("/api/whatsapp/chats/:id/mode", change));
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Tomar atención manual" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  act(() => queryClient.setQueryData(currentUserQueryKey(), { ...currentUser, permissions: ["whatsapp.read", "whatsapp.configureassistant"] }));
  await within(await screen.findByRole("region", { name: "Asistente" })).findByText("Tenés permiso para ver el chat. Para contestar necesitás el permiso de responder.");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Tomar atención manual" })).not.toBeInTheDocument();
  expect(change).not.toHaveBeenCalled();
});
it("cancels taking manual attention without changing the mode and returns focus to its trigger", async () => {
  contact.mode = "Assistant";
  const change = vi.fn(); server.use(http.put("/api/whatsapp/chats/:id/mode", change));
  await open();
  const take = screen.getByRole("button", { name: "Tomar atención manual" });
  await userEvent.click(take);
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(change).not.toHaveBeenCalled();
  await waitFor(() => expect(take).toHaveFocus());
});

it("enables Assistant with ConfigureAssistant alone after explicit confirmation and sends no message", async () => {
  thread.assistantAvailability = { state: "available" };
  const changes: unknown[] = [];
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "whatsapp.configureassistant"] })),
    http.put("/api/whatsapp/chats/:id/mode", async ({ request }) => {
      changes.push(await request.json()); contact.mode = "Assistant"; contact.modeRevision++;
      return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: false });
    }));
  await open();
  expect(screen.queryByRole("button", { name: "Enviar" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Pasar a modo Asistente" }));
  const dialog = screen.getByRole("dialog", { name: "Pasar a modo Asistente" });
  expect(changes).toEqual([]); expect(requests).toEqual([]);
  await userEvent.click(within(dialog).getByRole("button", { name: "Pasar a Asistente" }));
  await waitFor(() => expect(changes).toEqual([{ mode: "Assistant", expectedRevision: 2 }]));
  expect(screen.queryByRole("button", { name: "Tomar atención manual" })).not.toBeInTheDocument();
  expect(requests).toEqual([]);
});
it("does not offer Assistant when the assistant is not installed", async () => {
  thread.assistantAvailability = { state: "notInstalled" };
  await open();
  expect(screen.queryByRole("button", { name: "Pasar a modo Asistente" })).not.toBeInTheDocument();
  expect(requests).toEqual([]);
});
it.each([
  ["notConfigured", "El asistente no está disponible: falta configurar la conexión de IA."],
  ["paused", "El asistente está pausado."],
  ["modelNotQualified", "El asistente no está disponible: falta verificar el modelo."],
] as const)("keeps Assistant off with its reason as a tooltip when its real availability is %s", async (state, reason) => {
  thread.assistantAvailability = { state };
  await open();
  const enable = screen.getByRole("button", { name: "Pasar a modo Asistente" });
  expect(enable).toHaveAttribute("aria-disabled", "true");
  expect(enable).toHaveAccessibleDescription(reason);
  await userEvent.hover(enable);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
  expect(requests).toEqual([]);
});

it("keeps keyboard focus in the conversation after the mode trigger disappears on success", async () => {
  contact.mode = "Assistant";
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["whatsapp.read", "whatsapp.send"] })),
    http.put("/api/whatsapp/chats/:id/mode", () => { contact.mode = "Manual"; contact.modeRevision++; return HttpResponse.json({ mode: contact.mode, modeRevision: contact.modeRevision, assistantSendInProgress: false }); }));
  await open();
  const take = screen.getByRole("button", { name: "Tomar atención manual" });
  await userEvent.click(take);
  await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tomar atención manual" }));
  await waitFor(() => expect(take).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole("heading", { name: "Ana" })).toHaveFocus());
});

it("refreshes inbox and open thread on whatsapp.chat live notice while preserving unsent draft and composer focus", async () => {
  const input = await open();
  input.focus();
  fireEvent.change(input, { target: { value: "Borrador que no se pierde" } });
  expect(input).toHaveFocus();

  contact = { ...contact, preview: "Nuevo mensaje entrante", lastInboundSequence: 2 };
  thread = {
    ...thread,
    contact,
    messages: [
      ...thread.messages,
      {
        audio: null,
        quickReplies: null,
        assistant: null,
        origin: "Conversation" as const,
        id: "message-2",
        direction: "Inbound",
        body: "Nuevo mensaje entrante",
        kind: "Text",
        occurredAtUtc: new Date().toISOString(),
        inboundSequence: 2,
        operatorUserId: null,
        status: null,
        errorCode: null,
      },
    ],
  };

  act(() => {
    emitLiveNoticeForTest({ type: "whatsapp.chat", id: "chat-1" });
  });

  expect(await screen.findByText("Nuevo mensaje entrante")).toBeVisible();
  expect(input).toHaveValue("Borrador que no se pierde");
  expect(input).toHaveFocus();
});
