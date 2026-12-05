import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { currentUserQueryKey } from "@/auth/useCurrentUser";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { problemReporter } from "@/shared/lib/reportProblem";
import { rememberTraceId } from "@/shared/lib/supportContext";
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
    http.get("/api/users/filter-counts", () => HttpResponse.json({ status: { all: 0, active: 0, inactive: 0 }, roles: [], createdWithin: [] })),
    http.post("/api/helpdesk/refresh", () => new HttpResponse(null, { status: 204 })),
    http.get("/api/helpdesk/requests/similar", () => HttpResponse.json([])),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
}

const definition = (zone: HTMLElement, term: string) => within(zone).getAllByRole("term").find(item => item.textContent === term)?.nextElementSibling?.textContent;
const notice = () => screen.findByText(unexpected);
const reportButton = () => screen.queryByRole("button", { name: "Reportar el problema" });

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
    await queryClient.invalidateQueries({ queryKey: currentUserQueryKey });
    await waitFor(() => expect(problemReporter()).toBeNull());
  });
});
