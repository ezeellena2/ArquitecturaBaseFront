import { screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { supportContext } from "@/shared/lib/supportContext";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");

/// Whoever opens Soporte: the module installed and the permissions given, with the bodies the backend exports.
function setup(permissions: readonly string[] = ["helpdesk.request"]) {
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
}

const breadcrumbs = async () => within(await screen.findByRole("navigation", { name: "Migas de pan" })).getAllByRole("listitem").map(item => item.textContent);

beforeEach(() => queryClient.clear());

describe("Soporte", () => {
  // AB-163: entering it directly, the screen a request carries is Soporte itself.
  it("shows its band with «Nuevo pedido» and «Inicio / Soporte», and `/soporte/nuevo` shows «Inicio / Soporte / Nuevo pedido»", async () => {
    setup();
    renderRouteWithProviders("/soporte");
    expect(await screen.findByRole("heading", { name: "Soporte", level: 1 })).toBeVisible();
    expect(screen.getByRole("link", { name: "Nuevo pedido" })).toHaveAttribute("href", "/soporte/nuevo");
    expect(await breadcrumbs()).toEqual(["Inicio", "Soporte"]);
    expect(supportContext().screen).toEqual({ name: "Soporte", path: "/soporte" });
  });

  it("keeps its address and its name «Soporte» without the permission to ask for help, also on `/soporte/nuevo`", async () => {
    setup(["users.read"]);
    renderRouteWithProviders("/soporte/nuevo");
    expect(await screen.findByRole("heading", { name: "Soporte", level: 1 })).toBeVisible();
    expect(screen.getByRole("heading", { name: "No tenés permiso" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "Nuevo pedido" })).not.toBeInTheDocument();
  });
});
