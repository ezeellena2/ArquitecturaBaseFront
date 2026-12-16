import { describe, expect, it } from "vitest";
import { administration, branchOf, forms, isFormsPath, isAdministrationPath, isBranch, parentLinkOf, screenLinkOf } from "./navigation";

describe("parentLinkOf", () => {
  it("finds the menu link a child route hangs from", () => {
    expect(parentLinkOf("/roles/abc")?.to).toBe("/roles");
    expect(parentLinkOf("/roles/nuevo")?.to).toBe("/roles");
  });

  it("is nothing for the menu link itself", () => {
    // `/roles` es la pantalla del enlace, no una hija: sus migas no cambian.
    expect(parentLinkOf("/roles")).toBeUndefined();
  });

  it("does not take a longer name for a child", () => {
    // Sin la barra, "/rolesviejos" empezaría con "/roles" y colgaría de un enlace que no es el suyo.
    expect(parentLinkOf("/rolesviejos")).toBeUndefined();
  });

  it("does not take the screen itself with a trailing slash for a child", () => {
    // "/roles/" es el listado con una barra de más: el router lo abre como "/roles". Si contara como hija,
    // las migas del listado terminarían en su propio enlace, esperando una hoja que nadie va a poner.
    expect(parentLinkOf("/roles/")).toBeUndefined();
  });

  it("does not count the dashboard as a parent", () => {
    // Todo empieza con "/": si el Inicio contara, cualquier ruta sin dueño colgaría de él.
    expect(parentLinkOf("/no-existe")).toBeUndefined();
  });
});

describe("branchOf", () => {
  it("finds the group of a screen of the menu", () => {
    expect(branchOf("/roles")?.labelKey).toBe("navigation.userManagement");
  });

  it("finds the group of a child route too", () => {
    // Así el menú se despliega solo también en /roles/abc, y las migas tienen su nivel del medio.
    expect(branchOf("/roles/abc")?.labelKey).toBe("navigation.userManagement");
  });

  it("finds the group of a screen with a trailing slash", () => {
    // El router abre "/roles/" como "/roles": el menú tiene que desplegarse igual.
    expect(branchOf("/roles/")?.labelKey).toBe("navigation.userManagement");
  });

  it("is nothing for a screen that is not inside a group", () => {
    expect(branchOf("/configuracion/algo")).toBeUndefined();
    expect(branchOf("/rolesviejos")).toBeUndefined();
  });

  it("groups General and Appearance without treating Appearance as a child of General", () => {
    expect(branchOf("/configuracion")?.labelKey).toBe("navigation.settings");
    expect(branchOf("/configuracion/apariencia")?.labelKey).toBe("navigation.settings");
    expect(parentLinkOf("/configuracion/apariencia")).toBeUndefined();
    expect(isAdministrationPath("/configuracion/apariencia")).toBe(true);
  });
});

describe("isAdministrationPath", () => {
  it("is true for a screen of the panel", () => {
    expect(isAdministrationPath("/usuarios")).toBe(true);
    expect(isAdministrationPath("/roles")).toBe(true);
    expect(isAdministrationPath("/configuracion")).toBe(true);
  });

  it("is true for a child route of one of its screens", () => {
    // /roles/abc es la pantalla de un rol: el panel tiene que quedarse abierto, no cerrarse al entrar.
    expect(isAdministrationPath("/roles/abc")).toBe(true);
  });

  it("is true for a screen with a trailing slash", () => {
    expect(isAdministrationPath("/roles/")).toBe(true);
  });

  it("is false outside the panel", () => {
    // El Inicio empieza con "/" como todo lo demás: si contara, el panel se abriría en cualquier ruta.
    expect(isAdministrationPath("/")).toBe(false);
    expect(isAdministrationPath("/perfil")).toBe(false);
    expect(isAdministrationPath("/rolesviejos")).toBe(false);
  });
});

it("exposes missing requests with Manage independently of template Read", () => {
 const entry=forms.items.find(item => "to" in item && item.to === "/formularios/faltantes");
 expect(entry).toMatchObject({permission:"formtemplates.manage",exact:true});
 expect(isFormsPath("/formularios/faltantes")).toBe(true);
});

// DOC5-A: an open document hangs from «Documentos recibidos» in the breadcrumbs, not from «Diseñar formularios» (`/formularios`).
it("hangs an open received document from its inbox", () => {
  expect(forms.items.find(item => "to" in item && item.to === "/formularios/documentos")).toMatchObject({ permission: "formdocuments.read" });
  expect(parentLinkOf("/formularios/documentos/0199b0c0-0000-7000-8000-000000000005")?.to).toBe("/formularios/documentos");
  expect(isFormsPath("/formularios/documentos/0199b0c0-0000-7000-8000-000000000005")).toBe(true);
});

it("groups administration by topic and gives each settings destination its own icon", () => {
  const groups = administration.items.filter(isBranch);
  const paths = (key: string) => groups.find(group => group.labelKey === key)?.children.map(link => link.to);
  expect(paths("navigation.settings")).toEqual(["/configuracion", "/configuracion/apariencia", "/configuracion/tareas-automaticas"]);
  expect(paths("navigation.aiAndBusiness")).toEqual(["/configuracion/ia", "/configuracion/negocio"]);
  expect(paths("navigation.modules")).toEqual(["/configuracion/whatsapp", "/configuracion/formularios", "/configuracion/soporte"]);
  expect(paths("navigation.integrations")).toEqual(["/configuracion/arca", "/configuracion/bases-externas", "/configuracion/mcp"]);
  expect(branchOf("/configuracion/consumo")).toBeUndefined();
  expect(isAdministrationPath("/configuracion/consumo")).toBe(true);
  const links = administration.items.flatMap(item => isBranch(item) ? item.children : [item]).filter(link => link.to.startsWith("/configuracion"));
  expect(new Set(links.map(link => link.icon)).size).toBe(links.length);
});

it("keeps helpdesk settings in Administration with settings.manage and the helpdesk module", () => {
  expect(screenLinkOf("/configuracion/soporte")).toMatchObject({ labelKey: "navigation.helpdeskSettings", permission: "settings.manage", feature: "helpdesk" });
  expect(branchOf("/configuracion/soporte")?.labelKey).toBe("navigation.modules");
  expect(parentLinkOf("/configuracion/soporte")).toBeUndefined();
  expect(isAdministrationPath("/configuracion/soporte")).toBe(true);
});

it("keeps the permissions and child routes of external integrations", () => {
  expect(branchOf("/configuracion/mcp/example")?.labelKey).toBe("navigation.integrations");
  expect(screenLinkOf("/configuracion/bases-externas")).toMatchObject({ permission: "externaldatabases.read", feature: "external-databases" });
  expect(screenLinkOf("/configuracion/mcp")).toMatchObject({ permission: "mcp.read", feature: "mcp" });
  expect(parentLinkOf("/configuracion/mcp/example")).toMatchObject({ to: "/configuracion/mcp" });
});
