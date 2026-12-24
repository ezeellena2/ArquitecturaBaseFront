import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { mcpExample, mcpExampleId, mcpExampleList, mcpExamplePath } from "@/test/fixtures/mcp";
import { currentUser, systemPresentation } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { mcpListRoute, type McpConnectionInput, type McpToolInput } from "../api/mcp";

vi.mock("react-oidc-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-oidc-context")>()),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }),
}));

const example = mcpExample("es");
const detailPath = `${mcpExamplePath}/${mcpExampleId}`;
const detailRoute = `${mcpListRoute}/${mcpExampleId}`;

function setup(permissions = ["mcp.read", "mcp.manage"], installed = true) {
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({
      ...systemPresentation, installedFeatures: installed ? ["mcp"] : [],
    })),
    http.get(mcpExamplePath, () => HttpResponse.json(mcpExampleList([example.connection, ...example.extra]))),
    http.get(detailPath, () => HttpResponse.json(example.details)),
    http.get(mcpExamplePath + "/permissions", () => HttpResponse.json(example.permissions)),
  );
}

beforeEach(() => queryClient.clear());

it("writes the list filters and sort to the API and retains them when returning from a detail", async () => {
  setup();
  const requests: URL[] = [];
  server.use(http.get(mcpExamplePath, ({ request }) => {
    requests.push(new URL(request.url));
    return HttpResponse.json(mcpExampleList([example.connection]));
  }));
  const { router } = renderRouteWithProviders(mcpListRoute + "?search=informe&status=active&sort=-enabledToolCount&pageSize=20");
  const table = await screen.findByRole("table");
  await userEvent.click(within(table).getByRole("link", { name: "Informes" }));
  expect(await screen.findByRole("heading", { name: "Informes", level: 1 })).toBeVisible();
  expect(router.state.location.pathname).toBe(detailRoute);
  expect(await screen.findByText("2 de 4 herramientas activas")).toBeVisible();
  await userEvent.click(screen.getByRole("link", { name: "Volver a Conexiones MCP" }));
  await screen.findByRole("table");
  expect(router.state.location.search).toBe("?search=informe&status=active&sort=-enabledToolCount&pageSize=20");
  expect(Object.fromEntries(requests[0]!.searchParams)).toEqual({
    page: "1", pageSize: "20", search: "informe", status: "active", sort: "-enabledToolCount",
  });
});

it.each([
  { installed: true, permissions: [], label: "No tenés permiso" },
  { installed: false, permissions: ["mcp.read"], label: "No encontramos esta página" },
])("blocks the direct detail and hides its menu when access is unavailable ($installed)", async ({ installed, permissions, label }) => {
  setup(permissions, installed);
  renderRouteWithProviders(detailRoute);
  expect(await screen.findByText(label)).toBeVisible();
  expect(screen.getAllByRole("link", { name: "Conexiones MCP" })).toEqual([
    within(screen.getByRole("navigation", { name: "Migas de pan" })).getByRole("link", { name: "Conexiones MCP" }),
  ]);
});

it("keeps tools and connection details visible in read-only mode", async () => {
  setup(["mcp.read"]);
  renderRouteWithProviders(detailRoute);
  expect(await screen.findByText("list_reports")).toBeVisible();
  expect(screen.queryByRole("columnheader", { name: "Acciones" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Descubrir herramientas" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Más acciones de la conexión" })).not.toBeInTheDocument();
});

