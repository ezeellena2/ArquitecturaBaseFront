import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { queryClient } from "@/shared/api/queryClient";
import i18n from "@/shared/i18n";
import { notify } from "@/shared/ui/notifications";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import type { CatalogDetail } from "../api/catalogResponse";

vi.mock("react-oidc-context", async () => ({
  ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }),
}));
vi.mock("@/shared/ui/notifications", async () => ({
  ...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"),
  notify: vi.fn(),
}));
vi.setConfig({ testTimeout: 20_000 });

const unusedId = "01990000-0000-7000-8000-000000000101";
const usedId = "01990000-0000-7000-8000-000000000102";
const filtersId = "01990000-0000-7000-8000-000000000103";
const externalId = "01990000-0000-7000-8000-000000000104";

const emptyChecks = {
  cultures: [{ culture: "es" as const, titleTooLongCount: 0, titleExamples: [], descriptionTooLongCount: 0, descriptionExamples: [] }],
};

const unusedDetail: CatalogDetail = {
  id: unusedId,
  key: unusedId.replaceAll("-", ""),
  name: { es: "Clientes", en: "Customers" },
  description: { es: "Clientes para las visitas", en: "Customers for visits" },
  originalCulture: "es" as const,
  kind: "Manual" as const,
  valueType: "Text" as const,
  revision: 2,
  isActive: true,
  itemsCount: 3,
  usageCount: 0,
  unavailableReasonCode: null,
  filters: null,
  proposal: null,
  fields: [],
  presentation: null,
  presentationCheck: emptyChecks,
  deletion: { canDelete: true, revision: 2, itemsCount: 3, uses: [] },
};

const usedDetail = {
  ...unusedDetail,
  id: usedId,
  key: usedId.replaceAll("-", ""),
  usageCount: 1,
  deletion: {
    canDelete: false,
    revision: 2,
    itemsCount: 3,
    uses: [{ kind: "forms" as const, name: "Visita a clientes", count: 1, versionCount: 2, responseCount: 14 }],
  },
};

const filtersDetail = {
  id: filtersId,
  key: filtersId.replaceAll("-", ""),
  name: { es: "Supervisores", en: "Supervisors" },
  description: {},
  originalCulture: "es" as const,
  kind: "Filters" as const,
  valueType: "Text" as const,
  revision: 1,
  isActive: true,
  itemsCount: null,
  usageCount: 0,
  unavailableReasonCode: null,
  filters: { textColumn: "name", detailColumn: null, conditions: [], excludeRecipient: false, sortColumn: "name", sortDescending: false },
  proposal: null,
  fields: null,
  presentation: null,
  presentationCheck: null,
  deletion: { canDelete: true, revision: 1, itemsCount: null, uses: [] },
};

function setupUser(permissions = ["formcatalogs.read", "formcatalogs.manage", "formtemplates.read", "formrecords.read"]) {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })));
}

beforeEach(async () => {
  queryClient.clear();
  vi.mocked(notify).mockClear();
  await i18n.changeLanguage("es");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  queryClient.clear();
});

