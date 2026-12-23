import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { currentUser } from "@/test/mocks/handlers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs";
import { renderRouteWithProviders, renderWithProviders } from "@/test/utils/renderWithProviders";
import { queryClient } from "@/shared/api/queryClient";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { currentScreen, supportContext } from "@/shared/lib/supportContext";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

async function breadcrumbs() {
  // Las barras separadoras son `aria-hidden`, así que no salen como `listitem`: esto lee las migas como
  // las lee un lector de pantalla, que es lo que importa.
  return within(await screen.findByRole("navigation", { name: /migas de pan/i })).getAllByRole("listitem");
}

/// Una pantalla hija de mentira: lo único que hace es poner (o no) el último nivel de las migas, como lo va a
/// hacer la del rol.
function ChildScreen({ leaf, parent }: { leaf?: string; parent?: string }) {
  useBreadcrumbLeaf(leaf, parent);

  return null;
}

/// Las migas sueltas, en una ruta cualquiera. Se prueba la pieza sola a propósito: así cada caso elige la hoja
/// que quiere, incluso ninguna, sin depender de lo que pida una pantalla real. El recorrido contra las rutas
/// de verdad (`/roles/{id}` con el nombre del rol) vive en `RoleEditorPage.test.tsx`.
function renderBreadcrumbsAt(path: string, leaf?: string) {
  return renderWithProviders(
    <MemoryRouter initialEntries={[path]}>
      <Breadcrumbs />
      <ChildScreen leaf={leaf} />
    </MemoryRouter>,
  );
}

describe("Breadcrumbs", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  it("shows the group of a screen that lives inside one", async () => {
    // El fundamento visual sacó la descripción de las pantallas porque el grupo ya se lee en el menú y en
    // las migas. Si las migas se quedaran en dos niveles, ese lugar no existiría.
    renderRouteWithProviders("/usuarios");

    expect((await breadcrumbs()).map((item) => item.textContent)).toEqual([
      "Inicio",
      "Gestión de usuarios",
      "Usuarios",
    ]);
  });

  it("hangs «Biblioteca» from «Gestión de formularios», not from the design listing", async () => {
    renderBreadcrumbsAt("/formularios/biblioteca");

    const items = await breadcrumbs();

    expect(items.map((item) => item.textContent)).toEqual(["Inicio", "Gestión de formularios", "Biblioteca"]);
    expect(items[2]).toHaveAttribute("aria-current", "page");
  });

  it("leaves the middle level out for a screen that is not in a group", async () => {
    renderRouteWithProviders("/perfil");

    expect((await breadcrumbs()).map((item) => item.textContent)).toEqual(["Inicio", "Mi perfil"]);
  });

  it("reads a screen with a trailing slash as the screen itself", async () => {
    // El router abre "/roles/" como "/roles", así que es el listado: sus migas son las del listado, no solo
    // "Inicio" como página actual.
    renderBreadcrumbsAt("/roles/");

    const items = await breadcrumbs();

    expect(items.map((item) => item.textContent)).toEqual(["Inicio", "Gestión de usuarios", "Roles y permisos"]);
    expect(items[2]).toHaveAttribute("aria-current", "page");
  });

  it("is only Inicio on the dashboard", async () => {
    renderRouteWithProviders("/");

    expect((await breadcrumbs()).map((item) => item.textContent)).toEqual(["Inicio"]);
  });

  it("names a screen that hangs from none and is not in the menu, such as a report", async () => {
    renderBreadcrumbsAt("/reportes/ventas", "Ventas");

    const items = await breadcrumbs();

    expect(items.map((item) => item.textContent)).toEqual(["Inicio", "Ventas"]);
    expect(within(items[0]).getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/");
    expect(items[1]).toHaveAttribute("aria-current", "page");
  });

  describe("on a child route", () => {
    it("links back to the screen it hangs from and ends in the leaf the screen sets", async () => {
      renderBreadcrumbsAt("/roles/abc", "Soporte");

      const items = await breadcrumbs();

      expect(items.map((item) => item.textContent)).toEqual([
        "Inicio",
        "Gestión de usuarios",
        "Roles y permisos",
        "Soporte",
      ]);
      // El padre es un enlace: es el camino de vuelta al listado. La hoja es la página actual.
      expect(within(items[2]).getByRole("link", { name: "Roles y permisos" })).toHaveAttribute("href", "/roles");
      expect(items[3]).toHaveAttribute("aria-current", "page");
    });

    it("ends in the link to its section until the screen sets the leaf", async () => {
      // Mientras la pantalla no dijo cómo se llama, el enlace queda último pero no es la página actual:
      // decir que sí sería anunciar que estás en el listado.
      renderBreadcrumbsAt("/roles/abc");

      const items = await breadcrumbs();

      expect(items.map((item) => item.textContent)).toEqual(["Inicio", "Gestión de usuarios", "Roles y permisos"]);
      expect(within(items[2]).getByRole("link", { name: "Roles y permisos" })).toBeInTheDocument();
      expect(items.filter((item) => item.hasAttribute("aria-current"))).toEqual([]);
    });

    it("does not change the crumbs of the screen itself", async () => {
      // Una hoja que quedó puesta no le agrega un nivel a una ruta que está en el menú.
      renderBreadcrumbsAt("/roles", "Soporte");

      const items = await breadcrumbs();

      expect(items.map((item) => item.textContent)).toEqual(["Inicio", "Gestión de usuarios", "Roles y permisos"]);
      expect(items[2]).toHaveAttribute("aria-current", "page");
      expect(within(items[2]).queryByRole("link")).not.toBeInTheDocument();
    });
  });
});

