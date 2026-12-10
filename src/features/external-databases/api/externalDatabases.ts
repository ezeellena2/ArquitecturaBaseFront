
import { api } from "@/shared/api/httpClient";
import type { PagedResult } from "@/shared/api/pagedResult";

export const tlsModes = ["Mandatory", "Strict", "TrustTunnelServerCertificate"] as const;
export type TlsMode = (typeof tlsModes)[number];

export interface ExternalDatabaseSettings {
  name: string;
  code: string;
  host: string;
  port: number;
  databaseName: string;
  sqlUserName: string;
  hostNameInCertificate: string | null;
  tlsMode: TlsMode;
  commandTimeoutSeconds: number;
  isEnabled: boolean;
}

export interface ExternalDatabase extends ExternalDatabaseSettings {
  id: string;
  lastTestedAtUtc: string | null;
  lastTestStatus: "Untested" | "Succeeded" | "Failed";
  lastTestLatencyMs: number | null;
  lastTestErrorCode: string | null;
  revision: number;
}

export type ExternalDatabaseInput = ExternalDatabaseSettings & { password: string | null };

interface ExternalDatabasesQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  sort: string;
}

const path = "/api/external-databases";
export const externalDatabasesListKey = ["external-databases", "list"] as const;
export const externalDatabasesKey = (query: ExternalDatabasesQuery) => [...externalDatabasesListKey, query] as const;
export const externalDatabaseKey = (id: string) => ["external-databases", "detail", id] as const;

export function fetchExternalDatabases(query: ExternalDatabasesQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({
    page: String(query.page), pageSize: String(query.pageSize), sort: query.sort,
  });
  if (query.search) params.set("search", query.search);
  if (query.status) params.set("status", query.status);
  return api.get<PagedResult<ExternalDatabase>>(`${path}?${params}`, { signal });
}

export const fetchExternalDatabase = (id: string, signal?: AbortSignal) =>
  api.get<ExternalDatabase>(`${path}/${id}`, { signal });

/** Search matches several fields. Check each returned page for the exact code used in an uncertain creation. */
export async function externalDatabaseCodeExists(code: string) {
  for (let page = 1; ; page += 1) {
    const result = await fetchExternalDatabases({ page, pageSize: 100, search: code, sort: "code" });
    if (result.items.some(row => row.code === code)) return true;
    if (!result.hasNext) return false;
  }
}

export const addExternalDatabase = (body: ExternalDatabaseInput) => api.post<ExternalDatabase>(path, body);

export const updateExternalDatabase = (id: string, body: ExternalDatabaseInput, expectedRevision: number) =>
  api.put<ExternalDatabase>(`${path}/${id}`, { ...body, expectedRevision });

export const testExternalDatabase = (id: string) => api.post<ExternalDatabase>(`${path}/${id}/test`);

export const deleteExternalDatabase = (id: string) => api.delete<void>(`${path}/${id}`);

export function externalDatabaseSettings({
  name, code, host, port, databaseName, sqlUserName, hostNameInCertificate, tlsMode, commandTimeoutSeconds, isEnabled,
}: ExternalDatabaseSettings): ExternalDatabaseSettings {
  return { name, code, host, port, databaseName, sqlUserName, hostNameInCertificate, tlsMode, commandTimeoutSeconds, isEnabled };
}
