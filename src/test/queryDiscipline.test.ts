import { QueryClientProvider, focusManager, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createElement } from "react";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/providers";
import { CatalogEditorPage } from "@/features/business-forms/pages/CatalogEditorPage";
import { queryClient } from "@/shared/api/queryClient";
import { dashboardFixture } from "@/test/dashboardFixtures";
import { currentUser } from "@/test/mocks/handlers";
import { recordRequests } from "@/test/mocks/requestRecorder";
import { server } from "@/test/mocks/server";
import { responseFormId, responseSheetFixture } from "@/test/responseFixtures";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
// Cada pantalla lee de cero: lo que dejó otra no cuenta como releído ni como fresco.
beforeEach(() => { queryClient.clear(); });

/*
 * R7, lo secundario aparte y sin releer en cada foco (paso 16 de la revisión integral del 12/12, AB-349). Volver a la ventana
 * relee lo viejo que se ve: lo que una pantalla vuelve a pedir tiene que ser una lectura chica del caparazón o deuda con su
 * ticket. Cada deuda tiene que seguir releyéndose: cuando se arregla, el test pide sacarla.
 */
type Screen = "dashboard" | "catalogEditor";

/** Lecturas chicas del caparazón que traen lo que cambió otro: la apariencia de un administrador, un permiso quitado. */
const SHELL_REREADS = {
  "GET /api/settings/presentation": "La apariencia y los valores por omisión del sistema.",
  "GET /api/me": "La sesión y sus permisos.",
};

const FOCUS_REREADS_ALLOWED: Readonly<Record<Screen, Readonly<Record<string, string>>>> = {
  dashboard: {
    ...SHELL_REREADS,
    "GET /api/forms/menu": "Los menús del menú lateral.",
    "GET /api/forms/approvals/count": "El contador «Por aprobar» del menú lateral (FormOverviewCount).",
  },
  catalogEditor: SHELL_REREADS,
};

const KNOWN_FOCUS_DEBT: Readonly<Record<Screen, Readonly<Record<string, `AB-${number}`>>>> = {
  dashboard: {
    // La planilla de «Todas» y la lista de «Por aprobar», pestañas ocultas detrás del tablero.
    "POST /api/forms/definitions/{id}/records/search": "AB-333",
    "GET /api/forms/approvals": "AB-333",
  },
  catalogEditor: {
    // `useCatalogDetail` y `useCatalogItems` con `staleTime: 0`: el detalle, con el chequeo de presentación sobre todas las
    // opciones, y la página de opciones de la revisión se releen en cada foco.
    "GET /api/forms/catalogs/{id}": "AB-364",
    "GET /api/forms/catalogs/{id}/items": "AB-364",
  },
};

/** Lo que quedó en vuelo termina: primero corre lo que el foco encoló y después se espera a que no se lea nada. */
async function settled() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
}

/**
 * Lo que se vuelve a pedir al volver a la ventana después de un rato: envejece todas las consultas, como tras una hora en otra
 * ventana, y cuenta por ruta los pedidos del foco hasta que no se lee nada. Al salir deja el foco como lo maneja el navegador.
 */
async function focusRereads(): Promise<Record<string, number>> {
  await act(async () => {
    for (const query of queryClient.getQueryCache().getAll()) query.setState({ dataUpdatedAt: Date.now() - 24 * 60 * 60_000 });
  });
  const recorder = recordRequests();
  try {
    await act(async () => { focusManager.setFocused(false); focusManager.setFocused(true); });
    await settled();
    return recorder.byRoute();
  } finally {
    recorder.stop();
    focusManager.setFocused(undefined);
    // Devolverle el foco al navegador también es volver: lo que eso relee termina acá y no en el test siguiente.
    await settled();
  }
}

function expectOnlyAllowedRereads(screenName: Screen, reread: Record<string, number>) {
  const allowed = FOCUS_REREADS_ALLOWED[screenName], debt = KNOWN_FOCUS_DEBT[screenName];
  const unexpected = Object.keys(reread).filter(route => !(route in allowed) && !(route in debt));
  expect(unexpected, `Read again when the window gets the focus back (${screenName}):\n${unexpected.join("\n")}`).toEqual([]);
  const fixed = Object.keys(debt).filter(route => !(route in reread));
  expect(fixed, `No longer read again on focus, remove them from KNOWN_FOCUS_DEBT.${screenName}:\n${fixed.join("\n")}`).toEqual([]);
}