it("creates a connection without discovery and opens its detail", async () => {
  setup();
  const sent: McpConnectionInput[] = [];
  const fresh = { ...example.details, name: "Archivo público", tools: [], lastDiscoveryStatus: "Untested", lastDiscoveredAtUtc: null };
  server.use(
    http.post(mcpExamplePath, async ({ request }) => {
      sent.push(await request.json() as McpConnectionInput);
      return HttpResponse.json(fresh, { status: 201 });
    }),
    http.get(detailPath, () => HttpResponse.json(fresh)),
  );
  renderRouteWithProviders(mcpListRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Agregar conexión" }));
  const dialog = await screen.findByRole("dialog", { name: "Agregar conexión" });
  await userEvent.type(within(dialog).getByRole("textbox", { name: "Nombre" }), "Archivo público");
  const address = within(dialog).getByRole("textbox", { name: "Dirección HTTPS" });
  await userEvent.type(address, "https://reports.example.test/mcp?draft=1");
  await userEvent.click(within(dialog).getByRole("button", { name: "Agregar" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("Ingresá una dirección HTTPS válida.");
  expect(address).toHaveFocus();
  expect(sent).toHaveLength(0);
  await userEvent.clear(address);
  await userEvent.type(address, "https://reports.example.test/mcp");
  await userEvent.click(within(dialog).getByRole("button", { name: "Agregar" }));
  expect(await screen.findByRole("heading", { name: fresh.name, level: 1 })).toBeVisible();
  expect(await screen.findByText("Todavía no se descubrieron herramientas")).toBeVisible();
  expect(sent).toEqual([{ name: fresh.name, url: "https://reports.example.test/mcp", authMode: "None", headerName: null, secret: null, isEnabled: true }]);
});

it("keeps an unchanged connection credential server-side and submits its current revision", async () => {
  setup();
  const sent: unknown[] = [];
  server.use(http.put(detailPath, async ({ request }) => {
    sent.push(await request.json());
    return HttpResponse.json({ ...example.details, name: "Informes públicos", revision: 2 });
  }));
  renderRouteWithProviders(mcpListRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Informes" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Informes" });
  expect(within(dialog).getByPlaceholderText("Sin cambiar")).toHaveValue("");
  const name = within(dialog).getByRole("textbox", { name: "Nombre" });
  await userEvent.clear(name);
  await userEvent.type(name, "Informes públicos");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(sent).toEqual([{
    name: "Informes públicos", url: example.connection.url, authMode: "Bearer", headerName: null, secret: null, isEnabled: true, expectedRevision: 1,
  }]);
});

it("asks for the token alone, says so in the field and drops the spaces around it (AB-386)", async () => {
  setup();
  const sent: { secret: string }[] = [];
  server.use(http.put(detailPath, async ({ request }) => {
    sent.push(await request.json() as { secret: string });
    return HttpResponse.json({ ...example.details, revision: 2 });
  }));
  renderRouteWithProviders(mcpListRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Informes" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Informes" });
  const token = within(dialog).getByPlaceholderText("Sin cambiar");
  await userEvent.type(token, "bearer synthetic");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  expect(await within(dialog).findByText("Pegá sólo el token, sin la palabra «Bearer»: la aplicación la agrega.")).toBeVisible();
  expect(token).toHaveFocus();
  expect(sent).toEqual([]);

  await userEvent.clear(token);
  await userEvent.type(token, "  synthetic ");
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(sent[0]?.secret).toBe("synthetic");
});

it("requires a new credential before saving a different HTTPS destination", async () => {
  setup();
  const user = userEvent.setup();
  const save = vi.fn(() => HttpResponse.json(example.details));
  server.use(http.put(detailPath, save));
  renderRouteWithProviders(mcpListRoute);
  await user.click(await screen.findByRole("button", { name: "Editar Informes" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Informes" });
  const address = within(dialog).getByRole("textbox", { name: "Dirección HTTPS" });
  await user.clear(address);
  await user.type(address, "https://archive.example.test/mcp");
  await user.click(within(dialog).getByRole("button", { name: "Guardar" }));
  expect(within(dialog).queryByPlaceholderText("Sin cambiar")).not.toBeInTheDocument();
  expect(await within(dialog).findByRole("alert")).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});

it("closes the connection editor and refreshes the list when a conflicting connection was removed", async () => {
  setup();
  let deleted = false;
  server.use(
    http.get(mcpExamplePath, () => HttpResponse.json(mcpExampleList(deleted ? [] : [example.connection]))),
    http.get(detailPath, () => HttpResponse.json({}, { status: 404 })),
    http.put(detailPath, () => {
      deleted = true;
      return HttpResponse.json({ code: "Mcp.Connection.RevisionConflict" }, { status: 409 });
    }),
  );
  renderRouteWithProviders(mcpListRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Editar Informes" }));
  const dialog = await screen.findByRole("dialog", { name: "Editar Informes" });
  await userEvent.click(within(dialog).getByRole("button", { name: "Guardar" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await waitFor(() => expect(screen.queryByRole("link", { name: "Informes" })).not.toBeInTheDocument());
});

it("shows the changed limit inside an array of objects before reapproval", async () => {
  setup();
  renderRouteWithProviders(detailRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Revisar el cambio de count_reports" }));
  const dialog = within(await screen.findByRole("dialog", { name: /Revisar/ }));
  expect(dialog.getByText(/score.*mínimo 1/)).toBeVisible();
  expect(dialog.getByText(/score.*mínimo 2/)).toBeVisible();
});

it("explains why a changed incompatible schema cannot be reviewed and permits disabling", async () => {
  setup();
  server.use(http.get(detailPath, () => HttpResponse.json({
    ...example.details,
    tools: [{
      ...example.tool, state: "RequiresReview", compatibility: "NonScalarSchema", parameters: [],
      approvedParameters: example.tool.parameters, schemaSha256: null,
    }],
  })));
  renderRouteWithProviders(detailRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Revisar el cambio de list_reports" }));
  const dialog = await screen.findByRole("dialog", { name: /Revisar/ });
  expect(within(dialog).queryByText("Quitado")).not.toBeInTheDocument();
  expect(within(dialog).getByText(/usa parámetros/, { selector: "p" })).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Deshabilitar" })).toBeEnabled();
});

it.each([
  ["ConnectionChanged", "Falta volver a comprobar", /Tocá «Descubrir herramientas»/],
  ["MissingOnServer", "Ya no está en el servidor", /dejó de publicar/],
] as const)("says why a tool under review cannot be approved: %s (AB-386)", async (compatibility, label, reason) => {
  setup();
  server.use(http.get(detailPath, () => HttpResponse.json({
    ...example.details,
    tools: [{
      ...example.tool, state: "RequiresReview", compatibility, parameters: [],
      approvedParameters: example.tool.parameters, schemaSha256: null,
    }],
  })));
  renderRouteWithProviders(detailRoute);
  expect(await screen.findByText(label)).toBeVisible();
  expect(screen.queryByText("Esquema incompatible")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Revisar el cambio de list_reports" }));
  const dialog = await screen.findByRole("dialog", { name: /Revisar/ });
  expect(within(dialog).getByText(reason, { selector: "p" })).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Deshabilitar" })).toBeEnabled();
});

it("does not say that the schema changed when it is the approved one (AB-386)", async () => {
  setup();
  server.use(http.get(detailPath, () => HttpResponse.json({
    ...example.details,
    tools: [{ ...example.tool, state: "RequiresReview", compatibility: "Compatible", approvedParameters: example.tool.parameters }],
  })));
  renderRouteWithProviders(detailRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Revisar el cambio de list_reports" }));
  const dialog = await screen.findByRole("dialog", { name: /Revisar/ });
  expect(within(dialog).getByText("El esquema es el mismo que aprobaste.")).toBeVisible();
  expect(within(dialog).queryByText(/cambió sin diferencias/)).not.toBeInTheDocument();
});

it("explains the live quota and both incompatible tool types on disabled actions", async () => {
  setup();
  server.use(http.get(detailPath, () => HttpResponse.json({ ...example.details, totalEnabledToolCount: 6, toolLimit: 6 })));
  renderRouteWithProviders(detailRoute);
  expect(await screen.findByText("6 de 6 herramientas activas")).toBeVisible();
  const capped = screen.getByRole("button", { name: "Configurar y habilitar list_reports" });
  expect(capped).toHaveAttribute("aria-disabled", "true");
  expect(capped).toHaveAccessibleDescription("Ya hay 6 herramientas activas, el máximo de la instalación. Deshabilitá una para habilitar esta.");
  expect(screen.getByRole("button", { name: "Configurar y habilitar summarize_metrics" }))
    .toHaveAccessibleDescription(/usa parámetros/);
  expect(screen.getByRole("button", { name: "Configurar y habilitar refresh_report_index" }))
    .toHaveAccessibleDescription(/modifica datos/);
  await userEvent.click(capped);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("prefills the remote description and re-reads the revision and visible schema before retrying an approval", async () => {
  setup();
  const user = userEvent.setup();
  const updates: McpToolInput[] = [];
  let tool = example.tool;
  server.use(
    http.get(detailPath, () => HttpResponse.json({ ...example.details, tools: [tool] })),
    http.put(detailPath + "/tools/:id", async ({ request }) => {
      updates.push(await request.json() as McpToolInput);
      if (updates.length === 1) {
        tool = { ...tool, revision: 2, parameters: [example.year], schemaSha256: "b".repeat(64) };
        return HttpResponse.json({ code: "Mcp.Tool.RevisionConflict" }, { status: 409 });
      }
      tool = { ...tool, state: "Enabled" };
      return HttpResponse.json({ ...example.details, tools: [tool] });
    }),
  );
  renderRouteWithProviders(detailRoute);
  await user.click(await screen.findByRole("button", { name: "Configurar y habilitar list_reports" }));
  const dialog = await screen.findByRole("dialog", { name: "Habilitar list_reports" });
  const description = within(dialog).getByRole("textbox", { name: "Descripción para el asistente" });
  expect(description).toHaveValue(example.tool.serverDescription);
  await user.clear(description);
  await user.type(description, "Consulta informes visibles por año.");
  const save = () => within(dialog).getByRole("button", { name: "Habilitar" });
  await waitFor(() => expect(save()).toBeEnabled());
  await user.click(save());
  expect(await screen.findByText("Otro administrador cambió esta herramienta")).toBeInTheDocument();
  expect(description).toHaveValue("Consulta informes visibles por año.");
  expect(within(dialog).getByText("year", { exact: true })).toBeVisible();
  expect(within(dialog).queryByText("period", { exact: true })).not.toBeInTheDocument();
  expect(updates).toHaveLength(1);
  await user.click(save());
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(updates).toEqual([
    { isEnabled: true, expectedRevision: 1, schemaSha256: "a".repeat(64), adminDescription: "Consulta informes visibles por año.", requiredPermissionCode: "ai.assistant.use" },
    { isEnabled: true, expectedRevision: 2, schemaSha256: "b".repeat(64), adminDescription: "Consulta informes visibles por año.", requiredPermissionCode: "ai.assistant.use" },
  ]);
});

it("retries discovery after a confirmed timeout using the configured timeout in the notice", async () => {
  setup();
  let requests = 0;
  server.use(http.post(detailPath + "/discover", () => HttpResponse.json(++requests === 1
    ? { ...example.details, timeoutSeconds: 12, lastDiscoveryStatus: "Failed", lastDiscoveryErrorCode: "Mcp.Connection.Timeout" }
    : example.details)));
  renderRouteWithProviders(detailRoute);
  await userEvent.click(await screen.findByRole("button", { name: "Descubrir herramientas" }));
  expect(await screen.findByText("Venció el tiempo de espera de 12 segundos.")).toBeVisible();
  const retry = screen.getByRole("button", { name: "Reintentar" });
  await waitFor(() => expect(screen.getByRole("button", { name: "Descubrir herramientas" })).toBeEnabled());
  await userEvent.click(retry);
  expect(await screen.findByText("Herramientas descubiertas en Informes")).toBeVisible();
  expect(requests).toBe(2);
});
