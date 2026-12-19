import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { notify } from "@/shared/ui/notifications";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { FormEntry } from "../api/entries";

vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
vi.mock("@/shared/ui/notifications", async () => ({ ...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"), notify: vi.fn() }));

const id = (value: number) => "0199a0c0-0000-7000-8000-" + String(value).padStart(12, "0");
const formId = id(301);
const fields = { branch: id(311), reading: id(312), date: id(313), notes: id(314), photos: id(315) };
const branches = [{ id: id(321), title: "Sucursal 4", description: "Zona Norte" }, { id: id(322), title: "Sucursal 7", description: null }];

// Synthetic behavior DTO; the bodies exported by the backend qualify the contract in entriesHttpContract.
function entry(versionNumber = 3): FormEntry {
  return { definitionId: formId, versionId: id(300 + versionNumber), versionNumber, prefix: "LEC", name: "Lectura de medidores", culture: "es", submitLabel: "Enviar", maxFileSizeMiB: 25,
    questions: [
      { fieldId: fields.branch, type: "choice", label: "Sucursal", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: { onlyOption: null, issue: null, missingData: null } },
      { fieldId: fields.reading, type: "decimal", label: "Lectura", help: "Lo que marca el medidor.", required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.date, type: "date", label: "Fecha", help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.notes, type: "longText", label: "Observaciones", help: null, required: false, maxLength: 500, options: null, selection: null, files: null, catalog: null },
      { fieldId: fields.photos, type: "photo", label: "Fotos del medidor", help: null, required: false, maxLength: null, options: null, selection: null, files: { minFiles: 0, maxFiles: 3, photoSource: "cameraOrGallery" }, catalog: null },
    ] };
}
const saved = { recordId: id(331), number: "LEC-000322", state: "Received", submittedAtUtc: "2026-10-30T13:05:00Z" };

function setup({ permissions = ["formrecords.create"], form = entry() as FormEntry | (() => Response), submit = [] as (() => Response)[] } = {}) {
  const sends: FormData[] = [];
  let current = form;
  let reads = 0;
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/forms/entries/:formId", () => { reads++; return typeof current === "function" ? current() : HttpResponse.json(current); }),
    http.get("/api/forms/entries/:formId/versions/:versionId/questions/:fieldId/options", () =>
      HttpResponse.json({ items: branches, page: 1, pageSize: 50, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false })),
    http.post("/api/forms/entries/:formId", async ({ request }) => {
      sends.push(await request.formData());
      return submit.shift()?.() ?? HttpResponse.json(saved);
    }),
  );
  return { sends, reads: () => reads, replace: (next: FormEntry) => { current = next; } };
}

/** The list of a catalog question opens with the keyboard, like the other Radix lists in the tests, and a click chooses. */
async function pick(user: ReturnType<typeof userEvent.setup>, field: string | RegExp, option: string | RegExp) {
  const trigger = await screen.findByRole("button", { name: field });
  await act(async () => { trigger.focus(); });
  await user.keyboard("{Enter}");
  await user.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: option }));
}
/** The catalog question «Sucursal», named by its label and what it says. */
const branchField = () => screen.getByRole("button", { name: /^Sucursal / });

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await pick(user, /^Sucursal /, /^Sucursal 4/);
  await user.type(screen.getByLabelText(/^Lectura/), "12,5");
  fireEvent.change(screen.getByLabelText(/^Fecha/), { target: { value: "2026-10-29" } });
}
const answers = (body: FormData) => JSON.parse(String(body.get("answers"))) as unknown[];
// jsdom cannot hand a File inside FormData to MSW, so a send with files is observed at XMLHttpRequest, as the browser sends it.
function captureUploads() {
  const bodies: FormData[] = [];
  let finish!: () => void;
  class FakeXhr {
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
    status = 0; responseText = "";
    onload: (() => void) | null = null; onerror: (() => void) | null = null; onabort: (() => void) | null = null;
    open() {}
    setRequestHeader() {}
    abort() { this.onabort?.(); }
    getAllResponseHeaders() { return "content-type: application/json"; }
    send(body: FormData) {
      bodies.push(body);
      this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 } as ProgressEvent);
      finish = () => { this.status = 200; this.responseText = JSON.stringify(saved); this.onload?.(); };
    }
  }
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  return { sends: bodies, finishUpload: () => finish() };
}

