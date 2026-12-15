import type { ComponentType } from "react";
import type { PermissionRequirement } from "@/auth/usePermissions";
import { HomeIcon, PublicWhatsAppIcon, PaletteIcon, PreferencesIcon, SettingsIcon, ShieldIcon, UsersIcon, FormIcon, PublicTrackingIcon, DocumentIcon, MonitorIcon, FileIcon, HelpIcon, DatabaseIcon, PlugIcon } from "@/shared/ui/icons";

interface NavigationEntry {
  /// Clave del texto en el namespace common (navigation.*).
  labelKey: string;
  icon: ComponentType<{ className?: string }>;
}

/// Un enlace del menú: lleva a una ruta y, si declara permiso, se muestra solo a quien lo tenga.
export interface NavigationLink extends NavigationEntry {
  to: string;
  exact?: boolean;
  compactChildTrail?: boolean;
  permission?: PermissionRequirement;
  /// Sólo con ese módulo instalado (`installedFeatures`), además del permiso: «Biblioteca» con `form-library`.
  feature?: string;
  /// En lugar de `permission` y `feature`: se ve con cualquiera de estos pares de permiso y módulo. «Consumo» (CO1-B) se ve con
  /// la zona de la IA (`ai.read` y el módulo de IA) o con la de WhatsApp (`settings.manage` y el módulo de WhatsApp).
  access?: readonly { permission: PermissionRequirement; feature: string }[];
  /// Un enlace que se arma al leer el menú (una carpeta, CM1) dice él mismo si es el abierto, y avisa al elegirlo: el
  /// mismo formulario puede estar en dos carpetas y sólo se marca aquel por el que se entró.
  current?: boolean;
  onSelect?: () => void;
}

/// Un ítem que agrupa enlaces. No tiene `to` a propósito: a un grupo no se navega, se despliega. Tampoco
/// tiene permiso propio: se ve si se ve alguno de sus hijos, que es lo mismo que decir que no hay un permiso
/// que dé acceso al grupo y no a ninguna de sus pantallas.
export interface NavigationBranch extends NavigationEntry {
  children: NavigationLink[];
}

export type NavigationItem = NavigationLink | NavigationBranch;

export interface NavigationGroup {
  labelKey: string;
  items: NavigationItem[];
}

/// Un grupo que no se lista en el menú: al pie hay un botón con su ícono, y lo que tiene adentro se abre en
/// un panel al lado (escritorio) o se despliega dentro del cajón (teléfono). Es para lo que no se usa todo el
/// día y no tiene por qué ocupar el menú de siempre.
export interface NavigationPanel extends NavigationGroup {
  icon: ComponentType<{ className?: string }>;
}

/// Un grupo desplegable y un enlace son cosas distintas, y el tipo lo dice: sin esto, `to` tendría que ser
/// opcional en todos lados y cada uso terminaría con un `!` o un `?? ""`.
export function isBranch(item: NavigationItem): item is NavigationBranch {
  return "children" in item;
}

/// Los enlaces de una lista de ítems, sin los grupos.
function linksOf(items: NavigationItem[]): NavigationLink[] {
  return items.flatMap((item) => (isBranch(item) ? item.children : [item]));
}

export const navigation: NavigationGroup[] = [
  { labelKey: "navigation.general", items: [{ labelKey: "navigation.dashboard", to: "/", icon: HomeIcon }] },
];

