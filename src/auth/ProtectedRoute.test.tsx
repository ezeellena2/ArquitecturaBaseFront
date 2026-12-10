import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { RouterProvider, createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "./ProtectedRoute";
import { AppProviders } from "@/app/providers";
import { render } from "@testing-library/react";
import { queryClient } from "@/shared/api/queryClient";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

const authState = { isAuthenticated: false, isLoading: false, user: undefined as unknown };

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => authState };
});

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: "/login", element: <p>pantalla de ingreso</p> },
      {
        element: <ProtectedRoute />,
        children: [
          { path: "/tablero", element: <p>tablero</p> },
          { path: "/formularios-compartidos", element: <ProtectedRoute permission={["formrecords.read", "formapprovals.decide"]} />, children: [{ index: true, element: <p>formularios compartidos</p> }] },
          { path: "/sin-alternativas", element: <ProtectedRoute permission={[]} />, children: [{ index: true, element: <p>sin alternativas</p> }] },
          {
            path: "/configuracion/whatsapp",
            element: <ProtectedRoute feature="whatsapp" permission="settings.manage" />,
            children: [{ index: true, element: <p>configuración del módulo</p> }],
          },
          {
            path: "/usuarios",
            element: <ProtectedRoute permission="users.manage" />,
            children: [{ index: true, element: <p>usuarios protegidos</p> }],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );

  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

describe("ProtectedRoute", () => {
  // El queryClient de AppProviders es un singleton (staleTime propio): sin esto, la respuesta de /api/me de
  // un test queda cacheada y se filtra al siguiente, que pisó el handler con otra (mismo patrón que
  // Sidebar.test.tsx).
  beforeEach(() => {
    queryClient.clear();
  });

  it("sends anonymous visitors to the login screen", async () => {
    authState.isAuthenticated = false;

    renderAt("/tablero");

    expect(await screen.findByText("pantalla de ingreso")).toBeInTheDocument();
  });

  it("lets a signed in user through", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };

    renderAt("/tablero");

    expect(await screen.findByText("tablero")).toBeInTheDocument();
  });

  it("keeps the current screen visible while renewing an authenticated session", async () => {
    authState.isAuthenticated = true;
    authState.isLoading = true;
    authState.user = { access_token: "t" };
    renderAt("/tablero");
    expect(await screen.findByText("tablero")).toBeInTheDocument();
    authState.isLoading = false;
  });

  it("shows a retry state instead of 'no permission' when the permission check fails", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(
      http.get("/api/me", () =>
        HttpResponse.json(
          { status: 500, code: "General.Unexpected", detail: "Ocurrió un error inesperado.", traceId: "trace-456" },
          { status: 500 },
        ),
      ),
    );

    renderAt("/usuarios");

    expect(await screen.findByRole("button", { name: /reintentar/i })).toBeInTheDocument();
    expect(screen.getByText("Código para reportar: trace-456")).toBeInTheDocument();
    // SP1-B: the error also goes inside the band with the name of the screen.
    expect(screen.getByRole("heading", { level: 1, name: "Usuarios" })).toBeInTheDocument();
    // Es un error recuperable, no una falta de permiso: nunca tiene que aparecer ese texto.
    expect(screen.queryByText(/no tenés permiso/i)).not.toBeInTheDocument();
  });

  it("lets a signed in user with the permission reach the protected route", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.manage"] })));

    renderAt("/usuarios");

    expect(await screen.findByText("usuarios protegidos")).toBeInTheDocument();
  });

  it("shows a signed in user without the permission that there is none, in the address and with the name of the screen", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: [] })));

    const router = renderAt("/usuarios");

    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Usuarios" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver al inicio" })).toHaveAttribute("href", "/");
    expect(router.state.location.pathname).toBe("/usuarios");
  });

  it("retries the permission check when the retry button is clicked", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    let requestCount = 0;
    server.use(
      http.get("/api/me", () => {
        requestCount += 1;

        if (requestCount === 1) {
          return HttpResponse.json(
            { status: 500, code: "General.Unexpected", detail: "Ocurrió un error inesperado.", traceId: "trace-456" },
            { status: 500 },
          );
        }

        return HttpResponse.json({ ...currentUser, permissions: ["users.manage"] });
      }),
    );

    renderAt("/usuarios");

    await userEvent.click(await screen.findByRole("button", { name: /reintentar/i }));

    expect(await screen.findByText("usuarios protegidos")).toBeInTheDocument();
  });
  it.each([
    [["formrecords.read"], true],
    [["formapprovals.decide"], true],
    [["formrecords.read", "formapprovals.decide"], true],
    [["formtemplates.read"], false],
    [[], false],
  ] as const)("requires at least one declared alternative permission for %j", async (permissions, allowed) => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })));
    renderAt("/formularios-compartidos");
    if (allowed) expect(await screen.findByText("formularios compartidos")).toBeInTheDocument();
    else expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
  });

  it("does not turn an empty permission requirement into public access", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formrecords.read"] })));
    renderAt("/sin-alternativas");
    expect(await screen.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
  });

  it("shows the missing page when the requested module is off even with the core permission", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })),
      http.get("/api/settings/presentation", () => HttpResponse.json({ installedFeatures: ["forms"] })),
    );

    const router = renderAt("/configuracion/whatsapp");

    expect(await screen.findByRole("link", { name: "Volver al inicio" })).toBeInTheDocument();
    expect(screen.queryByText("configuración del módulo")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/configuracion/whatsapp");
  });

  it("lets the user retry a failed presentation check for an installed module", async () => {
    authState.isAuthenticated = true;
    authState.user = { access_token: "t" };
    let recovered = false;
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })),
      http.get("/api/settings/presentation", () => recovered
        ? HttpResponse.json({ installedFeatures: ["whatsapp"] })
        : HttpResponse.json({ detail: "La presentación no respondió." }, { status: 500 })),
    );

    renderAt("/configuracion/whatsapp");

    const retry = await screen.findByRole("button", { name: /reintentar/i });
    expect(screen.queryByText("configuración del módulo")).not.toBeInTheDocument();
    recovered = true;
    await userEvent.click(retry);
    expect(await screen.findByText("configuración del módulo")).toBeInTheDocument();
  });

});
