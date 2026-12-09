import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { rememberScreen, rememberTraceId } from "@/shared/lib/supportContext";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { captureUploads } from "@/test/mocks/xhrUpload";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskLimits, HelpdeskRequestPage } from "../api/helpdesk";
import { resetNewRequestDraft } from "../newRequestDraft";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const emptyPage: HelpdeskRequestPage = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };

/// Whoever opens Soporte, with the bodies the backend exports; `list` answers each read of the list instead.
function setup({ list, limits }: { list?: () => HelpdeskRequestPage; limits?: Partial<HelpdeskLimits> } = {}) {
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => list ? HttpResponse.json(list()) : cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/requests/similar", () => HttpResponse.json([])),
    http.get("/api/helpdesk/limits", () => limits ? HttpResponse.json({ ...(cohort.json("helpdesk-limits.json") as HelpdeskLimits), ...limits }) : cohort.response("helpdesk-limits.json")),
  );
}

async function openFromBand(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("table");
  await user.click(screen.getAllByRole("link", { name: "Nuevo pedido" })[0]);
  await screen.findByRole("heading", { level: 1, name: "Nuevo pedido al soporte" });
  await screen.findByRole("button", { name: "Tipo Problema" });
}

/// The piece to choose opens with the keyboard, like the other Radix lists in the tests, and a click chooses.
async function choose(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await act(async () => { trigger.focus(); });
  await user.keyboard("{Enter}");
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}

const breadcrumbs = async () => within(await screen.findByRole("navigation", { name: "Migas de pan" })).getAllByRole("listitem").map(item => item.textContent);
const terms = (zone: HTMLElement) => within(zone).getAllByRole("term").map(term => term.textContent);
const definition = (zone: HTMLElement, term: string) => within(zone).getAllByRole("term").find(item => item.textContent === term)?.nextElementSibling?.textContent;
const picker = () => document.querySelector<HTMLInputElement>('input[type="file"][accept*="image/png"]')!;