/// Administración no está en la lista de arriba: vive al pie del menú y se abre en su propio panel.
export const administration: NavigationPanel = {
  labelKey: "navigation.administration",
  icon: ShieldIcon,
  items: [
    {
      labelKey: "navigation.userManagement",
      icon: UsersIcon,
      children: [
        { labelKey: "navigation.users", to: "/usuarios", icon: UsersIcon, permission: "users.read" },
        { labelKey: "navigation.roles", to: "/roles", icon: ShieldIcon, permission: "roles.read" },
        { labelKey: "navigation.personData", to: "/datos-de-personas", icon: UsersIcon, permission: "formpersondata.manage", feature: "forms" },
      ],
    },
    { labelKey: "navigation.settings", icon: SettingsIcon, children: [
      { labelKey: "navigation.settingsGeneral", to: "/configuracion", exact: true, icon: PreferencesIcon, permission: "settings.manage" },
      { labelKey: "navigation.appearance", to: "/configuracion/apariencia", icon: PaletteIcon, permission: "settings.manage" },
      { labelKey: "navigation.automaticTasks", to: "/configuracion/tareas-automaticas", icon: PreferencesIcon, permission: "settings.manage" },
      { labelKey: "navigation.ai", to: "/configuracion/ia", icon: PreferencesIcon, permission: "ai.read", feature: "assistant" },
      { labelKey: "navigation.businessInformation", to: "/configuracion/negocio", icon: PreferencesIcon, permission: "ai.business.read", feature: "assistant" },
      { labelKey: "navigation.arca", to: "/configuracion/arca", icon: PreferencesIcon, permission: "arca.read", feature: "arca" },
      // RC3-A: the installation's settings of WhatsApp, for whoever manages the settings, only with the module installed.
      { labelKey: "navigation.whatsappSettings", to: "/configuracion/whatsapp", icon: PreferencesIcon, permission: "settings.manage", feature: "whatsapp" },
      // RC4-A: the numbers of the forms module, for whoever manages the settings, only with the module installed.
      { labelKey: "navigation.formSettings", to: "/configuracion/formularios", icon: PreferencesIcon, permission: "settings.manage", feature: "forms" },
      // SO33 and SO63 (ADR 0036): the installation's settings of Soporte, for whoever manages the settings, only with the module
      // installed, after the other module pages and before «Consumo».
      { labelKey: "navigation.helpdeskSettings", to: "/configuracion/soporte", icon: PreferencesIcon, permission: "settings.manage", feature: "helpdesk" },
      // CO1-B: what the AI and WhatsApp spent in a month, with either of the two zones; the page shows the ones each person can read.
      { labelKey: "navigation.usage", to: "/configuracion/consumo", icon: PreferencesIcon,
        access: [{ permission: "ai.read", feature: "assistant" }, { permission: "settings.manage", feature: "whatsapp" }] },
      { labelKey: "navigation.externalDatabases", to: "/configuracion/bases-externas", icon: DatabaseIcon,
        permission: "externaldatabases.read", feature: "external-databases" },
      { labelKey: "navigation.mcp", to: "/configuracion/mcp", icon: PlugIcon, permission: "mcp.read", feature: "mcp", compactChildTrail: true },
    ] },
  ],
};

/// Todos los ítems que el menú puede mostrar, los del panel incluidos. El panel es otra forma de mostrarlos,
/// no otro árbol: las migas y la ruta activa no tienen por qué saber dónde está dibujado cada uno.
export const whatsapp: NavigationPanel = {
  labelKey: "navigation.whatsapp", icon: PublicWhatsAppIcon,
  items: [
    { labelKey: "navigation.whatsappChat", to: "/whatsapp/chat", icon: PublicWhatsAppIcon, permission: "whatsapp.read", feature: "whatsapp" },
    // Casos del asistente (AS1-A): the main agent, with «Configurar el asistente».
    { labelKey: "navigation.whatsappAssistant", to: "/whatsapp/asistente", icon: MonitorIcon, permission: "whatsapp.configureassistant", feature: "whatsapp" },
  ],
};
export function isWhatsAppPath(pathname: string): boolean {
  const path = withoutTrailingSlash(pathname);
  return linksOf(whatsapp.items).some(link => leadsTo(path, link));
}

export const forms: NavigationPanel = {
  labelKey: "navigation.forms", icon: FormIcon,
  items: [
    // FU2-A: one entry for the whole list of forms: whoever designs gets the ABM with «Cargar», whoever does not, what they load,
    // read or decide. Its number is what awaits the decision of whoever looks (FormsOverviewLink).
    { labelKey: "navigation.formOverview", to: "/formularios", icon: FormIcon, permission: ["formtemplates.read", "formrecords.read", "formapprovals.decide", "formrecords.create"], feature: "forms" },
    // DOC5-A and FU1-B: right below «Formularios», the other page of every day; a line apart, what is used to build forms.
    { labelKey: "navigation.receivedDocuments", to: "/formularios/documentos", icon: FileIcon, permission: "formdocuments.read", feature: "forms" },
    { labelKey: "navigation.catalogs", to: "/catalogos", icon: PublicTrackingIcon, permission: "formcatalogs.read", feature: "forms" },
    { labelKey: "navigation.library", to: "/formularios/biblioteca", icon: DocumentIcon, permission: "formtemplates.read", feature: "form-library" },
    { labelKey: "navigation.missingForms", to: "/formularios/faltantes", icon: FormIcon, permission: "formtemplates.manage", feature: "forms", exact: true },
  ],
};
export function isFormsPath(pathname: string): boolean {
  return linksOf(forms.items).some(link => leadsTo(withoutTrailingSlash(pathname), link));
}
/// «Soporte» (SO1, ADR 0036): al pie del menú, antes de Administración y debajo de su línea, sólo con el módulo instalado y el
/// permiso de pedir ayuda.
export const support: NavigationLink = { labelKey: "navigation.support", to: "/soporte", icon: HelpIcon, permission: "helpdesk.request", feature: "helpdesk" };

