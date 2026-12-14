import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { resetLiveNoticesForTest } from "@/shared/api/liveNotices";
import { queryClient } from "@/shared/api/queryClient";
import type { Chat, ChatMessage, Thread } from "../api/chat";

// CC8-A (AB-338): the load a person has in course, as the operator sees it.
vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));

const loadId = "0193a5c2-0000-7000-8000-0000000003c1";
const fieldId = "0193a5c2-0000-7000-8000-0000000003c2";
const photosId = "0193a5c2-0000-7000-8000-0000000003c3";
const definitionId = "0193a5c2-0000-7000-8000-0000000003c4";
const recordId = "0193a5c2-0000-7000-8000-0000000003c5";
let contact: Chat;
let thread: Thread;
let permissions: string[];
let discards: unknown[];
const message = (extra: Partial<ChatMessage>): ChatMessage => ({ audio: null, quickReplies: null, assistant: null, origin: "Conversation", id: "message-1", direction: "Inbound",
  body: "Confirmar", kind: "ButtonReply", occurredAtUtc: "2026-12-13T15:06:00Z", inboundSequence: 1, operatorUserId: null, status: null, errorCode: null, ...extra });
const load = { loadId, revision: 3, state: "Paused" as const, form: "Reporte de incidencia", requiredFilled: 4, requiredTotal: 4, expiresAtUtc: "2026-12-14T17:52:00Z" };
const detail = (canRead: boolean) => ({ loadId, revision: 3, state: "Paused", form: "Reporte de incidencia", startedAtUtc: "2026-12-13T17:52:00Z",
  expiresAtUtc: "2026-12-14T17:52:00Z", canReadFormRecords: canRead, questions: canRead ? [
    { fieldId, key: "what", type: "longText", label: "Qué pasó", value: "Se rompió la persiana" },
    { fieldId: photosId, key: "photos", type: "photo", label: "Fotos", value: null, files: [] },
  ] : null });

beforeEach(() => {
  queryClient.clear(); discards = []; permissions = ["whatsapp.read", "whatsapp.send", "formrecords.read"];
  contact = { id: "chat-1", profileName: "Ana", phoneNumber: "+54 9 351 555-1234", mode: "Manual", modeRevision: 2, lastInboundAtUtc: new Date().toISOString(), lastInboundSequence: 1, unreadCount: 0, preview: "Hola" };
  thread = { assistantSuggestion: null, assistantAvailability: { state: "notInstalled" }, contact, messages: [message({ loadTap: { summaryAtUtc: "2026-12-13T17:52:00Z" } })],
    outgoing: [], beforeAtUtc: null, beforeId: null, canReadFormRecords: true, load: { ...load } };
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/whatsapp/chats", () => HttpResponse.json({ items: [contact], page: 1, pageSize: 20, hasNext: false })),
    http.get("/api/whatsapp/chats/:id/messages", () => HttpResponse.json(thread)),
    http.get("/api/whatsapp/chats/:id/load", () => HttpResponse.json(detail(permissions.includes("formrecords.read")))),
    http.post("/api/whatsapp/chats/:id/load/:loadId/discard", async ({ request }) => { discards.push(await request.json()); thread = { ...thread, load: undefined }; return new HttpResponse(null, { status: 204 }); }),
    http.put("/api/whatsapp/chats/:id/read", () => new HttpResponse(null, { status: 204 })));
});
afterEach(() => { resetLiveNoticesForTest(); queryClient.clear(); toast.dismiss(); vi.restoreAllMocks(); });

const open = async () => { renderRouteWithProviders("/whatsapp/chat"); await userEvent.click(await screen.findByRole("button", { name: "Ana" })); return screen.findByText("Carga en pausa: Reporte de incidencia"); };

