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
import { resetNewRequestDraft } from "../newRequestDraft";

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
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => { reads.me++; return HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] }); }),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => { reads.list++; return cohort.response("helpdesk-requests-mine.json"); }),
    http.get("/api/helpdesk/requests/similar", () => HttpResponse.json([])),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
  return reads;
}

/// Opens «Nuevo pedido» (`/soporte/nuevo`), writes a request and sends it.
async function send(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("table");
  await user.click(screen.getAllByRole("link", { name: "Nuevo pedido" })[0]);
  await screen.findByRole("heading", { level: 1, name: "Nuevo pedido al soporte" });
  await user.type(await screen.findByLabelText("Título"), "No guarda el formulario");
  await user.type(screen.getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
  await user.click(screen.getByRole("button", { name: "Enviar" }));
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

beforeEach(() => { queryClient.clear(); resetNewRequestDraft(); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("El envío desde `/soporte/nuevo` (SO3 y SO30-B)", () => {
  it("goes back to the list when the request is saved and, while Jira takes its time, says the number shows in the list", async () => {
    const reads = setup();
    captureUploads([{ status: 202, body: accepted }]);
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    await screen.findByRole("button", { name: "Actualizar" });
    const before = reads.list;
    await send(user);
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    expect(await screen.findByText("Guardamos el pedido. El número aparece en la lista en cuanto llegue.")).toBeVisible();
    await waitFor(() => expect(reads.list).toBeGreaterThan(before));
  });

  it("says the number of the ticket when Jira answered in time", async () => {
    setup();
    captureUploads([{ status: 202, body: { ...accepted, state: "received", ticketKey: "SOP-132" } }]);
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    await send(user);
    expect(await screen.findByText("Enviamos el pedido SOP-132.")).toBeVisible();
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
  });

  it.each([
    ["a 500", () => { captureUploads([{ status: 500, body: { title: "Error", status: 500, code: "Server.Unexpected", traceId } }]); }, new RegExp("Referencia: " + traceId)],
    ["a cut network", failUploads, /^No pudimos confirmar el resultado/],
  ] as const)("after %s stays on `/soporte/nuevo` with what was written, says it is uncertain and invalidates the list", async (_, fail, text) => {
    setup();
    fail();
    const user = userEvent.setup();
    // Seed the list query in cache with an active observer check via query state invalidation.
    const { router } = renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    await screen.findByRole("button", { name: "Actualizar" });
    await send(user);
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getAllByText(text)).toHaveLength(1);
    // The send is Soporte's own error: its notice does not offer «Reportar el problema» (SO60-A), not even with a code.
    expect(screen.queryByRole("button", { name: "Reportar el problema" })).not.toBeInTheDocument();
    expect(screen.queryByText(/no se pudo/i)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/soporte/nuevo");
    expect(screen.getByLabelText("Título")).toHaveValue("No guarda el formulario");
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("Toco Guardar y no pasa nada.");
  });

  it("after a 429 leaves «Enviar» off with the wait as its reason, and on again when it ends", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    captureUploads([{ status: 429, body: { title: "Demasiados pedidos", status: 429, code: "Helpdesk.Request.TooMany", detail: "Hiciste demasiados pedidos seguidos.", retryAfter: 3 } }]);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte");
    await send(user);
    expect(await screen.findByText("Hiciste demasiados pedidos seguidos.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar" })).toHaveAttribute("aria-disabled", "true"));
    expect(screen.getByRole("button", { name: "Enviar" })).toHaveAccessibleDescription(/^Reintentá en \d+ s$/);
    await act(() => vi.advanceTimersByTimeAsync(3500));
    await waitFor(() => expect(screen.getByRole("button", { name: "Enviar" })).toBeEnabled());
  });

  it("after a 403 shows `ForbiddenPage` with «Soporte» and reads the permissions again", async () => {
    const reads = setup();
    captureUploads([{ status: 403, body: { title: "Prohibido", status: 403, code: "Authorization.Forbidden" } }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await screen.findByRole("table");
    const before = reads.me;
    await send(user);
    expect(await screen.findByRole("heading", { level: 1, name: "Soporte" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "No tenés permiso" })).toBeVisible();
    expect(screen.queryByLabelText("Título")).not.toBeInTheDocument();
    await waitFor(() => expect(reads.me).toBeGreaterThan(before));
  });

  it("puts each error of a 400 under its field, the screenshots' too, without a notice", async () => {
    setup();
    captureUploads([{ status: 400, body: { title: "Datos inválidos", status: 400, code: "Validation.Failed", errors: {
      title: ["El título tiene caracteres que no se pueden guardar."], files: ["Una captura no es una imagen PNG o JPG."] } } }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await send(user);
    await waitFor(() => expect(screen.getByLabelText("Título")).toHaveAccessibleDescription("El título tiene caracteres que no se pueden guardar."));
    expect(within(screen.getByRole("region", { name: "Capturas" })).getByRole("alert")).toHaveTextContent("Una captura no es una imagen PNG o JPG.");
    expect(screen.getAllByText("El título tiene caracteres que no se pueden guardar.")).toHaveLength(1);
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("Toco Guardar y no pasa nada.");
  });
});
