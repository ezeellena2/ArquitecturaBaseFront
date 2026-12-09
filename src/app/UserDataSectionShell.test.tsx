import { useContext } from "react";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http, type HttpHandler } from "msw";
import { MemoryRouter, RouterProvider, createMemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { server } from "@/test/mocks/server";
import { currentUser } from "@/test/mocks/handlers";
import { initialAppearance } from "@/shared/lib/appearance";
import { UserDataSectionContext } from "@/shared/hooks/userDataSectionContext";
import { detailOf, juan, roles } from "@/features/users/testData";
import { UserDataSectionShell } from "./UserDataSectionShell";
vi.mock("react-oidc-context", async () => { const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"); return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }; });
const personId = "01990000-0000-7000-8000-000000000002";
function Probe() { const extension = useContext(UserDataSectionContext); return <p>{extension ? "extension" : "without extension"}</p>; }
function Opener({ onClosed }: { onClosed?: () => void }) { const extension = useContext(UserDataSectionContext); return extension ? <button type="button" onClick={() => extension.openUser(personId, onClosed)}>Abrir persona</button> : null; }
const presentation = (features: string[]) => http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "UTC", defaultPageSize: 20, installedFeatures: features }));
async function mount(features: string[]) {
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.manage"] })), presentation(features));
 await act(async () => { renderWithProviders(<MemoryRouter><UserDataSectionShell><Probe /></UserDataSectionShell></MemoryRouter>); });
}
/** The real account editor with the optional section and no person attributes defined. */
const editorHandlers = (latency = 0) => [
 http.get(`/api/users/${personId}`, async () => { await delay(latency); return HttpResponse.json(detailOf({ ...juan, id: personId })); }),
 http.get("/api/roles/options", () => HttpResponse.json(roles.map(({ id, name, description, isSystemRole }) => ({ id, name, description, isSystemRole })))),
 http.get("/api/forms/person-attributes", () => HttpResponse.json({ items: [] })),
 http.get(`/api/forms/person-data/${personId}`, () => HttpResponse.json({ userId: personId, revision: null, values: {} })),
];
async function openPerson(person: HttpHandler[], onClosed?: () => void) {
 server.use(http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.manage", "users.read"] })), presentation(["forms"]), ...person);
 // The shell stays mounted between screens, like the route of the app that holds it.
 const router = createMemoryRouter([{ path: "*", element: <UserDataSectionShell><Opener onClosed={onClosed} /></UserDataSectionShell> }]);
 await act(async () => { renderWithProviders(<RouterProvider router={router} />); });
 await userEvent.click(await screen.findByRole("button", { name: "Abrir persona" }));
 return router;
}
it("does not contribute data to accounts when the optional module is absent", async () => { await mount([]); expect(await screen.findByText("without extension")).toBeInTheDocument(); });
it("contributes a neutral account section only for an installed module", async () => { await mount(["forms"]); expect(await screen.findByText("extension")).toBeInTheDocument(); });
it("shows the person's loading inside the edit dialog", async () => {
 await openPerson([http.get(`/api/users/${personId}`, async () => { await delay("infinite"); return HttpResponse.json(null); })]);
 const dialog = await screen.findByRole("dialog", { name: "Editar usuario" });
 expect(within(dialog).getByRole("status")).toHaveTextContent("Cargando…");
});
it("explains a forbidden person inside the edit dialog", async () => {
 await openPerson([http.get(`/api/users/${personId}`, () => HttpResponse.json({ status: 403, title: "Forbidden", traceId: "trace" }, { status: 403 }))]);
 const dialog = within(await screen.findByRole("dialog", { name: "Editar usuario" }));
 // SP2 (2026-11-24): the dialog answers in its place with the embedded empty state, not a loose line.
 expect(await dialog.findByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
 expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
 await userEvent.click(dialog.getAllByRole("button", { name: "Cerrar" })[0]);
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar usuario" })).not.toBeInTheDocument());
 expect(screen.getByRole("button", { name: "Abrir persona" })).toHaveFocus();
});
it("returns the focus to the opener after the editor that loaded inside the dialog closes", async () => {
 await openPerson(editorHandlers(200));
 expect(await screen.findByRole("dialog", { name: "Editar usuario" })).toBeInTheDocument();
 await screen.findByRole("textbox", { name: "Nombre" });
 await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar usuario" })).not.toBeInTheDocument());
 await waitFor(() => expect(screen.getByRole("button", { name: "Abrir persona" })).toHaveFocus());
});
// Like the dialogs of the side menu, the editor opened from another screen does not stay over the next one, and its opener gets
// the notice all the same (AB-264).
it("closes the edit dialog when the screen changes and notifies the opener once", async () => {
 const closed = vi.fn();
 const router = await openPerson(editorHandlers(), closed);
 await screen.findByRole("textbox", { name: "Nombre" });
 await act(() => router.navigate("/soporte/nuevo"));
 expect(screen.queryByRole("dialog", { name: "Editar usuario" })).not.toBeInTheDocument();
 expect(closed).toHaveBeenCalledOnce();
});
it("notifies the opener once when the edit dialog closes", async () => {
 const closed = vi.fn();
 await openPerson(editorHandlers(), closed);
 await screen.findByRole("textbox", { name: "Nombre" });
 expect(closed).not.toHaveBeenCalled();
 await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar usuario" })).not.toBeInTheDocument());
 expect(closed).toHaveBeenCalledOnce();
});
it("fetches user detail once per opening, uses lightweight role options, and reuses person attributes within staleTime", async () => {
 let userDetailCalls = 0;
 let roleOptionCalls = 0;
 let fullRolesCalls = 0;
 let personAttributeCalls = 0;
 server.use(
  http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["users.manage", "users.read", "roles.read"] })),
  presentation(["forms"]),
  http.get(`/api/users/${personId}`, () => { userDetailCalls += 1; return HttpResponse.json(detailOf({ ...juan, id: personId })); }),
  http.get("/api/roles/options", () => { roleOptionCalls += 1; return HttpResponse.json(roles); }),
  http.get("/api/roles", () => { fullRolesCalls += 1; return HttpResponse.json(roles); }),
  http.get("/api/forms/person-attributes", () => { personAttributeCalls += 1; return HttpResponse.json({ items: [] }); }),
  http.get(`/api/forms/person-data/${personId}`, () => HttpResponse.json({ userId: personId, revision: null, values: {} })),
 );
 const router = createMemoryRouter([{ path: "*", element: <UserDataSectionShell><Opener /></UserDataSectionShell> }]);
 await act(async () => { renderWithProviders(<RouterProvider router={router} />); });

 await userEvent.click(await screen.findByRole("button", { name: "Abrir persona" }));
 await screen.findByRole("textbox", { name: "Nombre" });
 await waitFor(() => expect(roleOptionCalls).toBe(1));
 expect(userDetailCalls).toBe(1);
 expect(fullRolesCalls).toBe(0);
 expect(personAttributeCalls).toBe(1);

 await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
 await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar usuario" })).not.toBeInTheDocument());

 await userEvent.click(screen.getByRole("button", { name: "Abrir persona" }));
 await screen.findByRole("textbox", { name: "Nombre" });
 expect(userDetailCalls).toBe(2);
 expect(personAttributeCalls).toBe(1);
});
