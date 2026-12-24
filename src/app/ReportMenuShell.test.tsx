import { act, screen, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { useContext } from "react";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { ReportMenuNavigationContext } from "@/layouts/reportMenuNavigation";
import { initialAppearance } from "@/shared/lib/appearance";
import i18n from "@/shared/i18n";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { ReportMenuShell } from "./ReportMenuShell";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const reports = [
  { key: "caja", title: "Caja diaria", area: { name: "Administración", icon: "💵" } }, { key: "comisiones", title: "Comisiones", area: { name: "Comercial", icon: "🛒" } },
  { key: "faltantes", title: "Faltantes", area: { name: "Depósito", icon: "📦" } }, { key: "ventas", title: "Ventas", area: { name: "Comercial", icon: "🛒" } },
];
const presentation = (installedFeatures: string[]) => http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC",
  defaultPageSize: 20, installedFeatures }));
const signIn = (permissions: string[]) => http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions }));

function Probe() {
  const menu = useContext(ReportMenuNavigationContext)!;
  return <>
    <p data-testid="menu">{menu.pending ? "pending" : menu.failed ? "failed" : menu.areas.map(area => `${area.icon ?? ""}${area.label}: ${area.links.map(link => `${link.label} ${link.to}`).join(", ")}`).join("; ") || "none"}</p>
    <button type="button" onClick={menu.retry}>Reintentar</button>
  </>;
}
const render = () => renderWithProviders(<MemoryRouter><ReportMenuShell><Probe/></ReportMenuShell></MemoryRouter>);
const menu = () => screen.getByTestId("menu");

it("gives the shell the reports of the account by area", async () => {
  server.use(presentation(["reports"]), signIn(["sales.read"]), http.get("/api/reports", () => HttpResponse.json(reports)));
  render();

  expect(menu()).toHaveTextContent("pending");
  await waitFor(() => expect(menu()).toHaveTextContent("💵Administración: Caja diaria /reportes/caja; 🛒Comercial: Comisiones /reportes/comisiones, Ventas /reportes/ventas; 📦Depósito: Faltantes /reportes/faltantes"));
});

it("asks for nothing in an installation without reports", async () => {
  const read = vi.fn();
  server.use(presentation(["forms"]), signIn(["sales.read"]), http.get("/api/reports", () => { read(); return HttpResponse.json(reports); }));
  render();

  await waitFor(() => expect(menu()).toHaveTextContent("none"));
  expect(read).not.toHaveBeenCalled();
});

it("reads them again in the other language", async () => {
  const languages: (string | null)[] = [];
  server.use(presentation(["reports"]), signIn(["sales.read"]), http.get("/api/reports", ({ request }) => {
    languages.push(request.headers.get("accept-language"));
    return HttpResponse.json([{ key: "ventas", title: languages.length === 1 ? "Ventas" : "Sales", area: { name: "Comercial", icon: "🛒" } }]);
  }));
  render();
  await waitFor(() => expect(menu()).toHaveTextContent("Comercial: Ventas"));

  await act(async () => { await i18n.changeLanguage("en"); });

  await waitFor(() => expect(menu()).toHaveTextContent("Comercial: Sales"));
  expect(languages).toHaveLength(2);
});

it("says that they could not be read, and trying again brings them", async () => {
  let fails = true;
  server.use(presentation(["reports"]), signIn(["sales.read"]), http.get("/api/reports", () => fails ? HttpResponse.json({ title: "x" }, { status: 500 }) : HttpResponse.json(reports.slice(3))));
  render();
  await waitFor(() => expect(menu()).toHaveTextContent("failed"));

  fails = false;
  act(() => screen.getByRole("button", { name: "Reintentar" }).click());

  await waitFor(() => expect(menu()).toHaveTextContent("Comercial: Ventas"));
});