it.each([true, false])("uses the confirmed PDF parent and links it only with template read: %s", async canRead => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: canRead ? ["formrules.manage", "formtemplates.read"] : ["formrules.manage"] })));
  renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/pdf"]}>
    <Breadcrumbs/><ChildScreen leaf="Diseño del PDF" parent="Visita confirmada"/>
  </MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Visita confirmada", "Diseño del PDF"]);
  expect(items[2]).toHaveAttribute("aria-current", "page");
  if (canRead) expect(await within(items[1]).findByRole("link", { name: "Visita confirmada" })).toHaveAttribute("href", "/formularios/form-id");
  else expect(within(items[1]).queryByRole("link")).not.toBeInTheDocument();
});

it("keeps the PDF route current before its confirmed labels arrive", async () => {
  renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/pdf"]}><Breadcrumbs/></MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Diseño del PDF"]);
  expect(items[1]).toHaveAttribute("aria-current", "page");
});

it.each(["/formularios/form-id/respuestas", "/formularios/form-id/respuestas/record-id"])("keeps the form breadcrumb unchanged in the sheet and quick-detail route %s", async path => {
  renderWithProviders(<MemoryRouter initialEntries={[path]}><Breadcrumbs/><ChildScreen leaf="Registrar visita"/></MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Gestión de formularios", "Formularios", "Registrar visita"]);
  expect(within(items[2]).getByRole("link")).toHaveAttribute("href", "/formularios");
  expect(items[3]).toHaveAttribute("aria-current", "page");
  expect(within(items[3]).queryByRole("link")).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Respuestas" })).not.toBeInTheDocument();
});

it("keeps the full response under MF1 without linking a reader to template design", async () => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read"] })));
  renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/respuestas/record-id/completa"]}>
    <Breadcrumbs/><ChildScreen leaf="VIS-000024" parent="Registrar visita"/>
  </MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Gestión de formularios", "Formularios", "Registrar visita", "VIS-000024"]);
  expect(within(items[1]).queryByRole("link")).not.toBeInTheDocument();
  expect(within(items[2]).getByRole("link")).toHaveAttribute("href", "/formularios");
  expect(within(items[3]).getByRole("link")).toHaveAttribute("href", "/formularios/form-id/respuestas");
  expect(items[4]).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("link", { name: "Diseñar formularios" })).not.toBeInTheDocument();
});

