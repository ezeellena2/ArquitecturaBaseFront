import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roleQueryKey, type PermissionGroup } from "../api/roles";
import { queryClient } from "@/shared/api/queryClient";
import { roleOptionsQueryKey, rolesQueryKey, userFilterOptionsQueryKey, type RoleListItem } from "@/shared/api/roles";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

// El catálogo del núcleo, como lo manda el backend: «Administrar» incluye «Ver».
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
    area: "roles",
    name: "Roles",
    permissions: [
      { code: "roles.read", name: "Ver roles", description: "Los roles y qué permisos da cada uno.", includes: [] },
      { code: "roles.manage", name: "Administrar roles", description: "Crear, editar y eliminar roles.", includes: ["roles.read"] },
    ],
  },
  {
    area: "settings",
    name: "Configuración",
    permissions: [
      {
        code: "settings.manage",
        name: "Administrar la configuración",
        description: "El modo de registro y los ajustes del sistema.",
        includes: [],
      },
    ],
  },
];

const areas = ["Usuarios", "Roles", "Configuración"];

/// La flecha de un área, que dice si está abierta.
function areaArrow(area: string) {
  return within(screen.getByRole("rowgroup", { name: area })).getByRole("button", { name: new RegExp(`^(Abrir|Cerrar) ${area}$`) });
}

const admin: RoleListItem = {
  id: "r1",
  name: "Admin",
  description: "Puede hacer todo.",
  isSystemRole: true,
  userCount: 1,
  revision: 1,
  permissions: ["users.read", "users.manage", "roles.read", "roles.manage", "settings.manage"],
};

const user: RoleListItem = {
  id: "r2",
  name: "User",
  description: "Lo que tiene cualquier cuenta.",
  isSystemRole: true,
  userCount: 2,
  revision: 1,
  permissions: [],
};

const support: RoleListItem = {
  id: "r3",
  name: "Soporte",
  description: "Atiende a los usuarios y revisa sus cuentas.",
  isSystemRole: false,
  userCount: 4,
  revision: 1,
  permissions: ["users.read", "users.manage", "roles.read"],
};

const audit: RoleListItem = {
  id: "r4",
  name: "Auditoría",
  description: null,
  isSystemRole: false,
  userCount: 0,
  revision: 1,
  permissions: ["settings.manage"],
};

const roles = [admin, user, support, audit];

const manager = { ...currentUser, permissions: ["users.read", "roles.read", "roles.manage"] };

/// `GET /api/roles/{id}`, como el backend: el rol, o 404 con `Roles.Role.NotFound` si no está.
function roleById(roleList: readonly RoleListItem[]) {
  return http.get("/api/roles/:roleId", ({ params }) => {
    const role = roleList.find((item) => item.id === params.roleId);

    return role
      ? HttpResponse.json(role)
      : HttpResponse.json(
          { status: 404, code: "Roles.Role.NotFound", detail: "No encontramos el rol." },
          { status: 404 },
        );
  });
}

/// El arnés corre con `onUnhandledRequest: "error"`: cada test declara todo lo que su pantalla va a pedir.
/// El editor pide su rol por id; volver al listado pide los roles, así que los dos handlers están siempre.
function editorHandlers(roleList: readonly RoleListItem[] = roles) {
  return [
    http.get("/api/me", () => HttpResponse.json(manager)),
    http.get("/api/roles", () => HttpResponse.json(roleList)),
    roleById(roleList),
    http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
  ];
}

/// El alta responde como el backend: 201, el id en el cuerpo y el `Location` al detalle del rol nuevo.
function roleCreated() {
  const id = "0199a0c0-0000-7000-8000-000000000002";

  return HttpResponse.json(id, { status: 201, headers: { Location: `/api/roles/${id}` } });
}

function pageTitle() {
  return screen.getByRole("heading", { level: 1 });
}

/// El último nivel de las migas: la página actual.
function currentCrumb() {
  const crumbs = within(screen.getByRole("navigation", { name: /migas de pan/i })).getAllByRole("listitem");

  return crumbs.find((item) => item.getAttribute("aria-current") === "page");
}

async function renderSupport() {
  const rendered = renderRouteWithProviders("/roles/r3");
  expect(await screen.findByRole("heading", { level: 1, name: "Editar el rol Soporte" })).toBeInTheDocument();

  return rendered;
}

