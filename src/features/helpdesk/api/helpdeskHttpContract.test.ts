import { expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { httpCohort } from "@/test/httpCohort";
import { captureUploads } from "@/test/mocks/xhrUpload";
import {
  createHelpdeskRequest, deleteHelpdeskRequest, fetchHelpdeskCapture, fetchHelpdeskLimits, fetchHelpdeskRequest, fetchHelpdeskRequests, fetchHelpdeskSettings,
  readHelpdeskLimits, readHelpdeskMessage, readHelpdeskRequest, readHelpdeskRequestDetail, readHelpdeskRequestPage, readHelpdeskSettings, readHelpdeskVideoUpload,
  refreshHelpdeskRequests, replyToHelpdeskRequest, requestHelpdeskVideoUpload, updateHelpdeskSettings, type HelpdeskRequestDetail, type HelpdeskRequestPage,
} from "./helpdesk";

const cohort = httpCohort("helpdesk");

it("qualifies the unchanged bodies of Soporte exported by the backend", () => {
  const provenance = cohort.verify();
  expect(provenance.sources.map(source => source.path.split("/").at(-1))).toEqual(["HelpdeskRequestEndpointsTests.cs", "HelpdeskRequestListTests.cs",
    "HelpdeskRequestDetailTests.cs", "HelpdeskReplyTests.cs", "HelpdeskSettingsEndpointsTests.cs"]);
  expect(provenance.captures.map(capture => capture.name)).toEqual(["helpdesk-request-accepted.json", "helpdesk-video-upload.json", "helpdesk-limits.json",
    "helpdesk-requests-mine.json", "helpdesk-requests-all.json", "helpdesk-request-detail.json", "helpdesk-request-detail-video.json",
    "helpdesk-request-detail-whatsapp.json", "helpdesk-reply-accepted.json", "helpdesk-settings.json"]);
});

it("reads the accepted request, the video upload grant, the limits, the settings and the pages of «Míos» and «De todos» as they come", () => {
  expect(readHelpdeskRequest(cohort.json("helpdesk-request-accepted.json"))).toEqual(cohort.json("helpdesk-request-accepted.json"));
  expect(readHelpdeskVideoUpload(cohort.json("helpdesk-video-upload.json"))).toEqual(cohort.json("helpdesk-video-upload.json"));
  expect(readHelpdeskLimits(cohort.json("helpdesk-limits.json"))).toEqual(cohort.json("helpdesk-limits.json"));
  expect(readHelpdeskSettings(cohort.json("helpdesk-settings.json"))).toEqual(cohort.json("helpdesk-settings.json"));
  const mine = readHelpdeskRequestPage(cohort.json("helpdesk-requests-mine.json"));
  expect(mine).toEqual(cohort.json("helpdesk-requests-mine.json"));
  // Who asked comes only with «De todos»; what is new, only when there is something.
  expect(mine.items.map(item => [item.ticketKey, item.state, item.requesterName, "hasNews" in item && item.hasNews]))
    .toEqual([[null, "sending", null, false], ["SOP-131", "inProgress", null, true]]);
  const all = readHelpdeskRequestPage(cohort.json("helpdesk-requests-all.json"));
  expect(all).toEqual(cohort.json("helpdesk-requests-all.json"));
  expect(all.items.map(item => [item.ticketKey, item.state, item.requesterName, "hasNews" in item && item.hasNews]))
    .toEqual([[null, "sending", "Bruno Pruebas", false], ["SOP-140", "resolved", "Ana Pruebas", true]]);
});

it("reads the request with its captures, its video and its conversation, and the accepted reply, as they come", () => {
  const detail = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail.json"));
  expect(detail).toEqual(cohort.json("helpdesk-request-detail.json"));
  expect([detail.ticketKey?.startsWith("SOP-"), detail.state, detail.isMine, detail.video, detail.captures.map(capture => capture.contentType)])
    .toEqual([true, "inProgress", true, null, ["image/png", "image/png"]]);
  const withVideo = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-video.json"));
  expect(withVideo).toEqual(cohort.json("helpdesk-request-detail-video.json"));
  expect(withVideo.video?.contentType).toBe("video/mp4");
  const fromWhatsApp = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-whatsapp.json"));
  expect(fromWhatsApp).toEqual(cohort.json("helpdesk-request-detail-whatsapp.json"));
  expect(fromWhatsApp.origin).toBe("whatsapp");
  expect("origin" in detail).toBe(false);
  // The support's message has no state; the reply of whoever asked, the one of its delivery.
  expect(detail.messages.map(message => [message.author, message.state])).toEqual([["support", null], ["requester", "sending"]]);
  expect(readHelpdeskMessage(cohort.json("helpdesk-reply-accepted.json"))).toEqual(cohort.json("helpdesk-reply-accepted.json"));
});

it("rejects a body with a field or a value the contract does not have", () => {
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskRequest({ ...(cohort.json("helpdesk-request-accepted.json") as object), state: "pending" })).toThrow();
  const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
  // `hasNews` only comes when it is true; «Mis pedidos» does not carry `origin` (SO72-A).
  expect(() => readHelpdeskRequestPage({ ...mine, items: [{ ...mine.items[0], hasNews: false }] })).toThrow();
  expect(() => readHelpdeskRequestPage({ ...mine, items: [{ ...mine.items[0], origin: "whatsapp" }] })).toThrow();
  const detail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
  expect(() => readHelpdeskRequestDetail({ ...detail, extra: true })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, origin: null })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, origin: "app" })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, captures: [{ ...detail.captures[0], contentType: "image/gif" }] })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, messages: [{ ...detail.messages[0], author: "agent" }] })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-reply-accepted.json") as object), state: "pending" })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), maxVideoMiB: 101 })).toThrow();
});

