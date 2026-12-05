import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { queryClient } from "@/shared/api/queryClient";
import { server } from "@/test/mocks/server";
import { helpdeskLimitsQueryKey } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => ({
  ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }),
}));

// SO33 (AB-242): Configuración › Soporte with «Video» and «Pedidos cerrados». Phase 6 adds `confirmationDays` (AB-220), which the
// `PUT` requires: the page sends it as it came until its zone «Pedidos resueltos» (SO63) shows it.
const defaults = { maxVideoMiB: 100, maxRecordingMinutes: 5, closedRequestRetentionDays: 90, confirmationDays: 7, revision: 0 };
let settings = { ...defaults };
let writes: unknown[];

beforeEach(() => {
  queryClient.clear();
  settings = { ...defaults };
  writes = [];
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })),
    http.get("/api/helpdesk/settings", () => HttpResponse.json(settings)),
    http.put("/api/helpdesk/settings", async ({ request }) => {
      const body = await request.json() as Record<string, number>;
      writes.push(body);
      const { expectedRevision, ...values } = body;
      settings = { ...settings, ...values, revision: (expectedRevision ?? 0) + 1 };
      return HttpResponse.json(settings);
    }),
  );
});

afterEach(() => {
  queryClient.clear();
  toast.dismiss();
  vi.restoreAllMocks();
});

const field = (name: string) => screen.getByRole("spinbutton", { name: new RegExp(name) });

describe("HelpdeskSettingsPage (SO33)", () => {
  it("loads «Video» and «Pedidos cerrados», saves with expectedRevision and invalidates helpdesk limits", async () => {
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    renderRouteWithProviders("/configuracion/soporte");

    expect(await screen.findByRole("spinbutton", { name: /Tamaño máximo de un video/ })).toHaveValue(100);
    expect(screen.getByRole("heading", { name: "Video" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pedidos cerrados" })).toBeInTheDocument();
    expect(field("Duración máxima de una grabación")).toHaveValue(5);
    expect(field("Borrar los pedidos cerrados después de")).toHaveValue(90);
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Descartar" })).toBeDisabled();

    await userEvent.clear(field("Tamaño máximo de un video"));
    await userEvent.type(field("Tamaño máximo de un video"), "50");
    await userEvent.clear(field("Borrar los pedidos cerrados después de"));
    await userEvent.type(field("Borrar los pedidos cerrados después de"), "180");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => expect(writes).toEqual([{
      expectedRevision: 0,
      maxVideoMiB: 50,
      maxRecordingMinutes: 5,
      closedRequestRetentionDays: 180,
      confirmationDays: 7,
    }]));
    expect(await screen.findByText("Guardamos la configuración de Soporte.")).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: helpdeskLimitsQueryKey });
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  });

  it("marks out-of-range numbers with «Ingresá un número entre …» and does not send", async () => {
    renderRouteWithProviders("/configuracion/soporte");
    await userEvent.clear(await screen.findByRole("spinbutton", { name: /Tamaño máximo de un video/ }));
    await userEvent.type(field("Tamaño máximo de un video"), "150");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Ingresá un número entre 1 y 100.")).toBeInTheDocument();
    expect(field("Tamaño máximo de un video")).toHaveFocus();
    expect(writes).toEqual([]);

    await userEvent.clear(field("Tamaño máximo de un video"));
    await userEvent.type(field("Tamaño máximo de un video"), "80");
    expect(screen.queryByText("Ingresá un número entre 1 y 100.")).not.toBeInTheDocument();

    await userEvent.clear(field("Borrar los pedidos cerrados después de"));
    await userEvent.type(field("Borrar los pedidos cerrados después de"), "4000");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Ingresá un número entre 1 y 3.650.")).toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("keeps the draft on 409 conflict, compares side by side and adopts untouched values when keeping mine", async () => {
    const error = vi.spyOn(toast, "error");
    renderRouteWithProviders("/configuracion/soporte");
    await userEvent.clear(await screen.findByRole("spinbutton", { name: /Duración máxima de una grabación/ }));
    await userEvent.type(field("Duración máxima de una grabación"), "8");
    settings = { ...settings, maxVideoMiB: 60, revision: 1 };
    server.use(http.put("/api/helpdesk/settings", () => HttpResponse.json({
      status: 409,
      code: "Helpdesk.Settings.RevisionConflict",
      title: "Conflict",
      detail: "La configuración de Soporte cambió. Revisá los valores actuales antes de guardar.",
      traceId: "conflict-trace",
    }, { status: 409 })));

    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(error).toHaveBeenCalledWith(
      "Otra persona cambió la configuración de Soporte. Revisá los valores actuales.",
      expect.objectContaining({ description: undefined }),
    ));

    const header = screen.getByRole("heading", { level: 1, name: "Soporte" }).closest("header") as HTMLElement;
    await userEvent.click(await within(header).findByRole("button", { name: "Revisar valores actuales" }));
    const review = (await screen.findByRole("heading", { name: "Revisar cambios" })).closest("section") ?? document.body;
    expect(within(review as HTMLElement).getByText("Tamaño máximo de un video")).toBeInTheDocument();
    expect(within(review as HTMLElement).getByText("Duración máxima de una grabación")).toBeInTheDocument();
    await userEvent.click(within(review as HTMLElement).getByRole("button", { name: "Conservar mis cambios" }));

    expect(field("Tamaño máximo de un video")).toHaveValue(60);
    expect(field("Duración máxima de una grabación")).toHaveValue(8);
    expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
  });

  it("shows ForbiddenPage without settings.manage", async () => {
    server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })));
    renderRouteWithProviders("/configuracion/soporte");
    expect(await screen.findByRole("heading", { name: "No tenés permiso" })).toBeInTheDocument();
  });
});
