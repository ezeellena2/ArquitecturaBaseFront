
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { currentUser, systemPresentation } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { externalDatabaseKey, type ExternalDatabase } from "../api/externalDatabases";

vi.mock("react-oidc-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-oidc-context")>()),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }),
}));

const route = "/configuracion/bases-externas";
const endpoint = "/api/external-databases";
const connection: ExternalDatabase = {
  id: "0199a0c0-0000-7000-8000-000000000001", name: "Casa central", code: "central",
  host: "127.0.0.1", port: 14330, databaseName: "Gestion", sqlUserName: "lector",
  hostNameInCertificate: null, tlsMode: "Mandatory", serverCertificate: null, commandTimeoutSeconds: 10, isEnabled: true,
  lastTestedAtUtc: null, lastTestStatus: "Untested", lastTestLatencyMs: null, lastTestErrorCode: null, revision: 1,
};
const other = { ...connection, id: "0199a0c0-0000-7000-8000-000000000002", name: "Archivo", code: "archivo" };

function setup(permissions = ["externaldatabases.read", "externaldatabases.manage"], installed = true) {
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({
      ...systemPresentation, installedFeatures: installed ? ["external-databases"] : [],
    })),
    http.get(endpoint, () => HttpResponse.json({
      items: [connection, other], page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false,
    })),
    http.get(endpoint + "/:id", () => HttpResponse.json(connection)),
  );
}

beforeEach(() => queryClient.clear());

