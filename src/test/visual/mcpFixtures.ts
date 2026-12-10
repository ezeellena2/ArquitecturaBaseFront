import type { McpConnection, McpConnectionDetail, McpConnectionInput, McpToolInput } from "@/features/mcp/api/mcp";
import { mcpExample, mcpExampleId, mcpExampleList, mcpExamplePath } from "../fixtures/mcp";

export function createMcpVisualFixtures(language: "es" | "en", scenario: string) {
  const example = mcpExample(language);
  const installed = scenario !== "mcp-absent";
  const readable = scenario !== "mcp-denied";
  const manageable = readable && scenario !== "mcp-read";
  const permissions = ["settings.manage", "externaldatabases.read", ...(readable ? ["mcp.read"] : []), ...(manageable ? ["mcp.manage"] : [])];
  const full = scenario === "mcp-quota";
  const emptyTools = scenario === "mcp-discovery";
  let failList = scenario === "mcp-error";
  let conflict = scenario === "mcp-conflict";
  let rows: McpConnection[] = scenario === "mcp-empty" ? [] : [example.connection, ...example.extra];
  let detail: McpConnectionDetail = {
    ...example.details,
    ...(full ? { totalEnabledToolCount: 4 } : {}),
    ...(emptyTools ? { tools: [], lastDiscoveryStatus: "Untested", lastDiscoveredAtUtc: null, enabledToolCount: 0, totalEnabledToolCount: 1 } : {}),
  };

  function hold(event: string, signal: AbortSignal) {
    return new Promise<void>(resolve => {
      window.addEventListener(event, () => resolve(), { once: true, signal });
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
  }

  return {
    installed, permissions,
    async handle(request: Request) {
      const url = new URL(request.url);
      if (url.pathname === mcpExamplePath && request.method === "GET") {
        if (scenario === "mcp-loading") await hold("test:mcp:release-list", request.signal);
        if (failList) {
          failList = false;
          return Response.json({}, { status: 503 });
        }
        const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name, language));
        const listing = mcpExampleList(sorted);
        return Response.json(full ? { ...listing, enabledToolCount: 4 } : listing);
      }
      if (url.pathname === mcpExamplePath && request.method === "POST") {
        const { secret: _secret, ...body } = await request.json() as McpConnectionInput;
        const created: McpConnectionDetail = {
          ...detail, ...body, id: "mcp-new", revision: 1, tools: [], enabledToolCount: 0,
          lastDiscoveryStatus: "Untested", lastDiscoveredAtUtc: null, lastDiscoveryErrorCode: null,
        };
        detail = created;
        rows = [...rows, created];
        return Response.json(created, { status: 201 });
      }
      if (url.pathname === mcpExamplePath + "/permissions") return Response.json(example.permissions);
      if (!url.pathname.startsWith(mcpExamplePath + "/")) return undefined;
      const [id, action, toolId] = url.pathname.slice(mcpExamplePath.length + 1).split("/");
      if (id !== detail.id && id !== mcpExampleId) return Response.json({}, { status: 404 });
      if (action === "discover" && request.method === "POST") {
        if (emptyTools) {
          await hold("test:mcp:release-discovery", request.signal);
          detail = { ...detail, lastDiscoveryStatus: "Failed", lastDiscoveryErrorCode: "Mcp.Connection.Timeout" };
        } else {
          detail = { ...detail, lastDiscoveryStatus: "Succeeded", lastDiscoveryErrorCode: null,
            lastDiscoveredAtUtc: "2026-12-07T17:36:00Z", tools: example.details.tools };
        }
        return Response.json(detail);
      }
      if (action === "tools" && request.method === "PUT") {
        const input = await request.json() as McpToolInput;
        const tool = detail.tools.find(item => item.id === toolId);
        if (!tool) return Response.json({}, { status: 404 });
        if (conflict) {
          conflict = false;
          detail = { ...detail, tools: detail.tools.map(item => item.id === toolId ? { ...item, revision: item.revision + 1 } : item) };
          return Response.json({ code: "Mcp.Tool.RevisionConflict" }, { status: 409 });
        }
        const state = input.isEnabled ? "Enabled" : "Disabled";
        const description = input.adminDescription;
        const permission = example.permissions.find(item => item.code === input.requiredPermissionCode);
        const tools: McpConnectionDetail["tools"] = detail.tools.map(item => item.id === toolId ? {
          ...item, state, compatibility: "Compatible", adminDescription: description,
          approvedParameters: input.isEnabled ? item.parameters : item.approvedParameters,
          requiredPermissionCode: permission?.code ?? null, requiredPermissionName: permission?.name ?? null, revision: item.revision + 1,
        } : item);
        const enabledToolCount = tools.filter(item => item.state === "Enabled").length;
        detail = { ...detail, tools, enabledToolCount, totalEnabledToolCount: detail.totalEnabledToolCount - detail.enabledToolCount + enabledToolCount };
        return Response.json(detail);
      }
      if (request.method === "GET") return Response.json(detail);
      if (request.method === "PUT") {
        const { secret: _secret, expectedRevision: _revision, ...body } = await request.json() as McpConnectionInput & { expectedRevision: number };
        detail = { ...detail, ...body, revision: detail.revision + 1 };
        rows = rows.map(item => item.id === id ? detail : item);
        return Response.json(detail);
      }
      if (request.method === "DELETE") {
        rows = rows.filter(item => item.id !== id);
        return new Response(null, { status: 204 });
      }
      return undefined;
    },
  };
}
