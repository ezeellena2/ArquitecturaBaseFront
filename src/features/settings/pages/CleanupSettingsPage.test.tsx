import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { ScheduledJobChange, ScheduledJobsSettings } from "../api/settings";

vi.mock("react-oidc-context", async () => ({
  ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }),
}));

const endpoint = "/api/settings/jobs";
const route = "/configuracion/tareas-automaticas";
const cleanup = "Limpieza de archivos huérfanos";
const feeds = "Actualización de catálogos de formularios";
let settings: ScheduledJobsSettings;
let writes: ScheduledJobChange[][];
let runs: string[];

beforeEach(() => {
  queryClient.clear();
  const defaults = { mode: "Automatic", frequency: "Original", lastExecutionUtc: null, nextExecutionUtc: null } as const;
  settings = { revision: 1, jobs: [
    { ...defaults, id: "private-file-cleanup", defaultCron: "15 * * * *" },
    { ...defaults, id: "form-catalog-feeds", defaultCron: "*/5 * * * *" },
  ] };
  writes = [];
  runs = [];
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["settings.manage"] })),
    http.get(endpoint, () => HttpResponse.json(settings)),
    http.put(endpoint, async ({ request }) => {
      const { expectedRevision, changes } = await request.json() as { expectedRevision: number; changes: ScheduledJobChange[] };
      if (expectedRevision !== settings.revision) return HttpResponse.json({ code: "Settings.System.RevisionConflict" }, { status: 409 });
      writes.push(changes);
      settings = { revision: expectedRevision + 1, jobs: settings.jobs.map(job => ({ ...job, ...changes.find(change => change.id === job.id) })) };
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(endpoint + "/:id/run", ({ params }) => {
      runs.push(String(params.id));
      return new HttpResponse(null, { status: 202 });
    }),
  );
});

afterEach(() => queryClient.clear());

async function open(name: string) {
  const trigger = await screen.findByRole("button", { name: "Editar " + name });
  await userEvent.click(trigger);
  return await screen.findByRole("dialog", { name });
}

async function choose(dialog: HTMLElement, label: string, option: string) {
  await userEvent.click(within(dialog).getByRole("button", { name: new RegExp("^" + label + " ") }));
  await userEvent.click(within(await screen.findByRole("listbox", { name: label })).getByRole("option", { name: option }));
}

async function save(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
}

it("lists actual cadences, saves only the selected task and runs it only after confirmation", async () => {
  renderRouteWithProviders(route);
  expect(await screen.findByText("Cada hora en el minuto 15")).toBeInTheDocument();
  expect(screen.getByText("Cada 5 minutos")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Ejecutar ahora" })).not.toBeInTheDocument();

  const feedDialog = await open(feeds);
  await choose(feedDialog, "Frecuencia", "Cada 30 minutos");
  await save(feedDialog);
  expect(writes).toEqual([[{ id: "form-catalog-feeds", mode: "Automatic", frequency: "EveryThirtyMinutes" }]]);
  expect(await screen.findByText("Cada 30 minutos")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Editar " + feeds })).toHaveFocus();

  const cleanupDialog = await open(cleanup);
  await choose(cleanupDialog, "Modo", "Manual");
  expect(within(cleanupDialog).queryByRole("button", { name: /^Frecuencia / })).not.toBeInTheDocument();
  expect(within(cleanupDialog).getByRole("button", { name: "Ejecutar ahora" })).toHaveAttribute("aria-disabled", "true");
  await save(cleanupDialog);

  const manual = await open(cleanup);
  await userEvent.click(within(manual).getByRole("button", { name: "Ejecutar ahora" }));
  expect(runs).toEqual([]);
  const confirmation = await screen.findByRole("dialog", { name: "Ejecutar esta tarea" });
  await userEvent.click(within(confirmation).getByRole("button", { name: "Ejecutar ahora" }));
  await waitFor(() => expect(runs).toEqual(["private-file-cleanup"]));

  await choose(manual, "Modo", "Desactivado");
  await save(manual);
  const disabled = await open(cleanup);
  expect(within(disabled).getByRole("button", { name: "Modo Desactivado" })).toBeInTheDocument();
  expect(within(disabled).getByRole("button", { name: "Ejecutar ahora" })).toHaveAttribute("aria-disabled", "true");
  expect(settings.jobs[1].frequency).toBe("EveryThirtyMinutes");
}, 20_000);

it("retains the draft on a revision conflict and preserves fields changed by someone else", async () => {
  renderRouteWithProviders(route);
  const dialog = await open(feeds);
  await choose(dialog, "Modo", "Manual");
  settings = { revision: 2, jobs: settings.jobs.map(job =>
    job.id === "form-catalog-feeds" ? { ...job, frequency: "EveryFifteenMinutes" } : job) };
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar cambios" }));
  await userEvent.click(await within(dialog).findByRole("button", { name: "Revisar valores actuales" }));
  await userEvent.click(await within(dialog).findByRole("button", { name: "Conservar mis cambios" }));
  await save(dialog);
  expect(writes).toEqual([[{ id: "form-catalog-feeds", mode: "Manual", frequency: "EveryFifteenMinutes" }]]);
}, 20_000);