describe("RoleEditorPage", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a role with every area closed at first, says so and goes back to the listing", async () => {
    const toastSuccess = vi.spyOn(toast, "success");
    const created: unknown[] = [];
    server.use(
      ...editorHandlers(),
      http.post("/api/roles", async ({ request }) => {
        created.push(await request.json());

        return roleCreated();
      }),
    );

    const { router } = renderRouteWithProviders("/roles/nuevo");

    expect(await screen.findByRole("heading", { level: 1, name: "Nuevo rol" })).toBeInTheDocument();

    // Pegado, no tipeado: acá importa el recorte al guardar, no el tipeo (lo cubre "follows the typed name…").
    // Tecla por tecla eran 42 renders del editor entero, y con la suite completa en paralelo este test, el primero
    // del archivo y el que paga el `lazy` de la pantalla, llegaba a los 5 s de Vitest.
    const name = await screen.findByRole("textbox", { name: "Nombre" });
    await userEvent.click(name);
    await userEvent.paste("  Mesa de ayuda  ");
    await userEvent.click(screen.getByRole("textbox", { name: "Descripción" }));
    await userEvent.paste(" Atiende a los usuarios. ");
    // Un rol nuevo no tiene nada: todas sus áreas empiezan cerradas, y se abre la que se quiere dar.
    areas.forEach((area) => expect(areaArrow(area)).toHaveAttribute("aria-expanded", "false"));
    expect(screen.queryByRole("checkbox", { name: "Ver usuarios" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir Usuarios" }));
    // «Administrar usuarios» incluye «Ver usuarios»: se guarda lo que el rol permite.
    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar usuarios" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(created).toEqual([
        { name: "Mesa de ayuda", description: "Atiende a los usuarios.", permissions: ["users.manage", "users.read"] },
      ]),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles");
    expect(toastSuccess).toHaveBeenCalledWith("Creamos el rol.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 4000 }));
    // Lo guardado ya no se pierde: volver al listado no pregunta nada.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends no description when it is left blank", async () => {
    const created: unknown[] = [];
    server.use(
      ...editorHandlers(),
      http.post("/api/roles", async ({ request }) => {
        created.push(await request.json());

        return roleCreated();
      }),
    );

    renderRouteWithProviders("/roles/nuevo");

    await userEvent.type(await screen.findByRole("textbox", { name: "Nombre" }), "Mesa de ayuda");
    await userEvent.type(screen.getByRole("textbox", { name: "Descripción" }), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(created).toEqual([{ name: "Mesa de ayuda", description: null, permissions: [] }]));
  });

  it("seeds the form with the role it just asked for, not the one in the cache", async () => {
    const updates: unknown[] = [];
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", async ({ request }) => {
        updates.push(await request.json());

        return new HttpResponse(null, { status: 204 });
      }),
    );
    // El listado y el rol quedaron en caché antes de que otro administrador le agregara "Administrar usuarios" a
    // Soporte.
    const stale = { ...support, permissions: ["users.read", "roles.read"] };
    queryClient.setQueryData(rolesQueryKey, [stale]);
    queryClient.setQueryData(roleQueryKey("r3"), stale);

    renderRouteWithProviders("/roles/r3");

    const usersGroup = await screen.findByRole("rowgroup", { name: "Usuarios" });
    expect(within(usersGroup).getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked();

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    // El PUT reemplaza la lista entera: guardando sobre lo que había en caché, ese permiso se borraba sin aviso.
    await waitFor(() =>
      expect(updates).toEqual([
        {
          name: "Soporte 2",
          description: "Atiende a los usuarios y revisa sus cuentas.",
          permissions: ["users.read", "users.manage", "roles.read"],
          expectedRevision: 1,
        },
      ]),
    );
  });

  it("asks for the role it edits by its id, not for the whole listing", async () => {
    const listRequests = vi.fn();
    // Antes que los de siempre: en `server.use`, gana el primero que coincide.
    server.use(
      http.get("/api/roles", () => {
        listRequests();

        return HttpResponse.json(roles);
      }),
      ...editorHandlers(),
    );

    await renderSupport();

    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Soporte");
    expect(listRequests).not.toHaveBeenCalled();
  });

  it("invalidates the saved role along with the listing", async () => {
    let roleRequests = 0;
    server.use(
      http.get("/api/roles/r3", () => {
        roleRequests += 1;

        return HttpResponse.json(support);
      }),
      ...editorHandlers(),
      http.put("/api/roles/r3", () => new HttpResponse(null, { status: 204 })),
    );

    const { router } = await renderSupport();
    expect(roleRequests).toBe(1);

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/roles"));
    // El rol cuelga del prefijo del listado: invalidar los roles lo vuelve a pedir, y en la caché no queda lo de antes
    // de guardar.
    expect(roleRequests).toBe(2);
  });

  it("does not seed from the listing's cache when asking for the role again fails", async () => {
    const updates: unknown[] = [];
    let requests = 0;
    server.use(
      http.get("/api/me", () => HttpResponse.json(manager)),
      http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
      // El listado llegó antes de que otro administrador le agregara "Administrar usuarios" a Soporte; el pedido
      // del editor falla, y el de "Reintentar" ya trae lo nuevo.
      http.get("/api/roles/paged", () =>
        HttpResponse.json({ items: [admin, user, { ...support, permissions: ["users.read", "roles.read"] }, audit], page: 1, pageSize: 20, totalCount: 4, totalPages: 1, hasPrevious: false, hasNext: false }),
      ),
      http.get("/api/roles/r3", () => {
        requests += 1;

        return requests === 1
          ? HttpResponse.json(
              { status: 500, code: "General.Unexpected", detail: "Ocurrió un error.", traceId: "0HN7-Z" },
              { status: 500 },
            )
          : HttpResponse.json(support);
      }),
      http.put("/api/roles/r3", async ({ request }) => {
        updates.push(await request.json());

        return new HttpResponse(null, { status: 204 });
      }),
    );

    // El camino de todos los días: el listado deja los roles en caché y "Editar" abre la pantalla.
    const { router } = renderRouteWithProviders("/roles");
    await userEvent.click(await screen.findByRole("button", { name: "Editar el rol Soporte" }));

    // Sembrar con lo que había en caché sería guardar encima de una lista de permisos vieja: el PUT la reemplaza
    // entera y "Administrar usuarios" se borraba sin aviso.
    expect(await screen.findByText("No pudimos cargar el rol")).toBeInTheDocument();
    expect(screen.queryByText("Código para reportar: 0HN7-Z")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Nombre" })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles/r3");

    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    const usersGroup = await screen.findByRole("rowgroup", { name: "Usuarios" });
    expect(within(usersGroup).getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked();

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(updates).toEqual([
        {
          name: "Soporte 2",
          description: "Atiende a los usuarios y revisa sus cuentas.",
          permissions: ["users.read", "users.manage", "roles.read"],
          expectedRevision: 1,
        },
      ]),
    );
  });

  it("shows the no-permission page when asking for the role again is forbidden, even with the listing cached", async () => {
    server.use(
      http.get("/api/me", () => HttpResponse.json(manager)),
      http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
      http.get("/api/roles/r3", () =>
        HttpResponse.json({ status: 403, code: "Http.Forbidden", detail: "No tenés permiso." }, { status: 403 }),
      ),
    );
    queryClient.setQueryData(rolesQueryKey, roles);
    queryClient.setQueryData(roleQueryKey("r3"), support);

    renderRouteWithProviders("/roles/r3");

    expect(await screen.findByText("No tenés permiso")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Nombre" })).not.toBeInTheDocument();
  });

  it("warns which permissions the catalog no longer declares before saving without them (B2)", async () => {
    // Sacado del catálogo que cargó la pantalla pero guardado en el rol: no tiene casilla, así que no hay forma de
    // quitarlo, y si viaja en el PUT el backend rechaza el rol entero. Antes de quitarlo, la pantalla lo dice.
    const updates: unknown[] = [];
    server.use(
      ...editorHandlers([admin, user, { ...support, permissions: [...support.permissions, "reports.export"] }, audit]),
      http.put("/api/roles/r3", async ({ request }) => {
        updates.push(await request.json());

        return new HttpResponse(null, { status: 204 });
      }),
    );

    await renderSupport();

    // Tampoco cuenta como un cambio: la pantalla arranca sin nada que guardar.
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    const warning = await screen.findByRole("dialog", { name: "¿Guardar sin los permisos que esta pantalla no conoce?" });
    expect(warning).toHaveTextContent("El rol tiene un permiso que esta pantalla no conoce (reports.export): si guardás, el rol lo pierde.");
    expect(updates).toEqual([]);

    // Cancelar no guarda y deja el borrador como estaba.
    await userEvent.click(within(warning).getByRole("button", { name: "Cancelar" }));
    expect(updates).toEqual([]);
    expect(screen.getByRole("checkbox", { name: "Administrar roles" })).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await userEvent.click(within(await screen.findByRole("dialog", { name: "¿Guardar sin los permisos que esta pantalla no conoce?" })).getByRole("button", { name: "Guardar igual" }));

    await waitFor(() =>
      expect(updates).toEqual([
        {
          name: "Soporte",
          description: "Atiende a los usuarios y revisa sus cuentas.",
          permissions: ["users.read", "users.manage", "roles.read", "roles.manage"],
          expectedRevision: 1,
        },
      ]),
    );
  });

  it("opens an old role with «Administrar» and without «Ver» with both, with nothing to save, and saves both", async () => {
    // Guardado antes de que «Administrar usuarios» incluyera «Ver usuarios»: el backend lo devuelve como quedó.
    const legacy: RoleListItem = { id: "r5", name: "Mesa", description: null, isSystemRole: false, userCount: 1, revision: 1, permissions: ["users.manage"] };
    const updates: unknown[] = [];
    server.use(
      ...editorHandlers([...roles, legacy]),
      http.put("/api/roles/r5", async ({ request }) => {
        updates.push(await request.json());

        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderRouteWithProviders("/roles/r5");
    expect(await screen.findByRole("heading", { level: 1, name: "Editar el rol Mesa" })).toBeInTheDocument();

    // Se siembra con lo que el rol permite de verdad: «Ver usuarios» llega marcado y apagado, y no es un cambio de nadie.
    const read = within(screen.getByRole("rowgroup", { name: "Usuarios" })).getByRole("checkbox", { name: "Ver usuarios" });
    expect(read).toBeChecked();
    expect(read).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(updates).toEqual([{ name: "Mesa 2", description: null, permissions: ["users.manage", "users.read"], expectedRevision: 1 }]),
    );
  });

  describe("revision (N2)", () => {
    const conflictText = "El rol cambió mientras lo editabas. Volvé a leerlo y revisá tus cambios antes de guardar.";

    /// Soporte en el servidor (`state.current`), que el test cambia como lo haría otro administrador. El primer PUT
    /// choca con la revisión; los demás se guardan.
    function withConflict() {
      const state = { current: support, updates: [] as unknown[] };

      server.use(
        http.get("/api/me", () => HttpResponse.json(manager)),
        http.get("/api/roles", () => HttpResponse.json([admin, user, state.current, audit])),
        http.get("/api/roles/:roleId", () => HttpResponse.json(state.current)),
        http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
        http.put("/api/roles/r3", async ({ request }) => {
          state.updates.push(await request.json());

          return state.updates.length === 1
            ? HttpResponse.json({ status: 409, code: "Roles.Role.RevisionConflict", detail: conflictText }, { status: 409 })
            : new HttpResponse(null, { status: 204 });
        }),
      );

      return state;
    }

    /// El rol en el servidor (`state.current`), que guarda como el backend: compara la revisión y, si coincide, guarda.
    function withRevisionCheck(initial: RoleListItem) {
      const state = { current: initial, updates: [] as unknown[] };

      server.use(
        http.get("/api/me", () => HttpResponse.json(manager)),
        http.get("/api/roles", () => HttpResponse.json([admin, user, state.current, audit])),
        http.get("/api/roles/:roleId", () => HttpResponse.json(state.current)),
        http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
        http.put("/api/roles/r3", async ({ request }) => {
          const body = (await request.json()) as { expectedRevision: number };
          state.updates.push(body);

          return body.expectedRevision === state.current.revision
            ? new HttpResponse(null, { status: 204 })
            : HttpResponse.json({ status: 409, code: "Roles.Role.RevisionConflict", detail: conflictText }, { status: 409 });
        }),
      );

      return state;
    }

    it("keeps the draft on a conflict and keeps my changes over what someone else saved", async () => {
      const state = withConflict();
      await renderSupport();

      // Ana le suma «Administrar roles»; mientras tanto, Bruno le sacó «Administrar usuarios» y cambió la descripción.
      await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
      state.current = { ...support, description: "Revisa cuentas.", permissions: ["users.read", "roles.read"], revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

      expect(await screen.findByText(conflictText)).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "Administrar roles" })).toBeChecked();
      expect(screen.getByRole("button", { name: "Guardar" })).toHaveAttribute("aria-disabled", "true");

      await userEvent.click(within(screen.getByRole("main")).getByRole("button", { name: "Revisar valores actuales" }));

      // Sólo lo distinto, lado a lado con lo que quedaría al conservar: lo que Bruno cambió y Ana no tocó queda también al
      // conservar, así que no está; el permiso que ella sumó, sí.
      const comparison = await screen.findByRole("region", { name: "Revisar cambios" });
      await waitFor(() => expect(within(comparison).getByRole("heading", { name: "Revisar cambios" })).toHaveFocus());
      expect(within(comparison).getAllByRole("rowheader").map((header) => header.textContent)).toEqual(["Administrar roles"]);

      await userEvent.click(within(comparison).getByRole("button", { name: "Conservar mis cambios" }));

      // Lo que Ana no tocó toma lo de Bruno; el permiso que ella sumó queda.
      expect(screen.queryByRole("region", { name: "Revisar cambios" })).not.toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Descripción" })).toHaveValue("Revisa cuentas.");
      expect(screen.getByRole("checkbox", { name: "Administrar usuarios" })).not.toBeChecked();
      expect(screen.getByRole("checkbox", { name: "Administrar roles" })).toBeChecked();

      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

      await waitFor(() => expect(state.updates).toHaveLength(2));
      expect(state.updates[1]).toEqual({
        name: "Soporte",
        description: "Revisa cuentas.",
        permissions: ["users.read", "roles.read", "roles.manage"],
        expectedRevision: 2,
      });
    });

    it("compares and keeps what each version allows, with what is included", async () => {
      const state = withConflict();
      await renderSupport();

      // Ana le suma «Administrar roles»; Bruno cambió la descripción desde un rol viejo, con «Administrar usuarios» y sin
      // «Ver usuarios»: lo que permite es lo mismo.
      await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
      state.current = { ...support, description: "Revisa cuentas.", permissions: ["users.manage", "roles.read"], revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
      await userEvent.click(await within(screen.getByRole("main")).findByRole("button", { name: "Revisar valores actuales" }));

      // «Ver usuarios» no es una diferencia: las dos versiones lo permiten.
      const comparison = await screen.findByRole("region", { name: "Revisar cambios" });
      expect(within(comparison).getAllByRole("rowheader").map((header) => header.textContent)).toEqual(["Administrar roles"]);

      await userEvent.click(within(comparison).getByRole("button", { name: "Conservar mis cambios" }));

      expect(screen.getByRole("checkbox", { name: "Ver usuarios" })).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

      await waitFor(() => expect(state.updates).toHaveLength(2));
      expect(state.updates[1]).toEqual({
        name: "Soporte",
        description: "Revisa cuentas.",
        permissions: ["users.manage", "roles.read", "users.read", "roles.manage"],
        expectedRevision: 2,
      });
    });

    it("saves without a comparison when what was saved meanwhile is what it opened with", async () => {
      const state = withRevisionCheck(support);
      await renderSupport();

      await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
      // Otro administrador guardó el rol sin cambiarle nada de lo que el PUT reemplaza: avanzó la revisión.
      state.current = { ...support, revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

      // Relee, adopta la revisión y guarda una sola vez más, sin comparación ni aviso.
      await waitFor(() => expect(state.updates).toHaveLength(2));
      expect(state.updates.map((update) => (update as { expectedRevision: number }).expectedRevision)).toEqual([1, 2]);
      expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
      expect(screen.queryByText(conflictText)).not.toBeInTheDocument();
    });

    it("saves without a comparison when what was saved meanwhile allows the same, with what is included", async () => {
      // Abrió un rol viejo, con «Administrar usuarios» y sin «Ver usuarios». Mientras tanto otro lo guardó, y el backend lo
      // guardó con lo incluido: los permisos guardados cambiaron, pero lo que el rol permite es lo mismo.
      const state = withRevisionCheck({ ...support, permissions: ["users.manage"] });
      await renderSupport();

      await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
      state.current = { ...support, permissions: ["users.manage", "users.read"], revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

      await waitFor(() => expect(state.updates).toHaveLength(2));
      expect(state.updates[1]).toEqual({ name: "Soporte 2", description: support.description, permissions: ["users.manage", "users.read"], expectedRevision: 2 });
      expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
      expect(screen.queryByText(conflictText)).not.toBeInTheDocument();
    });

    it("takes what is saved, without an empty comparison, when keeping my changes would leave just that", async () => {
      const state = withConflict();
      state.current = { ...support, permissions: ["users.read", "roles.read"] };
      await renderSupport();

      // Ana le saca «Ver usuarios»; mientras tanto, Bruno le sumó «Administrar usuarios», que lo incluye.
      await userEvent.click(screen.getByRole("checkbox", { name: "Ver usuarios" }));
      state.current = { ...support, permissions: ["users.read", "roles.read", "users.manage"], revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
      await userEvent.click(await within(screen.getByRole("main")).findByRole("button", { name: "Revisar valores actuales" }));

      // Conservar sus cambios dejaría lo mismo que lo guardado, porque «Ver usuarios» vuelve con lo que lo incluye: no hay
      // nada que elegir. Toma lo leído, sin una comparación vacía, y queda sin nada que guardar; por qué volvió lo dice el
      // motivo de su casilla.
      await waitFor(() => expect(screen.getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked());
      expect(screen.queryByRole("region", { name: "Revisar cambios" })).not.toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "Ver usuarios" })).toHaveAttribute("aria-disabled", "true");
      expect(screen.getByRole("checkbox", { name: "Ver usuarios" })).toHaveAccessibleDescription(/Lo incluye «Administrar usuarios»/);
      expect(within(screen.getByRole("main")).queryByRole("button", { name: "Revisar valores actuales" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
      expect(state.updates).toHaveLength(1);
    });

    it("takes what is saved when asked to, and has nothing left to save", async () => {
      const state = withConflict();
      await renderSupport();

      await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
      state.current = { ...support, permissions: ["users.read", "roles.read"], revision: 2 };
      await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
      await userEvent.click(await within(screen.getByRole("main")).findByRole("button", { name: "Revisar valores actuales" }));
      const comparison = await screen.findByRole("region", { name: "Revisar cambios" });

      await userEvent.click(within(comparison).getByRole("button", { name: "Usar valores actuales" }));

      expect(screen.getByRole("checkbox", { name: "Administrar roles" })).not.toBeChecked();
      expect(screen.getByRole("checkbox", { name: "Administrar usuarios" })).not.toBeChecked();
      expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
    });
  });

  it("asks for a name before saving, and typing one takes the error away", async () => {
    const created = vi.fn();
    server.use(
      ...editorHandlers(),
      http.post("/api/roles", () => {
        created();

        return roleCreated();
      }),
    );

    renderRouteWithProviders("/roles/nuevo");

    // Un rol nuevo sin nada cargado no tiene qué guardar; elegir un permiso ya es un cambio, y el nombre se pide al
    // intentar guardarlo.
    const save = await screen.findByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Abrir Usuarios" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Ver usuarios" }));
    await userEvent.click(save);

    const name = screen.getByRole("textbox", { name: "Nombre" });
    expect(await screen.findByText("Poné un nombre.")).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription("Poné un nombre.");
    expect(created).not.toHaveBeenCalled();

    await userEvent.type(name, "M");

    expect(screen.queryByText("Poné un nombre.")).not.toBeInTheDocument();
    expect(name).not.toHaveAttribute("aria-invalid");
  });

  it("puts a repeated name under the field and keeps what was picked", async () => {
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", () =>
        HttpResponse.json(
          { status: 409, code: "Roles.Role.AlreadyExists", detail: "Ya existe un rol con ese nombre." },
          { status: 409 },
        ),
      ),
    );

    await renderSupport();

    const name = screen.getByRole("textbox", { name: "Nombre" });
    await userEvent.clear(name);
    await userEvent.type(name, "Auditoría");
    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    // El texto es el del front, elegido por el código, y va debajo del nombre, no arriba del formulario.
    expect(await screen.findByText("Ya hay un rol con ese nombre.")).toBeInTheDocument();
    expect(name).toHaveAccessibleDescription("Ya hay un rol con ese nombre.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: "Administrar roles" })).toBeChecked();
    expect(name).toHaveValue("Auditoría");
  });

  it("puts a validation error of the name under the field", async () => {
    server.use(
      ...editorHandlers(),
      http.post("/api/roles", () =>
        HttpResponse.json(
          {
            status: 400,
            code: "Validation.Failed",
            detail: "Revisá los datos.",
            errors: { name: ["El nombre no puede tener más de 256 caracteres."] },
          },
          { status: 400 },
        ),
      ),
    );

    renderRouteWithProviders("/roles/nuevo");

    await userEvent.type(await screen.findByRole("textbox", { name: "Nombre" }), "Mesa de ayuda");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(await screen.findByRole("textbox", { name: "Nombre" })).toHaveAccessibleDescription(
      "El nombre no puede tener más de 256 caracteres.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("puts a validation error of the description under its field, and typing takes it away", async () => {
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", () =>
        HttpResponse.json(
          {
            status: 400,
            code: "Validation.Failed",
            detail: "Revisá los campos marcados.",
            errors: { description: ["La descripción no puede tener más de 256 caracteres."] },
          },
          { status: 400 },
        ),
      ),
    );

    await renderSupport();

    const description = screen.getByRole("textbox", { name: "Descripción" });
    await userEvent.type(description, "!");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    // El `detail` de una validación pide revisar los campos marcados: arriba, sin ninguno marcado, no diría nada.
    await waitFor(() =>
      expect(description).toHaveAccessibleDescription("La descripción no puede tener más de 256 caracteres."),
    );
    expect(description).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText("Revisá los campos marcados.")).not.toBeInTheDocument();

    await userEvent.type(description, "{Backspace}");

    expect(description).not.toHaveAccessibleDescription();
    expect(description).not.toHaveAttribute("aria-invalid");
  });

  it("marks every field the backend rejected at once", async () => {
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", () =>
        HttpResponse.json(
          {
            status: 400,
            code: "Validation.Failed",
            detail: "Revisá los campos marcados.",
            errors: {
              name: ["El nombre no puede tener más de 64 caracteres."],
              description: ["La descripción no puede tener más de 256 caracteres."],
            },
          },
          { status: 400 },
        ),
      ),
    );

    await renderSupport();

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveAccessibleDescription(
        "El nombre no puede tener más de 64 caracteres.",
      ),
    );
    expect(screen.getByRole("textbox", { name: "Descripción" })).toHaveAccessibleDescription(
      "La descripción no puede tener más de 256 caracteres.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
  });

  it("says what is wrong with a field the screen does not show, in one notification", async () => {
    const errorToast = vi.spyOn(toast, "error");
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", () =>
        HttpResponse.json(
          {
            status: 400,
            code: "Validation.Failed",
            detail: "Revisá los campos marcados.",
            errors: { permissions: ["Hay un permiso que no existe."] },
          },
          { status: 400 },
        ),
      ),
    );

    await renderSupport();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(errorToast).toHaveBeenCalledWith("Hay un permiso que no existe.", expect.objectContaining({ duration: 10000 })));
    expect(errorToast).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Revisá los campos marcados.")).not.toBeInTheDocument();
  });

  it("does not let the name and the description grow past what the backend accepts", async () => {
    server.use(...editorHandlers());

    renderRouteWithProviders("/roles/nuevo");

    expect(await screen.findByRole("textbox", { name: "Nombre" })).toHaveAttribute("maxlength", "64");
    expect(screen.getByRole("textbox", { name: "Descripción" })).toHaveAttribute("maxlength", "256");
  });

  it("puts any other error in one notification", async () => {
    const errorToast = vi.spyOn(toast, "error");
    server.use(
      ...editorHandlers(),
      // Otro administrador lo borró mientras esta pantalla estaba abierta.
      http.put("/api/roles/r3", () =>
        HttpResponse.json({ status: 404, code: "Roles.Role.NotFound", detail: "No encontramos el rol." }, { status: 404 }),
      ),
    );

    await renderSupport();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(errorToast).toHaveBeenCalledWith("No encontramos el rol.", expect.objectContaining({ duration: 10000 })));
    expect(errorToast).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nombre" })).not.toHaveAccessibleDescription();
  });

  it("says it is saving and does not let the button be pressed twice", async () => {
    let release: (() => void) | undefined;
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });

        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { router } = await renderSupport();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    // Con el aro antes del gerundio: no alcanza con apagar el botón.
    const saving = await screen.findByRole("button", { name: "Guardando…" });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    // La pantalla no se tapa: lo escrito sigue a la vista.
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Soporte");

    await waitFor(() => expect(release).toBeDefined());
    release?.();

    await waitFor(() => expect(router.state.location.pathname).toBe("/roles"));
  });

  it("does not ask while it saves, and a save that ends after leaving does not bring you back", async () => {
    const toastSuccess = vi.spyOn(toast, "success");
    let release: (() => void) | undefined;
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });

        return new HttpResponse(null, { status: 204 });
      }),
    );

    const { router } = await renderSupport();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("button", { name: "Guardando…" })).toBeDisabled();

    // Lo cambiado ya salió: preguntar si se descarta "lo que no se guardó" no sería cierto.
    const crumbs = within(screen.getByRole("navigation", { name: /migas de pan/i }));
    await userEvent.click(crumbs.getByRole("link", { name: "Inicio" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await screen.findByRole("heading", { name: "Inicio", level: 1 });

    await waitFor(() => expect(release).toBeDefined());
    release?.();

    // El guardado termina y lo avisa, pero la persona ya eligió a dónde ir: no se la lleva al listado.
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Guardamos los cambios.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 4000 })));
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    await waitFor(() => expect(router.state.navigation.state).toBe("idle"));
    expect(router.state.location.pathname).toBe("/");
  });

  it("tells what went wrong when a save fails after leaving the screen", async () => {
    const toastError = vi.spyOn(toast, "error");
    let release: (() => void) | undefined;
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r3", async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });

        return HttpResponse.json(
          { status: 409, code: "Roles.Role.AlreadyExists", detail: "Ya existe un rol con ese nombre." },
          { status: 409 },
        );
      }),
    );

    const { router } = await renderSupport();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("button", { name: "Guardando…" })).toBeDisabled();

    const crumbs = within(screen.getByRole("navigation", { name: /migas de pan/i }));
    await userEvent.click(crumbs.getByRole("link", { name: "Inicio" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));

    await waitFor(() => expect(release).toBeDefined());
    release?.();

    // La pantalla ya no está para mostrarlo debajo del nombre, y sin aviso la persona creería que se guardó.
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Ya hay un rol con ese nombre.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 10000 })));
  });

  it("follows the typed name in the title and the crumbs", async () => {
    server.use(...editorHandlers());

    await renderSupport();

    await waitFor(() => expect(currentCrumb()).toHaveTextContent("Soporte"));

    const name = screen.getByRole("textbox", { name: "Nombre" });
    await userEvent.clear(name);

    // El texto exacto, no `toHaveTextContent`: ese colapsa y recorta los espacios, y no vería si falta el recorte.
    expect(pageTitle().textContent).toBe("Editar el rol sin nombre");
    await waitFor(() => expect(currentCrumb()?.textContent).toBe("Rol"));

    // Solo espacios es un nombre vacío: sin el recorte, el título terminaría en blanco y la miga sería un hueco
    // anunciado como la página actual.
    await userEvent.type(name, "   ");

    expect(pageTitle().textContent).toBe("Editar el rol sin nombre");
    await waitFor(() => expect(currentCrumb()?.textContent).toBe("Rol"));

    await userEvent.clear(name);
    await userEvent.type(name, "  Mesa de ayuda ");

    expect(pageTitle().textContent).toBe("Editar el rol Mesa de ayuda");
    await waitFor(() => expect(currentCrumb()?.textContent).toBe("Mesa de ayuda"));
  });

  it("enables Save only while there are changes and shows no unsaved status", async () => {
    server.use(...editorHandlers());

    await renderSupport();

    // Guardar habilitado ya dice que hay cambios: el encabezado no lo repite al lado del título.
    const save = screen.getByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    expect(save).toBeEnabled();
    expect(screen.queryByText("Cambios sin guardar")).not.toBeInTheDocument();

    // Volver a lo que estaba no es un cambio, aunque se haya tocado.
    await userEvent.click(screen.getByRole("checkbox", { name: "Administrar roles" }));
    expect(save).toBeDisabled();

    await userEvent.type(screen.getByRole("textbox", { name: "Descripción" }), "!");
    expect(save).toBeEnabled();
    expect(screen.queryByText("Cambios sin guardar")).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole("textbox", { name: "Descripción" }), "{Backspace}");
    expect(save).toBeDisabled();
  });

  it("goes straight back to the listing on Cancel when there is nothing to lose", async () => {
    server.use(...editorHandlers());

    const { router } = await renderSupport();

    await userEvent.click(screen.getByRole("link", { name: "Cancelar" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles");
  });

  it("asks before throwing changes away: keep editing stays, discard goes back", async () => {
    server.use(...editorHandlers());

    const { router } = await renderSupport();

    await userEvent.type(screen.getByRole("textbox", { name: "Nombre" }), " 2");
    await userEvent.click(screen.getByRole("link", { name: "Cancelar" }));

    const dialog = await screen.findByRole("dialog", { name: "¿Descartar los cambios?" });
    expect(dialog).toHaveAccessibleDescription("Lo que cambiaste en este rol no se guardó.");

    await userEvent.click(within(dialog).getByRole("button", { name: "Seguir editando" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/roles/r3");
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Soporte 2");

    // La flecha de la banda también pasa por la guarda.
    await userEvent.click(screen.getByRole("link", { name: "Volver a Roles y permisos" }));
    await userEvent.click(
      within(await screen.findByRole("dialog", { name: "¿Descartar los cambios?" })).getByRole("button", {
        name: "Descartar",
      }),
    );

    expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles");
  });

  it("says the role no longer exists, and its button goes back to the listing", async () => {
    const toastError = vi.spyOn(toast, "error");
    // `GET /api/roles/r3` responde 404 con `Roles.Role.NotFound`.
    server.use(...editorHandlers([admin, user, audit]));

    const { router } = renderRouteWithProviders("/roles/r3");

    expect(await screen.findByText("Este rol ya no existe")).toBeInTheDocument();
    // La pantalla ya lo explica: un aviso con el `detail` del 404 lo diría dos veces.
    expect(toastError).not.toHaveBeenCalled();
    expect(screen.getByText("Alguien lo borró, o el link que abriste es de antes.")).toBeInTheDocument();
    // No hay nada que reintentar: el rol no va a volver.
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();

    // Hay dos enlaces con ese nombre: la flecha de la banda y el botón del estado, que es el que tiene texto.
    const back = screen
      .getAllByRole("link", { name: "Volver a Roles y permisos" })
      .find((link) => link.textContent === "Volver a Roles y permisos");
    expect(back).toBeDefined();
    await userEvent.click(back as HTMLElement);

    expect(await screen.findByRole("heading", { level: 1, name: "Roles y permisos" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/roles");
  });

  it("keeps the failed load state generic, and Retry asks again", async () => {
    let requests = 0;
    server.use(
      http.get("/api/me", () => HttpResponse.json(manager)),
      http.get("/api/permissions", () => HttpResponse.json(permissionGroups)),
      http.get("/api/roles/r3", () => {
        requests += 1;

        return requests === 1
          ? HttpResponse.json(
              { status: 500, code: "General.Unexpected", detail: "Ocurrió un error.", traceId: "0HN7-A2" },
              { status: 500 },
            )
          : HttpResponse.json(support);
      }),
    );

    renderRouteWithProviders("/roles/r3");

    expect(await screen.findByText("No pudimos cargar el rol")).toBeInTheDocument();
    expect(screen.queryByText("Código para reportar: 0HN7-A2")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Editar el rol Soporte" })).toBeInTheDocument();
    expect(requests).toBe(2);
  });

  it("shows the catalog failing the same way", async () => {
    server.use(
      http.get("/api/me", () => HttpResponse.json(manager)),
      http.get("/api/permissions", () =>
        HttpResponse.json({ status: 500, code: "General.Unexpected", traceId: "0HN7-B3" }, { status: 500 }),
      ),
    );

    renderRouteWithProviders("/roles/nuevo");

    expect(await screen.findByText("No pudimos cargar el rol")).toBeInTheDocument();
    expect(screen.queryByText("Código para reportar: 0HN7-B3")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });

  it("shows Admin read-only, with every permission and no way to save", async () => {
    server.use(...editorHandlers());

    renderRouteWithProviders("/roles/r1");

    expect(await screen.findByRole("heading", { level: 1, name: "Admin" })).toBeInTheDocument();
    expect(screen.queryByText("Del sistema")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Lo que va a poder hacer" })).not.toBeInTheDocument();
    // Sus áreas arrancan cerradas y la banda no lleva tilde: que tiene todo, y que por eso no se cambia, lo dice la (i) del
    // título (RO1-A), sin un texto que lo repita.
    expect(screen.queryByText("Todos los permisos")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Más información sobre Admin" })).toHaveAccessibleDescription(
      "Es el rol del sistema con todos los permisos: no se cambia.",
    );
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Cancelar" })).not.toBeInTheDocument();

    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "Descripción" })).toHaveAttribute("readonly");
    expect(screen.getByRole("textbox", { name: "Descripción" })).not.toHaveAttribute("placeholder");

    // Una lectura: sin casillas que no se pueden tocar. Tiene todo, así que sus áreas empiezan cerradas, y cada una se
    // abre para leer los nombres de lo que tiene.
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    areas.forEach((area) => expect(areaArrow(area)).toHaveAttribute("aria-expanded", "false"));
    expect(screen.queryByText("Ver usuarios")).not.toBeInTheDocument();

    for (const area of areas) {
      await userEvent.click(areaArrow(area));
    }

    for (const permission of ["Ver usuarios", "Administrar usuarios", "Ver roles", "Administrar roles", "Administrar la configuración"]) {
      expect(screen.getByText(permission)).toBeInTheDocument();
    }
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("shows the name of User read-only, and saves a change of its permissions", async () => {
    const updates: unknown[] = [];
    server.use(
      ...editorHandlers(),
      http.put("/api/roles/r2", async ({ request }) => {
        updates.push(await request.json());

        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderRouteWithProviders("/roles/r2");

    const name = await screen.findByRole("textbox", { name: "Nombre" });
    expect(name).toHaveValue("User");
    expect(name).toHaveAttribute("readonly");
    // Por qué no se cambia no es obvio: va en la (i) de «Nombre», nunca en un texto debajo del campo.
    expect(name).toHaveAccessibleDescription("Es un rol del sistema: el nombre no se cambia.");
    expect(screen.getByRole("button", { name: "Más información sobre Nombre" })).toBeInTheDocument();
    expect(screen.queryByText("Los roles del sistema no cambian de nombre.")).not.toBeInTheDocument();
    expect(screen.queryByText("Del sistema")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Lo que va a poder hacer" })).not.toBeInTheDocument();

    // User no tiene permisos: sus áreas empiezan cerradas.
    await userEvent.click(areaArrow("Usuarios"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Ver usuarios" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(updates).toEqual([
        { name: "User", description: "Lo que tiene cualquier cuenta.", permissions: ["users.read"], expectedRevision: 1 },
      ]),
    );
  });

  // Las dos rutas del editor: quien solo lee roles no puede crear uno ni abrir uno con "Guardar" a la vista.
  it.each(["/roles/nuevo", "/roles/r3"])("shows whoever lacks roles.manage on %s that there is no permission, in place", async (path) => {
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["roles.read"] })));

    const { router } = renderRouteWithProviders(path);

    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);
  });

  it("puts the role in the crumbs, under its section, and opens its group in the administration panel", async () => {
    server.use(...editorHandlers());

    await renderSupport();

    const crumbs = within(screen.getByRole("navigation", { name: /migas de pan/i }));
    await waitFor(() =>
      expect(crumbs.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
        "Inicio",
        "Gestión de usuarios",
        "Roles y permisos",
        "Soporte",
      ]),
    );
    expect(crumbs.getByRole("link", { name: "Roles y permisos" })).toHaveAttribute("href", "/roles");

    // El grupo vive en el panel de Administración, que se abre solo en las rutas de su sección.
    const panel = within(screen.getByRole("navigation", { name: /^administración$/i }));
    expect(panel.getByRole("button", { name: /gestión de usuarios/i })).toHaveAttribute("aria-expanded", "true");
    expect(panel.getByRole("link", { name: /roles y permisos/i })).toHaveAttribute("aria-current", "page");
  });

  it("shows the next role when moving from one role's screen to another's", async () => {
    server.use(...editorHandlers());

    const { router } = await renderSupport();

    // La misma ruta con otro id: sin remontar, la pantalla se quedaba con lo sembrado del rol anterior.
    await act(() => router.navigate("/roles/r4"));

    expect(await screen.findByRole("heading", { level: 1, name: "Editar el rol Auditoría" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveValue("Auditoría");
    expect(
      within(screen.getByRole("rowgroup", { name: "Configuración" })).getByRole("checkbox", {
        name: "Administrar la configuración",
      }),
    ).toBeChecked();
    // Lo sembrado del rol nuevo es su punto de partida: llega sin nada que guardar.
    expect(screen.getByRole("button", { name: "Guardar" })).toBeDisabled();
  });

  it("invalidates role options and user filter options when creating or updating a role", async () => {
    server.use(
      ...editorHandlers(),
      http.get("/api/roles/paged", () => HttpResponse.json({ items: [admin, user, support], page: 1, pageSize: 20, totalCount: 3, totalPages: 1, hasPrevious: false, hasNext: false })),
      http.post("/api/roles", () => roleCreated()),
      http.put("/api/roles/r3", () => new HttpResponse(null, { status: 204 })),
    );

    queryClient.setQueryData(roleOptionsQueryKey, []);
    queryClient.setQueryData(userFilterOptionsQueryKey, { roles: ["Admin", "Soporte", "User"], createdWithin: [7, 30] });
    renderRouteWithProviders("/roles/nuevo");
    await userEvent.type(await screen.findByRole("textbox", { name: "Nombre" }), "Ventas");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(queryClient.getQueryState(roleOptionsQueryKey)?.isInvalidated).toBe(true));
    expect(queryClient.getQueryState(userFilterOptionsQueryKey)?.isInvalidated).toBe(true);

    queryClient.clear();
    queryClient.setQueryData(roleOptionsQueryKey, []);
    queryClient.setQueryData(userFilterOptionsQueryKey, { roles: ["Admin", "Soporte", "User"], createdWithin: [7, 30] });
    await renderSupport();
    const nameInput = screen.getByRole("textbox", { name: "Nombre" });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Soporte Nivel 2");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(queryClient.getQueryState(roleOptionsQueryKey)?.isInvalidated).toBe(true));
    expect(queryClient.getQueryState(userFilterOptionsQueryKey)?.isInvalidated).toBe(true);
  });
});
