import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskMessage, HelpdeskRequestDetail } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
const exported = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
/// The reply as the backend exports its 202: «Gracias, quedo atenta», still «Enviando».
const accepted = cohort.json("helpdesk-reply-accepted.json") as HelpdeskMessage;
/// Ana's request with its ticket and only the support's comment: nothing of hers is on its way.
const request: HelpdeskRequestDetail = { ...exported, messages: exported.messages.filter(message => message.author === "support") };
const reason = "Vas a poder responder cuando el pedido llegue al soporte.";
const problem = (status: number, code: string, detail?: string, errors?: Record<string, string[]>) =>
  HttpResponse.json({ title: "Error", status, code, detail, traceId, errors }, { status });

/// Whoever opens their request in Soporte. `detail` answers each read of the request (the request above by default) and `reply`
/// each reply (202 with the exported one by default). The bodies of the replies and the reads of the request are kept.
function setup({ permissions = ["helpdesk.request"], detail, reply }: { permissions?: readonly string[];
  detail?: () => Response | Promise<Response>; reply?: () => Response | Promise<Response> } = {}) {
  const sent: unknown[] = [];
  const reads = { detail: 0 };
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/requests/:id", () => { reads.detail++; return detail ? detail() : HttpResponse.json(request); }),
    http.get("/api/helpdesk/requests/:id/captures/:fileId", () => new HttpResponse(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } })),
    http.post("/api/helpdesk/requests/:id/replies", async ({ request: post }) => {
      sent.push(await post.json());
      return reply ? reply() : HttpResponse.json(accepted, { status: 202 });
    }),
  );
  return { sent, reads };
}

const panel = () => screen.findByRole("region", { name: "Pedido" });
const replyBox = (region: HTMLElement) => within(region).findByRole("textbox", { name: "Tu respuesta" });
const replyButton = (region: HTMLElement) => within(region).getByRole("button", { name: "Responder" });
const messages = (region: HTMLElement) => within(within(region).getByLabelText("Conversación")).getAllByRole("article");
const notice = () => document.querySelector("[data-sonner-toast]");

/// Opens the request, writes in «Tu respuesta» and replies.
async function reply(user: ReturnType<typeof userEvent.setup>, text = "Gracias, quedo atenta") {
  renderRouteWithProviders("/soporte/" + request.id);
  const region = await panel();
  const box = await replyBox(region);
  await user.type(box, text);
  await user.click(replyButton(region));
  return { region, box };
}

