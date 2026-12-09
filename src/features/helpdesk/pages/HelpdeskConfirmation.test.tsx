import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { helpdeskRequestsQueryKey, type HelpdeskMessage, type HelpdeskRequestDetail, type HelpdeskRequestPage } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
/// Ana's resolved problem as the backend exports it while «¿Se arregló?» waits for her (`canConfirm`), without replies.
const request = cohort.json("helpdesk-request-detail-confirm.json") as HelpdeskRequestDetail;
/// «Se arregló» as the backend exports its 202: «Se arregló.», still «Enviando».
const fixed = cohort.json("helpdesk-confirmation-accepted.json") as HelpdeskMessage;
const stillHappening: HelpdeskMessage = { ...fixed, id: "01a2477c-53ca-7277-8c72-d3d10461925e", kind: "stillHappening",
  text: "Sigue pasando. Sigue sin guardar" };
const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
const row = (state: HelpdeskRequestDetail["state"]): HelpdeskRequestPage => ({ ...mine, totalCount: 1, totalPages: 1, items: [{
  id: request.id, ticketKey: request.ticketKey, type: request.type, title: request.title, createdAtUtc: request.createdAtUtc, state,
  requesterName: request.requesterName }] });
const problem = (status: number, code: string, detail?: string, errors?: Record<string, string[]>) =>
  HttpResponse.json({ title: "Error", status, code, detail, traceId, errors }, { status });

/// Whoever asked opens their resolved problem in Soporte. `detail` answers each read of the request (the exported one by default),
/// `list` each read of «Mis pedidos» (its row) and `confirm` each answer to «¿Se arregló?» (202 with the exported one by default).
function setup({ detail, list, confirm }: { detail?: () => Response | Promise<Response>; list?: () => Response;
  confirm?: (body: unknown) => Response | Promise<Response> } = {}) {
  const sent: unknown[] = [];
  const reads = { detail: 0, list: 0 };
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => { reads.list++; return list ? list() : HttpResponse.json(row("resolved")); }),
    http.get("/api/helpdesk/requests/:id", () => { reads.detail++; return detail ? detail() : HttpResponse.json(request); }),
    http.post("/api/helpdesk/requests/:id/confirmation", async ({ request: post }) => {
      const body = await post.json();
      sent.push(body);
      return confirm ? confirm(body) : HttpResponse.json(fixed, { status: 202 });
    }),
  );
  return { sent, reads };
}

const panel = () => screen.findByRole("region", { name: "Pedido" });
const question = (region: HTMLElement) => within(region).findByRole("group", { name: "¿Se arregló?" });
const messages = (region: HTMLElement) => within(within(region).getByLabelText("Conversación")).getAllByRole("article");
const listRow = () => within(screen.getByRole("table")).getByRole("row", { name: new RegExp(request.title) });
const notice = () => document.querySelector("[data-sonner-toast]");

/// Opens the request and, once the question to Jira of the opening settled, answers «Sigue pasando» with `text`. `before` are the
/// reads counted just before «Enviar».
async function stillHappens(user: ReturnType<typeof userEvent.setup>, text: string, reads = { detail: 0, list: 0 }) {
  renderRouteWithProviders("/soporte/" + request.id);
  const region = await panel();
  await screen.findByRole("button", { name: "Actualizar" });
  await user.click(within(await question(region)).getByRole("button", { name: "Sigue pasando" }));
  const box = within(region).getByRole("textbox", { name: "Qué sigue pasando" });
  if (text) await user.type(box, text);
  const before = { ...reads };
  await user.click(within(region).getByRole("button", { name: "Enviar" }));
  return { region, box, before };
}