it("requires a new confirmation with the current destination after a stale deletion", async () => {
  setup();
  const user = userEvent.setup();
  const revisions: (string | null)[] = [];
  const updated = { ...connection, name: "Nueva central", port: 14331, databaseName: "Ventas", revision: 2 };
  server.use(
    http.get(endpoint, () => {
      const items = [[connection, other], [updated, other], [updated]][revisions.length] ?? [];
      return HttpResponse.json({
        items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasPrevious: false, hasNext: false,
      });
    }),
    http.delete(endpoint + "/:id", ({ request }) => {
      revisions.push(new URL(request.url).searchParams.get("expectedRevision"));
      return revisions.length === 1
        ? HttpResponse.json({ code: "ExternalDatabases.Connection.RevisionConflict" }, { status: 409 })
        : new HttpResponse(null, { status: 204 });
    }),
  );
  renderRouteWithProviders(route);
  await user.click(await screen.findByRole("button", { name: "Eliminar Casa central" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Eliminar" }));
  expect(await screen.findByRole("button", { name: "Eliminar Nueva central" })).toBeVisible();
  expect(revisions).toEqual(["1"]);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Eliminar Archivo" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Eliminar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: "Eliminar Nueva central" }));
  const dialog = screen.getByRole("dialog", { name: "¿Eliminar Nueva central?" });
  expect(dialog).toHaveTextContent("127.0.0.1:14331");
  expect(dialog).toHaveTextContent("Ventas");
  await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(revisions).toEqual(["1", "1", "2"]);
});

it("shows the list without management actions for readers", async () => {
  setup(["externaldatabases.read"]);
  renderRouteWithProviders(route);
  const table = await screen.findByRole("table");
  expect(within(table).getByText("Casa central")).toBeVisible();
  expect(within(table).queryByRole("columnheader", { name: "Acciones" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Agregar base externa" })).not.toBeInTheDocument();
});

it.each([
  { installed: true, label: "No tenés permiso" },
  { installed: false, label: "No encontramos esta página" },
])("blocks a direct link with no permission or an absent module ($installed)", async ({ installed, label }) => {
  setup([], installed);
  renderRouteWithProviders(route);
  expect(await screen.findByText(label)).toBeVisible();
  expect(screen.queryByRole("link", { name: "Bases externas" })).not.toBeInTheDocument();
});

it("keeps the draft after a conflict and uses the reread revision on the next save", async () => {
  setup();
  let revision = 1;
  const updates: unknown[] = [];
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json({ ...connection, revision })),
    http.put(endpoint + "/:id", async ({ request }) => {
      updates.push(await request.json());
      revision += 1;
      return updates.length === 1
        ? HttpResponse.json({ code: "ExternalDatabases.Connection.RevisionConflict" }, { status: 409 })
        : HttpResponse.json({ ...connection, revision });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const name = await within(dialog).findByRole("textbox", { name: "Nombre" });
  const password = within(dialog).getByLabelText("Contraseña");
  expect(password).toHaveValue("");
  await userEvent.clear(name);
  await userEvent.type(name, "Central actualizada");
  await userEvent.type(password, "new password");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  expect(await screen.findByText("Otro administrador cambió Casa central")).toBeInTheDocument();
  expect(name).toHaveValue("Central actualizada");
  expect(password).toHaveValue("new password");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates).toEqual([
    expect.objectContaining({ name: "Central actualizada", password: "new password", expectedRevision: 1 }),
    expect.objectContaining({ name: "Central actualizada", password: "new password", expectedRevision: 2 }),
  ]);
});

it("attaches a deployment validation error to the port without discarding the form", async () => {
  setup();
  server.use(http.put(endpoint + "/:id", () => HttpResponse.json({
    errors: { Port: ["Usá un puerto entre 14330 y 14399."] },
  }, { status: 400 })));
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const port = await within(dialog).findByRole("spinbutton", { name: "Puerto" });
  const password = within(dialog).getByLabelText("Contraseña");
  await userEvent.clear(port);
  await userEvent.type(port, "1433");
  await userEvent.type(password, "replacement-test-value");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Usá un puerto entre 14330 y 14399.");
  expect(port).toHaveAccessibleDescription("Usá un puerto entre 14330 y 14399.");
  expect(port).toHaveValue(1433);
});

it("requires a password in the field before saving a different SQL destination", async () => {
  setup();
  const updates: unknown[] = [];
  server.use(http.put(endpoint + "/:id", async ({ request }) => {
    updates.push(await request.json());
    return HttpResponse.json({ ...connection, port: 14331, revision: 2 });
  }));
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const port = await within(dialog).findByRole("spinbutton", { name: "Puerto" });
  const password = within(dialog).getByLabelText("Contraseña");
  const save = within(dialog).getByRole("button", { name: "Guardar" });
  expect(password).not.toBeRequired();

  await userEvent.clear(port);
  await userEvent.type(port, "14331");
  expect(password).toBeRequired();
  await userEvent.click(save);
  expect(password).toHaveFocus();
  expect(password).toHaveAccessibleDescription("Ingresá una contraseña para el nuevo destino SQL.");
  expect(updates).toEqual([]);

  await userEvent.type(password, "replacement-test-value");
  await userEvent.click(save);
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates).toEqual([expect.objectContaining({
    port: 14331, password: "replacement-test-value", expectedRevision: 1,
  })]);
});

it("requires a password for a draft whose destination differs from the revision reread after a conflict", async () => {
  setup();
  const updates: unknown[] = [];
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json(updates.length ? { ...connection, port: 14331, revision: 2 } : connection)),
    http.put(endpoint + "/:id", async ({ request }) => {
      updates.push(await request.json());
      return HttpResponse.json({ code: "ExternalDatabases.Connection.RevisionConflict" }, { status: 409 });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const name = await within(dialog).findByRole("textbox", { name: "Nombre" });
  const password = within(dialog).getByLabelText("Contraseña");
  const save = within(dialog).getByRole("button", { name: "Guardar" });
  await userEvent.type(name, " actualizada");
  await userEvent.click(save);
  expect(await screen.findByText("Otro administrador cambió Casa central")).toBeInTheDocument();
  expect(name).toHaveValue("Casa central actualizada");
  expect(within(dialog).getByRole("spinbutton", { name: "Puerto" })).toHaveValue(14330);
  expect(password).toBeRequired();
  await userEvent.click(save);
  expect(password).toHaveFocus();
  expect(updates).toEqual([expect.objectContaining({ port: 14330, password: null, expectedRevision: 1 })]);
});

it("requires a fresh detail read to open an edit even when the detail is cached", async () => {
  setup();
  queryClient.setQueryData(externalDatabaseKey(connection.id), connection);
  server.use(http.get(endpoint + "/:id", () => new HttpResponse(null, { status: 403 })));
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  expect(await within(dialog).findByText("No tenés permiso")).toBeVisible();
  expect(within(dialog).queryByRole("textbox", { name: "Nombre" })).not.toBeInTheDocument();
});

it("keeps a mounted editor's draft when a later detail refresh fails", async () => {
  setup();
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const name = await within(dialog).findByRole("textbox", { name: "Nombre" });
  await userEvent.clear(name);
  await userEvent.type(name, "Borrador");
  server.use(http.get(endpoint + "/:id", () => new HttpResponse(null, { status: 503 })));
  await act(async () => { await queryClient.refetchQueries({ queryKey: externalDatabaseKey(connection.id) }); });
  expect(name).toHaveValue("Borrador");
  expect(await screen.findByText("No pudimos actualizar la base externa")).toBeInTheDocument();
});

it("treats a duplicate code as a field error instead of overwriting another revision", async () => {
  setup();
  let reads = 0;
  server.use(
    http.get(endpoint + "/:id", () => { reads += 1; return HttpResponse.json(connection); }),
    http.put(endpoint + "/:id", () => HttpResponse.json({ code: "ExternalDatabases.Connection.CodeInUse" }, { status: 409 })),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const code = await within(dialog).findByRole("textbox", { name: "Código" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Ese código ya está en uso.");
  expect(code).toHaveAttribute("aria-invalid", "true");
  expect(reads).toBe(1);
});

it("rereads a connection before sending a second write after an uncertain response", async () => {
  setup();
  let reads = 0;
  const updates: unknown[] = [];
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json({ ...connection, revision: ++reads })),
    http.put(endpoint + "/:id", async ({ request }) => {
      updates.push(await request.json());
      return updates.length === 1
        ? new HttpResponse(null, { status: 503 })
        : HttpResponse.json({ ...connection, revision: 3 });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  const password = await within(dialog).findByLabelText("Contraseña");
  await userEvent.type(password, "draft only");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await userEvent.click(await within(dialog).findByRole("button", { name: "Volver a leer" }));
  expect(reads).toBe(2);
  expect(updates).toHaveLength(1);
  expect(password).toHaveValue("draft only");
  await userEvent.click(await within(dialog).findByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates[1]).toMatchObject({ password: "draft only", expectedRevision: 2 });
});

it("checks all result pages for the original exact code before repeating an uncertain creation", async () => {
  setup();
  const checked: string[] = [];
  let creations = 0;
  server.use(
    http.post(endpoint, () => { creations += 1; return new HttpResponse(null, { status: 503 }); }),
    http.get(endpoint, ({ request }) => {
      const search = new URL(request.url).searchParams;
      if (search.get("search") !== "original") return HttpResponse.json({
        items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false,
      });
      checked.push(search.get("page") ?? "");
      const page = Number(search.get("page"));
      return HttpResponse.json({
        items: [{ ...connection, code: page === 1 ? "original-backup" : "original" }],
        page, pageSize: 100, totalCount: 101, totalPages: 2, hasPrevious: page > 1, hasNext: page === 1,
      });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Agregar base externa" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Agregar base externa" }));
  for (const [label, value] of [["Nombre", "Original"], ["Código", "original"], ["Host", "127.0.0.1"],
    ["Puerto", "14330"], ["Base de datos", "Gestion"], ["Usuario SQL", "lector"], ["Contraseña", "draft only"]]) {
    await userEvent.type(dialog.getByLabelText(new RegExp(`^${label}(?: \\*)?$`)), value);
  }
  await userEvent.click(dialog.getByRole("button", { name: "Agregar" }));
  const reread = await dialog.findByRole("button", { name: "Volver a leer" });
  const code = dialog.getByRole("textbox", { name: "Código" });
  await userEvent.clear(code);
  await userEvent.type(code, "otro");
  await userEvent.click(reread);
  expect(await screen.findByText("Ya hay una base externa con el código original")).toBeInTheDocument();
  expect(code).toHaveValue("otro");
  expect(dialog.getByLabelText(/^Contraseña/)).toHaveValue("draft only");
  expect(checked).toEqual(["1", "2"]);
  expect(creations).toBe(1);
});

it("sends list options from the URL and resets the page when the sort changes", async () => {
  setup();
  const requests: Record<string, string>[] = [];
  server.use(http.get(endpoint, ({ request }) => {
    const search = Object.fromEntries(new URL(request.url).searchParams);
    requests.push(search);
    return HttpResponse.json({
      items: [connection], page: Number(search.page), pageSize: 10, totalCount: 11, totalPages: 2, hasPrevious: search.page === "2", hasNext: search.page === "1",
    });
  }));
  const { router } = renderRouteWithProviders(route + "?search=central&status=paused&page=2&pageSize=10&sort=databaseName");
  const table = await screen.findByRole("table");
  expect(requests[0]).toEqual({ search: "central", status: "paused", page: "2", pageSize: "10", sort: "databaseName" });
  await userEvent.click(within(table).getByRole("button", { name: "Base" }));
  await waitFor(() => expect(requests[1]).toEqual({ search: "central", status: "paused", page: "1", pageSize: "10", sort: "-databaseName" }));
  expect(new URLSearchParams(router.state.location.search).has("page")).toBe(false);
});

it("returns to the last page if a filtered write removes the only row from the current page", async () => {
  setup();
  let paused = false;
  server.use(
    http.put(endpoint + "/:id", () => {
      paused = true;
      return HttpResponse.json({ ...connection, revision: 2, isEnabled: false });
    }),
    http.get(endpoint, ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get("page"));
      return HttpResponse.json({
        items: page === 1 ? [other] : paused ? [] : [connection], page, pageSize: 20,
        totalCount: paused ? 20 : 21, totalPages: paused ? 1 : 2, hasPrevious: page === 2, hasNext: page === 1 && !paused,
      });
    }),
  );
  const { router } = renderRouteWithProviders(route + "?status=active&page=2");
  await userEvent.click(await screen.findByRole("button", { name: "Pausar Casa central" }));
  expect(await screen.findByText("Archivo")).toBeVisible();
  expect(new URLSearchParams(router.state.location.search).has("page")).toBe(false);
  expect(new URLSearchParams(router.state.location.search).get("status")).toBe("active");
});

it("pauses a connection with its current revision and keeps the stored password", async () => {
  setup();
  let update: unknown;
  server.use(http.put(endpoint + "/:id", async ({ request }) => {
    update = await request.json();
    return HttpResponse.json({ ...connection, revision: 2, isEnabled: false });
  }));
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Pausar Casa central" }));
  expect(await screen.findByText("Pausamos Casa central")).toBeVisible();
  expect(update).toEqual({
    name: connection.name, code: connection.code, host: connection.host, port: connection.port,
    databaseName: connection.databaseName, sqlUserName: connection.sqlUserName, password: null,
    hostNameInCertificate: connection.hostNameInCertificate, tlsMode: connection.tlsMode, serverCertificate: null,
    commandTimeoutSeconds: connection.commandTimeoutSeconds, isEnabled: false, expectedRevision: 1,
  });
});

it("disables the other tests while testing and shows latency only in the success notice", async () => {
  setup();
  let row = connection;
  server.use(
    http.get(endpoint, () => HttpResponse.json({
      items: [row, other], page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false,
    })),
    http.post(endpoint + "/:id/test", async () => {
      await delay(250);
      row = { ...row, lastTestStatus: "Succeeded", lastTestedAtUtc: "2026-12-07T17:30:00Z", lastTestLatencyMs: 1210 };
      return HttpResponse.json(row);
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Probar conexión de Casa central" }));
  expect(screen.getByRole("button", { name: "Probar conexión de Casa central" })).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("button", { name: "Probar conexión de Archivo" })).toHaveAttribute("aria-disabled", "true");
  expect(await screen.findByText("Casa central respondió en 1.210 ms")).toBeVisible();
  const table = screen.getByRole("table");
  expect(await within(table).findByText("Exitosa")).toBeVisible();
  expect(within(table).getByText(/07\/12\/2026,? 14:30/)).toBeVisible();
  expect(within(table).queryByText(/1\.210 ms/)).not.toBeInTheDocument();
});

it("shows a rate-limit notice and keeps the remaining wait available on the test button", async () => {
  setup();
  server.use(http.post(endpoint + "/:id/test", () => HttpResponse.json({ retryAfter: 12 }, { status: 429 })));
  renderRouteWithProviders(route);
  const testName = "Probar conexión de Casa central";
  (await screen.findByRole("button", { name: testName })).focus();
  await userEvent.keyboard("{Enter}");
  expect(await screen.findByText("Todavía no podés iniciar otra prueba")).toBeVisible();
  expect(screen.getByRole("button", { name: testName })).toHaveAccessibleDescription(/Podés volver a probar en \d+ segundos\./);
  expect(screen.getByRole("button", { name: testName })).toHaveFocus();
});

// BE6-A (AB-353): the certificate the SQL Server behind the tunnel presents, uploaded in the dialog.
const savedCertificate = { subject: "sql-norte", thumbprint: "3F9A21C488D04E1BB7C9065D2A13F7E8C40B7BC2", notAfterUtc: "2036-03-12T15:30:00Z" };
const renewedCertificate = { subject: "sql-norte", thumbprint: "77C1E4093BA2D58F61C07A9E33B2D1F09C4A09AF", notAfterUtc: "2036-12-01T15:00:00Z" };
const pinned: ExternalDatabase = { ...connection, tlsMode: "PinnedServerCertificate", serverCertificate: savedCertificate };
const certificateInput = "Certificado del servidor (.cer, .crt o .pem)";

async function fill(dialog: HTMLElement, label: string, value: string) {
  const field = within(dialog).getByRole(label === "Puerto" ? "spinbutton" : "textbox", { name: label });
  await userEvent.clear(field);
  await userEvent.click(field);
  await userEvent.paste(value);
}

it("uploads the certificate of a pinned connection and sends the file with the next save", async () => {
  setup();
  const inspected: unknown[] = [];
  const added: unknown[] = [];
  server.use(
    http.post(endpoint + "/server-certificate/inspection", async ({ request }) => {
      inspected.push(await request.json());
      return HttpResponse.json(savedCertificate);
    }),
    http.post(endpoint, async ({ request }) => {
      added.push(await request.json());
      return HttpResponse.json({ ...pinned, id: "0199a0c0-0000-7000-8000-000000000003" }, { status: 201 });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Agregar base externa" }));
  const dialog = await screen.findByRole("dialog", { name: "Agregar base externa" });
  for (const [label, value] of [["Nombre", "Sucursal Norte"], ["Código", "sucursal-norte"], ["Host", "127.0.0.1"],
    ["Puerto", "14331"], ["Base de datos", "GestionNorte"], ["Usuario SQL", "lectura_app"]] as const) {
    await fill(dialog, label, value);
  }
  // Required while adding: its label carries the asterisk.
  await userEvent.click(within(dialog).getByLabelText(/^Contraseña/));
  await userEvent.paste("reader-test-value");
  await userEvent.click(within(dialog).getByRole("button", { name: /^Modo TLS / }));
  await userEvent.click(within(await screen.findByRole("listbox", { name: "Modo TLS" })).getByRole("option", { name: "Fijar el certificado del servidor" }));
  expect(within(dialog).queryByRole("textbox", { name: "Nombre del certificado" })).not.toBeInTheDocument();
  expect(within(dialog).getByText("Arrastrá el certificado (.cer) o")).toBeVisible();

  await userEvent.click(within(dialog).getByRole("button", { name: "Agregar" }));
  expect(await within(dialog).findByText("Subí el certificado del servidor SQL.")).toBeVisible();
  expect(added).toEqual([]);

  await userEvent.upload(within(dialog).getByLabelText(certificateInput), new File([new Uint8Array([0x30, 0x82, 0x01])], "sql-norte.cer"));
  expect(await within(dialog).findByText(savedCertificate.thumbprint)).toBeVisible();
  expect(within(dialog).getByText("sql-norte")).toBeVisible();
  expect(within(dialog).getByText("12/03/2036")).toBeVisible();
  expect(within(dialog).queryByText("Subí el certificado del servidor SQL.")).not.toBeInTheDocument();
  expect(inspected).toEqual([{ content: btoa(String.fromCharCode(0x30, 0x82, 0x01)) }]);

  await userEvent.click(within(dialog).getByRole("button", { name: "Agregar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(added).toEqual([expect.objectContaining({
    tlsMode: "PinnedServerCertificate", hostNameInCertificate: null, serverCertificate: btoa(String.fromCharCode(0x30, 0x82, 0x01)),
  })]);
});

it("asks for the password again when another certificate replaces the saved one", async () => {
  setup();
  const updates: unknown[] = [];
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json(pinned)),
    http.post(endpoint + "/server-certificate/inspection", () => HttpResponse.json(renewedCertificate)),
    http.put(endpoint + "/:id", async ({ request }) => {
      updates.push(await request.json());
      return HttpResponse.json({ ...pinned, serverCertificate: renewedCertificate, revision: 2 });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  expect(await within(dialog).findByText(savedCertificate.thumbprint)).toBeVisible();
  expect(within(dialog).queryByText("Nuevo")).not.toBeInTheDocument();
  const password = within(dialog).getByLabelText("Contraseña");
  const save = within(dialog).getByRole("button", { name: "Guardar" });
  expect(password).not.toBeRequired();

  await userEvent.upload(within(dialog).getByLabelText(certificateInput), new File(["-----BEGIN CERTIFICATE-----"], "renovado.pem"));
  expect(await within(dialog).findByText(renewedCertificate.thumbprint)).toBeVisible();
  expect(within(dialog).getByText("Nuevo")).toBeVisible();
  expect(password).toBeRequired();
  await userEvent.click(save);
  expect(password).toHaveFocus();
  expect(password).toHaveAccessibleDescription("Ingresá la contraseña: cambió el certificado.");
  expect(updates).toEqual([]);

  await userEvent.click(password);
  await userEvent.paste("replacement-test-value");
  await userEvent.click(save);
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates).toEqual([expect.objectContaining({
    serverCertificate: btoa("-----BEGIN CERTIFICATE-----"), password: "replacement-test-value", expectedRevision: 1,
  })]);
});

it("keeps the saved certificate and needs no password when only the name changes", async () => {
  setup();
  const updates: unknown[] = [];
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json(pinned)),
    http.put(endpoint + "/:id", async ({ request }) => {
      updates.push(await request.json());
      return HttpResponse.json({ ...pinned, name: "Casa central 2", revision: 2 });
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  await within(dialog).findByText(savedCertificate.thumbprint);
  await fill(dialog, "Nombre", "Casa central 2");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates).toEqual([expect.objectContaining({ name: "Casa central 2", password: null, serverCertificate: null })]);
});

it("rejects 16385 bytes before reading or inspecting and sends exactly 16384 bytes for inspection", async () => {
  setup();
  const inspect = vi.fn();
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json(pinned)),
    http.post(endpoint + "/server-certificate/inspection", async ({ request }) => {
      inspect(await request.json());
      return HttpResponse.json(renewedCertificate);
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Editar Casa central" }));
  await dialog.findByText(savedCertificate.thumbprint);
  const file = new File([new Uint8Array(16385)], "large.cer");
  const read = vi.spyOn(file, "arrayBuffer");
  await userEvent.upload(dialog.getByLabelText(certificateInput), file);
  expect(read).not.toHaveBeenCalled();
  expect(inspect).not.toHaveBeenCalled();
  expect(await dialog.findByRole("alert")).toHaveTextContent("El certificado puede ocupar hasta 16 KiB.");
  expect(dialog.getByText(savedCertificate.thumbprint)).toBeVisible();
  await userEvent.upload(dialog.getByLabelText(certificateInput), new File([new Uint8Array(16384)], "limit.cer"));
  expect(await dialog.findByText(renewedCertificate.thumbprint)).toBeVisible();
  expect(inspect).toHaveBeenCalledExactlyOnceWith({ content: btoa("\0".repeat(16384)) });
  expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
});

it("shows next to the field a file that is not a certificate without its private key", async () => {
  setup();
  server.use(
    http.get(endpoint + "/:id", () => HttpResponse.json(pinned)),
    http.post(endpoint + "/server-certificate/inspection", () => HttpResponse.json({
      code: "ExternalDatabases.Connection.ServerCertificateUnreadable",
      errors: { serverCertificate: ["Subí un certificado .cer, .crt o .pem sin la clave privada."] },
    }, { status: 400 })),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Casa central" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Casa central" });
  await within(dialog).findByText(savedCertificate.thumbprint);

  await userEvent.upload(within(dialog).getByLabelText(certificateInput), new File(["key"], "sql-norte.pem"));

  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Subí un certificado .cer, .crt o .pem sin la clave privada.");
  expect(within(dialog).getByText(savedCertificate.thumbprint)).toBeVisible();
  expect(within(dialog).queryByText("Nuevo")).not.toBeInTheDocument();
});

it("says «Certificado distinto» when the server presented another certificate", async () => {
  setup();
  let row = pinned;
  server.use(
    http.get(endpoint, () => HttpResponse.json({
      items: [row, other], page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false,
    })),
    http.post(endpoint + "/:id/test", () => {
      row = { ...row, lastTestStatus: "Failed", lastTestedAtUtc: "2026-12-13T19:40:00Z", lastTestLatencyMs: 12,
        lastTestErrorCode: "ExternalDatabases.Connection.ServerCertificateMismatch", revision: 2 };
      return HttpResponse.json(row);
    }),
  );
  renderRouteWithProviders(route);
  await userEvent.click(await screen.findByRole("button", { name: "Probar conexión de Casa central" }));
  expect(await screen.findByText("Casa central no quedó lista")).toBeVisible();
  expect(screen.getByText(/El SQL Server presentó otro certificado y no le mandamos la contraseña\./)).toBeVisible();
  expect(await within(screen.getByRole("table")).findByText("Certificado distinto")).toBeVisible();
});
