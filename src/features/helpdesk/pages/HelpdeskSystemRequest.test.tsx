import { screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskRequestDetail, HelpdeskRequestPage } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
/// A failure the app logged by itself, as the backend exports it: resolved, with «Volvió a pasar» still «Enviando» (SO62-A).
const system = cohort.json("helpdesk-request-detail-system.json") as HelpdeskRequestDetail;
/// Its row in «De todos», which is the only list that brings it.
const all = cohort.json("helpdesk-requests-all-system.json") as HelpdeskRequestPage;
const [row] = all.items;

/// Whoever reads the requests of the company opens Soporte in «De todos». `detail` answers each read of a request.
function setup({ culture = "es", detail }: { culture?: "es" | "en"; detail?: () => Response } = {}) {
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, culture, permissions: ["helpdesk.request", "helpdesk.readall"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: culture,
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-all-system.json")),
    http.get("/api/helpdesk/requests/:id", () => detail ? detail() : cohort.response("helpdesk-request-detail-system.json")),
  );
}

const panel = (name = "Pedido") => screen.findByRole("region", { name });
const messages = (region: HTMLElement, name = "Conversación") => within(within(region).getByLabelText(name)).getAllByRole("article");
const requesterCell = async () => {
  const table = await screen.findByRole("table");
  return within(within(table).getByRole("row", { name: new RegExp(row!.title) })).getAllByRole("cell");
};

beforeEach(() => { queryClient.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("The «Sistema» request (SO62-A)", () => {
  it("says «Sistema» in grey in «Pidió» of its row in «De todos», without the dot of what is new", async () => {
    setup();
    renderRouteWithProviders("/soporte?scope=all");
    const cells = await requesterCell();
    expect(cells[4]).toHaveTextContent(row!.title);
    expect(cells[5]).toHaveTextContent(/^Sistema$/);
    expect(within(cells[5]!).getByText("Sistema")).toHaveClass("text-[var(--color-content-muted)]");
    expect(within(cells[0]!).queryByRole("img", { name: "Con novedades" })).not.toBeInTheDocument();
  });

  it("puts «Sistema» in the grey line and the description on the right, in grey, one line each, with «Sistema» under it", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + system.id + "?scope=all");
    const region = await panel();
    expect(await within(region).findByText(`${system.ticketKey} · Problema · Sistema · 05/12/2026, 18:34`)).toBeVisible();
    const [request] = messages(region);
    expect(request).toHaveAttribute("data-direction", "outgoing");
    expect(request).toHaveAttribute("data-tone", "neutral");
    // Dónde, Falla, Código and Versión, each in its line, as the backend wrote them.
    expect(system.description.split("\n")).toHaveLength(4);
    expect(within(request!).getByText((_, element) => element?.tagName === "P" && element.textContent === system.description)).toBeVisible();
    expect(request).toHaveTextContent(/Sistema ·\s*18:34$/);
  });

  it("puts «Volvió a pasar» on the right, in grey, with «Sistema» under it", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + system.id + "?scope=all");
    const region = await panel();
    await within(region).findByText(`${system.ticketKey} · Problema · Sistema · 05/12/2026, 18:34`);
    const recurred = messages(region).at(-1)!;
    expect(recurred).toHaveAttribute("data-direction", "outgoing");
    expect(recurred).toHaveAttribute("data-tone", "neutral");
    expect(recurred).toHaveTextContent(new RegExp(`^${system.messages[0]!.text}Sistema ·\\s*18:34\\s*Enviando$`));
  });

  it("has neither «Tu respuesta» nor «¿Se arregló?» nor «A mí también me pasa»", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + system.id + "?scope=all");
    const region = await panel();
    await within(region).findByText(`${system.ticketKey} · Problema · Sistema · 05/12/2026, 18:34`);
    expect(within(region).queryByRole("textbox", { name: "Tu respuesta" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("group", { name: "¿Se arregló?" })).not.toBeInTheDocument();
    expect(within(region).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument();
  });

  it("keeps the green of a person for a request somebody asked", async () => {
    setup({ detail: () => cohort.response("helpdesk-request-detail-confirm.json") });
    const request = cohort.json("helpdesk-request-detail-confirm.json") as HelpdeskRequestDetail;
    renderRouteWithProviders("/soporte/" + request.id);
    const region = await panel();
    const [first] = await within(region).findAllByRole("article");
    expect(first).toHaveAttribute("data-direction", "outgoing");
    expect(first).not.toHaveAttribute("data-tone");
    expect(first).toHaveTextContent(/Vos ·\s*18:34$/);
  });

  it("says «System» in English, in the row and in the panel", async () => {
    setup({ culture: "en" });
    renderRouteWithProviders("/soporte/" + system.id + "?scope=all");
    const region = await panel("Request");
    expect(await within(region).findByText(`${system.ticketKey} · Problem · System · 12/05/2026, 6:34 PM`)).toBeVisible();
    expect(messages(region, "Conversation")[0]).toHaveTextContent(/System ·\s*6:34 PM$/);
    expect((await requesterCell())[5]).toHaveTextContent(/^System$/);
  });
});
