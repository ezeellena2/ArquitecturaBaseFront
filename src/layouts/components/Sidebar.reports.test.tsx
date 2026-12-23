import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs";
import { Sidebar } from "./Sidebar";
import { FolderMenuNavigationContext, type FolderMenuContent, type FolderMenuNavigation, type FolderMenuSection } from "../folderMenuNavigation";
import { ReportMenuNavigationContext, type ReportMenuArea, type ReportMenuNavigation } from "../reportMenuNavigation";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const sales: ReportMenuArea = { label: "Comercial", icon: "🛒", links: [{ label: "Comisiones", to: "/reportes/comisiones" }, { label: "Ventas", to: "/reportes/ventas" }] };
const stock: ReportMenuArea = { label: "Depósito", icon: "📦", links: [{ label: "Faltantes", to: "/reportes/faltantes" }] };
const visit = "0199a0c0-0000-7000-8000-0000000000a2";
const folder: FolderMenuSection = { id: "sales", label: "Comercial", icon: "🤝", revision: 1, catalogCount: 0, links: [{ id: visit, label: "Visita", to: `/formularios/${visit}/respuestas` }],
  groups: [{ id: "north", label: "Norte", icon: "📁", revision: 1, links: [{ id: "x", label: "Encuesta", to: "/formularios/x/respuestas" }] }] };

interface State { areas?: readonly ReportMenuArea[]; reports?: Partial<ReportMenuNavigation>; content?: FolderMenuContent; folders?: Partial<FolderMenuNavigation> }
function tree({ areas = [], reports, content = { canManage: false, menus: [] }, folders }: State, path: string, shape: { isMobile?: boolean; collapsed?: boolean; onCloseMobile?: () => void } = {}) {
  const { isMobile = false, collapsed = false, onCloseMobile = vi.fn() } = shape;
  return <MemoryRouter initialEntries={[path]}>
    <FolderMenuNavigationContext.Provider value={{ content, pending: false, failed: false, retry: vi.fn(), entry: null, enter: vi.fn(), ...folders }}>
      <ReportMenuNavigationContext.Provider value={{ areas, pending: false, failed: false, retry: vi.fn(), ...reports }}>
        <Breadcrumbs />
        <Sidebar collapsed={collapsed} onToggleCollapsed={vi.fn()} isMobile={isMobile} mobileOpen={isMobile} onCloseMobile={onCloseMobile} />
      </ReportMenuNavigationContext.Provider>
    </FolderMenuNavigationContext.Provider>
  </MemoryRouter>;
}
const signIn = (permissions: string[]) => server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })));
const mainMenu = () => screen.findByRole("navigation", { name: "Navegación principal" });
const trail = () => screen.getByRole("navigation", { name: "Migas de pan" }).textContent;
const texts = (element: HTMLElement) => [...element.querySelectorAll("a, button, p")].map(item => item.textContent).filter(Boolean);

it("each area is a menu with its reports, after WhatsApp and before Administración (RM1-C)", async () => {
  signIn(["whatsapp.read", "users.read"]);
  renderWithProviders(tree({ areas: [sales, stock] }, "/"));
  const nav = await mainMenu();
  await within(nav).findByRole("button", { name: "Administración" });

  expect(texts(nav)).toEqual(["Inicio", "WhatsApp", "🛒Comercial", "📦Depósito", "Administración"]);
  await userEvent.click(within(nav).getByRole("button", { name: "Comercial" }));
  const panel = screen.getByRole("navigation", { name: "Comercial" });
  expect(within(panel).getAllByRole("link").map(link => [link.textContent, link.getAttribute("href"), link.getAttribute("aria-current")]))
    .toEqual([["Comisiones", "/reportes/comisiones", null], ["Ventas", "/reportes/ventas", null]]);
  // Nothing of an area is administered from the menu.
  expect(within(panel).queryByRole("button", { name: /^Acciones de/ })).not.toBeInTheDocument();
});

it("the open report opens the menu of its area with it marked, and the trail names both", async () => {
  signIn([]);
  renderWithProviders(tree({ areas: [sales, stock] }, "/reportes/ventas/"));

  const panel = await screen.findByRole("navigation", { name: "Comercial" });
  expect(within(panel).getByRole("link", { name: "Ventas" })).toHaveAttribute("aria-current", "page");
  expect(within(panel).getByRole("link", { name: "Comisiones" })).not.toHaveAttribute("aria-current");
  expect(trail()).toBe("Inicio/Comercial/Ventas");

  await userEvent.click(within(await mainMenu()).getByRole("link", { name: "Inicio" }));
  await waitFor(() => expect(screen.queryByRole("navigation", { name: "Comercial" })).not.toBeInTheDocument());
});

it("an area called like a folder is its same menu: the forms, its subfolders and then the reports", async () => {
  signIn(["formrecords.read", "formtemplates.manage"]);
  renderWithProviders(tree({ areas: [sales, stock], content: { canManage: true, menus: [folder] }, folders: { act: vi.fn() } }, "/reportes/ventas"));

  const panel = await screen.findByRole("navigation", { name: "Comercial" });
  expect(texts(panel)).toEqual(["Comercial", "Visita", "📁Norte", "Comisiones", "Ventas", "Agregar formularios"]);
  expect(within(panel).getByRole("button", { name: "Acciones de «Comercial»" })).toBeInTheDocument();
  expect(texts(await mainMenu())).toEqual(["Inicio", "Gestión de formularios", "🤝Comercial", "📦Depósito", "Nueva carpeta"]);
});