describe("BC1-A · Deleting an unused catalog", () => {
  it("offers the trash action in the list for Manual and Filters catalogs, disables it with tooltip when in use, hides it for External and without Manage, and deletes an unused catalog", async () => {
    setupUser();
    let rows = [
      {
        id: unusedId, name: "Clientes", description: null, origin: "Manual" as const, valueType: "Text" as const,
        optionsCount: 3, usageCount: 0, state: "Active" as const, stateReason: null, canEdit: true,
        deletion: { canDelete: true, revision: 2, itemsCount: 3, uses: [] },
      },
      {
        id: usedId, name: "Proveedores", description: null, origin: "Manual" as const, valueType: "Text" as const,
        optionsCount: 3, usageCount: 1, state: "Active" as const, stateReason: null, canEdit: true,
        deletion: {
          canDelete: false, revision: 2, itemsCount: 3,
          uses: [{ kind: "forms" as const, name: "Visita a clientes", count: 1, versionCount: 2, responseCount: 14 }],
        },
      },
      {
        id: externalId, name: "Padrón externo", description: null, origin: "External" as const, valueType: "Text" as const,
        optionsCount: 10, usageCount: 0, state: "Active" as const, stateReason: null, canEdit: false,
      },
    ];
    const deletedBodies: unknown[] = [];
    server.use(
      http.get("/api/forms/catalogs", () => HttpResponse.json({
        items: rows, page: 1, pageSize: 20, totalCount: rows.length, totalPages: 1, hasPrevious: false, hasNext: false,
        filterCounts: { byKind: { all: rows.length, manual: 2, filters: 0, external: 1 } },
      })),
      http.delete("/api/forms/catalogs/" + unusedId, async ({ request }) => {
        deletedBodies.push(await request.json());
        rows = rows.filter(row => row.id !== unusedId);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await act(async () => { renderRouteWithProviders("/catalogos"); });
    const user = userEvent.setup();

    expect(await screen.findByRole("button", { name: "Borrar Clientes" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Borrar Padrón externo" })).not.toBeInTheDocument();

    const blocked = screen.getByRole("button", { name: "Borrar Proveedores" });
    expect(blocked).toHaveAttribute("aria-disabled", "true");
    await user.hover(blocked);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "No se puede borrar: lo usa «Visita a clientes» (2 versiones y 14 respuestas). Podés darlo de baja.",
    );
    await user.click(blocked);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Borrar Clientes" }));
    const dialog = await screen.findByRole("dialog", { name: "¿Borrar «Clientes»?" });
    expect(within(dialog).getByText(
      "Se borra con sus 3 opciones. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
    )).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Borrar catálogo" }));
    await waitFor(() => expect(deletedBodies).toEqual([{ expectedRevision: 2 }]));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Clientes" })).not.toBeInTheDocument());
    expect(vi.mocked(notify)).toHaveBeenCalledWith(expect.objectContaining({
      kind: "success",
      message: "Borramos el catálogo «Clientes».",
    }));
  });

  it("hides the row trash action when the operator only reads catalogs, and anonymizes the form name without formtemplates.read", async () => {
    setupUser(["formcatalogs.read"]);
    server.use(http.get("/api/forms/catalogs", () => HttpResponse.json({
      items: [{
        id: unusedId, name: "Clientes", description: null, origin: "Manual" as const, valueType: "Text" as const,
        optionsCount: 3, usageCount: null, state: "Active" as const, stateReason: null, canEdit: false,
        deletion: { canDelete: true, revision: 1, itemsCount: 3, uses: [] },
      }],
      page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false,
      filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } },
    })));
    await act(async () => { renderRouteWithProviders("/catalogos"); });
    await screen.findByRole("link", { name: "Clientes" });
    expect(screen.queryByRole("button", { name: "Borrar Clientes" })).not.toBeInTheDocument();

    cleanup();
    queryClient.clear();
    setupUser(["formcatalogs.read", "formcatalogs.manage"]);
    server.use(http.get("/api/forms/catalogs", () => HttpResponse.json({
      items: [{
        id: usedId, name: "Clientes", description: null, origin: "Manual" as const, valueType: "Text" as const,
        optionsCount: 3, usageCount: null, state: "Active" as const, stateReason: null, canEdit: true,
        deletion: { canDelete: false, revision: 1, itemsCount: 3, uses: [{ kind: "forms" as const, name: null, count: 1 }] },
      }],
      page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false,
      filterCounts: { byKind: { all: 1, manual: 1, filters: 0 } },
    })));
    await act(async () => { renderRouteWithProviders("/catalogos"); });
    const blocked = await screen.findByRole("button", { name: "Borrar Clientes" });
    expect(blocked).toHaveAccessibleDescription("No se puede borrar: lo usa un formulario. Podés darlo de baja.");
  });

  it("shows Borrar disabled with its reason tooltip inside ⋮ of the Manual editor when in use", async () => {
    setupUser();
    server.use(
      http.get("/api/forms/catalogs/" + usedId, () => HttpResponse.json(usedDetail)),
      http.get("/api/forms/catalogs/" + usedId + "/items", () => HttpResponse.json({
        items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false,
      })),
    );

    await act(async () => { renderRouteWithProviders("/catalogos/" + usedId); });
    const trigger = await screen.findByRole("button", { name: "Acciones del catálogo" });
    act(() => trigger.focus());
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    const item = within(menu).getByRole("menuitem", { name: "Borrar" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(item);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "No se puede borrar: lo usa «Visita a clientes» (2 versiones y 14 respuestas). Podés darlo de baja.",
    );
  });

  it("shows the 409 InUse conflict in red inside the open dialog, disables Borrar catálogo, and sends no error toast", async () => {
    setupUser();
    let current = unusedDetail;
    server.use(
      http.get("/api/forms/catalogs/" + unusedId, () => HttpResponse.json(current)),
      http.get("/api/forms/catalogs/" + unusedId + "/items", () => HttpResponse.json({
        items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false,
      })),
      http.delete("/api/forms/catalogs/" + unusedId, () => {
        const uses = [{ kind: "forms" as const, name: "Pedido de visita", count: 1, versionCount: 0, responseCount: 0 }];
        current = { ...unusedDetail, deletion: { canDelete: false, revision: 2, itemsCount: 3, uses } };
        return HttpResponse.json({
          code: "Forms.Catalog.InUse",
          detail: "El catálogo está en uso y no se puede borrar. Podés darlo de baja.",
          uses,
        }, { status: 409 });
      }),
    );

    await act(async () => { renderRouteWithProviders("/catalogos/" + unusedId); });
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", { name: "Acciones del catálogo" });
    act(() => trigger.focus());
    await user.keyboard("{Enter}");
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Borrar" }));

    const dialog = await screen.findByRole("dialog", { name: "¿Borrar «Clientes»?" });
    await user.click(within(dialog).getByRole("button", { name: "Borrar catálogo" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Ya no se puede borrar: mientras tanto lo empezó a usar «Pedido de visita». Podés darlo de baja.",
    );
    expect(within(dialog).getByRole("button", { name: "Borrar catálogo" })).toBeDisabled();
    expect(vi.mocked(notify).mock.calls.filter(([feedback]) => feedback.kind === "error")).toHaveLength(0);
  });

  it("deletes a Filters catalog from ⋮ and navigates back to the list with the deleted toast", async () => {
    setupUser();
    const deletedBodies: unknown[] = [];
    server.use(
      http.get("/api/forms/catalogs/" + filtersId, () => HttpResponse.json(filtersDetail)),
      http.get("/api/forms/catalog-filter-options", () => HttpResponse.json({ source: "users", columns: [], sampleUsers: null })),
      http.get("/api/forms/catalogs", () => HttpResponse.json({
        items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false,
        filterCounts: { byKind: { all: 0, manual: 0, filters: 0 } },
      })),
      http.delete("/api/forms/catalogs/" + filtersId, async ({ request }) => {
        deletedBodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    let router!: ReturnType<typeof renderRouteWithProviders>["router"];
    await act(async () => { router = renderRouteWithProviders("/catalogos/" + filtersId).router; });
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", { name: "Acciones del catálogo" });
    act(() => trigger.focus());
    await user.keyboard("{Enter}");
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Borrar" }));

    const dialog = await screen.findByRole("dialog", { name: "¿Borrar «Supervisores»?" });
    await user.click(within(dialog).getByRole("button", { name: "Borrar catálogo" }));

    await waitFor(() => expect(deletedBodies).toEqual([{ expectedRevision: 1 }]));
    await waitFor(() => expect(router.state.location.pathname).toBe("/catalogos"));
    expect(vi.mocked(notify)).toHaveBeenCalledWith(expect.objectContaining({
      kind: "success",
      message: "Borramos el catálogo «Supervisores».",
    }));
  });
});