describe("what a screen reads again when the window gets the focus back (R7)", () => {
  it("sees the reading that goes back to the server and not the one that does not", async () => {
    server.use(http.get("/api/probe/main", () => HttpResponse.json({ value: 1 })), http.get("/api/probe/secondary", () => HttpResponse.json({ value: 2 })));
    const read = (route: string) => () => fetch(new URL(route, window.location.origin)).then(response => response.json() as Promise<{ value: number }>);
    function Probe() {
      const main = useQuery({ queryKey: ["probe", "main"], queryFn: read("/api/probe/main") });
      const secondary = useQuery({ queryKey: ["probe", "secondary"], queryFn: read("/api/probe/secondary"), refetchOnWindowFocus: false });
      return createElement("p", null, main.data && secondary.data ? "ready" : "waiting");
    }
    render(createElement(QueryClientProvider, { client: queryClient }, createElement(Probe)));
    await screen.findByText("ready");

    expect(await focusRereads()).toEqual({ "GET /api/probe/main": 1 });
  });

  // Como «Tablero» de FormDashboard.test.tsx para quien lee y decide: las pestañas «Por aprobar» y «Todas» quedan ocultas.
  it("does not read the dashboard of a form again (AB-327)", async () => {
    const sheet = { ...responseSheetFixture(), hasApproval: true };
    const noApprovals = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read", "formapprovals.decide"] })),
      http.get("/api/forms/approvals", () => HttpResponse.json(noApprovals)),
      http.get("/api/forms/approvals/count", () => HttpResponse.json({ count: 0 })),
      http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(sheet)),
      http.post("/api/forms/definitions/:id/dashboard/search", async ({ request }) =>
        HttpResponse.json({ ...dashboardFixture(), period: (await request.json() as { period: string }).period })),
    );
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas?view=dashboard`);
    await screen.findByRole("heading", { name: "Por estado" }, { timeout: 10_000 });
    await settled();

    expectOnlyAllowedRereads("dashboard", await focusRereads());
  }, 20_000);

  // El montaje de CatalogEditorPage.test.tsx: la página sola en su ruta, con los providers de la app.
  it("does not read the detail of a catalog again in its editor", async () => {
    const id = "01990000-0000-7000-8000-000000000020";
    const catalog = { valueType: "Text", proposal: null, id, key: id.replaceAll("-", ""), name: { es: "Clientes", en: "Customers" }, description: { es: "Visitas", en: "Visits" },
      kind: "Manual", revision: 1, isActive: true, itemsCount: 1, usageCount: null, originalCulture: "es", unavailableReasonCode: null, filters: null, fields: [],
      presentation: null, presentationCheck: { cultures: [
        { culture: "es", titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] },
        { culture: "en", titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }] } };
    const option = { value: null, id: "01990000-0000-7000-8000-000000000021", code: "C1", text: { es: "Pérez", en: null }, detail: { es: null, en: null }, position: 1,
      isActive: true, fields: {}, fieldTexts: {} };
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formcatalogs.read", "formcatalogs.manage"] })),
      http.get(`/api/forms/catalogs/${id}`, () => HttpResponse.json(catalog)),
      http.get(`/api/forms/catalogs/${id}/items`, () => HttpResponse.json({ items: [option], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })),
    );
    const router = createMemoryRouter([{ path: "/catalogos/:catalogId", Component: CatalogEditorPage }], { initialEntries: [`/catalogos/${id}`] });
    await act(async () => { render(createElement(AppProviders, null, createElement(RouterProvider, { router }))); });
    await screen.findByRole("button", { name: "Editar Pérez" }, { timeout: 10_000 });
    await settled();

    expectOnlyAllowedRereads("catalogEditor", await focusRereads());
  }, 20_000);
});
