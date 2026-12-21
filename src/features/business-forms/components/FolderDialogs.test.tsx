import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { fixtureLifecycle } from "@/test/visual/formFixtures";
import type { FormFolder } from "../api/folders";
import { useFolderScope } from "../hooks/useFormFolders";
import { FolderDeleteDialog } from "./FolderDeleteDialog";
import { FolderEditDialog } from "./FolderEditDialog";
import { FolderFormsDialog } from "./FolderFormsDialog";
import { FolderMoveDialog } from "./FolderMoveDialog";
import { ItemFoldersDialog } from "./ItemFoldersDialog";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

// Synthetic folders and forms for the dialogs' behavior; the HTTP contract test consumes the backend capture separately.
const billing = "0199a0c0-0000-7000-8000-0000000000f1";
const delivery = "0199a0c0-0000-7000-8000-0000000000f2";
const north = "0199a0c0-0000-7000-8000-0000000000f3";
const created = "0199a0c0-0000-7000-8000-0000000000f9";
const catalog = "0199a0c0-0000-7000-8000-0000000000c1";
const folder = (id: string, parentId: string | null, name: string, icon: FormFolder["icon"] = null, revision = 1): FormFolder => ({ id, parentId, name, revision, icon });
// Facturación and Repartos use the folder and the truck: the first free icon is the package.
const tree = [folder(billing, null, "Facturación", "folder"), folder(delivery, null, "Repartos", "truck"), folder(north, delivery, "Norte")];
const manager = ["formcatalogs.read", "formcatalogs.manage", "formtemplates.read", "formtemplates.manage"];

function WithScope({ children }: { children: (scope: ReturnType<typeof useFolderScope>) => React.ReactNode }) {
  const scope = useFolderScope();
  return scope.actorId ? <>{children(scope)}</> : null;
}
function renderDialog(children: (scope: ReturnType<typeof useFolderScope>) => React.ReactNode, canManage = true) {
  server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: manager })),
    http.get("/api/forms/folders", () => HttpResponse.json({ folders: tree, canManage })));
  return renderWithProviders(<MemoryRouter><WithScope>{children}</WithScope></MemoryRouter>);
}
const conflict = (code: string, detail: string) => HttpResponse.json({ code, detail }, { status: 409 });

