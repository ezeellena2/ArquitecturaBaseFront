import { expect, it, vi } from "vitest";
import { http } from "msw";
import { server } from "@/test/mocks/server";
import { httpCohort } from "@/test/httpCohort";
import { captureUploads } from "@/test/mocks/xhrUpload";
import { createHelpdeskRequest, fetchHelpdeskLimits, fetchHelpdeskRequests, readHelpdeskLimits, readHelpdeskRequest, readHelpdeskRequestPage } from "./helpdesk";

const cohort = httpCohort("helpdesk");

it("qualifies the unchanged bodies of Soporte exported by the backend", () => {
  const provenance = cohort.verify();
  expect(provenance.sources.map(source => source.path.split("/").at(-1))).toEqual(["HelpdeskRequestEndpointsTests.cs", "HelpdeskRequestListTests.cs"]);
});

it("reads the accepted request, the limits and the pages of «Míos» and «De todos» as they come", () => {
  expect(readHelpdeskRequest(cohort.json("helpdesk-request-accepted.json"))).toEqual(cohort.json("helpdesk-request-accepted.json"));
  expect(readHelpdeskLimits(cohort.json("helpdesk-limits.json"))).toEqual(cohort.json("helpdesk-limits.json"));
  const mine = readHelpdeskRequestPage(cohort.json("helpdesk-requests-mine.json"));
  expect(mine).toEqual(cohort.json("helpdesk-requests-mine.json"));
  // Who asked comes only with «De todos».
  expect(mine.items.map(item => item.requesterName)).toEqual([null, null]);
  const all = readHelpdeskRequestPage(cohort.json("helpdesk-requests-all.json"));
  expect(all.items.map(item => [item.ticketKey, item.state, item.requesterName])).toEqual([[null, "sending", "Bruno Pruebas"], ["SOP-140", "received", "Ana Pruebas"]]);
});

it("rejects a body with a field the contract does not have", () => {
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskRequest({ ...(cohort.json("helpdesk-request-accepted.json") as object), state: "pending" })).toThrow();
});

it("goes through the clients with the actual bodies and the names of the backend", async () => {
  server.use(
    http.get("/api/helpdesk/requests", ({ request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({ page: "2", pageSize: "20", sort: "ticketNumber", search: "planilla",
        type: "problem", state: "sending", scope: "all" });
      return cohort.response("helpdesk-requests-all.json");
    }),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
  );
  const page = await fetchHelpdeskRequests({ page: 2, pageSize: 20, sort: "ticketNumber", search: "planilla", type: "problem", state: "sending", scope: "all" });
  expect(page.totalCount).toBe(2);
  expect((await fetchHelpdeskLimits()).maxCaptures).toBe(5);

  // The send has files: it is observed at XMLHttpRequest, as the browser sends it.
  const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
  try {
    const capture = new File(["capture"], "pantalla.png", { type: "image/png" });
    const accepted = await createHelpdeskRequest({ type: "problem", title: "No guarda el formulario", description: "Toco Guardar y no pasa nada.",
      screenName: "Respuestas", screenPath: "/formularios/abc/respuestas", lastTraceId: null, files: [capture] });
    expect(accepted).toMatchObject({ state: "sending", ticketKey: null });
    expect(sends.map(send => send.url)).toEqual(["/api/helpdesk/requests"]);
    expect([...sends[0].body.keys()]).toEqual(["type", "title", "description", "screenName", "screenPath", "files"]);
    expect((sends[0].body.get("files") as File).name).toBe("pantalla.png");
  } finally { vi.unstubAllGlobals(); }
});

it("leaves out of the address what goes by default", async () => {
  server.use(http.get("/api/helpdesk/requests", ({ request }) => {
    expect(new URL(request.url).search).toBe("?page=1&pageSize=20");
    return cohort.response("helpdesk-requests-mine.json");
  }));
  await fetchHelpdeskRequests({ page: 1, pageSize: 20 });
});
