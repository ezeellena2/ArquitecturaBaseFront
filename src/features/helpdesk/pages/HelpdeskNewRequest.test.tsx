import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { rememberScreen, rememberTraceId } from "@/shared/lib/supportContext";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { captureUploads } from "@/test/mocks/xhrUpload";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskLimits, HelpdeskRequestPage } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const emptyPage: HelpdeskRequestPage = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };

/// Whoever opens Soporte, with the bodies the backend exports; `list` answers each read of the list instead.
function setup({ list, limits }: { list?: () => HelpdeskRequestPage; limits?: Partial<HelpdeskLimits> } = {}) {
  server.use(
    http.post("/api/helpdesk/refresh", () => new HttpResponse(null, { status: 204 })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => list ? HttpResponse.json(list()) : cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/limits", () => limits ? HttpResponse.json({ ...(cohort.json("helpdesk-limits.json") as HelpdeskLimits), ...limits }) : cohort.response("helpdesk-limits.json")),
  );
}

async function openFromBand(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("table");
  await user.click(screen.getAllByRole("button", { name: "Nuevo pedido" })[0]);
  const dialog = await screen.findByRole("dialog", { name: "Nuevo pedido al soporte" });
  await within(dialog).findByRole("button", { name: "Tipo Problema" });
  return dialog;
}

/// The piece to choose opens with the keyboard, like the other Radix lists in the tests, and a click chooses.
async function choose(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await act(async () => { trigger.focus(); });
  await user.keyboard("{Enter}");
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}

const terms = (dialog: HTMLElement) => within(dialog).getAllByRole("term").map(term => term.textContent);
const definition = (dialog: HTMLElement, term: string) => within(dialog).getAllByRole("term").find(item => item.textContent === term)?.nextElementSibling?.textContent;
const picker = () => document.querySelector<HTMLInputElement>('[role="dialog"] input[type="file"]')!;

beforeEach(() => {
  queryClient.clear();
  // jsdom has no object URLs: the thumbnail of a capture gets a fake one.
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:capture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Nuevo pedido (SO2)", () => {
  // The register lives in memory for the whole run of this file: this test goes first, before any error is remembered.
  it("sends the request in multipart with the names of the contract, without lastTraceId when there was no error", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    rememberScreen("Respuestas", "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas?search=x");
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    expect(terms(dialog)).toEqual(["Le llega a", "Tu nombre", "Tu correo", "Pantalla", "Versión"]);
    expect(definition(dialog, "Le llega a")).toBe("Soporte de la app");
    expect(definition(dialog, "Tu nombre")).toBe("Ana");
    expect(definition(dialog, "Tu correo")).toBe("ana@example.com");
    expect(definition(dialog, "Pantalla")).toBe("Respuestas");
    expect(definition(dialog, "Versión")).toBe((cohort.json("helpdesk-limits.json") as HelpdeskLimits).version);

    await user.type(within(dialog).getByLabelText("Título"), "No guarda el formulario");
    await user.type(within(dialog).getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
    await user.upload(picker(), new File(["capture"], "pantalla.png", { type: "image/png" }));
    expect(within(dialog).getByRole("img", { name: "pantalla.png" })).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(1));
    const body = sends[0].body;
    expect(sends[0].url).toBe("/api/helpdesk/requests");
    expect([...body.keys()]).toEqual(["type", "title", "description", "screenName", "screenPath", "files"]);
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== "files"))).toEqual({ type: "problem", title: "No guarda el formulario",
      description: "Toco Guardar y no pasa nada.", screenName: "Respuestas", screenPath: "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas" });
    expect((body.get("files") as File).name).toBe("pantalla.png");
  });

  it("carries the traceId of the last error, and says it in «Último error»", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    rememberTraceId(traceId);
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    expect(terms(dialog)).toEqual(["Le llega a", "Tu nombre", "Tu correo", "Pantalla", "Versión", "Último error"]);
    expect(definition(dialog, "Último error")).toBe(traceId);
    await choose(user, within(dialog).getByRole("button", { name: "Tipo Problema" }), "Mejora");
    await user.type(within(dialog).getByLabelText("Título"), "Exportar a planilla");
    await user.type(within(dialog).getByLabelText("Qué necesitás"), "Bajar la lista en una planilla.");
    await user.click(within(dialog).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0].body.get("type")).toBe("improvement");
    expect(sends[0].body.get("lastTraceId")).toBe(traceId);
  });

  it("opens with the focus on «Tipo», at «Problema», and names the description by the type", async () => {
    setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    const type = within(dialog).getByRole("button", { name: "Tipo Problema" });
    await waitFor(() => expect(type).toHaveFocus());
    expect(within(dialog).getByLabelText("Qué pasó")).toBeVisible();
    // The title goes in one line and without a placeholder, as the description.
    expect(within(dialog).getByLabelText("Título").tagName).toBe("INPUT");
    expect(within(dialog).getByLabelText("Título")).not.toHaveAttribute("placeholder");
    expect(within(dialog).getByLabelText("Qué pasó")).not.toHaveAttribute("placeholder");
    await choose(user, type, "Mejora");
    expect(await within(dialog).findByLabelText("Qué necesitás")).toBeVisible();
    expect(within(dialog).queryByLabelText("Qué pasó")).not.toBeInTheDocument();
  });

  it("checks on sending: what is missing says «Completá este dato.» under its field, without calling the server", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    // «Enviar» is on from the start, as in every new record.
    const send = within(dialog).getByRole("button", { name: "Enviar" });
    expect(send).toBeEnabled();
    await user.click(send);
    expect(within(dialog).getByLabelText("Título")).toHaveAccessibleDescription("Completá este dato.");
    expect(within(dialog).getByLabelText("Qué pasó")).toHaveAccessibleDescription("Completá este dato.");
    expect(sends).toHaveLength(0);
  });

  it("marks a title or a description longer than the server takes, with its numbers", async () => {
    setup();
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    fireEvent.change(within(dialog).getByLabelText("Título"), { target: { value: "x".repeat(121) } });
    fireEvent.change(within(dialog).getByLabelText("Qué pasó"), { target: { value: "x".repeat(4001) } });
    await user.click(within(dialog).getByRole("button", { name: "Enviar" }));
    expect(within(dialog).getByLabelText("Título")).toHaveAccessibleDescription("Escribí hasta 120 caracteres.");
    expect(within(dialog).getByLabelText("Qué pasó")).toHaveAccessibleDescription("Escribí hasta 4.000 caracteres.");
    expect(sends).toHaveLength(0);
  });

  it("leaves «Adjuntar» off with its reason when the installation keeps no screenshots", async () => {
    setup({ limits: { maxCaptures: 0 } });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    const attach = within(dialog).getByRole("button", { name: "Adjuntar" });
    expect(attach).toHaveAttribute("aria-disabled", "true");
    expect(attach).toHaveAccessibleDescription("Esta instalación no guarda capturas.");
  });

  it("closes without asking and gives the focus back to the band's «Nuevo pedido»", async () => {
    setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const dialog = await openFromBand(user);
    await user.type(within(dialog).getByLabelText("Título"), "Algo");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Nuevo pedido" })[0]).toHaveFocus();
  });

  it("opens from the empty list too and, once its button is gone, gives the focus to the band's «Nuevo pedido»", async () => {
    const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
    // Empty until the request goes, however many times the list is read before (the question to Jira reads it again too).
    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    setup({ list: () => sends.length > 0 ? mine : emptyPage });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    await screen.findByRole("heading", { name: "Todavía no le pediste nada al soporte" });
    await screen.findByRole("button", { name: "Actualizar" });
    const [band, empty] = screen.getAllByRole("button", { name: "Nuevo pedido" });
    await user.click(empty);
    const dialog = await screen.findByRole("dialog", { name: "Nuevo pedido al soporte" });
    await user.type(await within(dialog).findByLabelText("Título"), "No guarda el formulario");
    await user.type(within(dialog).getByLabelText("Qué pasó"), "Toco Guardar y no pasa nada.");
    await user.click(within(dialog).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sends).toHaveLength(1);
    await screen.findByRole("table");
    expect(band).toHaveFocus();
  });
});