describe("«Carpetas…» of a catalog (CP2-A, CM3)", () => {
  it("chooses the folders it is in, in two levels, and saves the whole set with the one it read", async () => {
    const saved: unknown[] = [];
    server.use(
      http.get(`/api/forms/catalogs/${catalog}/folders`, () => HttpResponse.json({ folderIds: [billing] })),
      http.put(`/api/forms/catalogs/${catalog}/folders`, async ({ request }) => { saved.push(await request.json()); return HttpResponse.json({ folderIds: [north] }); }),
    );
    const onClose = vi.fn();
    renderDialog(() => <ItemFoldersDialog kind="catalogs" id={catalog} name="Artículos" onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Carpetas de «Artículos»" });
    // DS1-A: the folders are chosen with the shared piece; its button says the ones it is in.
    const folders = await within(dialog).findByRole("button", { name: "Carpetas Facturación" });
    const save = within(dialog).getByRole("button", { name: "Guardar" });
    expect(save).toBeDisabled();
    await userEvent.click(folders);
    const list = await screen.findByRole("listbox", { name: "Carpetas" });
    expect(within(list).getByRole("option", { name: "Facturación" })).toHaveAttribute("aria-selected", "true");
    // A subfolder says where it lives (premise 5.3): two folders with the same name read differently.
    expect(within(list).getByRole("option", { name: "Norte" })).toHaveAccessibleDescription("En Repartos");
    expect(within(list).getByRole("option", { name: "Repartos" })).not.toHaveAccessibleDescription();
    await userEvent.click(within(list).getByRole("option", { name: "Facturación" }));
    await userEvent.click(within(list).getByRole("option", { name: "Norte" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Carpetas Norte" })).toHaveFocus());
    await userEvent.click(save);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saved).toEqual([{ expectedFolderIds: [billing], folderIds: [north] }]);
    expect(await screen.findByText("Guardamos las carpetas de «Artículos».")).toBeInTheDocument();
  });

  it("opens «Nueva carpeta» and leaves the folder it creates chosen", async () => {
    const posted: unknown[] = [];
    let folders = tree;
    server.use(
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: manager })),
      http.get("/api/forms/folders", () => HttpResponse.json({ folders, canManage: true })),
      http.get(`/api/forms/catalogs/${catalog}/folders`, () => HttpResponse.json({ folderIds: [] })),
      http.post("/api/forms/folders", async ({ request }) => {
        const body = await request.json() as { name: string; icon: FormFolder["icon"] };
        posted.push(body);
        const folderCreated = folder(created, null, body.name, body.icon);
        folders = [...tree, folderCreated];
        return HttpResponse.json(folderCreated);
      }),
    );
    renderWithProviders(<MemoryRouter><ItemFoldersDialog kind="catalogs" id={catalog} name="Artículos" onClose={vi.fn()} /></MemoryRouter>);
    const dialog = await screen.findByRole("dialog", { name: "Carpetas de «Artículos»" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Nueva carpeta" }));
    const create = await screen.findByRole("dialog", { name: "Nueva carpeta" });
    expect(within(create).getByRole("button", { name: "Cambiar ícono (Paquete)" })).toBeInTheDocument();
    await userEvent.type(within(create).getByRole("textbox", { name: "Nombre" }), "Compras{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nueva carpeta" })).not.toBeInTheDocument());
    expect(posted).toEqual([{ parentId: null, name: "Compras", icon: "package" }]);
    expect(await within(dialog).findByRole("button", { name: "Carpetas Compras" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Guardar" })).toBeEnabled();
  });

  it("does not offer «Nueva carpeta» to whoever does not administer forms", async () => {
    server.use(http.get(`/api/forms/catalogs/${catalog}/folders`, () => HttpResponse.json({ folderIds: [] })));
    renderDialog(() => <ItemFoldersDialog kind="catalogs" id={catalog} name="Artículos" onClose={vi.fn()} />, false);
    const dialog = await screen.findByRole("dialog", { name: "Carpetas de «Artículos»" });
    await within(dialog).findByRole("button", { name: "Carpetas Sin carpeta" });
    expect(within(dialog).queryByRole("button", { name: "Nueva carpeta" })).not.toBeInTheDocument();
  });

  it("keeps what is chosen when someone changed the set, and saves against the one read again", async () => {
    let current = [billing];
    const saved: unknown[] = [];
    server.use(
      http.get(`/api/forms/catalogs/${catalog}/folders`, () => HttpResponse.json({ folderIds: current })),
      http.put(`/api/forms/catalogs/${catalog}/folders`, async ({ request }) => {
        const body = await request.json() as { expectedFolderIds: string[]; folderIds: string[] };
        saved.push(body);
        return body.expectedFolderIds.join() === current.join() ? HttpResponse.json({ folderIds: body.folderIds })
          : conflict("Forms.Folder.SetChanged", "Las carpetas de este elemento cambiaron. Recargalas e intentá de nuevo.");
      }),
    );
    const onClose = vi.fn();
    renderDialog(() => <ItemFoldersDialog kind="catalogs" id={catalog} name="Artículos" onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Carpetas de «Artículos»" });
    await userEvent.click(await within(dialog).findByRole("button", { name: "Carpetas Facturación" }));
    await userEvent.click(within(await screen.findByRole("listbox", { name: "Carpetas" })).getByRole("option", { name: "Repartos" }));
    await userEvent.keyboard("{Escape}");
    const chosen = await within(dialog).findByRole("button", { name: /^Carpetas (Facturación, Repartos|Repartos, Facturación)$/ });
    current = [delivery];
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Las carpetas de este elemento cambiaron. Recargalas e intentá de nuevo.")).toBeInTheDocument();
    expect(chosen).toHaveAccessibleName(/Facturación/); expect(chosen).toHaveAccessibleName(/Repartos/);
    // The notice lives in the one Toaster, outside the modal dialog that jsdom leaves the rest of the page hidden for.
    await userEvent.click(screen.getByRole("button", { name: "Volver a leer", hidden: true }));
    await waitFor(() => expect(screen.queryByText("Las carpetas de este elemento cambiaron. Recargalas e intentá de nuevo.")).not.toBeInTheDocument());
    expect(within(dialog).getByRole("button", { name: /^Carpetas / })).toHaveAccessibleName(/Facturación/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saved.at(-1)).toEqual({ expectedFolderIds: [delivery], folderIds: [billing, delivery] });
  });
});

describe("creating and editing a folder (CM2, CM4)", () => {
  it("creates a folder of the first level with its name and the first free icon, which can be another of the menu icons", async () => {
    const posted: unknown[] = [];
    server.use(http.post("/api/forms/folders", async ({ request }) => {
      const body = await request.json() as { name: string; icon: FormFolder["icon"] };
      posted.push(body);
      return HttpResponse.json(folder(created, null, body.name, body.icon));
    }));
    const onSaved = vi.fn();
    const onClose = vi.fn();
    renderDialog(scope => <FolderEditDialog scope={scope} folders={tree} target={{ kind: "create", parent: null }} onSaved={onSaved} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Nueva carpeta" });
    const name = within(dialog).getByRole("textbox", { name: "Nombre" });
    expect(name).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(await within(dialog).findByText("Escribí un nombre.")).toBeInTheDocument();
    expect(posted).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cambiar ícono (Paquete)" }));
    const icons = await screen.findByRole("dialog", { name: "Elegir ícono" });
    await userEvent.click(within(icons).getByRole("searchbox", { name: "Buscar ícono" }));
    await userEvent.paste("tractor");
    await userEvent.click(within(icons).getByRole("radio", { name: "Tractor", hidden: true }));
    await userEvent.click(within(icons).getByRole("button", { name: "Elegir" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Elegir ícono" })).not.toBeInTheDocument());
    expect(within(dialog).getByRole("button", { name: "Cambiar ícono (Tractor)" })).toHaveFocus();
    await userEvent.type(name, "Compras{Enter}");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(posted).toEqual([{ parentId: null, name: "Compras", icon: "tractor" }]);
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: created, name: "Compras" }));
    expect(await screen.findByText("Agregamos la carpeta «Compras».")).toBeInTheDocument();
  });

  it("creates a subfolder with only its name", async () => {
    const posted: unknown[] = [];
    server.use(http.post("/api/forms/folders", async ({ request }) => { posted.push(await request.json()); return HttpResponse.json(folder(created, delivery, "Sur")); }));
    const onClose = vi.fn();
    renderDialog(scope => <FolderEditDialog scope={scope} folders={tree} target={{ kind: "create", parent: tree[1] }} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Nueva subcarpeta en «Repartos»" });
    expect(within(dialog).queryByRole("button", { name: /^Cambiar ícono/ })).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Nombre" }), "Sur");
    await userEvent.click(within(dialog).getByRole("button", { name: "Crear" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(posted).toEqual([{ parentId: delivery, name: "Sur", icon: null }]);
  });

  it("edits the name and the icon of a folder of the first level, with Guardar once something changed", async () => {
    const saved: unknown[] = [];
    server.use(http.put(`/api/forms/folders/${delivery}`, async ({ request }) => { saved.push(await request.json()); return HttpResponse.json(folder(delivery, null, "Repartos", "package", 2)); }));
    const onClose = vi.fn();
    renderDialog(scope => <FolderEditDialog scope={scope} folders={tree} target={{ kind: "edit", folder: tree[1] }} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Editar «Repartos»" });
    expect(within(dialog).getByRole("textbox", { name: "Nombre" })).toHaveValue("Repartos");
    expect(within(dialog).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cambiar ícono (Camión)" }));
    const icons = await screen.findByRole("dialog", { name: "Elegir ícono" });
    await userEvent.click(within(icons).getByRole("radio", { name: "Paquete", hidden: true }));
    await userEvent.click(within(icons).getByRole("button", { name: "Elegir" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saved).toEqual([{ expectedRevision: 1, name: "Repartos", parentId: null, icon: "package" }]);
    expect(await screen.findByText("Guardamos la carpeta «Repartos».")).toBeInTheDocument();
  });

  it("edits only the name of a subfolder, says a repeated name under it and keeps what was written when it changed in between", async () => {
    const revision = 2;
    const saved: unknown[] = [];
    server.use(http.put(`/api/forms/folders/${north}`, async ({ request }) => {
      const body = await request.json() as { expectedRevision: number; name: string };
      saved.push(body);
      if (body.name === "Sur") return HttpResponse.json({ code: "Forms.Folder.NameTaken", detail: "Ya hay una carpeta con ese nombre en este lugar.", errors: { name: ["Ya hay una carpeta con ese nombre en este lugar."] } }, { status: 400 });
      return body.expectedRevision === revision ? HttpResponse.json(folder(north, delivery, body.name, null, revision + 1))
        : conflict("Forms.Folder.RevisionConflict", "La carpeta cambió. Recargala e intentá de nuevo.");
    }));
    const onClose = vi.fn();
    renderDialog(scope => <FolderEditDialog scope={scope} folders={tree} target={{ kind: "edit", folder: tree[2] }} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Editar «Norte»" });
    expect(within(dialog).queryByRole("button", { name: /^Cambiar ícono/ })).not.toBeInTheDocument();
    const name = within(dialog).getByRole("textbox", { name: "Nombre" });
    await userEvent.clear(name);
    await userEvent.type(name, "Sur{Enter}");
    expect(await within(dialog).findByText("Ya hay una carpeta con ese nombre en este lugar.")).toBeInTheDocument();
    expect(name).toHaveAttribute("aria-invalid", "true");
    await userEvent.clear(name);
    await userEvent.type(name, "Zona norte{Enter}");
    expect(await screen.findByText("La carpeta cambió. Recargala e intentá de nuevo.")).toBeInTheDocument();
    expect(name).toHaveValue("Zona norte");
    expect(screen.getByRole("button", { name: "Volver a leer", hidden: true })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(saved).toEqual([{ expectedRevision: 1, name: "Sur", parentId: delivery, icon: null }, { expectedRevision: 1, name: "Zona norte", parentId: delivery, icon: null }]);
  });
});

describe("moving and deleting a folder (CM4)", () => {
  it("moves a subfolder to the menu as a folder of its own, starting where it is", async () => {
    const moved: unknown[] = [];
    server.use(http.put(`/api/forms/folders/${north}`, async ({ request }) => { moved.push(await request.json()); return HttpResponse.json(folder(north, null, "Norte", "package", 2)); }));
    const onClose = vi.fn();
    renderDialog(scope => <FolderMoveDialog scope={scope} folders={tree} folder={tree[2]} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Mover «Norte» a…" });
    const save = within(dialog).getByRole("button", { name: "Mover" });
    expect(save).toBeDisabled();
    // The destination is chosen with the shared piece (2026-11-22); its button says where the folder is.
    await userEvent.click(within(dialog).getByRole("button", { name: "Dónde va Adentro de «Repartos»" }));
    const list = await screen.findByRole("listbox", { name: "Dónde va" });
    expect(within(list).getAllByRole("option")).toHaveLength(3);
    expect(within(list).getByRole("option", { name: "Adentro de «Repartos»" })).toHaveAttribute("aria-selected", "true");
    expect(within(list).getByRole("option", { name: "Adentro de «Facturación»" })).toHaveAttribute("aria-selected", "false");
    await userEvent.click(within(list).getByRole("option", { name: "Al menú, como carpeta propia" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Dónde va Al menú, como carpeta propia" })).toHaveFocus());
    await userEvent.click(save);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(moved).toEqual([{ expectedRevision: 1, name: "Norte", parentId: null, icon: null }]);
  });

  it("does not let a folder with subfolders go into another, and says why", async () => {
    renderDialog(scope => <FolderMoveDialog scope={scope} folders={tree} folder={tree[1]} onClose={vi.fn()} />);
    const dialog = await screen.findByRole("dialog", { name: "Mover «Repartos» a…" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Dónde va Al menú, como carpeta propia" }));
    const list = await screen.findByRole("listbox", { name: "Dónde va" });
    expect(within(list).getByRole("option", { name: "Al menú, como carpeta propia" })).toHaveAttribute("aria-selected", "true");
    expect(within(list).queryByRole("option", { name: "Adentro de «Repartos»" })).not.toBeInTheDocument();
    const into = within(list).getByRole("option", { name: "Adentro de «Facturación»" });
    expect(into).toHaveAttribute("aria-disabled", "true");
    expect(into).toHaveAccessibleDescription("Tiene subcarpetas: no puede ir adentro de otra.");
    // Touching it does not choose it: the list stays open and the folder stays in the menu.
    await userEvent.click(into);
    expect(into).toHaveAttribute("aria-selected", "false");
    await userEvent.keyboard("{Escape}");
    expect(within(dialog).getByRole("button", { name: "Mover" })).toBeDisabled();
  });

  it("says that a folder of the first level leaves the menu, counts what is lost and deletes with the revision it read", async () => {
    const deleted: unknown[] = [];
    server.use(
      http.get(`/api/forms/folders/${delivery}/deletion`, () => HttpResponse.json({ revision: 4, subfolderCount: 2, formCount: 5, catalogCount: 4 })),
      http.delete(`/api/forms/folders/${delivery}`, async ({ request }) => { deleted.push(await request.json()); return new HttpResponse(null, { status: 204 }); }),
    );
    const onClose = vi.fn();
    renderDialog(scope => <FolderDeleteDialog scope={scope} folders={tree} folder={tree[1]} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "¿Borrar «Repartos»?" });
    expect(await within(dialog).findByText("Sale del menú. También se borran sus 2 subcarpetas. Los 9 formularios y catálogos quedan en sus otras carpetas o sin carpeta.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Borrar carpeta" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(deleted).toEqual([{ expectedRevision: 4 }]);
  });

  it("says that a subfolder leaves its folder", async () => {
    server.use(http.get(`/api/forms/folders/${north}/deletion`, () => HttpResponse.json({ revision: 1, subfolderCount: 0, formCount: 1, catalogCount: 0 })));
    renderDialog(scope => <FolderDeleteDialog scope={scope} folders={tree} folder={tree[2]} onClose={vi.fn()} />);
    const dialog = await screen.findByRole("dialog", { name: "¿Borrar «Norte»?" });
    expect(await within(dialog).findByText("Sale de «Repartos». El formulario queda en sus otras carpetas o sin carpeta.")).toBeInTheDocument();
  });
});

describe("the forms of a folder (CM2)", () => {
  afterEach(() => vi.restoreAllMocks());
  const formId = (n: number) => `0199a0c0-0000-7000-8000-00000000${String(n).padStart(4, "0")}`;
  const row = (n: number, name: string, activeVersionNumber: number | null) => ({ id: formId(n), name: { es: name }, prefix: `F${n}`, questionCount: 2, activeVersionNumber,
    displayState: activeVersionNumber ? "Published" : "Draft", lastChangedAtUtc: "2026-11-10T12:00:00Z", lastChangedBy: null, canEdit: true, lifecycle: fixtureLifecycle() });
  const asChoice = (form: ReturnType<typeof row>) => ({ id: form.id, name: form.name.es, isDraft: form.activeVersionNumber === null });
  // Alphabetical, as the server sends them; «Visita» is already in the folder and a deactivated form (5) is too, unlisted.
  const rows = [row(1, "Control de carga", 2), row(2, "Entrega", null), row(3, "Visita", 1)];
  const page = { items: rows, page: 1, pageSize: 20, totalCount: 3, totalPages: 1, hasPrevious: false, hasNext: false };

  it("puts the forms already in it first, tags a draft and saves what was read plus the marked minus the unmarked", async () => {
    let current = [formId(3), formId(5)];
    const saved: unknown[] = [];
    const listings: URLSearchParams[] = [];
    server.use(
      http.get("/api/forms/folders/form-choices", ({ request }) => { listings.push(new URL(request.url).searchParams); return HttpResponse.json({ ...page, items: rows.map(asChoice) }); }),
      http.get(`/api/forms/folders/${delivery}/forms`, () => HttpResponse.json({ formIds: current, choices: rows.filter(item => current.includes(item.id)).map(asChoice) })),
      http.put(`/api/forms/folders/${delivery}/forms`, async ({ request }) => {
        const body = await request.json() as { expectedFormIds: string[]; formIds: string[] };
        saved.push(body);
        if ([...body.expectedFormIds].sort().join() !== [...current].sort().join()) return conflict("Forms.Folder.SetChanged", "Los formularios de la carpeta cambiaron. Recargalos e intentá de nuevo.");
        current = body.formIds;
        return HttpResponse.json({ formIds: body.formIds });
      }),
    );
    const onClose = vi.fn();
    renderDialog(scope => <FolderFormsDialog scope={scope} folder={{ id: delivery, name: "Repartos" }} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Formularios de «Repartos»" });
    // DS1-A: the forms are chosen with the shared piece; its button says the ones in the folder.
    const forms = await within(dialog).findByRole("button", { name: "Formularios Visita" });
    // R5 (AB-362): the forms to choose from are asked for when the list opens, not the dialog, twenty at a time.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(listings).toEqual([]);
    expect(within(dialog).getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.click(forms);
    const list = await screen.findByRole("listbox", { name: "Formularios" });
    await within(list).findByRole("option", { name: "Entrega" });
    expect(listings.map(params => Object.fromEntries(params))).toEqual([{ page: "1", pageSize: "20" }]);
    expect(within(list).getAllByRole("option").map(option => option.querySelector("[id$='-label']")?.textContent)).toEqual(["Visita", "Control de carga", "Entrega"]);
    expect(within(list).getByRole("option", { name: "Visita" })).toHaveAttribute("aria-selected", "true");
    expect(within(list).getByRole("option", { name: "Entrega" })).toHaveAccessibleDescription("Borrador");
    expect(within(list).getByRole("option", { name: "Control de carga" })).not.toHaveAccessibleDescription();
    await userEvent.click(within(list).getByRole("option", { name: "Entrega" }));
    await userEvent.click(within(list).getByRole("option", { name: "Visita" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Formularios Entrega" })).toHaveFocus());
    // Someone added «Control de carga» in between: the set read is no longer the current one.
    current = [formId(3), formId(5), formId(1)];
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Los formularios de la carpeta cambiaron. Recargalos e intentá de nuevo.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Formularios Entrega" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Volver a leer", hidden: true }));
    // What was marked stays over the set read again.
    expect(await within(dialog).findByRole("button", { name: "Formularios Control de carga, Entrega" })).toBeInTheDocument();
    // «Volver a leer» closes its notice, which has to be gone before the result takes its place.
    await waitFor(() => expect(screen.queryByText("Los formularios de la carpeta cambiaron. Recargalos e intentá de nuevo.")).not.toBeInTheDocument());
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // The deactivated form, which is not listed, stays in the folder.
    expect(saved).toEqual([
      { expectedFormIds: [formId(3), formId(5)], formIds: [formId(5), formId(2)] },
      { expectedFormIds: [formId(3), formId(5), formId(1)], formIds: [formId(5), formId(1), formId(2)] },
    ]);
    expect(await screen.findByText("Guardamos los formularios de «Repartos».")).toBeInTheDocument();
  });

  it.each(["desktop", "mobile"])("opens with the membership alone, asks for the forms twenty at a time when the list opens and keeps named marks across pages and server searches on %s", async viewport => {
    if (viewport === "mobile") {
      const matchMedia = globalThis.matchMedia;
      vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ ...matchMedia(query), matches: query === "(width < 640px)" }));
    }
    const forms = Array.from({ length: 500 }, (_, index) => row(index + 1, `Formulario ${String(index + 1).padStart(3, "0")}`, 1));
    const requests: string[] = [];
    const saved: unknown[] = [];
    const listing = new URLSearchParams({ page: "1", pageSize: "20" });
    const membership = `/api/forms/folders/${delivery}/forms`;
    const readPage = ({ request }: { request: Request }, lightweight: boolean) => {
      const url = new URL(request.url);
      requests.push(url.pathname + url.search);
      const number = Number(url.searchParams.get("page") ?? 1), size = Number(url.searchParams.get("pageSize") ?? 20);
      const search = url.searchParams.get("search") ?? "";
      const matches = forms.filter(form => form.name.es.toLowerCase().includes(search.toLowerCase()));
      const items = matches.slice((number - 1) * size, number * size);
      return HttpResponse.json({ items: lightweight ? items.map(asChoice) : items, page: number, pageSize: size,
        totalCount: matches.length, totalPages: Math.ceil(matches.length / size), hasPrevious: number > 1, hasNext: number * size < matches.length });
    };
    server.use(
      http.get("/api/forms/definitions", info => readPage(info, false)),
      http.get("/api/forms/folders/form-choices", info => readPage(info, true)),
      http.get(membership, ({ request }) => {
        const url = new URL(request.url);
        requests.push(url.pathname + url.search);
        return HttpResponse.json({ formIds: [formId(500), formId(501)],
          ...(url.searchParams.get("includeChoices") === "true" ? { choices: [asChoice(forms[499])] } : {}) });
      }),
      http.put(membership, async ({ request }) => {
        saved.push(await request.json());
        return HttpResponse.json({ formIds: [formId(501), formId(21), formId(499)] });
      }),
    );
    const onClose = vi.fn();
    renderDialog(scope => <FolderFormsDialog scope={scope} folder={{ id: delivery, name: "Repartos" }} onClose={onClose} />);
    const dialog = await screen.findByRole("dialog", { name: "Formularios de «Repartos»" });
    const picker = await within(dialog).findByRole("button", { name: "Formularios Formulario 500" });
    await waitFor(() => expect(requests).toEqual([`${membership}?includeChoices=true`]));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
    expect(requests).toEqual([`${membership}?includeChoices=true`]);
    await userEvent.click(picker);
    const list = within(await screen.findByRole("listbox", { name: "Formularios" }));
    await waitFor(() => expect(requests).toEqual([`${membership}?includeChoices=true`, `/api/forms/folders/form-choices?${listing}`]));
    expect(list.getAllByRole("option")[0]).toHaveAccessibleName("Formulario 500");
    expect(list.queryByRole("option", { name: "Formulario 021" })).not.toBeInTheDocument();
    await userEvent.click(list.getByRole("option", { name: "Formulario 500" }));
    await userEvent.click(await screen.findByRole("button", { name: "Mostrar 20 más" }));
    await userEvent.click(await list.findByRole("option", { name: "Formulario 021" }));
    expect(list.getByRole("option", { name: "Formulario 001" })).toBeInTheDocument();
    expect(requests).toContain("/api/forms/folders/form-choices?page=2&pageSize=20");

    await userEvent.type(screen.getByRole("combobox", { name: "Buscar en Formularios" }), "499");
    await userEvent.click(await list.findByRole("option", { name: "Formulario 499" }));
    expect(requests).toContain("/api/forms/folders/form-choices?page=1&pageSize=20&search=499");
    expect(list.queryByRole("option", { name: "Formulario 021" })).not.toBeInTheDocument();
    if (viewport === "mobile") await userEvent.click(screen.getByRole("button", { name: "Listo (2)" }));
    else await userEvent.keyboard("{Escape}");
    expect(await within(dialog).findByRole("button", { name: "Formularios Formulario 021, Formulario 499" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saved).toEqual([{ expectedFormIds: [formId(500), formId(501)], formIds: [formId(501), formId(21), formId(499)] }]);
  });

  it("keeps a rate-limited option search paused and shows the wait inside the picker", async () => {
    const choices = vi.fn();
    server.use(
      http.get(`/api/forms/folders/${delivery}/forms`, () => HttpResponse.json({ formIds: [], choices: [] })),
      http.get("/api/forms/folders/form-choices", () => {
        choices();
        return HttpResponse.json({ retryAfter: 60 }, { status: 429 });
      }),
    );
    renderDialog(scope => <FolderFormsDialog scope={scope} folder={{ id: delivery, name: "Repartos" }} onClose={vi.fn()} />);
    await userEvent.click(await screen.findByRole("button", { name: "Formularios Sin formularios" }));
    const retry = await screen.findByRole("button", { name: "Reintentar" });
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/^Esperá [0-9]+ segundos para volver a intentar\.$/);
    await userEvent.type(await screen.findByRole("combobox", { name: "Buscar en Formularios" }), "entrega");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)); });
    expect(await screen.findByRole("button", { name: "Reintentar" })).toHaveAttribute("aria-disabled", "true");
    expect(choices).toHaveBeenCalledTimes(1);
  });
});
