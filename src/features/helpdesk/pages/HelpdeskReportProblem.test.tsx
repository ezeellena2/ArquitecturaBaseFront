import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentUserQueryKeyRoot } from "@/auth/useCurrentUser";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { problemReporter } from "@/shared/lib/reportProblem";
import { rememberScreen, rememberTraceId } from "@/shared/lib/supportContext";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { resetNewRequestDraft } from "../newRequestDraft";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const unexpected = `Ocurrió un error inesperado. Si el problema continúa, informá el código ${traceId}.`;

/// Whoever reads «Usuarios», where the list fails with a 5xx and its code (the notice of a read, SO60-A). `installed` and
/// `permissions` say whether Soporte is on and whether the person can ask for help.
function setup({ installed = true, permissions = ["users.read", "helpdesk.request"] }: { installed?: boolean; permissions?: readonly string[] } = {}) {
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: installed ? ["helpdesk"] : [] })),
    http.get("/api/users", () => HttpResponse.json({ title: "Error", status: 500, code: "General.Unexpected", traceId }, { status: 500 })),
    http.get("/api/users/filter-counts", () => HttpResponse.json({ roles: [], createdWithin: [] })),
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/helpdesk/requests/similar", () => HttpResponse.json([])),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
}

const definition = (zone: HTMLElement, term: string) => within(zone).getAllByRole("term").find(item => item.textContent === term)?.nextElementSibling?.textContent;
const notice = () => screen.findByText(unexpected);
const reportButton = () => screen.queryByRole("button", { name: "Reportar el problema" });
/// Touches «Reportar el problema» without moving the focus: when the control that had it left the page, jsdom passes the document
/// as `relatedTarget`, and sonner, which keeps it to give the focus back, fails with it. A browser passes null.
const touch = (button: HTMLElement) => act(() => { fireEvent.click(button); });
const address = (router: { state: { location: { pathname: string; search: string } } }) => router.state.location.pathname + router.state.location.search;

/// The piece to choose opens with the keyboard, like the other Radix lists in the tests, and a click chooses.
async function choose(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await act(async () => { trigger.focus(); });
  await user.keyboard("{Enter}");
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}

beforeEach(() => {
  queryClient.clear();
  resetNewRequestDraft();
});
afterEach(() => vi.restoreAllMocks());

describe("«Reportar el problema» (SO60-A)", () => {
  it("takes the notice's code to «Nuevo pedido» with «Problema» and the screen of the error, and Cancelar goes back to it", async () => {
    setup();
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/usuarios?search=ana");
    await notice();
    const report = await screen.findByRole("button", { name: "Reportar el problema" });
    // Another error after the notice does not change the code that travels: it is the notice's.
    rememberTraceId("00-11111111111111111111111111111111-2222222222222222-01");

    await user.click(report);
    expect(await screen.findByRole("heading", { level: 1, name: "Nuevo pedido al soporte" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/soporte/nuevo");
    await waitFor(() => expect(screen.queryByText(unexpected)).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Tipo Problema" })).toBeVisible();
    expect(screen.getByLabelText("Título")).toHaveValue("");
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("");
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(definition(sentZone, "Pantalla")).toBe("Usuarios");
    expect(definition(sentZone, "Último error")).toBe(traceId);

    // Back to the address of the error, as the list had left it.
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/usuarios?search=ana&pageSize=20"));
  });

  it.each([
    ["Soporte off", { installed: false }],
    ["the permission to ask for help", { permissions: ["users.read"] }],
  ] as const)("offers nothing without %s", async (_, options) => {
    setup(options);
    renderRouteWithProviders("/usuarios");
    await notice();
    expect(reportButton()).not.toBeInTheDocument();
    expect(problemReporter()).toBeNull();
  });

  it("clears what it registered when the person can no longer ask for help", async () => {
    setup();
    renderRouteWithProviders("/usuarios");
    await screen.findByRole("button", { name: "Reportar el problema" });
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.read"] })));
    await queryClient.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
    await waitFor(() => expect(problemReporter()).toBeNull());
  });

  // AB-262: the click asks who reports when it happens; a notice that was already open does not open «Nuevo pedido».
  it("does nothing from a notice already open once the person can no longer ask for help", async () => {
    setup();
    const { router } = renderRouteWithProviders("/usuarios");
    const report = await screen.findByRole("button", { name: "Reportar el problema" });
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.read"] })));
    await queryClient.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
    await waitFor(() => expect(problemReporter()).toBeNull());
    await touch(report);
    expect(router.state.location.pathname).toBe("/usuarios");
    expect(screen.queryByRole("heading", { level: 1, name: "Nuevo pedido al soporte" })).not.toBeInTheDocument();
  });

  // AB-262: «Pantalla» is the screen of the error, taken with the notice, also when the error happens inside Soporte.
  it("names «Soporte» as the screen when the error happens inside Soporte, and Cancelar goes back there", async () => {
    setup();
    server.use(http.get("/api/helpdesk/requests", () => HttpResponse.json({ title: "Error", status: 500, code: "General.Unexpected", traceId }, { status: 500 })));
    const user = userEvent.setup();
    // The person was on «Usuarios» before entering Soporte.
    rememberScreen("Usuarios", "/usuarios");
    const { router } = renderRouteWithProviders("/soporte?type=problem");
    await notice();

    await touch(await screen.findByRole("button", { name: "Reportar el problema" }));
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(definition(sentZone, "Pantalla")).toBe("Soporte");
    expect(definition(sentZone, "Último error")).toBe(traceId);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    expect(new URLSearchParams(router.state.location.search).get("type")).toBe("problem");
  });

  // AB-262: a half-written draft is not lost: it keeps its type, its title and its text, and only adds the code and the screen.
  it("keeps a half-written draft as it is, with its type, and adds the notice's code and the screen of the error", async () => {
    setup();
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders("/soporte/nuevo");
    await choose(user, await screen.findByRole("button", { name: "Tipo Problema" }), "Mejora");
    await user.type(screen.getByLabelText("Título"), "Exportar a planilla");
    await user.type(screen.getByLabelText("Qué necesitás"), "Bajar la lista en una planilla.");
    await act(() => router.navigate("/usuarios?search=ana"));
    await notice();

    await touch(await screen.findByRole("button", { name: "Reportar el problema" }));
    expect(await screen.findByRole("button", { name: "Tipo Mejora" })).toBeVisible();
    expect(screen.getByLabelText("Título")).toHaveValue("Exportar a planilla");
    expect(screen.getByLabelText("Qué necesitás")).toHaveValue("Bajar la lista en una planilla.");
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(definition(sentZone, "Pantalla")).toBe("Usuarios");
    expect(definition(sentZone, "Último error")).toBe(traceId);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(address(router)).toMatch(/^\/usuarios\?search=ana/));
  });

  // AB-406: the browser keeps the state of an address; someone else who signs in and goes back must not see the first one's error.
  it("ignores the error that another account was reporting", async () => {
    setup();
    renderRouteWithProviders("/soporte/nuevo", { state: { type: "problem", lastTraceId: "another-trace", screen: { name: "Compras", path: "/compras" }, userId: "another-account" } });
    const sentZone = await screen.findByRole("region", { name: "Lo que le llega al soporte" });
    expect(sentZone).not.toHaveTextContent("another-trace");
    expect(sentZone).not.toHaveTextContent("Compras");
  });
});