it("the panel of the open report stays when the folder that shares its menu arrives or leaves", async () => {
  signIn(["formtemplates.manage"]);
  const alone = { areas: [sales], content: { canManage: true, menus: [] }, folders: { act: vi.fn() } };
  const { rerender } = renderWithProviders(tree(alone, "/reportes/ventas"));
  await screen.findByRole("navigation", { name: "Comercial" });

  rerender(tree({ ...alone, content: { canManage: true, menus: [folder] } }, "/reportes/ventas"));
  expect(within(screen.getByRole("navigation", { name: "Comercial" })).getByRole("link", { name: "Visita" })).toBeInTheDocument();
  rerender(tree(alone, "/reportes/ventas"));
  expect(texts(screen.getByRole("navigation", { name: "Comercial" }))).toEqual(["Comercial", "Comisiones", "Ventas"]);
});

it("a folder without forms does not say it is empty when it has reports", async () => {
  signIn(["formtemplates.manage"]);
  renderWithProviders(tree({ areas: [sales], content: { canManage: true, menus: [{ ...folder, links: [], groups: [] }] }, folders: { act: vi.fn() } }, "/reportes/ventas"));

  const panel = await screen.findByRole("navigation", { name: "Comercial" });
  expect(texts(panel)).toEqual(["Comercial", "Comisiones", "Ventas", "Agregar formularios"]);
});

it("in the drawer an area is a group of the menu, and choosing a report closes it", async () => {
  signIn([]);
  const close = vi.fn();
  renderWithProviders(tree({ areas: [sales, stock] }, "/reportes/ventas", { isMobile: true, onCloseMobile: close }));
  const nav = await mainMenu();

  const group = within(nav).getByRole("button", { name: "Comercial" });
  expect(group).toHaveAttribute("aria-expanded", "true");
  expect(within(nav).getByRole("link", { name: "Ventas" })).toHaveAttribute("aria-current", "page");
  await userEvent.click(within(nav).getByRole("button", { name: "Depósito" }));
  // One at a time, like the panels.
  expect(group).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(within(nav).getByRole("link", { name: "Faltantes" }));
  expect(close).toHaveBeenCalledOnce();
});

it("collapsed, each area keeps its emoji and its name for who does not see it", async () => {
  signIn([]);
  renderWithProviders(tree({ areas: [sales] }, "/", { collapsed: true }));

  expect(within(await mainMenu()).getByRole("button", { name: "Comercial" })).toHaveTextContent("🛒Comercial");
});

it("while it is read nothing takes its place in the menu, and an open report keeps the place of its panel", async () => {
  signIn([]);
  const { rerender } = renderWithProviders(tree({ reports: { pending: true }, content: { canManage: false, menus: [{ ...folder, label: "Repartos" }] } }, "/reportes/ventas"));
  const nav = await mainMenu();
  await waitFor(() => expect(texts(nav)).toEqual(["Inicio"]));
  // What arrives with the reports does not move the screen: their panel is already there, loading.
  expect(screen.getByRole("navigation", { name: "Reportes" })).toHaveAttribute("aria-busy", "true");

  rerender(tree({ areas: [sales], content: { canManage: false, menus: [{ ...folder, label: "Repartos" }] } }, "/reportes/ventas"));
  expect(texts(nav)).toEqual(["Inicio", "🛒Comercial", "🤝Repartos"]);
  expect(screen.queryByRole("navigation", { name: "Reportes" })).not.toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Comercial" })).toBeInTheDocument();
});

it("when they could not be read the menu says it once, retries what failed and keeps the folders", async () => {
  signIn([]);
  const retry = vi.fn(), folders = vi.fn();
  const { rerender } = renderWithProviders(tree({ reports: { failed: true, retry }, content: { canManage: false, menus: [folder] }, folders: { retry: folders } }, "/reportes/ventas"));
  const nav = await mainMenu();

  expect(within(nav).getByRole("button", { name: "Comercial" })).toBeInTheDocument();
  await userEvent.click(within(nav).getByRole("button", { name: "Reintentar" }));
  expect([retry.mock.calls.length, folders.mock.calls.length]).toEqual([1, 0]);

  rerender(tree({ reports: { failed: true, retry }, folders: { failed: true, retry: folders, content: undefined } }, "/reportes/ventas"));
  expect(within(nav).getAllByText("No pudimos cargar tu menú.")).toHaveLength(1);
  await userEvent.click(within(nav).getByRole("button", { name: "Reintentar" }));
  expect([retry.mock.calls.length, folders.mock.calls.length]).toEqual([2, 1]);
});

it("without an area, they go in «Reportes»", async () => {
  signIn([]);
  renderWithProviders(tree({ areas: [{ label: "Reportes", links: [{ label: "Resumen", to: "/reportes/resumen" }] }] }, "/reportes/resumen"));

  expect(await screen.findByRole("navigation", { name: "Reportes" })).not.toHaveAttribute("aria-busy");
  expect(trail()).toBe("Inicio/Reportes/Resumen");
});
