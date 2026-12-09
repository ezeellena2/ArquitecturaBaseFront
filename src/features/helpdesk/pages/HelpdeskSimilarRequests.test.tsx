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
import type { HelpdeskRequestDetail, HelpdeskSimilarRequest } from "../api/helpdesk";
import { resetNewRequestDraft } from "../newRequestDraft";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const exportedSimilar = cohort.json("helpdesk-similar.json") as HelpdeskSimilarRequest[];
const colleagueDetail = cohort.json("helpdesk-request-detail-colleague.json") as HelpdeskRequestDetail;

function setup({
  similar,
  detail,
}: {
  similar?: (title: string) => Response | Promise<Response>;
  detail?: (id: string) => Response | Promise<Response>;
} = {}) {
  const searchedTitles: string[] = [];
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({
      appearance: initialAppearance,
      defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires",
      defaultPageSize: 20,
      installedFeatures: ["helpdesk"],
    })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
    http.get("/api/helpdesk/requests/similar", ({ request }) => {
      const title = new URL(request.url).searchParams.get("title") ?? "";
      searchedTitles.push(title);
      return similar ? similar(title) : HttpResponse.json(exportedSimilar);
    }),
    http.get("/api/helpdesk/requests/:id", ({ params }) => {
      const id = String(params.id);
      if (detail) return detail(id);
      const matched = exportedSimilar.find(item => item.id === id);
      return HttpResponse.json({
        ...colleagueDetail,
        id,
        ticketKey: matched?.ticketKey ?? colleagueDetail.ticketKey,
        title: matched?.title ?? colleagueDetail.title,
        state: matched?.state ?? colleagueDetail.state,
        captures: [],
      } satisfies HelpdeskRequestDetail);
    }),
  );
  return searchedTitles;
}

const notice = () => document.querySelector("[data-sonner-toast]");

describe("Pedidos parecidos en «Nuevo pedido» (SO40-A)", () => {
  beforeEach(() => {
    queryClient.clear();
    resetNewRequestDraft();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:capture");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    resetNewRequestDraft();
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("does not search while the trimmed title has fewer than 3 characters", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const searchedTitles = setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte/nuevo");

    const titleInput = await screen.findByLabelText("Título");
    await user.type(titleInput, "  ab  ");
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(searchedTitles).toEqual([]);
    expect(screen.queryByRole("region", { name: "Pedidos parecidos" })).not.toBeInTheDocument();
  });

  it("waits briefly while typing and shows up to 3 similar open requests between «El pedido» and «Capturas»", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const searchedTitles = setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte/nuevo");

    const titleInput = await screen.findByLabelText("Título");
    await user.type(titleInput, "Los totales del tablero");
    // Still typing within the debounce window: no HTTP call yet.
    expect(searchedTitles).toEqual([]);

    await act(() => vi.advanceTimersByTimeAsync(450));
    await waitFor(() => expect(searchedTitles).toEqual(["Los totales del tablero"]));

    const similarZone = await screen.findByRole("region", { name: "Pedidos parecidos" });
    const requestZone = screen.getByRole("region", { name: "El pedido" });
    const capturesZone = screen.getByRole("region", { name: "Capturas" });
    expect(Boolean(requestZone.compareDocumentPosition(similarZone) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(similarZone.compareDocumentPosition(capturesZone) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    const table = within(similarZone).getByRole("table");
    expect(within(table).getAllByRole("columnheader").map(header => header.textContent)).toEqual(["N°", "Título", "Estado"]);
    expect(within(table).queryByRole("button")).not.toBeInTheDocument();

    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByRole("link", { name: exportedSimilar[0]!.title })).toHaveAttribute("href", "/soporte/" + exportedSimilar[0]!.id);
    expect(within(rows[0]!).getByText("En curso")).toBeVisible();
    expect(within(rows[1]!).getByText("Recibido")).toBeVisible();
  });

  it("shows the spinner inside «Pedidos parecidos» while searching", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup({ similar: async () => { await delay("infinite"); return HttpResponse.json([]); } });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte/nuevo");

    await user.type(await screen.findByLabelText("Título"), "Tablero");
    await act(() => vi.advanceTimersByTimeAsync(450));

    const similarZone = await screen.findByRole("region", { name: "Pedidos parecidos" });
    expect(within(similarZone).getByRole("status")).toHaveTextContent("Cargando…");
    expect(within(similarZone).queryByRole("table")).not.toBeInTheDocument();
  });

  it.each([
    ["there are no similar requests", () => HttpResponse.json([])],
    ["the search fails with 500", () => HttpResponse.json({ title: "Error", status: 500, code: "Server.Unexpected" }, { status: 500 })],
    ["the network is cut", () => HttpResponse.error()],
  ] as const)("hides the zone without text or notice when %s", async (_, respond) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const searchedTitles = setup({ similar: respond });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderRouteWithProviders("/soporte/nuevo");

    await user.type(await screen.findByLabelText("Título"), "Tablero");
    await act(() => vi.advanceTimersByTimeAsync(450));
    await waitFor(() => expect(searchedTitles).toEqual(["Tablero"]));

    await waitFor(() => expect(screen.queryByRole("region", { name: "Pedidos parecidos" })).not.toBeInTheDocument());
    expect(notice()).toBeNull();
  });

  it("opens the similar request in the panel when clicking its title link and keeps the draft when returning to «Nuevo pedido»", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { router } = renderRouteWithProviders("/soporte/nuevo");

    await user.type(await screen.findByLabelText("Título"), "Los totales del tablero");
    await user.type(screen.getByLabelText("Qué pasó"), "En el resumen mensual no cierra el importe.");
    const captureInput = document.querySelector<HTMLInputElement>('input[type="file"][accept*="image/png"]')!;
    await user.upload(captureInput, new File(["capture"], "evidencia.png", { type: "image/png" }));

    await act(() => vi.advanceTimersByTimeAsync(450));
    const similarZone = await screen.findByRole("region", { name: "Pedidos parecidos" });
    await user.click(within(similarZone).getByRole("link", { name: exportedSimilar[0]!.title }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/" + exportedSimilar[0]!.id));
    const panel = await screen.findByRole("region", { name: "Pedido" });
    expect(await within(panel).findByRole("heading", { level: 2, name: exportedSimilar[0]!.title })).toBeVisible();

    // Returning to «Nuevo pedido» restores everything kept in memory.
    await user.click(screen.getAllByRole("link", { name: "Nuevo pedido" })[0]!);
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/nuevo"));
    expect(await screen.findByLabelText("Título")).toHaveValue("Los totales del tablero");
    expect(screen.getByLabelText("Qué pasó")).toHaveValue("En el resumen mensual no cierra el importe.");
    expect(screen.getByRole("img", { name: "evidencia.png" })).toBeVisible();
  });
});
