import type { McpConnection, McpConnectionDetail, McpConnectionList, McpParameter, McpTool, McpToolPermission } from "@/features/mcp/api/mcp";

export const mcpExampleId = "0199a0c0-0000-7000-8000-000000000010";
export const mcpExamplePath = "/api/mcp/connections";

const period: McpParameter = { name: "period", type: "String", required: false, options: ["monthly", "annual"] };
const year: McpParameter = { name: "year", type: "Integer", required: true, options: [] };
function filters(minimum: number): McpParameter {
  return {
    name: "filters", type: "Array", required: false, options: [], minItems: 1, maxItems: 10,
    items: { name: "", type: "Object", required: false, options: [], properties: [
      { name: "score", type: "Number", required: true, options: [], minimum },
    ] },
  };
}

export function mcpExample(language: "es" | "en") {
  const es = language === "es";
  const permissions: McpToolPermission[] = [
    { code: "ai.assistant.use", name: es ? "Usar el asistente" : "Use assistant", area: es ? "Inteligencia artificial" : "Artificial intelligence" },
    { code: "reports.read", name: es ? "Ver informes" : "View reports", area: es ? "Informes" : "Reports" },
  ];
  const tool: McpTool = {
    id: "0199a0c0-0000-7000-8000-000000000020", name: "list_reports", title: null,
    serverDescription: es ? "Lista los informes públicos del período elegido." : "Lists public reports for the selected period.",
    compatibility: "Compatible", state: "Disabled", parameters: [period], approvedParameters: null, revision: 1,
    schemaSha256: "a".repeat(64), requiredPermissionCode: null, requiredPermissionName: null, adminDescription: null,
  };
  const enabled: McpTool = {
    ...tool, id: "0199a0c0-0000-7000-8000-000000000021", name: "read_summary", state: "Enabled",
    approvedParameters: [period], requiredPermissionCode: permissions[0]!.code, requiredPermissionName: permissions[0]!.name,
    adminDescription: es ? "Devuelve el resumen público de un informe." : "Returns the public summary of a report.",
  };
  const changed: McpTool = {
    ...enabled, id: "0199a0c0-0000-7000-8000-000000000022", name: "count_reports",
    compatibility: "SchemaChanged", state: "RequiresReview", parameters: [year, filters(2)],
    approvedParameters: [period, filters(1)],
    adminDescription: es ? "Cuenta los informes públicos del año." : "Counts public reports for the year.",
  };
  const nonScalar: McpTool = {
    ...tool, id: "0199a0c0-0000-7000-8000-000000000023", name: "summarize_metrics", compatibility: "NonScalarSchema", parameters: [], schemaSha256: null,
  };
  const writes: McpTool = {
    ...tool, id: "0199a0c0-0000-7000-8000-000000000024", name: "refresh_report_index", compatibility: "WritesData", parameters: [], schemaSha256: null,
  };
  const connection: McpConnection = {
    id: mcpExampleId, name: es ? "Informes" : "Reports", url: "https://reports.example.test/mcp", authMode: "Bearer",
    headerName: null, isEnabled: true, enabledToolCount: 1, lastDiscoveredAtUtc: "2026-12-07T17:30:00Z",
    lastDiscoveryStatus: "Succeeded", lastDiscoveryErrorCode: null, revision: 1,
  };
  const extra: McpConnection[] = [
    { ...connection, id: "0199a0c0-0000-7000-8000-000000000011", name: es ? "Archivo" : "Archive", url: "https://archive.example.test/mcp",
      authMode: "None", isEnabled: false, enabledToolCount: 0, lastDiscoveryStatus: "Untested", lastDiscoveredAtUtc: null },
    { ...connection, id: "0199a0c0-0000-7000-8000-000000000012", name: es ? "Indicadores" : "Indicators", url: "https://metrics.example.test/mcp",
      authMode: "CustomHeader", headerName: "X-Api-Key", enabledToolCount: 1 },
  ];
  const details: McpConnectionDetail = {
    ...connection, tools: [tool, enabled, changed, nonScalar, writes], totalEnabledToolCount: 2, toolLimit: 4, timeoutSeconds: 10,
  };
  return { connection, details, extra, permissions, tool, enabled, changed, year };
}

export function mcpExampleList(items: McpConnection[], toolLimit = 4): McpConnectionList {
  return {
    connections: { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0, hasPrevious: false, hasNext: false },
    enabledToolCount: items.reduce((sum, item) => sum + item.enabledToolCount, 0), toolLimit,
  };
}
