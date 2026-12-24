import { api } from "@/shared/api/httpClient";
import type { PagedResult } from "@/shared/api/pagedResult";

export const authModes = ["None", "Bearer", "CustomHeader"] as const;
export type McpAuthMode = typeof authModes[number];

export interface McpConnectionSettings {
  name: string;
  url: string;
  authMode: McpAuthMode;
  headerName: string | null;
  isEnabled: boolean;
}

export interface McpConnection extends McpConnectionSettings {
  id: string;
  enabledToolCount: number;
  lastDiscoveredAtUtc: string | null;
  lastDiscoveryStatus: "Untested" | "Succeeded" | "Failed";
  lastDiscoveryErrorCode: string | null;
  revision: number;
}

export interface McpParameter {
  name: string;
  type: "String" | "Number" | "Integer" | "Boolean" | "Object" | "Array";
  required: boolean;
  options: string[];
  properties?: McpParameter[];
  items?: McpParameter;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
}

export interface McpTool {
  id: string;
  name: string;
  title: string | null;
  serverDescription: string | null;
  compatibility: "Compatible" | "NonScalarSchema" | "WritesData" | "SchemaChanged" | "ConnectionChanged" | "MissingOnServer";
  state: "Disabled" | "Enabled" | "RequiresReview";
  parameters: McpParameter[];
  approvedParameters: McpParameter[] | null;
  requiredPermissionCode: string | null;
  requiredPermissionName: string | null;
  adminDescription: string | null;
  schemaSha256: string | null;
  revision: number;
}

export interface McpConnectionDetail extends McpConnection {
  tools: McpTool[];
  toolLimit: number;
  totalEnabledToolCount: number;
  timeoutSeconds: number;
}

export interface McpConnectionList {
  connections: PagedResult<McpConnection>;
  enabledToolCount: number;
  toolLimit: number;
}

interface McpListQuery {
  page: number;
  pageSize: number;
  sort: string;
  search?: string;
  status?: string;
}

export interface McpToolPermission {
  code: string;
  name: string;
  area: string;
}

export type McpConnectionInput = McpConnectionSettings & { secret: string | null };
export interface McpToolInput {
  isEnabled: boolean;
  requiredPermissionCode: string | null;
  adminDescription: string | null;
  expectedRevision: number;
  schemaSha256: string | null;
}

export const mcpListRoute = "/configuracion/mcp";
const path = "/api/mcp/connections";
export const mcpListKey = ["mcp", "list"] as const;
export const mcpDetailRoot = ["mcp", "detail"] as const;
export const mcpDetailKey = (id: string) => [...mcpDetailRoot, id] as const;
export const mcpPermissionsKey = ["mcp", "permissions"] as const;

export function mcpListQuery(query: McpListQuery) {
  return {
    queryKey: [...mcpListKey, query] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => {
      const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize), sort: query.sort });
      if (query.search) params.set("search", query.search);
      if (query.status) params.set("status", query.status);
      return api.get<McpConnectionList>(`${path}?${params}`, { signal });
    },
  };
}

export const fetchMcpConnection = (id: string, signal?: AbortSignal) =>
  api.get<McpConnectionDetail>(`${path}/${encodeURIComponent(id)}`, { signal });

export const fetchMcpPermissions = (signal?: AbortSignal) =>
  api.get<McpToolPermission[]>(`${path}/permissions`, { signal });

export const addMcpConnection = (body: McpConnectionInput) =>
  api.post<McpConnectionDetail>(path, body);

export const updateMcpConnection = (id: string, body: McpConnectionInput, expectedRevision: number) =>
  api.put<McpConnectionDetail>(`${path}/${id}`, { ...body, expectedRevision });

export const discoverMcpTools = (id: string) => api.post<McpConnectionDetail>(`${path}/${id}/discover`);

export const deleteMcpConnection = (id: string) => api.delete<void>(`${path}/${id}`);

export const updateMcpTool = (connectionId: string, toolId: string, body: McpToolInput) =>
  api.put<McpConnectionDetail>(`${path}/${connectionId}/tools/${toolId}`, body);

export function mcpConnectionSettings({ name, url, authMode, headerName, isEnabled }: McpConnectionSettings): McpConnectionSettings {
  return { name, url, authMode, headerName, isEnabled };
}
