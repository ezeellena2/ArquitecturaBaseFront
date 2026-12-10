import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQueryClient } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { expect, it, vi } from "vitest";
import { renderRouteWithProviders, renderWithProviders } from "@/test/utils/renderWithProviders";
import { queryClient } from "@/shared/api/queryClient";
import { server } from "@/test/mocks/server";
import { currentUser, systemPresentation } from "@/test/mocks/handlers";
import type { FormsOverviewNavigation } from "@/layouts/formsOverviewNavigation";
import { FormOverviewCount } from "./FormOverviewCount";
vi.mock("react-oidc-context", async () => { const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"); return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }; });

it("does not read either count when forms is disabled even on a forms URL", async () => {
  const read = vi.fn(() => HttpResponse.json({}));
  server.use(
    http.get("/api/me", () => HttpResponse.json({
      ...currentUser,
      permissions: ["formapprovals.decide", "formdocuments.read"],
    })),
    http.get("/api/settings/presentation", () =>
      HttpResponse.json({ ...systemPresentation, installedFeatures: [] })),
    http.get("/api/forms/approvals/count", read),
    http.get("/api/forms/documents/counts", read),
  );

  renderRouteWithProviders("/formularios");

  expect(await screen.findByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  expect(read).not.toHaveBeenCalled();
});

// The menu draws its skeleton while the count is pending: Reintentar goes back to it until the count arrives, also when a
// count was already shown before the failure.
it("goes back to waiting while its retry reads the count again", async () => {
  let reads = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["formapprovals.decide"] })),
    http.get("/api/forms/approvals/count", async () => {
      if (++reads === 2) return HttpResponse.json({ code: "Test.Count", detail: "No se pudo contar." }, { status: 400 });
      if (reads > 2) await gate;
      return HttpResponse.json({ count: 2 });
    }));
  let state: Omit<FormsOverviewNavigation, "setActive"> | undefined;
  function Host() {
    const client = useQueryClient();
    return <><button type="button" onClick={() => { void client.invalidateQueries({ queryKey: ["form-approvals"] }); }}>Leer de nuevo</button><FormOverviewCount onState={value => { state = value; }}/></>;
  }
  renderWithProviders(<Host/>);
  await waitFor(() => expect(state?.count).toBe(2));
  await userEvent.click(screen.getByRole("button", { name: "Leer de nuevo" }));
  await waitFor(() => expect(state?.failed).toBe(true));
  expect(state?.pending).toBe(false);
  act(() => state?.retry());
  await waitFor(() => expect(state?.pending).toBe(true));
  await act(async () => release());
  await waitFor(() => expect(state).toMatchObject({ pending: false, failed: false, count: 2 }));
});

it("does not repeat approvals or received-documents count requests when folding and reopening the forms menu within 30s, and resets on owner change", async () => {
  queryClient.clear();
  localStorage.clear();
  let approvalCountReads = 0;
  let documentCountReads = 0;
  let activeUserId = currentUser.id;
  server.use(
    http.get("/api/me", () => HttpResponse.json({
      ...currentUser,
      id: activeUserId,
      permissions: ["formapprovals.decide", "formdocuments.read"],
    })),
    http.get("/api/forms/approvals/count", () => {
      approvalCountReads++;
      return HttpResponse.json({ count: activeUserId === currentUser.id ? 3 : 7 });
    }),
    http.get("/api/forms/documents/counts", () => {
      documentCountReads++;
      return HttpResponse.json({ forReview: 1, unclassified: activeUserId === currentUser.id ? 4 : 8, total: activeUserId === currentUser.id ? 5 : 9 });
    }),
  );

  renderRouteWithProviders("/perfil");
  await screen.findByRole("heading", { name: "Mi perfil" });
  expect(approvalCountReads).toBe(0);
  expect(documentCountReads).toBe(0);

  const formsMenuButton = await screen.findByRole("button", { name: "Gestión de formularios" });
  await userEvent.click(formsMenuButton);
  expect(await screen.findByRole("link", { name: "Formularios (3)" })).toHaveAttribute("href", "/formularios");
  expect(await screen.findByRole("link", { name: "Documentos recibidos (5)" })).toHaveAttribute("href", "/formularios/documentos");
  expect(approvalCountReads).toBe(1);
  expect(documentCountReads).toBe(1);

  // Fold the forms side panel and reopen it immediately (within 30s): neither count endpoint runs again.
  await userEvent.click(formsMenuButton);
  await waitFor(() => expect(screen.queryByRole("navigation", { name: "Gestión de formularios" })).not.toBeInTheDocument());
  await userEvent.click(formsMenuButton);
  expect(await screen.findByRole("link", { name: "Formularios (3)" })).toHaveAttribute("href", "/formularios");
  expect(await screen.findByRole("link", { name: "Documentos recibidos (5)" })).toHaveAttribute("href", "/formularios/documentos");
  expect(approvalCountReads).toBe(1);
  expect(documentCountReads).toBe(1);

  // Switching identity/owner purges the previous owner's cached counts and loads the new owner's counts once opened.
  activeUserId = "0196f2a0-0000-7000-8000-000000000099";
  await act(async () => {
    await queryClient.invalidateQueries({ queryKey: ["current-user"] });
  });
  expect(await screen.findByRole("link", { name: "Formularios (7)" })).toHaveAttribute("href", "/formularios");
  expect(await screen.findByRole("link", { name: "Documentos recibidos (9)" })).toHaveAttribute("href", "/formularios/documentos");
  expect(approvalCountReads).toBe(2);
  expect(documentCountReads).toBe(2);
  expect(queryClient.getQueryCache().findAll({ queryKey: ["form-approvals"] })
    .every(query => String(query.queryKey[1]).startsWith(activeUserId))).toBe(true);
  expect(queryClient.getQueryCache().findAll({ queryKey: ["form-received-documents"] })
    .every(query => String(query.queryKey[1]).startsWith(activeUserId))).toBe(true);
});