it("shows the paused load in a strip with its values only in the reading dialog, and the tap that was only marked", async () => {
  await open();
  expect(screen.getByText(/4 de 4 obligatorias · vence 14\/12\/2026/)).toBeInTheDocument();
  expect(screen.queryByText("Se rompió la persiana")).not.toBeInTheDocument();
  expect(screen.getByText(/Tocó «Confirmar» del resumen de las/)).toBeInTheDocument();
  expect(screen.getByText("La carga está en pausa: no se guardó")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Ver la carga" }));

  const dialog = await screen.findByRole("dialog", { name: "Carga en curso · Reporte de incidencia" });
  expect(await within(dialog).findByText("Se rompió la persiana")).toBeInTheDocument();
  expect(within(dialog).getByText("Fotos").closest("[data-slot=data-list-row]")).toHaveTextContent("—");
  expect(within(dialog).getByText("Sólo la persona puede confirmarla. Descartarla no le manda nada.")).toBeInTheDocument();
});

it("discards the load with the revision it showed, after confirming", async () => {
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Descartar la carga" }));
  const dialog = await screen.findByRole("dialog", { name: "Descartar la carga" });
  expect(discards).toHaveLength(0);

  await userEvent.click(within(dialog).getByRole("button", { name: "Descartar la carga" }));

  await waitFor(() => expect(screen.queryByText("Carga en pausa: Reporte de incidencia")).not.toBeInTheDocument());
  expect(discards).toEqual([{ expectedRevision: 3 }]);
});

it("tells the operator when the load changed and keeps the strip", async () => {
  server.use(http.post("/api/whatsapp/chats/:id/load/:loadId/discard", () => HttpResponse.json({ code: "WhatsApp.ConversationalLoad.RevisionConflict", detail: "La carga cambió. Volvé a mirarla." }, { status: 409 })));
  await open();
  await userEvent.click(screen.getByRole("button", { name: "Descartar la carga" }));
  await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Descartar la carga" }));

  expect(await screen.findByText("La carga cambió. Volvé a mirarla.")).toBeInTheDocument();
  expect(screen.getByText("Carga en pausa: Reporte de incidencia")).toBeInTheDocument();
});

it("offers neither reading without records nor discarding while the assistant attends", async () => {
  permissions = ["whatsapp.read", "whatsapp.send"];
  contact = { ...contact, mode: "Assistant" };
  thread = { ...thread, contact, canReadFormRecords: false, load: { ...load, state: "InProgress" } };
  renderRouteWithProviders("/whatsapp/chat"); await userEvent.click(await screen.findByRole("button", { name: "Ana" }));

  expect(await screen.findByText("Carga en curso: Reporte de incidencia")).toBeInTheDocument();
  expect(screen.getByText(/falta que confirme/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Ver la carga" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Descartar la carga" })).not.toBeInTheDocument();
});

it("shows the saved response on the tap that confirmed it, with its approval and its link", async () => {
  thread = { ...thread, load: undefined, messages: [message({ formReply: { state: "Completed", definitionId, versionId: "0193a5c2-0000-7000-8000-0000000003c6", versionNumber: 2, name: "Reporte de incidencia",
    recordId, number: "REP-000042", values: [{ fieldId, key: "what", type: "longText", label: "Qué pasó", value: "Se rompió la persiana" }], conversational: true, approval: "PendingApproval" } })] };
  renderRouteWithProviders("/whatsapp/chat"); await userEvent.click(await screen.findByRole("button", { name: "Ana" }));

  const card = await screen.findByRole("group", { name: "Respuesta del formulario Reporte de incidencia, guardada como REP-000042" });
  expect(within(card).getByText("Versión 2 · Cargada conversando")).toBeInTheDocument();
  expect(within(card).getByText("Queda por aprobar")).toBeInTheDocument();
  expect(within(card).getByRole("link", { name: "Ver respuesta" })).toHaveAttribute("href", `/formularios/${definitionId}/respuestas/${recordId}`);
  // The button's title stays in its bubble.
  expect(screen.getByText("Confirmar")).toBeInTheDocument();
});
