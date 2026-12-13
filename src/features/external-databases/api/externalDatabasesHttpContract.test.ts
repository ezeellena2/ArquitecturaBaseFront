
import { http } from "msw";
import { expect, it } from "vitest";
import { z } from "zod";
import { httpCohort } from "@/test/httpCohort";
import { server } from "@/test/mocks/server";
import {
  addExternalDatabase, externalDatabaseSettings, fetchExternalDatabases, inspectServerCertificate, testExternalDatabase, tlsModes,
  updateExternalDatabase, type ExternalDatabase,
} from "./externalDatabases";
import { isExternalDatabaseConflict, testFailureReason } from "../errors";

const cohort = httpCohort("externalDatabases");
const path = "/api/external-databases";
const certificate = z.strictObject({
  subject: z.string().min(1), thumbprint: z.string().regex(/^[0-9A-F]{40}$/), notAfterUtc: z.iso.datetime(),
});
const connection = z.strictObject({
  id: z.uuid(), name: z.string(), code: z.string(), host: z.string(), port: z.number().int(),
  databaseName: z.string(), sqlUserName: z.string(), hostNameInCertificate: z.string().nullable(), tlsMode: z.enum(tlsModes),
  serverCertificate: certificate.nullable(),
  commandTimeoutSeconds: z.number().int(), isEnabled: z.boolean(), lastTestedAtUtc: z.iso.datetime().nullable(),
  lastTestStatus: z.enum(["Untested", "Succeeded", "Failed"]), lastTestLatencyMs: z.number().int().nonnegative().nullable(),
  lastTestErrorCode: z.string().nullable(), revision: z.number().int().positive(),
}) satisfies z.ZodType<ExternalDatabase>;
const page = z.strictObject({
  items: z.array(connection), page: z.number().int(), pageSize: z.number().int(), totalCount: z.number().int(),
  totalPages: z.number().int(), hasPrevious: z.boolean(), hasNext: z.boolean(),
});
const problemHeaders = { "content-type": "application/problem+json" };

it("consumes the HTTP bodies produced by the external database endpoints", async () => {
  expect(cohort.verify().captures.map(capture => capture.name).sort()).toEqual([
    "created.json", "list.json", "password-required-for-destination.json", "port-not-allowed.json",
    "revision-conflict.json", "server-certificate-unreadable.json", "server-certificate.json", "test-failed.json",
  ]);
  const createdBody = connection.parse(cohort.json("created.json"));
  const detail = `${path}/${createdBody.id}`;
  server.use(
    http.post(path, () => cohort.response("created.json", 201)),
    http.get(path, () => cohort.response("list.json")),
    http.post(detail + "/test", () => cohort.response("test-failed.json")),
    http.put(detail, () => cohort.response("revision-conflict.json", 409, problemHeaders)),
  );
  const input = { ...externalDatabaseSettings(createdBody), password: "test-only", serverCertificate: null };
  const created = await addExternalDatabase(input);
  expect(created).toStrictEqual(createdBody);
  expect(created.lastTestStatus).toBe("Untested");
  expect(created.tlsMode).toBe("PinnedServerCertificate");
  expect(created.serverCertificate).not.toBeNull();

  const tested = await testExternalDatabase(created.id);
  expect(tested).toStrictEqual(connection.parse(cohort.json("test-failed.json")));
  expect(tested.lastTestStatus).toBe("Failed");
  expect(testFailureReason(tested.lastTestErrorCode)).toBe("writePrivilege");
  expect(tested.revision).toBeGreaterThan(created.revision);

  const listed = await fetchExternalDatabases({
    page: 1, pageSize: 20, search: created.code, status: "failed", sort: "-destination",
  }, new AbortController().signal);
  expect(listed).toStrictEqual(page.parse(cohort.json("list.json")));
  expect(listed.items).toEqual([tested]);

  const stale = updateExternalDatabase(created.id, { ...input, password: null }, created.revision);
  await expect(stale).rejects.toSatisfy(isExternalDatabaseConflict);
  server.use(http.post(path, () => cohort.response("port-not-allowed.json", 400, problemHeaders)));
  await expect(addExternalDatabase({ ...input, port: 14329 })).rejects.toMatchObject({
    status: 400, code: "ExternalDatabases.Connection.DestinationNotAllowed",
    errors: { port: [expect.stringMatching(/14330.*14399/)] },
  });

  const passwordRequired = z.strictObject({
    type: z.string(), title: z.string(), status: z.literal(400), detail: z.string(),
    traceId: z.string(), code: z.literal("ExternalDatabases.Connection.PasswordRequiredForDestination"),
    errors: z.strictObject({ password: z.array(z.string().min(1)).min(1) }),
  }).parse(cohort.json("password-required-for-destination.json"));
  server.use(http.put(detail, () => cohort.response("password-required-for-destination.json", 400, problemHeaders)));
  await expect(updateExternalDatabase(created.id, { ...input, port: 14331, password: null }, tested.revision))
    .rejects.toMatchObject({ status: passwordRequired.status, code: passwordRequired.code, errors: passwordRequired.errors });

  // BE6-A: the dialog reads a chosen file before saving it, and a file with the private key is refused next to the field.
  const inspection = path + "/server-certificate/inspection";
  server.use(http.post(inspection, () => cohort.response("server-certificate.json")));
  expect(await inspectServerCertificate("file")).toStrictEqual(certificate.parse(cohort.json("server-certificate.json")));
  const unreadable = z.strictObject({
    type: z.string(), title: z.string(), status: z.literal(400), detail: z.string(),
    traceId: z.string(), code: z.literal("ExternalDatabases.Connection.ServerCertificateUnreadable"),
    errors: z.strictObject({ serverCertificate: z.array(z.string().min(1)).min(1) }),
  }).parse(cohort.json("server-certificate-unreadable.json"));
  server.use(http.post(inspection, () => cohort.response("server-certificate-unreadable.json", 400, problemHeaders)));
  await expect(inspectServerCertificate("file")).rejects.toMatchObject({
    status: unreadable.status, code: unreadable.code, errors: unreadable.errors,
  });
});