beforeEach(() => {
  queryClient.clear();
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:capture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("«Tu respuesta» (SO6-A)", () => {
  it("sends the reply, clears the box keeping the focus in it and shows the reply at the bottom «Enviando» until it reaches Jira", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let saved: HelpdeskMessage | null = null;
    const { sent } = setup({
      detail: () => HttpResponse.json(saved ? { ...request, messages: [...request.messages, saved] } : request),
      reply: () => { saved = { ...accepted, state: "sent" }; return HttpResponse.json(accepted, { status: 202 }); },
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { region, box } = await reply(user, "  Gracias, quedo atenta  ");
    await waitFor(() => expect(box).toHaveValue(""));
    // What goes is what was written, without the spaces around it.
    expect(sent).toEqual([{ text: "Gracias, quedo atenta" }]);
    expect(box).toHaveFocus();
    expect(box).not.toHaveAccessibleDescription();
    expect(messages(region)).toHaveLength(3);
    expect(messages(region)[2]).toHaveTextContent(/^Gracias, quedo atentaVos ·\s*1:34\s*Enviando$/);
    // The read every 2 s takes it to sent; nothing else says it.
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(messages(region)[2]).toHaveTextContent(/^Gracias, quedo atentaVos ·\s*1:34$/));
    expect(notice()).toBeNull();
  });

  it("checks the box on replying: «Completá este dato.» when it is empty and the limit over 4.000 characters, without sending", async () => {
    const { sent } = setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const box = await replyBox(region);
    await user.click(replyButton(region));
    expect(box).toHaveAccessibleDescription("Completá este dato.");
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveFocus();
    // After the first try it checks while it is corrected.
    await user.paste("a".repeat(4001));
    expect(box).toHaveAccessibleDescription("Escribí hasta 4.000 caracteres.");
    await user.click(replyButton(region));
    expect(box).toHaveAccessibleDescription("Escribí hasta 4.000 caracteres.");
    expect(sent).toHaveLength(0);
  });

  it("says «Respondiendo…» on «Responder» while the reply is saved", async () => {
    setup({ reply: async () => { await delay("infinite"); return HttpResponse.json(accepted, { status: 202 }); } });
    const user = userEvent.setup();
    const { region, box } = await reply(user);
    expect(await within(region).findByRole("button", { name: "Respondiendo…" })).toBeDisabled();
    expect(box).toHaveValue("Gracias, quedo atenta");
  });

  it("puts the error of a 400 under the box, keeping what was written, without a notice", async () => {
    const invalid = "La respuesta tiene caracteres que no se pueden guardar.";
    setup({ reply: () => problem(400, "Validation.Failed", undefined, { text: [invalid] }) });
    const user = userEvent.setup();
    const { box } = await reply(user);
    await waitFor(() => expect(box).toHaveAccessibleDescription(invalid));
    expect(box).toHaveValue("Gracias, quedo atenta");
    expect(screen.getAllByText(invalid)).toHaveLength(1);
    expect(notice()).toBeNull();
  });

  it.each(["sending", "failed"] as const)("turns the box and «Responder» off while the request is %s, with the reason on «Responder»", async state => {
    const { sent } = setup({ detail: () => HttpResponse.json({ ...request, ticketKey: null, state }) });
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const box = await replyBox(region);
    expect(box).toBeDisabled();
    const button = replyButton(region);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription(reason);
    // The reason opens over the control: nothing next to it.
    expect(within(region).getByText(reason)).not.toBeVisible();
    fireEvent.click(button);
    expect(sent).toHaveLength(0);
  });

  // SO42 and JT41 (AB-209): whoever follows a request replies as whoever asked, and the reply goes with their name: «Vos».
  it("lets whoever follows someone else's request reply as whoever asked, with «Vos» under the reply", async () => {
    const followed = cohort.json("helpdesk-request-detail-followed.json") as HelpdeskRequestDetail;
    const own: HelpdeskMessage = { ...accepted, authorName: "Bruno Pruebas", text: "Me sigue pasando" };
    let saved = false;
    const { sent } = setup({
      // Each read of the request, every 2 s while something is on its way, brings the reply once it is saved.
      detail: () => HttpResponse.json(saved ? { ...followed, messages: [...followed.messages, own] } : followed),
      reply: () => { saved = true; return HttpResponse.json(own, { status: 202 }); },
    });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + followed.id);
    const region = await panel();
    expect(await within(region).findByText(`${followed.ticketKey} · Problema · Ana Pruebas · 05/12/2026, 18:39`)).toBeVisible();
    expect(within(region).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument();
    const box = await replyBox(region);
    await user.type(box, "Me sigue pasando");
    await user.click(replyButton(region));
    await waitFor(() => expect(box).toHaveValue(""));
    expect(sent).toEqual([{ text: "Me sigue pasando" }]);
    expect(messages(region).at(-1)).toHaveTextContent(/^Me sigue pasandoVos ·\s*1:34\s*Enviando$/);
  });

  // SO42 (AB-209): in a request of several people, only a reply of whoever opens it is theirs. After an uncertain failure, the same
  // text from someone else does not take what is written out of the box.
  it("keeps the text when the read after an uncertain failure shows the same text only from someone else", async () => {
    const followed = cohort.json("helpdesk-request-detail-followed.json") as HelpdeskRequestDetail;
    const colleague = { id: "01a2415e-0000-7000-8000-000000000001", author: "requester", text: "Me sigue pasando",
      createdAtUtc: accepted.createdAtUtc, state: "sent", authorName: "Ana Pruebas" };
    let answered = false;
    setup({
      detail: () => HttpResponse.json(answered ? { ...followed, messages: [...followed.messages, colleague] } : followed),
      reply: () => { answered = true; return HttpResponse.error(); },
    });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + followed.id);
    const region = await panel();
    const box = await replyBox(region);
    await user.type(box, "Me sigue pasando");
    await user.click(replyButton(region));
    await waitFor(() => expect(notice()).toHaveTextContent(/^No pudimos confirmar el resultado/));
    await waitFor(() => expect(messages(region)).toHaveLength(6));
    expect(messages(region).at(-1)).toHaveTextContent(/^Me sigue pasandoAna Pruebas ·\s*1:34$/);
    await waitFor(() => expect(replyButton(region)).toBeEnabled());
    expect(box).toHaveValue("Me sigue pasando");
  });

  it("has no box in someone else's request", async () => {
    setup({
      permissions: ["helpdesk.request", "helpdesk.readall"],
      detail: () => HttpResponse.json({ ...request, isMine: false, canReply: undefined, requesterName: "Bruno Pruebas" }),
    });
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    expect(await within(region).findByText(`${exported.ticketKey} · Mejora · Bruno Pruebas · 05/12/2026, 18:36`)).toBeVisible();
    expect(within(region).queryByRole("textbox", { name: "Tu respuesta" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Responder" })).not.toBeInTheDocument();
  });

  it("after a 409 reads the request again, which turns the box off with its reason, and says why, keeping the text", async () => {
    let ticketless = false;
    setup({
      detail: () => HttpResponse.json(ticketless ? { ...request, ticketKey: null, state: "failed" } : request),
      reply: () => { ticketless = true; return problem(409, "Helpdesk.Reply.TicketMissing", reason); },
    });
    const user = userEvent.setup();
    const { region, box } = await reply(user);
    await waitFor(() => expect(box).toBeDisabled());
    expect(box).toHaveValue("Gracias, quedo atenta");
    expect(replyButton(region)).toHaveAccessibleDescription(reason);
    await waitFor(() => expect(notice()).toHaveTextContent(reason));
  });

  it.each([
    ["a 500", () => problem(500, "Server.Unexpected"), new RegExp("Referencia: " + traceId)],
    ["a cut network", () => HttpResponse.error(), /^No pudimos confirmar el resultado/],
  ] as const)("after %s says it is uncertain, keeps the text and reads the request again", async (_, fail, text) => {
    const { reads } = setup({ reply: fail });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const box = await replyBox(region);
    // After the question to Jira of the opening and the read that follows it.
    await screen.findByRole("button", { name: "Actualizar" });
    const before = reads.detail;
    await user.type(box, "Gracias, quedo atenta");
    await user.click(replyButton(region));
    await waitFor(() => expect(notice()).toHaveTextContent(text));
    // Uncertain: it never says it could not be done.
    expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
    await waitFor(() => expect(reads.detail).toBeGreaterThan(before));
    await waitFor(() => expect(replyButton(region)).toBeEnabled());
    expect(box).toHaveValue("Gracias, quedo atenta");
    expect(messages(region)).toHaveLength(2);
  });

  it("clears the box when the read after an uncertain failure shows the reply was saved", async () => {
    let saved = false;
    setup({
      detail: () => HttpResponse.json(saved ? { ...request, messages: [...request.messages, accepted] } : request),
      reply: () => { saved = true; return HttpResponse.error(); },
    });
    const user = userEvent.setup();
    const { region, box } = await reply(user);
    await waitFor(() => expect(box).toHaveValue(""));
    expect(messages(region)[2]).toHaveTextContent(/^Gracias, quedo atentaVos ·\s*1:34\s*Enviando$/);
    expect(notice()).toHaveTextContent(/^No pudimos confirmar el resultado/);
  });

  it("after a 404 reads the request again and says it did not find it, without a notice", async () => {
    let gone = false;
    const missing = () => problem(404, "Helpdesk.Request.NotFound", "No encontramos el pedido.");
    setup({ detail: () => gone ? missing() : HttpResponse.json(request), reply: () => { gone = true; return missing(); } });
    const user = userEvent.setup();
    const { region } = await reply(user);
    expect(await within(region).findByRole("heading", { name: "No encontramos el pedido" })).toBeVisible();
    expect(notice()).toBeNull();
  });
});