beforeEach(() => { queryClient.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("«¿Se arregló?» (SO61-A)", () => {
  it("asks at the foot, instead of «Tu respuesta», with «Sigue pasando» and «Se arregló» on the right", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const foot = await question(region);
    expect(within(foot).getByText("¿Se arregló?")).toBeVisible();
    expect(within(foot).getAllByRole("button").map(button => button.textContent)).toEqual(["Sigue pasando", "Se arregló"]);
    expect(within(region).queryByRole("textbox", { name: "Tu respuesta" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Responder" })).not.toBeInTheDocument();
  });

  it.each([
    ["the time to confirm ran out", { ...request, canConfirm: undefined }],
    ["it is a resolved improvement", { ...request, type: "improvement", canConfirm: undefined }],
  ] as const)("shows «Tu respuesta» without the question when %s", async (_, shown) => {
    setup({ detail: () => HttpResponse.json(shown) });
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    expect(await within(region).findByRole("textbox", { name: "Tu respuesta" })).toBeVisible();
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "Se arregló" })).not.toBeInTheDocument();
  });

  it("sends «Se arregló», shows «Se arregló.» at the bottom «Enviando» and brings «Tu respuesta» back, reading the request and the list again", async () => {
    let saved = false;
    const { sent, reads } = setup({
      detail: () => HttpResponse.json(saved ? { ...request, canConfirm: undefined, messages: [fixed] } : request),
      confirm: () => { saved = true; return HttpResponse.json(fixed, { status: 202 }); },
    });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await screen.findByRole("button", { name: "Actualizar" });
    const before = { ...reads };
    await user.click(within(await question(region)).getByRole("button", { name: "Se arregló" }));
    const box = await within(region).findByRole("textbox", { name: "Tu respuesta" });
    expect(sent).toEqual([{ fixed: true }]);
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    expect(messages(region).at(-1)).toHaveTextContent(/^Se arregló\.Vos ·\s*18:34\s*Enviando$/);
    await waitFor(() => expect(box).toHaveFocus());
    await waitFor(() => expect(reads.detail).toBeGreaterThan(before.detail));
    await waitFor(() => expect(reads.list).toBeGreaterThan(before.list));
    // The request stays «Resuelto».
    expect(within(region).getByText("Resuelto")).toBeVisible();
    expect(notice()).toBeNull();
  });

  it("says «Enviando…» on «Se arregló» while it is saved, with «Sigue pasando» off", async () => {
    setup({ confirm: async () => { await delay("infinite"); return HttpResponse.json(fixed, { status: 202 }); } });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const foot = await question(region);
    await user.click(within(foot).getByRole("button", { name: "Se arregló" }));
    expect(await within(foot).findByRole("button", { name: "Enviando…" })).toBeDisabled();
    expect(within(foot).getByRole("button", { name: "Sigue pasando" })).toBeDisabled();
  });

  it("changes the foot for what still happens, with its label, the box with the focus, «Cancelar» and «Enviar»", async () => {
    setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await user.click(within(await question(region)).getByRole("button", { name: "Sigue pasando" }));
    const box = within(region).getByRole("textbox", { name: "Qué sigue pasando" });
    expect(box).toHaveFocus();
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("textbox", { name: "Tu respuesta" })).not.toBeInTheDocument();
    const form = box.closest("form")!;
    expect(within(form).getAllByRole("button").map(button => button.textContent)).toEqual(["Cancelar", "Enviar"]);
  });

  it("«Cancelar» goes back to the question, with the focus on «Sigue pasando», without sending and leaving what was written", async () => {
    const { sent } = setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await user.click(within(await question(region)).getByRole("button", { name: "Sigue pasando" }));
    await user.type(within(region).getByRole("textbox", { name: "Qué sigue pasando" }), "Sigue sin guardar");
    await user.click(within(region).getByRole("button", { name: "Cancelar" }));
    const foot = await question(region);
    expect(within(foot).getByRole("button", { name: "Sigue pasando" })).toHaveFocus();
    expect(within(region).queryByRole("textbox", { name: "Qué sigue pasando" })).not.toBeInTheDocument();
    expect(sent).toHaveLength(0);
    // What was written goes with «Cancelar».
    await user.click(within(foot).getByRole("button", { name: "Sigue pasando" }));
    expect(within(region).getByRole("textbox", { name: "Qué sigue pasando" })).toHaveValue("");
  });

  it("requires what still happens: «Completá este dato.» when empty and the server's limit of 3.985 characters, without sending", async () => {
    const { sent } = setup();
    const user = userEvent.setup();
    const { region, box } = await stillHappens(user, "");
    expect(box).toHaveAccessibleDescription("Completá este dato.");
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(box).toHaveFocus();
    await user.paste("a".repeat(3986));
    expect(box).toHaveAccessibleDescription("Escribí hasta 3.985 caracteres.");
    await user.click(within(region).getByRole("button", { name: "Enviar" }));
    expect(sent).toHaveLength(0);
  });

  it("sends what still happens, shows «Sigue pasando. …» at the bottom «Enviando» with «Tu respuesta», and «Recibido» in the panel and its row once the back reopens it", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let saved = false;
    let reopened = false;
    const { sent, reads } = setup({
      detail: () => HttpResponse.json(!saved ? request : reopened
        ? { ...request, state: "received", canConfirm: undefined, messages: [{ ...stillHappening, state: "sent" }] }
        : { ...request, canConfirm: undefined, messages: [stillHappening] }),
      list: () => HttpResponse.json(row(reopened ? "received" : "resolved")),
      confirm: () => { saved = true; return HttpResponse.json(stillHappening, { status: 202 }); },
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await screen.findByRole("button", { name: "Actualizar" });
    expect(within(listRow()).getByText("Resuelto")).toBeVisible();
    await user.click(within(await question(region)).getByRole("button", { name: "Sigue pasando" }));
    await user.type(within(region).getByRole("textbox", { name: "Qué sigue pasando" }), "  Sigue sin guardar  ");
    const before = { ...reads };
    await user.click(within(region).getByRole("button", { name: "Enviar" }));
    const box = await within(region).findByRole("textbox", { name: "Tu respuesta" });
    // What goes is what was written, without the spaces around it.
    expect(sent).toEqual([{ fixed: false, text: "Sigue sin guardar" }]);
    expect(messages(region).at(-1)).toHaveTextContent(/^Sigue pasando\. Sigue sin guardarVos ·\s*18:34\s*Enviando$/);
    await waitFor(() => expect(box).toHaveFocus());
    await waitFor(() => expect(reads.list).toBeGreaterThan(before.list));
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    // The back reopens the ticket and the read every 2 s says it, in the panel and in its row.
    reopened = true;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(messages(region).at(-1)).toHaveTextContent(/^Sigue pasando\. Sigue sin guardarVos ·\s*18:34$/));
    await waitFor(() => expect(within(region).getByText("Recibido")).toBeVisible());
    await waitFor(() => expect(within(listRow()).getByText("Recibido")).toBeVisible());
  });

  it("says «Enviando…» on «Enviar» while it is saved, with «Cancelar» off and the text kept", async () => {
    setup({ confirm: async () => { await delay("infinite"); return HttpResponse.json(stillHappening, { status: 202 }); } });
    const user = userEvent.setup();
    const { region, box } = await stillHappens(user, "Sigue sin guardar");
    expect(await within(region).findByRole("button", { name: "Enviando…" })).toBeDisabled();
    expect(within(region).getByRole("button", { name: "Cancelar" })).toBeDisabled();
    expect(box).toHaveValue("Sigue sin guardar");
  });

  it("after a 409 reads the request again, the question goes away and the notice says why", async () => {
    const notDue = "Este pedido ya no espera tu confirmación.";
    let due = true;
    setup({
      detail: () => HttpResponse.json(due ? request : { ...request, canConfirm: undefined }),
      confirm: () => { due = false; return problem(409, "Helpdesk.Request.ConfirmationNotDue", notDue); },
    });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await user.click(within(await question(region)).getByRole("button", { name: "Se arregló" }));
    expect(await within(region).findByRole("textbox", { name: "Tu respuesta" })).toBeVisible();
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    await waitFor(() => expect(notice()).toHaveTextContent(notDue));
  });

  // AB-262: what was written in «Sigue pasando» is not lost when the question leaves before it is sent.
  it("after a 409 with something written, takes it to «Tu respuesta» with the focus, and the notice says why", async () => {
    const notDue = "Este pedido ya no espera tu confirmación.";
    let due = true;
    setup({
      detail: () => HttpResponse.json(due ? request : { ...request, canConfirm: undefined }),
      confirm: () => { due = false; return problem(409, "Helpdesk.Request.ConfirmationNotDue", notDue); },
    });
    const user = userEvent.setup();
    const { region } = await stillHappens(user, "Sigue sin guardar");
    const box = await within(region).findByRole("textbox", { name: "Tu respuesta" });
    expect(box).toHaveValue("Sigue sin guardar");
    await waitFor(() => expect(box).toHaveFocus());
    expect(within(region).queryByRole("textbox", { name: "Qué sigue pasando" })).not.toBeInTheDocument();
    await waitFor(() => expect(notice()).toHaveTextContent(notDue));
  });

  it("takes what is being written to «Tu respuesta» when a read brings the request without the question", async () => {
    let due = true;
    const { sent } = setup({ detail: () => HttpResponse.json(due ? request : { ...request, canConfirm: undefined }) });
    server.use(http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: due ? 0 : 1, syncing: false, lastSyncFailed: false })));
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await screen.findByRole("button", { name: "Actualizar" });
    await user.click(within(await question(region)).getByRole("button", { name: "Sigue pasando" }));
    await user.type(within(region).getByRole("textbox", { name: "Qué sigue pasando" }), "Sigue sin guardar");
    due = false;
    await user.click(screen.getByRole("button", { name: "Actualizar" }));
    const box = await within(region).findByRole("textbox", { name: "Tu respuesta" });
    expect(box).toHaveValue("Sigue sin guardar");
    await waitFor(() => expect(box).toHaveFocus());
    expect(sent).toHaveLength(0);
  });

  it("leaves «Tu respuesta» empty when the read after an uncertain failure shows «Sigue pasando» was saved", async () => {
    let saved = false;
    setup({
      detail: () => HttpResponse.json(saved ? { ...request, canConfirm: undefined, messages: [stillHappening] } : request),
      confirm: () => { saved = true; return HttpResponse.error(); },
    });
    const user = userEvent.setup();
    const { region } = await stillHappens(user, "Sigue sin guardar");
    expect(await within(region).findByRole("textbox", { name: "Tu respuesta" })).toHaveValue("");
    expect(messages(region).at(-1)).toHaveTextContent(/^Sigue pasando\. Sigue sin guardarVos/);
  });

  // AB-262: a page of the list that nobody looks at is not compared, so it does not read the lists again.
  it("compares the state only with the pages of the list in sight", async () => {
    setup();
    server.use(http.post("/api/helpdesk/refresh", async () => { await delay("infinite"); return HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false }); }));
    const hidden = helpdeskRequestsQueryKey({ page: 2, pageSize: 20 });
    queryClient.setQueryData(hidden, row("received"));
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await question(region);
    expect(queryClient.getQueryState(hidden)?.isInvalidated).toBe(false);
  });

  it("puts the error of a 400 under the box, keeping what was written, without a notice", async () => {
    const invalid = "El texto tiene caracteres que no se pueden guardar.";
    setup({ confirm: () => problem(400, "Validation.Failed", undefined, { text: [invalid] }) });
    const user = userEvent.setup();
    const { box } = await stillHappens(user, "Sigue sin guardar");
    await waitFor(() => expect(box).toHaveAccessibleDescription(invalid));
    expect(box).toHaveValue("Sigue sin guardar");
    expect(notice()).toBeNull();
  });

  it.each([
    ["a 500", () => problem(500, "Server.Unexpected"), new RegExp("Referencia: " + traceId)],
    ["a cut network", () => HttpResponse.error(), /^No pudimos confirmar el resultado/],
  ] as const)("after %s says it is uncertain, reads the request again and keeps what was written", async (_, fail, text) => {
    const { reads } = setup({ confirm: fail });
    const user = userEvent.setup();
    const { region, box, before } = await stillHappens(user, "Sigue sin guardar", reads);
    await waitFor(() => expect(notice()).toHaveTextContent(text));
    expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
    await waitFor(() => expect(reads.detail).toBeGreaterThan(before.detail));
    await waitFor(() => expect(within(region).getByRole("button", { name: "Enviar" })).toBeEnabled());
    expect(box).toHaveValue("Sigue sin guardar");
  });

  it("brings «Tu respuesta» when the read after an uncertain failure shows the answer was saved", async () => {
    let saved = false;
    setup({
      detail: () => HttpResponse.json(saved ? { ...request, canConfirm: undefined, messages: [fixed] } : request),
      confirm: () => { saved = true; return HttpResponse.error(); },
    });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    await user.click(within(await question(region)).getByRole("button", { name: "Se arregló" }));
    expect(await within(region).findByRole("textbox", { name: "Tu respuesta" })).toBeVisible();
    expect(messages(region).at(-1)).toHaveTextContent(/^Se arregló\.Vos ·\s*18:34\s*Enviando$/);
    expect(notice()).toHaveTextContent(/^No pudimos confirmar el resultado/);
  });
});
