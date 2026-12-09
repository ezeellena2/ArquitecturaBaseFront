import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { queryClient } from "@/shared/api/queryClient";
import { roleOptionsQueryKey, userFilterOptionsQueryKey } from "@/shared/api/roles";
import { server } from "@/test/mocks/server";
import type { PermissionGroup } from "../api/roles";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const roles = [
  {
    id: "r1",
    name: "Admin",
    description: "Puede hacer todo.",
    isSystemRole: true,
    userCount: 1,
    permissions: ["users.read", "users.manage"],
  },
  {
    id: "r3",
    name: "User",
    description: "Lo que tiene cualquier cuenta.",
    isSystemRole: true,
    userCount: 2,
    permissions: [],
  },
  {
    id: "r2",
    name: "Soporte",
    description: "Mira usuarios y nada más.",
    isSystemRole: false,
    userCount: 4,
    permissions: ["users.read"],
  },
];

const permissionGroups: PermissionGroup[] = [
  {
    area: "users",
    name: "Usuarios",
    permissions: [
      { code: "users.read", name: "Ver usuarios", description: "El listado y el detalle de cada cuenta.", includes: [] },
      {
        code: "users.manage",
        name: "Administrar usuarios",
        description: "Dar de alta, editar, desactivar y eliminar cuentas.",
        includes: ["users.read"],
      },
    ],
  },
  {
    area: "settings",
    name: "Configuración",
    permissions: [
      {
        code: "settings.manage",
        name: "Cambiar la configuración",
        description: "El modo de registro y los ajustes del sistema.",
        includes: [],
      },
    ],
  },
];

const manager = { ...currentUser, permissions: ["roles.read", "roles.manage"] };

/// El arnés corre con `onUnhandledRequest: "error"`: cada test declara todo lo que su pantalla va a pedir. "Editar"
/// lleva al editor, que pide su rol por id.
function managerHandlers() {
  return [
    http.get("/api/me", () => HttpResponse.json(manager)),
    http.get("/api/roles/paged", () => HttpResponse.json({ items: roles, page: 1, pageSize: 20, totalCount: roles.length, totalPages: 1, hasPrevious: false, hasNext: false })),
    http.get("/api/roles/:roleId", ({ params }) => HttpResponse.json(roles.find((role) => role.id === params.roleId))),
    http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
  ];
}