beforeEach(() => {
  queryClient.clear();
  resetNewRequestDraft();
  // jsdom has no object URLs: the thumbnail of a capture gets a fake one.
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:capture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Nuevo pedido, pantalla propia (SO30-B)", () => {
  // The register lives in memory for the whole run of this file: this test goes first, before any error is remembered.
  it("opens `/soporte/nuevo` with its breadcrumbs and its three zones, sends the request in multipart and goes back to the list", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    rememberScreen("Respuestas", "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas?search=x");
    const { router } = renderRouteWithProviders("/soporte?type=problem&pageSize=20");
    await openFromBand(user);
    expect(router.state.location.pathname).toBe("/soporte/nuevo");
    expect(await breadcrumbs()).toEqual(["Inicio", "Soporte", "Nuevo pedido"]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(screen.getByRole("region", { name: "El pedido" })).toBeVisible();
    const capturesZone = screen.getByRole("region", { name: "Capturas" });
    const sentZone = screen.getByRole("region", { name: "Lo que le llega al soporte" });
    expect(terms(sentZone)).toEqual(["Le llega a", "Tu nombre", "Tu correo", "Pantalla", "Versión"]);
    expect(definition(sentZone, "Le llega a")).toBe("Soporte de la app");
    expect(definition(sentZone, "Tu nombre")).toBe("Ana");
    expect(definition(sentZone, "Tu correo")).toBe("ana@example.com");
    expect(definition(sentZone, "Pantalla")).toBe("Respuestas");
    expect(definition(sentZone, "Versión")).toBe((cohort.json("helpdesk-limits.json") as HelpdeskLimits).version);

    await user.type(screen.getByLabelText("Título"), "No guarda el formulario");
    await user.type(screen.getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
    await user.upload(picker(), new File(["capture"], "pantalla.png", { type: "image/png" }));
    expect(within(capturesZone).getByRole("img", { name: "pantalla.png" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(1));
    const body = sends[0].body;
    expect(sends[0].url).toBe("/api/helpdesk/requests");
    expect([...body.keys()]).toEqual(["type", "title", "description", "screenName", "screenPath", "files"]);
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== "files"))).toEqual({ type: "problem", title: "No guarda el formulario",
      description: "Toco Guardar y no pasa nada.", screenName: "Respuestas", screenPath: "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas" });
    expect((body.get("files") as File).name).toBe("pantalla.png");
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    expect(router.state.location.search).toBe("?type=problem&pageSize=20");
  });

  it("carries the traceId of the last error, and says it in «Último error»", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    rememberTraceId(traceId);
    renderRouteWithProviders("/soporte");
    await openFromBand(user);
    const sentZone = screen.getByRole("region", { name: "Lo que le llega al soporte" });
    expect(terms(sentZone)).toEqual(["Le llega a", "Tu nombre", "Tu correo", "Pantalla", "Versión", "Último error"]);
    expect(definition(sentZone, "Último error")).toBe(traceId);
    await choose(user, screen.getByRole("button", { name: "Tipo Problema" }), "Mejora");
    await user.type(screen.getByLabelText("Título"), "Exportar a planilla");
    await user.type(screen.getByLabelText("Qué necesitás"), "Bajar la lista en una planilla.");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].body.get("type")).toBe("improvement");
    expect(sends[0].body.get("lastTraceId")).toBe(traceId);
  });

  it("opens with the focus on «Tipo», at «Problema», and names the description by the type", async () => {
    setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/nuevo");
    const type = await screen.findByRole("button", { name: "Tipo Problema" });
    await waitFor(() => expect(type).toHaveFocus());
    expect(screen.getByLabelText("Qué pasó")).toBeVisible();
    // The title goes in one line and without a placeholder, as the description.
    expect(screen.getByLabelText("Título").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Título")).not.toHaveAttribute("placeholder");
    expect(screen.getByLabelText("Qué pasó")).not.toHaveAttribute("placeholder");
    await choose(user, type, "Mejora");
    expect(await screen.findByLabelText("Qué necesitás")).toBeVisible();
    expect(screen.queryByLabelText("Qué pasó")).not.toBeInTheDocument();
  });

  it("checks on sending: what is missing says «Completá este dato.» under its field, without calling the server", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/nuevo");
    await screen.findByRole("button", { name: "Tipo Problema" });
    const send = screen.getByRole("button", { name: "Enviar" });
    expect(send).toBeEnabled();
    await user.click(send);
    expect(screen.getByLabelText("Título")).toHaveAccessibleDescription("Completá este dato.");
    expect(screen.getByLabelText("Qué pasó")).toHaveAccessibleDescription("Completá este dato.");
    expect(screen.getByLabelText("Título")).toHaveFocus();
    expect(sends).toHaveLength(0);
  });

  it("marks a title or a description longer than the server takes, with its numbers", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/nuevo");
    await screen.findByRole("button", { name: "Tipo Problema" });
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "x".repeat(121) } });
    fireEvent.change(screen.getByLabelText("Qué pasó"), { target: { value: "x".repeat(4001) } });
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(screen.getByLabelText("Título")).toHaveAccessibleDescription("Escribí hasta 120 caracteres.");
    expect(screen.getByLabelText("Qué pasó")).toHaveAccessibleDescription("Escribí hasta 4.000 caracteres.");
    expect(sends).toHaveLength(0);
  });

  it("leaves «Adjuntar» off with its reason when the installation keeps no screenshots", async () => {
    setup({ limits: { maxCaptures: 0 } });
    renderRouteWithProviders("/soporte/nuevo");
    const attach = await screen.findByRole("button", { name: "Adjuntar" });
    expect(attach).toHaveAttribute("aria-disabled", "true");
    expect(attach).toHaveAccessibleDescription("Esta instalación no guarda capturas.");
  });

  it("keeps what was loaded in memory when going to another screen, and clears it on «Cancelar» without asking", async () => {
    setup();
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    await openFromBand(user);
    await user.type(screen.getByLabelText("Título"), "Algo sin enviar");
    await user.type(screen.getByLabelText("Qué pasó"), "Detalle que queda en memoria.");
    await user.upload(picker(), new File(["capture"], "captura.png", { type: "image/png" }));

    // Leaving through the breadcrumbs keeps the draft in memory without a confirmation dialog.
    await user.click(within(await screen.findByRole("navigation", { name: "Migas de pan" })).getByRole("link", { name: "Soporte" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Soporte" })).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    // Coming back restores everything.
    await openFromBand(user);
    expect(screen.getByLabelText("Título")).toHaveValue("Algo sin enviar");
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("Detalle que queda en memoria.");
    expect(screen.getByRole("img", { name: "captura.png" })).toBeVisible();

    // «Cancelar» goes back to the previous screen and clears the draft.
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    await openFromBand(user);
    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("");
  });

  it("opens from the empty list too and returns to «Mis pedidos» after sending, or to the screen of a reported error", async () => {
    const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
    const sends = captureUploads([
      { status: 202, body: cohort.json("helpdesk-request-accepted.json") },
      { status: 202, body: cohort.json("helpdesk-request-accepted.json") },
    ]);
    setup({ list: () => sends.length > 0 ? mine : emptyPage });
    server.use(http.get("/api/users", () => HttpResponse.json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false })));
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte");
    await screen.findByRole("heading", { name: "Todavía no le pediste nada al soporte" });
    await screen.findByRole("button", { name: "Actualizar" });
    const [, empty] = screen.getAllByRole("link", { name: "Nuevo pedido" });
    await user.click(empty);
    await user.type(await screen.findByLabelText("Título"), "No guarda el formulario");
    await user.type(screen.getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    expect(sends).toHaveLength(1);
    await screen.findByRole("table");

    // «Reportar el problema» (JT38 / SO60-A): opens `/soporte/nuevo` with «Problema», that screen and that traceId, and Cancelar goes back to it.
    const reportTraceId = "00-11111111111111111111111111111111-2222222222222222-01";
    await act(() => router.navigate("/soporte/nuevo", {
      state: { returnTo: "/soporte?scope=all", type: "problem", screen: { name: "Usuarios", path: "/usuarios" }, lastTraceId: reportTraceId },
    }));
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(definition(sentZone, "Pantalla")).toBe("Usuarios");
    expect(definition(sentZone, "Último error")).toBe(reportTraceId);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/soporte?scope=all&pageSize=20"));
  });
});

// «Último error» depends on what this file already remembered: these tests look at the rows from «Le llega a» on.
describe("«Lo ordena» in what reaches the support (SO50-A)", () => {
  it("adds «Lo ordena» with «La IA de la app» right after «Le llega a» when the installation sorts the requests with its AI", async () => {
    setup({ limits: { classifies: true } });
    renderRouteWithProviders("/soporte/nuevo");
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(terms(sentZone).slice(0, 3)).toEqual(["Le llega a", "Lo ordena", "Tu nombre"]);
    expect(definition(sentZone, "Lo ordena")).toBe("La IA de la app");
  });

  it("leaves what reaches the support as before when the limits come without `classifies`", async () => {
    setup();
    renderRouteWithProviders("/soporte/nuevo");
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(terms(sentZone).slice(0, 2)).toEqual(["Le llega a", "Tu nombre"]);
    expect(terms(sentZone)).not.toContain("Lo ordena");
    expect(within(sentZone).queryByText("La IA de la app")).not.toBeInTheDocument();
  });
});