it("goes through the clients with the actual bodies and the names of the backend", async () => {
  server.use(
    http.get("/api/helpdesk/requests", ({ request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({ page: "2", pageSize: "20", sort: "ticketNumber", search: "planilla",
        type: "problem", state: "sending", scope: "all" });
      return cohort.response("helpdesk-requests-all.json");
    }),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
    http.get("/api/helpdesk/settings", () => cohort.response("helpdesk-settings.json")),
    http.put("/api/helpdesk/settings", async ({ request }) => {
      expect(await request.json()).toEqual({ expectedRevision: 0, maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90 });
      return HttpResponse.json({ maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90, revision: 1 });
    }),
    http.post("/api/helpdesk/videos", () => cohort.response("helpdesk-video-upload.json")),
  );
  const page = await fetchHelpdeskRequests({ page: 2, pageSize: 20, sort: "ticketNumber", search: "planilla", type: "problem", state: "sending", scope: "all" });
  expect(page.totalCount).toBe(2);
  expect((await fetchHelpdeskLimits()).maxCaptures).toBe(5);
  expect((await fetchHelpdeskSettings()).maxVideoMiB).toBe(100);
  expect((await updateHelpdeskSettings({ maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90 }, 0)).revision).toBe(1);
  const grant = await requestHelpdeskVideoUpload();
  expect(grant.key).toMatch(/^helpdesk\/videos\//);

  // The send has files: it is observed at XMLHttpRequest, as the browser sends it.
  const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
  try {
    const capture = new File(["capture"], "pantalla.png", { type: "image/png" });
    const accepted = await createHelpdeskRequest({ type: "problem", title: "No guarda el formulario", description: "Toco Guardar y no pasa nada.",
      screenName: "Respuestas", screenPath: "/formularios/abc/respuestas", lastTraceId: null, files: [capture], videoKey: grant.key });
    expect(accepted).toMatchObject({ state: "sending", ticketKey: null });
    expect(sends.map(send => send.url)).toEqual(["/api/helpdesk/requests"]);
    expect([...sends[0].body.keys()]).toEqual(["type", "title", "description", "screenName", "screenPath", "files", "videoKey"]);
    expect((sends[0].body.get("files") as File).name).toBe("pantalla.png");
    expect(sends[0].body.get("videoKey")).toBe(grant.key);
  } finally { vi.unstubAllGlobals(); }
});

it("asks Jira, opens the request and its capture, and replies with the routes of the backend", async () => {
  const detail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
  const [capture] = detail.captures;
  // The bytes of a capture are not exported: these only show that they arrive as they are.
  const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const refreshes: string[] = [];
  const deletedIds: string[] = [];
  server.use(
    http.post("/api/helpdesk/refresh", async ({ request }) => { refreshes.push(await request.text()); return new HttpResponse(null, { status: 204 }); }),
    http.get("/api/helpdesk/requests/:id", ({ params }) => { expect(params.id).toBe(detail.id); return cohort.response("helpdesk-request-detail.json"); }),
    http.delete("/api/helpdesk/requests/:id", ({ params }) => { deletedIds.push(String(params.id)); return new HttpResponse(null, { status: 204 }); }),
    http.get("/api/helpdesk/requests/:id/captures/:fileId", ({ params }) => {
      expect(params).toEqual({ id: detail.id, fileId: capture.id });
      return new HttpResponse(image, { headers: { "content-type": capture.contentType } });
    }),
    http.post("/api/helpdesk/requests/:id/replies", async ({ params, request }) => {
      expect(params.id).toBe(detail.id);
      expect(await request.json()).toEqual({ text: "Gracias, quedo atenta" });
      return cohort.response("helpdesk-reply-accepted.json", 202);
    }),
  );
  await expect(refreshHelpdeskRequests()).resolves.toBeUndefined();
  await expect(refreshHelpdeskRequests(detail.id)).resolves.toBeUndefined();
  expect(refreshes).toEqual(["", JSON.stringify({ requestId: detail.id })]);
  expect(await fetchHelpdeskRequest(detail.id)).toEqual(detail);
  const blob = await fetchHelpdeskCapture(detail.id, capture.id);
  expect([blob.type, new Uint8Array(await blob.arrayBuffer())]).toEqual(["image/png", image]);
  expect(await replyToHelpdeskRequest(detail.id, "Gracias, quedo atenta")).toEqual(cohort.json("helpdesk-reply-accepted.json"));
  await expect(deleteHelpdeskRequest(detail.id)).resolves.toBeUndefined();
  expect(deletedIds).toEqual([detail.id]);
});

it("leaves out of the address what goes by default", async () => {
  server.use(http.get("/api/helpdesk/requests", ({ request }) => {
    expect(new URL(request.url).search).toBe("?page=1&pageSize=20");
    return cohort.response("helpdesk-requests-mine.json");
  }));
  await fetchHelpdeskRequests({ page: 1, pageSize: 20 });
});