describe("RolesPage", () => {
  it("keeps the last roles visible and reports a failed refresh once", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(...managerHandlers());
    renderRouteWithProviders("/roles");
    expect(await screen.findByText("Soporte")).toBeInTheDocument();
    server.use(http.get("/api/roles/paged", () => HttpResponse.json({ code: "General.Unexpected", traceId: "roles-refresh" }, { status: 500 })));

    await act(async () => { await queryClient.refetchQueries({ predicate: query => query.queryKey.includes("paged") }); });

    expect(screen.getByText("Soporte")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0]?.[0]).toContain("roles-refresh");
  });
  beforeEach(() => {
    queryClient.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows each role with how many users it has", async () => {
    server.use(...managerHandlers());

    renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Soporte")).toBeInTheDocument();
    expect(within(table).getByText("Mira usuarios y nada más.")).toBeInTheDocument();
    expect(within(table).getByText("4")).toBeInTheDocument();
  });

  // N21: the count is a number with the thousands of the reader's region (es-AR «1.234»), as every number of the app.
  it("writes how many users a role has with the thousands of the reader's region", async () => {
    server.use(...managerHandlers());
    server.use(http.get("/api/roles/paged", () => HttpResponse.json({ items: [{ ...roles[2], userCount: 1234 }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false })));

    renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("cell", { name: "1.234" })).toBeInTheDocument();
  });

  it("aligns how many users each role has to the right, as every column of numbers", async () => {
    server.use(...managerHandlers());

    renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Usuarios" })).toHaveClass("text-right");
    expect(within(table).getByRole("cell", { name: "4" })).toHaveClass("text-right");
    expect(within(table).getByRole("cell", { name: "Mira usuarios y nada más." })).not.toHaveClass("text-right");
  });

  // OT1-C (2026-11-22): every column with a datum orders in the server, by its header and by «Ordenar por», with the same `sort`.
  function sortRequests() {
    const requests: URLSearchParams[] = [];
    // A later `server.use` goes first: this one answers the list instead of the one of `managerHandlers`.
    server.use(...managerHandlers());
    server.use(http.get("/api/roles/paged", ({ request }) => {
      requests.push(new URL(request.url).searchParams);
      return HttpResponse.json({ items: roles, page: 1, pageSize: 20, totalCount: roles.length, totalPages: 1, hasPrevious: false, hasNext: false });
    }));
    return requests;
  }

  const header = (name: string) => within(screen.getByRole("table")).getByRole("columnheader", { name });

  it("orders by a header in its useful direction, back on the first page, and keeps the order in the URL", async () => {
    const requests = sortRequests();
    const { router } = renderRouteWithProviders("/roles?page=2&pageSize=20");
    await screen.findByRole("table", {}, { timeout: 5000 });
    // Without an order chosen, the server's usual one is the name: its arrow shows, and the first touch inverts it.
    expect(requests.at(-1)?.has("sort")).toBe(false);
    expect(header("Rol")).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByRole("button", { name: "Ordenar por: Rol, de la A a la Z" })).toBeVisible();

    await userEvent.click(within(header("Rol")).getByRole("button", { name: "Rol" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-name"));
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get("sort")).toBe("-name");
    expect(params.has("page")).toBe(false);
    expect(requests.at(-1)?.get("page")).toBe("1");
    expect(header("Rol")).toHaveAttribute("aria-sort", "descending");

    await userEvent.click(within(header("Usuarios")).getByRole("button", { name: "Usuarios" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-userCount"));
    expect(screen.getByRole("button", { name: "Ordenar por: Usuarios, de mayor a menor" })).toBeVisible();
  });

  it.each([
    ["Rol", "-name"], ["Descripción", "description"], ["Usuarios", "-userCount"], ["Permisos", "-permissions"],
  ])("orders «%s» by the server field %s", async (name, sort) => {
    const requests = sortRequests();
    renderRouteWithProviders("/roles");
    await screen.findByRole("table", {}, { timeout: 5000 });
    await userEvent.click(within(header(name)).getByRole("button", { name }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe(sort));
  });

  it("changes the order from «Ordenar por», alone in its bar, and the actions do not order", async () => {
    const requests = sortRequests();
    renderRouteWithProviders("/roles?sort=description");
    await screen.findByRole("table", {}, { timeout: 5000 });
    expect(requests.at(-1)?.get("sort")).toBe("description");
    expect(within(header("Acciones")).queryByRole("button")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Ordenar por: Descripción, de la A a la Z" });
    act(() => trigger.focus());
    await userEvent.keyboard("{Enter}");
    await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "Permisos" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-permissions"));
    await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "De menor a mayor" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("permissions"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(header("Permisos")).toHaveAttribute("aria-sort", "ascending");
  });

  it("says there are no roles yet without explaining what they are for, with Nuevo rol in the band", async () => {
    server.use(...managerHandlers());
    // Aparte y después: dentro de un mismo `server.use`, gana el primero que coincide.
    server.use(http.get("/api/roles/paged", () => HttpResponse.json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false })));

    renderRouteWithProviders("/roles");

    expect(await screen.findByRole("heading", { name: "Todavía no hay roles" })).toBeInTheDocument();
    expect(screen.queryByText(/para agrupar permisos/)).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Nuevo rol" })).toBeInTheDocument();
  });

  it("keeps the deletion open, saying it is deleting, until the answer arrives", async () => {
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    let deletes = 0;
    server.use(
      ...managerHandlers(),
      http.delete("/api/roles/r2", async () => {
        deletes += 1;
        await answered;

        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar el rol Soporte" }));
    const dialog = await screen.findByRole("dialog", { name: "Eliminar el rol Soporte" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    // Espera abierta la respuesta, con el aro y el gerundio, y no deja pedirlo otra vez ni cancelarlo.
    const deleting = within(dialog).getByRole("button", { name: "Eliminando…" });
    expect(deleting).toHaveAttribute("aria-busy", "true");
    expect(deleting).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await userEvent.click(deleting);
    expect(deletes).toBe(1);

    release();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("says the number of permissions in singular when there is only one", async () => {
    server.use(...managerHandlers());

    renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    // Soporte tiene un permiso. Sin las formas `_one`/`_other`, i18next cae a la clave base y escribe
    // "1 permisos".
    expect(within(table).getByText("1 permiso")).toBeInTheDocument();
    expect(within(table).getByText("2 permisos")).toBeInTheDocument();
  });

  it("links the new role action to its own screen", async () => {
    server.use(...managerHandlers());

    const { router } = renderRouteWithProviders("/roles");

    const newRole = await screen.findByRole("link", { name: "Nuevo rol" });
    expect(newRole).toHaveAttribute("href", "/roles/nuevo");

    await userEvent.click(newRole);

    expect(await screen.findByRole("heading", { level: 1, name: "Nuevo rol" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles/nuevo");
  });

  it("takes each role to its own screen from Editar", async () => {
    server.use(...managerHandlers());

    const { router } = renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Editar el rol Soporte" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Editar el rol Soporte" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles/r2");
  });

  it("shows plain role names and lets Admin be viewed, not edited nor deleted", async () => {
    server.use(...managerHandlers());

    const { router } = renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("cell", { name: "Admin" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "User" })).toBeInTheDocument();
    expect(within(table).queryByText("Del sistema")).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Editar el rol Admin" })).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Eliminar el rol Admin" })).not.toBeInTheDocument();

    // Admin no se cambia, pero se puede mirar: su pantalla es de solo lectura.
    await userEvent.click(within(table).getByRole("button", { name: "Ver el rol Admin" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Admin" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles/r1");
  });

  it("lets User be edited but not deleted", async () => {
    server.use(...managerHandlers());

    renderRouteWithProviders("/roles");

    const table = await screen.findByRole("table");
    expect(within(table).getByRole("button", { name: "Editar el rol User" })).toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Eliminar el rol User" })).not.toBeInTheDocument();
    expect(within(table).queryByRole("button", { name: "Ver el rol User" })).not.toBeInTheDocument();
    // El que no es del sistema sí se elimina, para que el test no pase por no haberse dibujado nada.
    expect(within(table).getByRole("button", { name: "Eliminar el rol Soporte" })).toBeInTheDocument();
  });

  it("says how many users still have the role, taking the count from the backend", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(
      ...managerHandlers(),
      // El backend manda el número como extensión del ProblemDetails (RoleErrors.HasUsers), no en el detail:
      // el detail del resx es genérico. El texto con el número lo arma el front con ese dato.
      http.delete("/api/roles/r2", () =>
        HttpResponse.json(
          {
            status: 409,
            code: "Roles.Role.HasUsers",
            detail: "El rol tiene usuarios asignados. Reasignalos antes de borrarlo.",
            userCount: 4,
          },
          { status: 409 },
        ),
      ),
    );

    renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar el rol Soporte" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Todavía hay 4 usuarios con este rol. Reasignalos antes de borrarlos.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 10000 })),
    );
  });

  it("says it in singular when only one user has the role", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(
      ...managerHandlers(),
      http.delete("/api/roles/r2", () =>
        HttpResponse.json(
          {
            status: 409,
            code: "Roles.Role.HasUsers",
            detail: "El rol tiene usuarios asignados. Reasignalos antes de borrarlo.",
            userCount: 1,
          },
          { status: 409 },
        ),
      ),
    );

    renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar el rol Soporte" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Todavía hay 1 usuario con este rol. Reasignalo antes de borrarlo.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 10000 })),
    );
  });

  it("falls back to the backend's text when the count did not come", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(
      ...managerHandlers(),
      http.delete("/api/roles/r2", () =>
        HttpResponse.json(
          { status: 409, code: "Roles.Role.HasUsers", detail: "El rol tiene usuarios asignados." },
          { status: 409 },
        ),
      ),
    );

    renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar el rol Soporte" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("El rol tiene usuarios asignados.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 10000 })));
  });

  it("hides every action without roles.manage", async () => {
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["roles.read"] })),
      http.get("/api/roles/paged", () => HttpResponse.json({ items: roles, page: 1, pageSize: 20, totalCount: roles.length, totalPages: 1, hasPrevious: false, hasNext: false })),
    );

    renderRouteWithProviders("/roles");

    await screen.findByRole("table");

    // Es un enlace: buscarlo como botón pasaría siempre, con el permiso o sin él.
    expect(screen.queryByRole("link", { name: "Nuevo rol" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar el rol Soporte" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar el rol User" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver el rol Admin" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar el rol Soporte" })).not.toBeInTheDocument();
    // Sin ninguna acción, tampoco queda la columna vacía.
    expect(screen.queryByRole("columnheader", { name: "Acciones" })).not.toBeInTheDocument();
  });

  it("invalidates role options and user filter options after deleting a role", async () => {
    server.use(
      ...managerHandlers(),
      http.delete("/api/roles/r2", () => new HttpResponse(null, { status: 204 })),
    );
    queryClient.setQueryData(roleOptionsQueryKey, []);
    queryClient.setQueryData(userFilterOptionsQueryKey, { roles: ["Admin", "Soporte", "User"], createdWithin: [7, 30] });

    renderRouteWithProviders("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar el rol Soporte" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(queryClient.getQueryState(roleOptionsQueryKey)?.isInvalidated).toBe(true));
    expect(queryClient.getQueryState(userFilterOptionsQueryKey)?.isInvalidated).toBe(true);
  });
});