const allItems: NavigationItem[] = [...navigation.flatMap((group) => group.items), ...administration.items, ...whatsapp.items, ...forms.items, support];

/// Todos los enlaces del menú, sin los grupos. Lo usan las migas y cualquiera que busque una ruta: agrupar
/// en el menú no anida las URLs, así que la ruta activa, o su padre, está siempre en esta lista plana.
export const navigationLinks: NavigationLink[] = linksOf(allItems);

/// La ruta sin la barra del final. El router abre `/roles/` como `/roles`, así que las migas y el menú tienen
/// que leerla igual: `/roles/` es el listado con una barra de más, no una hija ni una ruta que no conocen. El
/// Inicio se queda en "/".
export function withoutTrailingSlash(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

/// Si una ruta, ya sin la barra del final, es hija de la de un enlace (`/roles/abc` de `/roles`). La barra es
/// la que separa una hija de un nombre más largo (`/rolesviejos`). El Inicio no cuenta: todas las rutas
/// empiezan con "/".
function isChildOf(pathname: string, to: string): boolean {
  return to !== "/" && pathname.startsWith(`${to}/`);
}

/// Si una ruta es de alguna pantalla del enlace: la suya o una hija.
function leadsTo(pathname: string, link: NavigationLink): boolean {
  return link.to === pathname || (!link.exact && isChildOf(pathname, link.to));
}

/// El enlace del menú del que cuelga una ruta hija, como la pantalla de un rol: el menú no la lista, pero
/// pertenece a esa sección. Las migas lo ponen como enlace, que es el camino de vuelta.
export function parentLinkOf(pathname: string): NavigationLink | undefined {
  const path = withoutTrailingSlash(pathname);

  // The most specific one: an open document (`/formularios/documentos/{id}`) hangs from «Documentos recibidos», not from
  // «Formularios» (`/formularios`), which is the parent of every other screen of a form.
  return navigationLinks.filter((link) => !link.exact && isChildOf(path, link.to)).sort((a, b) => b.to.length - a.to.length)[0];
}

/// La entrada del menú que nombra la pantalla de una ruta: la suya o la más cercana de la que cuelga, aunque sea exacta
/// (`/configuracion/idioma` lleva a General). La usa la falta de permiso para la banda (SP1-B, 2026-11-24).
export function screenLinkOf(pathname: string): NavigationLink | undefined {
  const path = withoutTrailingSlash(pathname);

  return navigationLinks.find((link) => link.to === path)
    ?? navigationLinks.filter((link) => isChildOf(path, link.to)).sort((a, b) => b.to.length - a.to.length)[0];
}

/// El grupo al que pertenece una ruta, si está adentro de uno. Es el nivel del medio de las migas. Vale
/// también para las rutas hijas de sus pantallas: así el menú se despliega solo en `/roles/abc`.
export function branchOf(pathname: string): NavigationBranch | undefined {
  const path = withoutTrailingSlash(pathname);

  return allItems.filter(isBranch).find((branch) => branch.children.some((child) => leadsTo(path, child)));
}

/// Si una ruta vive adentro del panel de Administración. Es lo que lo abre solo al entrar y lo cierra al
/// salir: el panel se ocupa de una sección, y fuera de ella le sacaría 264 px al contenido para nada.
export function isAdministrationPath(pathname: string): boolean {
  const path = withoutTrailingSlash(pathname);

  return path === "/configuracion" || linksOf(administration.items).some((link) => leadsTo(path, link));
}
