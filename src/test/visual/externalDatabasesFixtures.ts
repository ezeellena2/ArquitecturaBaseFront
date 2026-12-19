
import type { ExternalDatabase, ExternalDatabaseInput, ExternalDatabaseServerCertificate } from "@/features/external-databases/api/externalDatabases";
import type { PagedResult } from "@/shared/api/pagedResult";

const path = "/api/external-databases";
const code = "ExternalDatabases.Connection.";
// BE6-A: the certificate each SQL Server presents, and the renewed one a file brings.
const savedCertificate: ExternalDatabaseServerCertificate = {
  subject: "sql-norte", thumbprint: "3F9A21C488D04E1BB7C9065D2A13F7E8C40B7BC2", notAfterUtc: "2036-03-12T15:30:00Z",
};
const renewedCertificate: ExternalDatabaseServerCertificate = {
  subject: "sql-norte", thumbprint: "77C1E4093BA2D58F61C07A9E33B2D1F09C4A09AF", notAfterUtc: "2036-12-01T15:00:00Z",
};

export function createExternalDatabasesVisualFixtures(language: "es" | "en", scenario: string) {
  const english = language === "en";
  const json = (body: unknown, status = 200) => Response.json(body, { status });
  let rows: ExternalDatabase[] = [
    { name: english ? "Main office" : "Casa central", code: "erp-central", port: 14330, databaseName: "Gestion", isEnabled: true,
      lastTestStatus: "Succeeded", lastTestedAtUtc: "2026-12-07T17:30:00Z", lastTestLatencyMs: 42, lastTestErrorCode: null },
    { name: english ? "Archive" : "Histórico", code: "historico", port: 14333, databaseName: "Historico", isEnabled: false,
      lastTestStatus: "Untested", lastTestedAtUtc: null, lastTestLatencyMs: null, lastTestErrorCode: null },
    { name: english ? "North office" : "Sucursal Norte", code: "sucursal-norte", port: 14331, databaseName: "GestionNorte", isEnabled: true,
      lastTestStatus: "Failed", lastTestedAtUtc: "2026-12-07T17:31:00Z", lastTestLatencyMs: 310, lastTestErrorCode: code + "WritePrivilegeDetected" },
    { name: english ? "South office" : "Sucursal Sur", code: "sucursal-sur", port: 14332, databaseName: "GestionSur", isEnabled: true,
      lastTestStatus: "Failed", lastTestedAtUtc: "2026-12-07T12:05:00Z", lastTestLatencyMs: 5020, lastTestErrorCode: code + "Unavailable" },
  ].map(({ lastTestStatus, ...row }, index): ExternalDatabase => ({
    ...row, lastTestStatus: lastTestStatus as ExternalDatabase["lastTestStatus"],
    id: `external-${index}`, revision: 1, host: "127.0.0.1", sqlUserName: "lectura_app",
    hostNameInCertificate: null, tlsMode: "PinnedServerCertificate", serverCertificate: savedCertificate, commandTimeoutSeconds: 10,
  })).sort((a, b) => a.name.localeCompare(b.name, language));

  if (scenario === "external-databases-empty") rows = [];
  const installed = scenario !== "external-databases-disabled";
  const readable = scenario !== "external-databases-denied";
  const manageable = readable && scenario !== "external-databases-read";
  let firstError = scenario === "external-databases-error";
  let firstConflict = scenario === "external-databases-conflict";
  function list(url: URL): PagedResult<ExternalDatabase> {
    const search = url.searchParams.get("search")?.toLowerCase();
    const status = url.searchParams.get("status");
    const items = scenario === "external-databases-filtered" && search ? [] : rows.filter(row =>
      (!search || [row.name, row.code, row.databaseName].some(value => value.toLowerCase().includes(search))) &&
      (status === "active" ? row.isEnabled : status === "paused" ? !row.isEnabled : status === "failed" ? row.lastTestStatus === "Failed" : true));
    return { items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0, hasPrevious: false, hasNext: false };
  }

  function hold(event: string, signal: AbortSignal) {
    return new Promise<void>(resolve => {
      window.addEventListener(event, () => resolve(), { once: true, signal });
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
  }

  return {
    installed,
    permissions: ["settings.manage", ...(readable ? ["externaldatabases.read"] : []), ...(manageable ? ["externaldatabases.manage"] : [])],
    async handle(request: Request) {
      const url = new URL(request.url);
      if (url.pathname === path && request.method === "GET") {
        if (scenario === "external-databases-loading") await hold("test:external-databases:release-list", request.signal);
        if (firstError) {
          firstError = false;
          return json({ code: "General.Unavailable" }, 503);
        }
        return json(list(url));
      }
      if (url.pathname === path + "/server-certificate/inspection" && request.method === "POST") return json(renewedCertificate);
      if (url.pathname === path && request.method === "POST") {
        const { password: _password, serverCertificate: file, ...configuration } = await request.json() as ExternalDatabaseInput;
        const added: ExternalDatabase = {
          ...configuration, id: "external-added", revision: 1, lastTestStatus: "Untested",
          lastTestedAtUtc: null, lastTestLatencyMs: null, lastTestErrorCode: null, serverCertificate: file ? renewedCertificate : null,
        };
        rows = [...rows, added];
        return json(added, 201);
      }
      if (!url.pathname.startsWith(path + "/")) return undefined;
      const [id, action] = url.pathname.slice(path.length + 1).split("/");
      const row = rows.find(item => item.id === id);
      if (!row) return json({ code: code + "NotFound" }, 404);
      function replace(next: ExternalDatabase) {
        rows = rows.map(item => item.id === id ? next : item);
        return json(next);
      }
      if (action === "test" && request.method === "POST") {
        if (scenario === "external-databases-limited") return json({ retryAfter: 12 }, 429);
        if (scenario === "external-databases-check") await hold("test:external-databases:release-test", request.signal);
        return replace({
          ...row, revision: row.revision + 1, lastTestedAtUtc: "2026-12-07T17:42:00Z",
          lastTestStatus: id === "external-2" ? "Failed" : "Succeeded", lastTestLatencyMs: 42,
          lastTestErrorCode: id !== "external-2" ? null
            : code + (scenario === "external-databases-mismatch" ? "ServerCertificateMismatch" : "WritePrivilegeDetected"),
        });
      }
      if (request.method === "GET") return json(row);
      if (request.method === "DELETE") {
        if (url.searchParams.get("expectedRevision") !== String(row.revision)) return json({ code: code + "RevisionConflict" }, 409);
        rows = rows.filter(item => item.id !== id);
        return new Response(null, { status: 204 });
      }
      if (request.method === "PUT") {
        const { password: _password, serverCertificate: file, expectedRevision, ...configuration } =
          await request.json() as ExternalDatabaseInput & { expectedRevision: number };
        if (firstConflict) {
          firstConflict = false;
          rows = rows.map(item => item.id === id ? { ...item, revision: item.revision + 1 } : item);
          return json({ code: code + "RevisionConflict" }, 409);
        }
        if (expectedRevision !== row.revision) return json({ code: code + "RevisionConflict" }, 409);
        if (configuration.port < 14330 || configuration.port > 14399) {
          return json({ errors: { port: [english ? "Use a port from 14330 to 14399." : "Usá un puerto entre 14330 y 14399."] } }, 400);
        }
        return replace({
          ...row, ...configuration, revision: row.revision + 1,
          serverCertificate: configuration.tlsMode !== "PinnedServerCertificate" ? null : file ? renewedCertificate : row.serverCertificate,
        });
      }
      return undefined;
    },
  };
}