beforeEach(() => {
  queryClient.clear();
  vi.mocked(notify).mockClear();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("loading a response from the app", () => {
  it("marks what is missing and focuses the first question without sending", async () => {
    const { sends } = setup();
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByRole("heading", { name: "Nueva respuesta", level: 1 })).toBeVisible();
    expect(await screen.findByText("Lo que marca el medidor.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Elegí una opción.")).toBeVisible();
    expect(screen.getAllByText("Completá esta respuesta.")).toHaveLength(2);
    await waitFor(() => expect(branchField()).toHaveFocus());
    expect(sends).toHaveLength(0);
  });

  it("sends the answers and the photos once and shows what was sent", async () => {
    setup();
    const { sends, finishUpload } = captureUploads();
    const user = userEvent.setup({ delay: null });
    const { container } = renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])')!;
    await user.upload(picker, new File(["meter"], "medidor.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("img", { name: "medidor.jpg" })).toBeVisible();
    expect(screen.getByText("1 de 3")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("button", { name: "Enviando… 50%" })).toBeDisabled();
    await act(async () => { finishUpload(); });

    expect(await screen.findByRole("heading", { name: "LEC-000322", level: 1 })).toBeVisible();
    expect(screen.getByText("Enviada")).toBeVisible();
    expect(screen.getByText("Recibida")).toBeVisible();
    expect(screen.getByText("Lectura de medidores, versión 3")).toBeVisible();
    expect(screen.getByText("12,5")).toBeVisible();
    expect(screen.getByText("1 foto")).toBeVisible();
    expect(sends).toHaveLength(1);
    expect(sends[0].get("versionId")).toBe(id(303));
    expect(answers(sends[0])).toEqual([{ fieldId: fields.branch, value: branches[0].id }, { fieldId: fields.reading, value: "12.5" }, { fieldId: fields.date, value: "2026-10-29" }]);
    expect(sends[0].getAll("fileFieldIds")).toEqual([fields.photos]);
    expect((sends[0].getAll("files")[0] as File).name).toBe("medidor.jpg");
    // Whoever only completes forms sees it in the sheet of their own responses (CW6-C).
    expect(screen.getByRole("button", { name: "Ver en la planilla" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Cargar otra" }));
    expect(await screen.findByRole("heading", { name: "Nueva respuesta", level: 1 })).toBeVisible();
    expect(screen.getByLabelText(/^Lectura/)).toHaveValue("");
  });

  it("repeats the same request after a cut, so the retry gets the first number", async () => {
    const { sends } = setup({ submit: [() => HttpResponse.error()] });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "error", message: "No se pudo enviar",
      description: "Revisá la conexión y volvé a tocar Enviar." })));
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("heading", { name: "LEC-000322", level: 1 })).toBeVisible();
    expect(sends).toHaveLength(2);
    expect(sends[1].get("requestId")).toBe(sends[0].get("requestId"));
  });

  it("changes the request when the answers change after a rejection", async () => {
    const { sends } = setup({ submit: [() => HttpResponse.json({ title: "No se guardó", status: 400, code: "Forms.Record.CatalogItemInactive",
      errors: { ["answers." + fields.branch]: ["La opción ya no está disponible."] } }, { status: 400 })] });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("«Sucursal 4» ya no está disponible. Elegí otro.")).toBeVisible();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "error", message: "No se guardó", description: "Revisá «Sucursal»." }));
    await pick(user, /^Sucursal /, /^Sucursal 7/);
    expect(screen.queryByText("«Sucursal 4» ya no está disponible. Elegí otro.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("heading", { name: "LEC-000322", level: 1 })).toBeVisible();
    expect(sends[1].get("requestId")).not.toBe(sends[0].get("requestId"));
  });

  it("asks to switch to a new version and keeps what was loaded", async () => {
    const setupResult = setup({ submit: [() => HttpResponse.json({ title: "Conflicto", status: 409, code: "Forms.Entry.VersionChanged" }, { status: 409 })] });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Lectura de medidores tiene una versión nueva. Pasá a ella para enviar: lo que cargaste se conserva.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    setupResult.replace(entry(4));
    await user.click(screen.getByRole("button", { name: "Pasar a la versión nueva" }));
    await waitFor(() => expect(screen.queryByText(/tiene una versión nueva/)).not.toBeInTheDocument());
    expect(screen.getByLabelText(/^Lectura/)).toHaveValue("12,5");
    expect(branchField()).toHaveAccessibleName("Sucursal Sucursal 4");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("heading", { name: "LEC-000322", level: 1 })).toBeVisible();
    expect(setupResult.sends[1].get("versionId")).toBe(id(304));
  });

  it("says why it cannot be sent when the person's datum is missing", async () => {
    const form = entry();
    form.questions[0] = { ...form.questions[0], catalog: { onlyOption: null, issue: "Forms.Record.RecipientDataMissing", missingData: "Zona" } };
    const { sends } = setup({ form });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    // Only the state that blocks the send: who to ask is not explained (decision of 2026-10-31).
    expect(await screen.findByText("No podés enviar Lectura de medidores: te falta el dato «Zona».")).toBeVisible();
    expect(screen.queryByText(/Pedíselo/)).not.toBeInTheDocument();
    expect(branchField()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Enviar" })).toHaveAttribute("aria-disabled", "true");
    expect(sends).toHaveLength(0);
  });

  it("says Actualizando… while it switches to the new version", async () => {
    setup({ submit: [() => HttpResponse.json({ title: "Conflicto", status: 409, code: "Forms.Entry.VersionChanged" }, { status: 409 })] });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(/tiene una versión nueva/);
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    server.use(http.get("/api/forms/entries/:formId", async () => { await gate; return HttpResponse.json(entry(4)); }));
    await user.click(screen.getByRole("button", { name: "Pasar a la versión nueva" }));
    expect(screen.getByRole("button", { name: "Actualizando…" })).toHaveAttribute("aria-busy", "true");
    await act(async () => release());
    await waitFor(() => expect(screen.queryByText(/tiene una versión nueva/)).not.toBeInTheDocument());
  });

  // An empty state does not explain what to do (decision of 2026-10-31): its title and «Reintentar», which goes back to the wait.
  it("names a form that could not be opened with its title and Reintentar", async () => {
    let reads = 0;
    setup({ form: () => ++reads === 1 ? HttpResponse.json({ code: "Test.Entry", detail: "No se pudo." }, { status: 500 }) : HttpResponse.json(entry()) });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el formulario" })).toBeVisible();
    expect(screen.queryByText(/Revisá la conexión/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByLabelText(/^Lectura/)).toBeVisible();
  });

  // The limit of a question with several answers is part of its label, as with the photos; no line under the options.
  it("puts the limit of a question of several options in its label", async () => {
    const form = entry();
    form.questions.push({ fieldId: id(316), type: "multiChoice", label: "Fallas", help: null, required: false, maxLength: null,
      options: [{ id: id(341), label: "Abollado" }, { id: id(342), label: "Rayado" }, { id: id(343), label: "Roto" }], selection: { minSelected: 0, maxSelected: 2 }, files: null, catalog: null });
    setup({ form });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    // Several own options are the only piece to choose (2026-11-22), named by the question and what is chosen.
    expect(await screen.findByRole("button", { name: "Fallas Elegí una opción" })).toBeVisible();
    expect(screen.getByText("hasta 2")).toBeVisible();
    expect(screen.queryByText("Elegí hasta 2.")).not.toBeInTheDocument();
  });

  // Formats and size go in the (i) next to the label and describe the button that chooses the files.
  it("tells the formats and size of the photos in the (i) next to their label", async () => {
    setup();
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    const hint = "JPG o PNG, hasta 25 MB cada una.";
    expect(await screen.findByRole("button", { name: "Más información sobre Fotos del medidor" })).toHaveAccessibleDescription(hint);
    expect(screen.getByRole("button", { name: "Elegir fotos" })).toHaveAccessibleDescription(hint);
    for (const text of screen.getAllByText(hint)) expect(text).not.toBeVisible();
    expect(screen.getByText("Arrastrá las fotos acá o")).toBeVisible();
  });

  it("folds a zone with what was answered and opens it again when a send finds something to correct", async () => {
    const { sends } = setup();
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await user.type(await screen.findByLabelText(/^Lectura/), "12,5");
    await user.click(screen.getByRole("button", { name: "Plegar Datos" }));
    expect(screen.getByText("1 de 4 respondidas")).toBeVisible();
    expect(screen.getByLabelText(/^Lectura/)).not.toBeVisible();
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(branchField()).toHaveFocus());
    expect(screen.getByRole("button", { name: "Plegar Datos" })).toHaveAttribute("aria-expanded", "true");
    expect(sends).toHaveLength(0);
  });

  it("offers more than five own options in the only piece to choose, with «Sin respuesta» first to leave it empty", async () => {
    const form = entry();
    form.questions.splice(1, 0, { fieldId: id(316), type: "choice", label: "Servicio", help: null, required: true, maxLength: null,
      options: ["Instalación", "Mantenimiento", "Reparación", "Inspección", "Retiro", "Garantía"].map((label, index) => ({ id: id(340 + index), label })), selection: null, files: null, catalog: null });
    setup({ form });
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    // Empty, it invites to choose; its list brings «Sin respuesta» first and then the options in their order.
    const service = await screen.findByRole("button", { name: "Servicio Elegí una opción" });
    expect(screen.queryByRole("radio", { name: "Reparación" })).not.toBeInTheDocument();
    await act(async () => { service.focus(); });
    await user.keyboard("{Enter}");
    expect(within(await screen.findByRole("listbox")).getAllByRole("option").map(option => option.textContent))
      .toEqual(["Sin respuesta", "Instalación", "Mantenimiento", "Reparación", "Inspección", "Retiro", "Garantía"]);
    await user.click(screen.getByRole("option", { name: "Reparación" }));
    expect(service).toHaveAccessibleName("Servicio Reparación");
    await pick(user, "Servicio Reparación", "Sin respuesta");
    expect(service).toHaveAccessibleName("Servicio Elegí una opción");
  });

  // Board AR1-A: the catalog takes one column like the number and the date, so on the computer the three fill a row.
  it.each([["phone", [1, 1, 1, 1, 1]], ["tablet", [2, 1, 1, 1]], ["computer", [3, 1, 1]]] as const)(
    "builds the rows with the columns of the %s, so every visible row has its line", async (screenSize, questionsPerRow) => {
      const narrow = { phone: ["(width < 640px)", "(width < 1024px)"], tablet: ["(width < 1024px)"], computer: [] as string[] }[screenSize];
      vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: narrow.includes(query), media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
      setup();
      const { container } = renderRouteWithProviders("/formularios/" + formId + "/cargar");
      await screen.findByText("Lo que marca el medidor.");
      expect([...container.querySelectorAll("[data-entry-row]")].map(row => row.children.length)).toEqual(questionsPerRow);
    });

  // Board AR2-A: the same box as the panel, before Cancelar and Enviar. Checked, the form stays for the next one.
  it("keeps the answers for the next one when asked: says the number and focuses the first question, without «Enviada»", async () => {
    const { sends } = setup();
    const user = userEvent.setup({ delay: null });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await fill(user);
    const keep = screen.getByRole("checkbox", { name: "Mantener las respuestas para la siguiente" });
    expect(keep.compareDocumentPosition(screen.getByRole("button", { name: "Cancelar" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(keep);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.objectContaining({ kind: "success", message: "Se guardó LEC-000322" })));
    expect(screen.getByRole("heading", { name: "Nueva respuesta", level: 1 })).toBeVisible();
    expect(screen.queryByText("Enviada")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Lectura/)).toHaveValue("12,5");
    expect(branchField()).toHaveAccessibleName("Sucursal Sucursal 4");
    expect(screen.getByRole("checkbox", { name: "Mantener las respuestas para la siguiente" })).toBeChecked();
    await waitFor(() => expect(branchField()).toHaveFocus());
    // Each send is a new request, so the next one never takes the number of the previous one.
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(2));
    expect(sends[1].get("requestId")).not.toBe(sends[0].get("requestId"));
    expect(answers(sends[1])).toEqual(answers(sends[0]));
  });

  it("on the phone keeps the box at the foot, over Enviar", async () => {
    vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    setup();
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    const keep = await screen.findByRole("checkbox", { name: "Mantener las respuestas para la siguiente" });
    const send = screen.getByRole("button", { name: "Enviar" });
    expect(keep.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
  });

  it("chooses the only option the filters leave", async () => {
    const form = entry();
    form.questions[0] = { ...form.questions[0], catalog: { onlyOption: branches[1], issue: null, missingData: null } };
    setup({ form });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByRole("button", { name: "Sucursal Sucursal 7" })).toBeInTheDocument();
  });

  it("does not let a deactivated form be loaded", async () => {
    setup({ form: () => HttpResponse.json({ title: "Conflicto", status: 409, code: "Forms.Entry.Unavailable" }, { status: 409 }) });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByText("Este formulario se dio de baja y ya no se puede cargar.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Enviar" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Volver a Formularios" }).length).toBeGreaterThan(0);
  });

  it("asks before leaving with something loaded", async () => {
    setup();
    const user = userEvent.setup({ delay: null });
    const { router } = renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await user.type(await screen.findByLabelText(/^Lectura/), "3");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    const dialog = await screen.findByRole("dialog", { name: "¿Salir sin enviar?" });
    expect(within(dialog).getByText("Lo que cargaste en Lectura de medidores se pierde.")).toBeVisible();
    await user.click(within(dialog).getByRole("button", { name: "Seguir cargando" }));
    expect(router.state.location.pathname).toBe("/formularios/" + formId + "/cargar");
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Salir sin enviar" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/formularios"));
  });

  it("rejects a file of another type or too heavy before sending", async () => {
    setup();
    const user = userEvent.setup({ delay: null, applyAccept: false });
    const { container } = renderRouteWithProviders("/formularios/" + formId + "/cargar");
    await screen.findByText("Fotos del medidor");
    const picker = container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])')!;
    const heavy = new File(["x"], "grande.png", { type: "image/png" });
    Object.defineProperty(heavy, "size", { value: 26 * 1024 * 1024 });
    await user.upload(picker, [new File(["%PDF"], "nota.pdf", { type: "application/pdf" }), heavy]);
    expect(await screen.findByText("nota.pdf no es una foto JPG o PNG.")).toBeVisible();
    expect(screen.getByText("grande.png pesa 26 MB; el máximo es 25 MB.")).toBeVisible();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("is forbidden without «Completar formularios»", async () => {
    setup({ permissions: ["formrecords.read"] });
    renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByRole("heading", { name: "No tenés permiso" })).toBeVisible();
  });

  it("on the phone takes a photo with the camera and keeps the send at the foot", async () => {
    vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
    setup();
    const user = userEvent.setup({ delay: null });
    const { container } = renderRouteWithProviders("/formularios/" + formId + "/cargar");
    expect(await screen.findByRole("button", { name: "Tomar foto" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Elegir de la galería" })).toBeVisible();
    const camera = container.querySelector<HTMLInputElement>('input[type="file"][capture="environment"]')!;
    expect(camera).toHaveAttribute("accept", "image/jpeg,image/png");
    await user.upload(camera, new File(["meter"], "camara.jpg", { type: "image/jpeg" }));
    expect(await screen.findByRole("img", { name: "camara.jpg" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Quitar" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Sucursal Elegí una opción" }));
    const list = await screen.findByRole("dialog", { name: "Sucursal" });
    await user.click(await within(list).findByRole("option", { name: /^Sucursal 4/ }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sucursal" })).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Sucursal Sucursal 4" })).toHaveTextContent("Sucursal 4");
  });
});
