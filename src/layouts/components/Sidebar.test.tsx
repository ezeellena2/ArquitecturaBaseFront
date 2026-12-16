import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";
import { renderRouteWithProviders, renderWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser, phoneOnlyUser } from "@/test/mocks/handlers";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { server } from "@/test/mocks/server";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

/// Quien tiene las dos pantallas del grupo.
function withBothPermissions() {
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.read", "roles.read"] })),
  );
}

/// Quien ve el panel entero: las dos pantallas del grupo y Configuración.
function withEveryAdministrationPermission() {
  server.use(
    http.get("/api/me", () =>
      HttpResponse.json({ ...currentUser, permissions: ["users.read", "roles.read", "settings.manage"] }),
    ),
  );
}

/// Fuera de una ruta de administración el panel arranca cerrado, y sus pantallas no están en el menú: hay
/// que abrirlo, que es exactamente lo que hace quien usa la aplicación.
async function openAdministration() {
  await userEvent.click(await screen.findByRole("button", { name: /^administración$/i }));
}

describe("Sidebar", () => {
  it("shows the overview without dynamic form links for a reader without template permission", async () => {
    server.use(http.get("/api/me",()=>HttpResponse.json({...currentUser,permissions:["formrecords.read"]})));
    renderRouteWithProviders("/");
    await userEvent.click(await screen.findByRole("button", {name:/^gestión de formularios$/i}));
    expect(screen.queryByRole("link",{name:"Entrega publicada"})).not.toBeInTheDocument();
    expect(screen.getByRole("link",{name:"Formularios"})).toHaveAttribute("href","/formularios");
  });
  // FU2-A: «Formularios» is every screen of a form: the list, the editor, the sheet, the full response and the load.
  it.each([
    "/formularios", "/formularios/form-id", "/formularios/form-id/respuestas",
    "/formularios/form-id/respuestas/record-id", "/formularios/form-id/respuestas/record-id/completa", "/formularios/form-id/cargar",
  ])("marks «Formularios» as current on %s", async path => {
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read", "formapprovals.decide", "formtemplates.read", "formtemplates.manage", "formcatalogs.read"] })));
    renderWithProviders(<MemoryRouter initialEntries={[path]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const panel = await screen.findByRole("navigation", { name: "Gestión de formularios" });
    expect(await within(panel).findByRole("link", { name: "Formularios" })).toHaveAttribute("aria-current", "page");
    expect(within(panel).getAllByRole("link").map(link => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Formularios", "/formularios"], ["Catálogos", "/catalogos"], ["Formularios que faltan", "/formularios/faltantes"],
    ]);
  });

  it.each([[["forms", "form-library"], true], [["forms"], false]] as const)("shows «Biblioteca» only with the library installed (%j)", async (features, shown) => {
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formtemplates.read"] })),
      http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: features })),
    );
    renderWithProviders(<MemoryRouter initialEntries={["/formularios/biblioteca"]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const panel = await screen.findByRole("navigation", { name: "Gestión de formularios" });
    await within(panel).findByRole("link", { name: "Formularios" });
    if (shown) {
      expect(await within(panel).findByRole("link", { name: "Biblioteca" })).toHaveAttribute("aria-current", "page");
      expect(within(panel).getAllByRole("link").map(link => link.textContent)).toEqual(["Formularios", "Biblioteca"]);
    } else {
      expect(within(panel).queryByRole("link", { name: "Biblioteca" })).not.toBeInTheDocument();
    }
    expect(within(panel).getByRole("link", { name: "Formularios" })).not.toHaveAttribute("aria-current", "page");
  });

  it.each([[["whatsapp"], true], [[], false]] as const)("shows WhatsApp settings under Modules only with the module installed (%j)", async (features, shown) => {
    let served = false;
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })),
      http.get("/api/settings/presentation", () => { served = true; return HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: features }); }),
    );
    renderWithProviders(<MemoryRouter initialEntries={["/configuracion"]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const panel = await screen.findByRole("navigation", { name: "Administración" });
    await within(panel).findByRole("link", { name: "General" });
    if (shown) {
      await userEvent.click(await within(panel).findByRole("button", { name: "Módulos" }));
      expect(within(panel).getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "/configuracion/whatsapp");
    } else {
      await waitFor(() => expect(served).toBe(true));
      expect(within(panel).queryByRole("button", { name: "Módulos" })).not.toBeInTheDocument();
      expect(within(panel).queryByRole("link", { name: "WhatsApp" })).not.toBeInTheDocument();
    }
  });

  // CO1-B: «Consumo» is a direct link with either of its zones, each a permission with its module.
  it.each([
    [["ai.read"], ["assistant"], true], [["settings.manage"], ["whatsapp"], true],
    [["ai.read"], ["whatsapp"], false], [["settings.manage"], ["assistant"], false],
  ] as const)("shows «Consumo» with %j and the modules %j: %s", async (granted, features, shown) => {
    let served = false;
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: granted })),
      http.get("/api/settings/presentation", () => { served = true; return HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: features }); }),
    );
    renderWithProviders(<MemoryRouter initialEntries={["/configuracion/consumo"]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const panel = await screen.findByRole("navigation", { name: "Administración" });
    await waitFor(() => expect(served).toBe(true));
    if (granted[0] === "settings.manage") await within(panel).findByRole("button", { name: "Configuración" });
    if (granted[0] === "ai.read" && shown) await within(panel).findByRole("button", { name: "IA y negocio" });
    if (shown) {
      const link = await within(panel).findByRole("link", { name: "Consumo" });
      expect(link).toHaveAttribute("href", "/configuracion/consumo");
      expect(link).toHaveAttribute("aria-current", "page");
      expect(within(panel).getAllByRole("link").at(-1)).toBe(link);
    } else {
      await waitFor(() => expect(within(panel).queryByRole("link", { name: "Consumo" })).not.toBeInTheDocument());
      expect(within(panel).queryByRole("button", { name: "IA y negocio" })).not.toBeInTheDocument();
    }
  });

  // SO1: «Soporte» at the foot of the menu, before Administración and under its line, only with the module and the permission to ask.
  it.each([
    [["helpdesk"], ["helpdesk.request", "users.read"], true],
    [[], ["helpdesk.request", "users.read"], false],
    [["helpdesk"], ["users.read"], false],
  ] as const)("shows «Soporte» with the modules %j and the permissions %j: %s", async (features, granted, shown) => {
    let served = false;
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: granted })),
      http.get("/api/settings/presentation", () => { served = true; return HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: features }); }),
    );
    renderWithProviders(<MemoryRouter initialEntries={["/"]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const menu = await screen.findByRole("navigation", { name: "Navegación principal" });
    const administration = await within(menu).findByRole("button", { name: "Administración" });
    await waitFor(() => expect(served).toBe(true));
    if (shown) {
      const support = await within(menu).findByRole("link", { name: "Soporte" });
      expect(support).toHaveAttribute("href", "/soporte");
      // The last link of the menu, right before Administración.
      expect(within(menu).getAllByRole("link").at(-1)).toBe(support);
      expect(support.compareDocumentPosition(administration) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } else {
      await waitFor(() => expect(within(menu).queryByRole("link", { name: "Soporte" })).not.toBeInTheDocument());
    }
  });

  it("keeps «Soporte» as its icon with its name in the collapsed menu, marked on its screen", async () => {
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
      http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    );
    renderWithProviders(<MemoryRouter initialEntries={["/soporte"]}><Sidebar collapsed onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    expect(await screen.findByRole("link", { name: "Soporte" })).toHaveAttribute("aria-current", "page");
  });

  it.each(["/catalogos", "/formularios/faltantes", "/formularios/documentos", "/formularios/biblioteca"])("does not mark «Formularios» on another page of the panel %s", async path => {
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read", "formtemplates.read", "formtemplates.manage", "formcatalogs.read"] })));
    renderWithProviders(<MemoryRouter initialEntries={[path]}><Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile={false} mobileOpen={false} onCloseMobile={vi.fn()}/></MemoryRouter>);
    const panel = await screen.findByRole("navigation", { name: "Gestión de formularios" });
    expect(await within(panel).findByRole("link", { name: "Formularios" })).not.toHaveAttribute("aria-current", "page");
  });

  // AppProviders usa el queryClient de la app (un singleton). Sin esto, la respuesta de /api/me de un test
  // queda cacheada (staleTime: 30s) y se filtra al siguiente, que pisó el handler con otro permiso.
  beforeEach(() => {
    server.use(
      http.get("/api/roles/paged", () => HttpResponse.json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false })),
      http.get("/api/users", () => HttpResponse.json({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false })),
      http.get("/api/users/filter-counts", () => HttpResponse.json({ roles: [], createdWithin: [] })),
    );
    queryClient.clear();
    globalThis.localStorage.clear();
  });

  it("hides the items whose permission the user does not have", async () => {
    // El handler por defecto de /api/me devuelve permissions: ["users.read"].
    renderRouteWithProviders("/");

    await openAdministration();
    await userEvent.click(await screen.findByRole("button", { name: /gestión de usuarios/i }));

    expect(screen.getByRole("link", { name: /usuarios/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /roles/i })).not.toBeInTheDocument();
  });

  it("hides Usuarios too when the user does not have users.read", async () => {
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: [] })));

    renderRouteWithProviders("/");

    // Acotado a la sidebar (el tablero también muestra el correo en su tarjeta de sesión): espera a que
    // resuelva /api/me, la misma consulta que decide qué ítems esconder. Hasta que no termine, "Usuarios"
    // también está ausente por estar todo pendiente, no porque el filtro haya funcionado. El pie de la
    // sidebar solo pinta el correo una vez que esa consulta trajo al usuario.
    const sidebar = await screen.findByRole("complementary");
    await within(sidebar).findByText("ana@example.com");
    expect(within(sidebar).queryByRole("link", { name: /usuarios/i })).not.toBeInTheDocument();
  });

  it("says that the menu could not be loaded instead of shrinking in silence", async () => {
    server.use(http.get("/api/me", () => HttpResponse.json({ code: "General.Unexpected" }, { status: 500 })));

    renderRouteWithProviders("/");

    const nav = within(await screen.findByRole("navigation", { name: /navegación principal/i }));

    expect(await nav.findByText(/no pudimos cargar tu menú/i)).toBeInTheDocument();
    expect(nav.getByRole("button", { name: /reintentar/i })).toBeInTheDocument();
  });

  it("remembers that the menu is collapsed", async () => {
    renderRouteWithProviders("/");

    await userEvent.click(await screen.findByRole("button", { name: /contraer|expandir/i }));

    expect(globalThis.localStorage.getItem("arquitecturabase.sidebar")).toBe('"collapsed"');
  });

  it("names an account without email nor name by its number, formatted for reading", async () => {
    // Una cuenta creada desde WhatsApp: `/api/me` trae el correo y el nombre en null. El número nunca en E.164.
    server.use(http.get("/api/me", () => HttpResponse.json({ ...phoneOnlyUser, displayName: null })));

    renderRouteWithProviders("/");

    const sidebar = await screen.findByRole("complementary");
    // Una sola vez: sin nombre, el número va en el renglón del nombre y el de abajo no lo repite.
    expect(await within(sidebar).findByText("+54 9 11 2345-6789")).toBeInTheDocument();
    expect(within(sidebar).queryByText("+5491123456789")).not.toBeInTheDocument();
    expect(within(sidebar).getByText("5")).toBeInTheDocument();
  });

  it("shows the number where the email would go when the account has a name but no email", async () => {
    server.use(http.get("/api/me", () => HttpResponse.json(phoneOnlyUser)));

    renderRouteWithProviders("/");

    const sidebar = await screen.findByRole("complementary");
    expect(await within(sidebar).findByText("Ana Pérez")).toBeInTheDocument();
    expect(within(sidebar).getByText("+54 9 11 2345-6789")).toBeInTheDocument();
  });

  it("shows Roles and Configuración only to whoever has their permissions", async () => {
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["roles.read", "settings.manage"] })),
    );

    renderRouteWithProviders("/");

    await openAdministration();
    await userEvent.click(await screen.findByRole("button", { name: /gestión de usuarios/i }));

    expect(screen.getByRole("link", { name: /roles y permisos/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /configuración/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^usuarios$/i })).not.toBeInTheDocument();
  });

  describe("administration panel", () => {
    it("opens from the foot of the menu and closes again from the panel", async () => {
      withEveryAdministrationPermission();

      renderRouteWithProviders("/");

      const trigger = await screen.findByRole("button", { name: /^administración$/i });

      // En el Inicio el panel no está: el menú dice a dónde se puede ir sin listarlo todo.
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("navigation", { name: /^administración$/i })).not.toBeInTheDocument();

      await userEvent.click(trigger);

      const panel = screen.getByRole("navigation", { name: /^administración$/i });
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(within(panel).getByRole("button", { name: /gestión de usuarios/i })).toBeInTheDocument();
      expect(within(panel).getByRole("button", { name: /configuración/i })).toBeInTheDocument();

      await userEvent.click(within(panel).getByRole("button", { name: /cerrar administración/i }));

      expect(screen.queryByRole("navigation", { name: /^administración$/i })).not.toBeInTheDocument();
      expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("opens itself on an administration route", async () => {
      withBothPermissions();

      // Entrar directo a /roles (un favorito, una recarga) tiene que mostrar dónde estás, no un panel
      // cerrado y un menú de un solo ítem.
      renderRouteWithProviders("/roles");

      const panel = await screen.findByRole("navigation", { name: /^administración$/i });
      expect(await within(panel).findByRole("link", { name: /roles y permisos/i })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(screen.getByRole("button", { name: /^administración$/i })).toHaveAttribute("aria-expanded", "true");
    });

    it("closes itself when leaving administration", async () => {
      withBothPermissions();

      renderRouteWithProviders("/roles");

      await screen.findByRole("navigation", { name: /^administración$/i });

      // Acotado al menú: "Inicio" también es el primer nivel de las migas.
      const menu = screen.getByRole("navigation", { name: /navegación principal/i });
      await userEvent.click(within(menu).getByRole("link", { name: /inicio/i }));

      // El panel es de Administración: fuera de sus rutas, ocupar 264 px con lo que no está en pantalla
      // sería robarle ancho al contenido.
      await waitFor(() => expect(screen.queryByRole("navigation", { name: /^administración$/i })).toBeNull());
    });

    // MC3-D: the arrows of the menu live in the Home row, so they stay with the panel open; the panel keeps its own.
    it("keeps the menu arrows in the Home row while the panel is open", async () => {
      withBothPermissions();

      renderRouteWithProviders("/");

      const home = (await screen.findByRole("link", { name: "Inicio" })).closest("li") as HTMLElement;
      expect(within(home).getByRole("button", { name: /contraer menú/i })).toBeInTheDocument();

      await openAdministration();

      expect(screen.getByRole("button", { name: /contraer menú/i })).toBeInTheDocument();
    });

    it("stays a button with the bar collapsed, instead of flattening into loose icons", async () => {
      withBothPermissions();
      globalThis.localStorage.setItem("arquitecturabase.sidebar", '"collapsed"');

      renderRouteWithProviders("/");

      // Contraída, esconder destinos detrás de un desplegable de 40 px cambiaría un clic por dos; el panel
      // no: el mismo clic abre las tres pantallas a la vez, con su ancho entero.
      const trigger = await screen.findByRole("button", { name: /^administración$/i });
      expect(screen.queryByRole("link", { name: /^usuarios$/i })).not.toBeInTheDocument();

      await userEvent.click(trigger);

      const panel = screen.getByRole("navigation", { name: /^administración$/i });
      expect(within(panel).getByRole("button", { name: /gestión de usuarios/i })).toBeInTheDocument();
    });

    it("does not show Administración at all to whoever has none of its permissions", async () => {
      server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: [] })));

      renderRouteWithProviders("/");

      // El pie de la barra pinta el correo recién cuando /api/me respondió: hasta entonces la ausencia
      // sería la del menú pendiente, no la del filtro.
      const sidebar = await screen.findByRole("complementary");
      await within(sidebar).findByText("ana@example.com");
      expect(screen.queryByRole("button", { name: /^administración$/i })).not.toBeInTheDocument();
    });

    it("unfolds inside the drawer on the phone, with no second panel", async () => {
      withBothPermissions();

      // El cajón de móvil ya ocupa la pantalla: un panel al lado no entra. Se monta la barra sola, en móvil,
      // porque `useMediaQuery` no cambia con el ancho en jsdom.
      renderWithProviders(
        <MemoryRouter initialEntries={["/"]}>
          <Sidebar collapsed={false} onToggleCollapsed={vi.fn()} isMobile mobileOpen onCloseMobile={vi.fn()} />
        </MemoryRouter>,
      );

      await userEvent.click(await screen.findByRole("button", { name: /^administración$/i }));

      expect(screen.queryByRole("navigation", { name: /^administración$/i })).not.toBeInTheDocument();

      // Los hijos quedan a tres niveles: Administración, el grupo, y la pantalla.
      await userEvent.click(await screen.findByRole("button", { name: /gestión de usuarios/i }));

      expect(screen.getByRole("link", { name: /^usuarios$/i })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /roles y permisos/i })).toBeInTheDocument();
    });
  });

  describe("submenu", () => {
    it("starts folded away from its screens and unfolds when pressed", async () => {
      withBothPermissions();

      renderRouteWithProviders("/");

      await openAdministration();

      const group = await screen.findByRole("button", { name: /gestión de usuarios/i });

      // En el Inicio ningún hijo está activo: el grupo arranca plegado, y sus pantallas no se dibujan.
      expect(group).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("link", { name: /^usuarios$/i })).not.toBeInTheDocument();

      await userEvent.click(group);

      expect(group).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("link", { name: /^usuarios$/i })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /roles y permisos/i })).toBeInTheDocument();
    });

    it("opens itself on the screen of one of its children", async () => {
      withBothPermissions();

      // Entrar directo a /roles abre el panel y, adentro, el grupo de la ruta activa.
      renderRouteWithProviders("/roles");

      expect(await screen.findByRole("button", { name: /gestión de usuarios/i })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(await screen.findByRole("link", { name: /roles y permisos/i })).toHaveAttribute("aria-current", "page");
    });

    it("opens itself on a child route of one of its screens, with that screen marked", async () => {
      withBothPermissions();

      // /roles/abc (la pantalla de un rol) no está en el menú, pero es parte de "Roles y permisos". Se monta la
      // barra sola a propósito, en esa URL, para probar la pieza sin la pantalla del rol y lo que pide; el
      // recorrido contra las rutas de verdad vive en `RoleEditorPage.test.tsx`.
      renderWithProviders(
        <MemoryRouter initialEntries={["/roles/abc"]}>
          <Sidebar
            collapsed={false}
            onToggleCollapsed={vi.fn()}
            isMobile={false}
            mobileOpen={false}
            onCloseMobile={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(await screen.findByRole("button", { name: /gestión de usuarios/i })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(await screen.findByRole("link", { name: /roles y permisos/i })).toHaveAttribute("aria-current", "page");
    });

    it("stays open while navigating between its children", async () => {
      withBothPermissions();

      renderRouteWithProviders("/roles");

      const users = await screen.findByRole("link", { name: /^usuarios$/i });

      await userEvent.click(users);

      // La ruta es `lazy`: el enlace ya existe, lo que tarda en llegar es que pase a ser el activo.
      await waitFor(() => expect(users).toHaveAttribute("aria-current", "page"));
      expect(screen.getByRole("button", { name: /gestión de usuarios/i })).toHaveAttribute("aria-expanded", "true");
    });

    it("shows a single child to whoever has a single permission", async () => {
      // Este es el riesgo del patrón: que el submenú dibuje sus hijos completos y el permiso se controle
      // recién al entrar. El permiso es de cada hijo, no del grupo. El handler por defecto trae users.read.
      renderRouteWithProviders("/usuarios");

      const group = await screen.findByRole("button", { name: /gestión de usuarios/i });
      const children = within(group.closest("li") as HTMLElement).getAllByRole("link");

      expect(children).toHaveLength(1);
      expect(children[0]).toHaveAccessibleName(/usuarios/i);
    });

    it("does not show the group at all to whoever has none of its permissions", async () => {
      server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })));

      server.use(http.get("/api/settings", () => HttpResponse.json({ registrationMode: "InviteOnly", defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, revision: 1 })));
      renderRouteWithProviders("/configuracion");

      // Configuración es el otro ítem del panel: esperar a que aparezca prueba que los permisos ya llegaron,
      // así la ausencia del grupo no es la del menú todavía pendiente.
      expect(await screen.findByRole("button", { name: /configuración/i })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /gestión de usuarios/i })).not.toBeInTheDocument();
    });
  });
});

it("shows «Formularios» to whoever only completes forms, without the design or catalogs links", async () => {
  queryClient.clear();
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.create"] })),
    http.get("/api/forms/overview", () => HttpResponse.json({ forms: { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false },
      filterCounts: { active: 0, deactivated: 0, deactivatedPending: null } })));
  renderRouteWithProviders("/");
  await userEvent.click(await screen.findByRole("button", { name: /^gestión de formularios$/i }));
  expect(await screen.findByRole("link", { name: "Formularios" })).toHaveAttribute("href", "/formularios");
  expect(screen.queryByRole("link", { name: "Catálogos" })).not.toBeInTheDocument();
});
