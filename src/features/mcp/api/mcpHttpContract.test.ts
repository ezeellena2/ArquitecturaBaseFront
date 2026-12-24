import { http } from "msw";
import { expect, it } from "vitest";
import { z } from "zod";
import { httpCohort } from "@/test/httpCohort";
import { server } from "@/test/mocks/server";
import {
  addMcpConnection, authModes, discoverMcpTools, fetchMcpConnection, mcpConnectionSettings, mcpListQuery, updateMcpTool,
  type McpConnectionDetail, type McpConnectionList, type McpParameter,
} from "./mcp";

const cohort = httpCohort("mcp");
const path = "/api/mcp/connections";
const parameter: z.ZodType<McpParameter> = z.strictObject({
  name: z.string(), type: z.enum(["String", "Number", "Integer", "Boolean", "Object", "Array"]),
  required: z.boolean(), options: z.array(z.string()),
  properties: z.array(z.lazy(() => parameter)).optional(), items: z.lazy(() => parameter).optional(),
  minItems: z.int().optional(), maxItems: z.int().optional(), minimum: z.number().optional(), maximum: z.number().optional(),
});
const tool = z.strictObject({
  id: z.uuid(), name: z.string(), title: z.string().nullable(), serverDescription: z.string().nullable(),
  compatibility: z.enum(["Compatible", "NonScalarSchema", "WritesData", "SchemaChanged", "ConnectionChanged", "MissingOnServer"]),
  state: z.enum(["Disabled", "Enabled", "RequiresReview"]), parameters: z.array(parameter), approvedParameters: z.array(parameter).nullable(),
  requiredPermissionCode: z.string().nullable(), requiredPermissionName: z.string().nullable(), adminDescription: z.string().nullable(),
  schemaSha256: z.string().length(64).nullable(), revision: z.number().int().positive(),
});
const connection = z.strictObject({
  id: z.uuid(), name: z.string(), url: z.url(), authMode: z.enum(authModes), headerName: z.string().nullable(),
  isEnabled: z.boolean(), enabledToolCount: z.number().int().nonnegative(), revision: z.number().int().positive(),
  lastDiscoveredAtUtc: z.iso.datetime().nullable(), lastDiscoveryStatus: z.enum(["Untested", "Succeeded", "Failed"]),
  lastDiscoveryErrorCode: z.string().nullable(),
});
const detail = connection.extend({
  tools: z.array(tool), toolLimit: z.number().int().positive(), totalEnabledToolCount: z.number().int().nonnegative(),
  timeoutSeconds: z.number().int().positive(),
}) satisfies z.ZodType<McpConnectionDetail>;
const list = z.strictObject({
  connections: z.strictObject({
    items: z.array(connection), page: z.number().int(), pageSize: z.number().int(), totalCount: z.number().int(),
    totalPages: z.number().int(), hasPrevious: z.boolean(), hasNext: z.boolean(),
  }),
  enabledToolCount: z.number().int().nonnegative(), toolLimit: z.number().int().positive(),
}) satisfies z.ZodType<McpConnectionList>;

it("consumes the captured connection lifecycle from the MCP API", async () => {
  expect(cohort.verify().captures.map(capture => capture.name).sort()).toEqual([
    "approved.json", "created.json", "discovered.json", "list.json", "requires-review.json",
  ]);
  const initial = detail.parse(cohort.json("created.json"));
  const connectionPath = `${path}/${initial.id}`;
  server.use(
    http.post(path, () => cohort.response("created.json", 201)),
    http.post(connectionPath + "/discover", () => cohort.response("discovered.json")),
    http.put(connectionPath + "/tools/:toolId", () => cohort.response("approved.json")),
    http.get(path, () => cohort.response("list.json")),
    http.get(connectionPath, () => cohort.response("requires-review.json")),
  );
  const created = await addMcpConnection({ ...mcpConnectionSettings(initial), secret: "fixture" });
  expect(created).toEqual(initial);
  expect(created.tools).toEqual([]);

  const discovered = await discoverMcpTools(created.id);
  expect(discovered).toEqual(detail.parse(cohort.json("discovered.json")));
  const available = discovered.tools.find(tool => tool.name === "read_summary")!;
  expect(available.state).toBe("Disabled");
  const approved = await updateMcpTool(created.id, available.id, {
    isEnabled: true, requiredPermissionCode: "mcp.read", adminDescription: "Read the approved summary report",
    expectedRevision: available.revision, schemaSha256: available.schemaSha256,
  });
  expect(approved).toEqual(detail.parse(cohort.json("approved.json")));
  expect(approved.totalEnabledToolCount).toBe(1);
  expect(approved.tools.find(tool => tool.id === available.id)?.state).toBe("Enabled");

  const listed = await mcpListQuery({ page: 1, pageSize: 20, sort: "-enabledToolCount" })
    .queryFn({ signal: new AbortController().signal });
  expect(listed).toEqual(list.parse(cohort.json("list.json")));
  expect(listed.connections.items).toHaveLength(1);

  const reviewed = await fetchMcpConnection(created.id);
  expect(reviewed).toEqual(detail.parse(cohort.json("requires-review.json")));
  expect(reviewed.tools).toContainEqual(expect.objectContaining({
    state: "RequiresReview", compatibility: "SchemaChanged",
    parameters: [expect.objectContaining({ type: "Integer" })],
    approvedParameters: [
      expect.objectContaining({ name: "filters", type: "Object", properties: [
        expect.objectContaining({ name: "zones", type: "Array", required: true,
          items: expect.objectContaining({ type: "Integer", minimum: 1 }) }),
      ] }),
      expect.objectContaining({ name: "period", type: "String" }),
    ],
  }));
});