// Whoever only completes forms also has a sheet: the one of their own responses (CW6-C).
it.each([[["formrecords.read", "formrecords.create"]], [["formrecords.create"]]] as const)("hangs «Nueva respuesta» from its form's sheet %j", async permissions => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })));
  renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/cargar"]}>
    <Breadcrumbs/><ChildScreen leaf="Nueva respuesta" parent="Registrar visita"/>
  </MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Gestión de formularios", "Formularios", "Registrar visita", "Nueva respuesta"]);
  expect(within(items[2]).getByRole("link")).toHaveAttribute("href", "/formularios");
  expect(await within(items[3]).findByRole("link")).toHaveAttribute("href", "/formularios/form-id/respuestas");
  expect(items[4]).toHaveAttribute("aria-current", "page");
});

// Correcting happens in the full view (VF1-A), which hangs from the form's sheet, with «Corregir VIS-000024» as its leaf.
it("hangs «Corregir» from its form's sheet", async () => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read", "formrecords.amend"] })));
  renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/respuestas/record-id/completa"]}>
    <Breadcrumbs/><ChildScreen leaf="Corregir VIS-000024" parent="Registrar visita"/>
  </MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Gestión de formularios", "Formularios", "Registrar visita", "Corregir VIS-000024"]);
  expect(await within(items[3]).findByRole("link")).toHaveAttribute("href", "/formularios/form-id/respuestas");
  expect(items[4]).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("link", { name: "Diseñar formularios" })).not.toBeInTheDocument();
});

// FU2-A: the editor hangs from «Formularios», the one list of the forms; an open document, from «Documentos recibidos».
it.each([["/formularios/form-id", "Formularios", "/formularios"], ["/formularios/documentos/doc-id", "Documentos recibidos", "/formularios/documentos"]] as const)("hangs %s from its page of the panel", async (path, name, href) => {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formtemplates.read", "formdocuments.read"] })));
  renderWithProviders(<MemoryRouter initialEntries={[path]}><Breadcrumbs/><ChildScreen leaf="Registrar visita"/></MemoryRouter>);
  const items = await breadcrumbs();
  expect(items.map(item => item.textContent)).toEqual(["Inicio", "Gestión de formularios", name, "Registrar visita"]);
  expect(within(items[2]).getByRole("link")).toHaveAttribute("href", href);
});

// AB-163: a request to the support carries the screen opened before Soporte, by the name its breadcrumbs give it and its path
// without the query; the breadcrumbs write it while the person navigates.
describe("the screen for a request to the support", () => {
  it("is the one opened before Soporte, with its path without what follows ?", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MemoryRouter initialEntries={["/usuarios?search=ana#fila"]}><Breadcrumbs/><Link to="/soporte">Soporte</Link></MemoryRouter>);
    expect((await breadcrumbs()).map((item) => item.textContent)).toEqual(["Inicio", "Gestión de usuarios", "Usuarios"]);
    // The address keeps its query, only in memory, as the way back from «Reportar el problema» (AB-262).
    await waitFor(() => expect(currentScreen()).toEqual({ screen: { name: "Usuarios", path: "/usuarios" }, returnTo: "/usuarios?search=ana" }));
    await user.click(screen.getByRole("link", { name: "Soporte" }));
    await waitFor(() => expect(supportContext().screen).toEqual({ name: "Usuarios", path: "/usuarios" }));
  });

  it("is named by the leaf of a form's screen", async () => {
    const user = userEvent.setup();
    renderWithProviders(<MemoryRouter initialEntries={["/formularios/form-id/cargar"]}>
      <Breadcrumbs/><ChildScreen leaf="Nueva respuesta" parent="Registrar visita"/><Link to="/soporte">Soporte</Link>
    </MemoryRouter>);
    expect((await breadcrumbs()).at(-1)).toHaveTextContent("Nueva respuesta");
    await user.click(screen.getByRole("link", { name: "Soporte" }));
    await waitFor(() => expect(supportContext().screen).toEqual({ name: "Nueva respuesta", path: "/formularios/form-id/cargar" }));
  });
});
