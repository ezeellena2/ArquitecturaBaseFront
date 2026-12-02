import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { captureUploads } from "@/test/mocks/xhrUpload";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskRequest } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const accepted = cohort.json("helpdesk-request-accepted.json") as HelpdeskRequest;
const traceId = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";

/// Whoever opens Soporte; each read of the list and of the permissions is counted.
function setup() {
  const reads = { list: 0, me: 0 };
  server.use(
    http.post("/api/helpdesk/refresh", () => new HttpResponse(null, { status: 204 })),
    http.get("/api/me", () => { reads.me++; return HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] }); }),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => { reads.list++; return cohort.response("helpdesk-requests-mine.json"); }),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
  return reads;
}

/// Opens «Nuevo pedido», writes a request and sends it.
async function send(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("table");
  await user.click(screen.getAllByRole("button", { name: "Nuevo pedido" })[0]);
  const dialog = await screen.findByRole("dialog", { name: "Nuevo pedido al soporte" });
  await user.type(await within(dialog).findByLabelText("Título"), "No guarda el formulario");
  await user.type(within(dialog).getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
  await user.click(within(dialog).getByRole("button", { name: "Enviar" }));
  return dialog;
}

/// An upload that never reaches the server.
function failUploads() {
  class FailingXhr {
    upload = { onprogress: null };
    onload: (() => void) | null = null; onerror: (() => void) | null = null; onabort: (() => void) | null = null;
    open() {}
    setRequestHeader() {}
    abort() { this.onabort?.(); }
    getAllResponseHeaders() { return ""; }
    send() { setTimeout(() => this.onerror?.(), 0); }
  }
  vi.stubGlobal("XMLHttpRequest", FailingXhr);
}

beforeEach(() => queryClient.clear());
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("El envío (SO3)", () => {
  it("closes when the request is saved and, while Jira takes its time, says the number shows in the list", async () => {
    const reads = setup();
    captureUploads([{ status: 202, body: accepted }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    // After the question to Jira of the opening and the read that follows it.
    await screen.findByRole("button", { name: "Actualizar" });
    const before = reads.list;
    await send(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Guardamos el pedido. El número aparece en la lista en cuanto llegue.")).toBeVisible();
    expect(reads.list).toBeGreaterThan(before);
  });

  it("says the number of the ticket when Jira answered in time", async () => {
    setup();
    captureUploads([{ status: 202, body: { ...accepted, state: "received", ticketKey: "SOP-132" } }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await send(user);
    expect(await screen.findByText("Enviamos el pedido SOP-132.")).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    ["a 500", () => { captureUploads([{ status: 500, body: { title: "Error", status: 500, code: "Server.Unexpected", traceId } }]); }, new RegExp("Referencia: " + traceId)],
    ["a cut network", failUploads, /^No pudimos confirmar el resultado/],
  ] as const)("after %s keeps the dialog with what was written, says it is uncertain and reads the list again", async (_, fail, text) => {
    const reads = setup();
    fail();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    await screen.findByRole("button", { name: "Actualizar" });
    const before = reads.list;
    const dialog = await send(user);
    // With the dialog open the notice lives in its host of the top layer, which jsdom keeps hidden: the scenes see it.
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getAllByText(text)).toHaveLength(1);
    // Uncertain: it never says it could not be done.
    expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("Título")).toHaveValue("No guarda el formulario");
    expect(within(dialog).getByLabelText("Qué pasó")).toHaveValue("Toco Guardar y no pasa nada.");
    await waitFor(() => expect(reads.list).toBeGreaterThan(before));
  });

  it("after a 429 leaves «Enviar» off with the wait as its reason, and on again when it ends", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    captureUploads([{ status: 429, body: { title: "Demasiados pedidos", status: 429, code: "Helpdesk.Request.TooMany", detail: "Hiciste demasiados pedidos seguidos.", retryAfter: 3 } }]);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte");
    const dialog = await send(user);
    expect(await screen.findByText("Hiciste demasiados pedidos seguidos.")).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar" })).toHaveAttribute("aria-disabled", "true"));
    expect(within(dialog).getByRole("button", { name: "Enviar" })).toHaveAccessibleDescription(/^Reintentá en \d+ s$/);
    await act(() => vi.advanceTimersByTimeAsync(3500));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar" })).toBeEnabled());
  });

  it("after a 403 shows «No tenés permiso» inside the dialog and reads the permissions again", async () => {
    const reads = setup();
    captureUploads([{ status: 403, body: { title: "Prohibido", status: 403, code: "Authorization.Forbidden" } }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    const before = reads.me;
    const dialog = await send(user);
    expect(await within(dialog).findByRole("heading", { name: "No tenés permiso" })).toBeVisible();
    expect(within(dialog).queryByLabelText("Título")).not.toBeInTheDocument();
    await waitFor(() => expect(reads.me).toBeGreaterThan(before));
  });

  it("puts each error of a 400 under its field, the screenshots' too, without a notice", async () => {
    setup();
    captureUploads([{ status: 400, body: { title: "Datos inválidos", status: 400, code: "Validation.Failed", errors: {
      title: ["El título tiene caracteres que no se pueden guardar."], files: ["Una captura no es una imagen PNG o JPG."] } } }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await send(user);
    await waitFor(() => expect(within(dialog).getByLabelText("Título")).toHaveAccessibleDescription("El título tiene caracteres que no se pueden guardar."));
    expect(within(dialog).getByRole("group", { name: "Capturas" })).toHaveAccessibleDescription("Una captura no es una imagen PNG o JPG.");
    expect(screen.getAllByText("El título tiene caracteres que no se pueden guardar.")).toHaveLength(1);
    expect(within(dialog).getByLabelText("Qué pasó")).toHaveValue("Toco Guardar y no pasa nada.");
  });
});
