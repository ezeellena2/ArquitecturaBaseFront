import { expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { httpCohort } from "@/test/httpCohort";
import { captureUploads } from "@/test/mocks/xhrUpload";
import {
  confirmHelpdeskRequest, createHelpdeskRequest, deleteHelpdeskRequest, fetchHelpdeskCapture, fetchHelpdeskLimits, fetchHelpdeskRequest, fetchHelpdeskRequests, fetchHelpdeskSettings,
  fetchSimilarHelpdeskRequests, helpdeskSimilarQueryKey, helpdeskSimilarRequestsQueryKey, joinHelpdeskRequest,
  readHelpdeskLimits, readHelpdeskMessage, readHelpdeskRefresh, readHelpdeskRequest, readHelpdeskRequestDetail, readHelpdeskRequestPage, readHelpdeskSettings, readHelpdeskVideoUpload,
  readSimilarHelpdeskRequests, refreshHelpdeskRequests, replyToHelpdeskRequest, requestHelpdeskVideoUpload, updateHelpdeskSettings,
  helpdeskSettingFields, helpdeskSettingsRanges, helpdeskStillHappeningMaxLength,
  type HelpdeskLimitsBody, type HelpdeskRequestDetail, type HelpdeskRequestPage,
} from "./helpdesk";

const cohort = httpCohort("helpdesk");

it("qualifies the unchanged bodies of Soporte exported by the backend", () => {
  const provenance = cohort.verify();
  expect(provenance.sources.map(source => source.path.split("/").at(-1))).toEqual(["HelpdeskRequestEndpointsTests.cs", "HelpdeskSimilarRequestsTests.cs",
    "HelpdeskRequestListTests.cs", "HelpdeskRequestDetailTests.cs", "HelpdeskReplyTests.cs", "HelpdeskJoinTests.cs", "HelpdeskSettingsEndpointsTests.cs",
    "HelpdeskConfirmationTests.cs", "HelpdeskSystemRequestTests.cs", "HelpdeskSyncTests.cs"]);
  expect(provenance.captures.map(capture => capture.name)).toEqual(["helpdesk-request-accepted.json", "helpdesk-video-upload.json", "helpdesk-limits.json",
    "helpdesk-limits-classifies.json", "helpdesk-similar.json", "helpdesk-requests-mine.json", "helpdesk-requests-all.json", "helpdesk-request-detail.json",
    "helpdesk-request-detail-colleague.json", "helpdesk-request-detail-followed.json", "helpdesk-request-detail-video.json",
    "helpdesk-request-detail-whatsapp.json", "helpdesk-request-detail-unnamed.json", "helpdesk-reply-accepted.json", "helpdesk-join-accepted.json",
    "helpdesk-settings.json", "helpdesk-request-detail-confirm.json", "helpdesk-request-detail-system.json", "helpdesk-confirmation-accepted.json",
    "helpdesk-requests-all-system.json", "helpdesk-refresh-requested.json", "helpdesk-refresh-failed.json"]);
});

it("reads the queued refresh and the failed round statuses as the API serves them", () => {
  expect(readHelpdeskRefresh(cohort.json("helpdesk-refresh-requested.json"))).toEqual({ syncRevision: 0, syncing: true, lastSyncFailed: false });
  expect(readHelpdeskRefresh(cohort.json("helpdesk-refresh-failed.json"))).toEqual({ syncRevision: 0, syncing: false, lastSyncFailed: true });
});

it("reads the accepted request, the video upload grant, the settings, the similar requests and the pages of «Míos» and «De todos» as they come", () => {
  expect(readHelpdeskRequest(cohort.json("helpdesk-request-accepted.json"))).toEqual(cohort.json("helpdesk-request-accepted.json"));
  expect(readHelpdeskVideoUpload(cohort.json("helpdesk-video-upload.json"))).toEqual(cohort.json("helpdesk-video-upload.json"));
  const settings = readHelpdeskSettings(cohort.json("helpdesk-settings.json"));
  expect(settings).toEqual(cohort.json("helpdesk-settings.json"));
  // Phase 6 adds how many days «¿Se arregló?» waits after the request is resolved, 7 by default and from 1 to 90.
  expect([settings.confirmationDays, helpdeskSettingsRanges.confirmationDays]).toEqual([7, { min: 1, max: 90 }]);
  expect(helpdeskSettingFields).toEqual(["maxVideoMiB", "maxRecordingMinutes", "closedRequestRetentionDays", "confirmationDays"]);
  const similar = readSimilarHelpdeskRequests(cohort.json("helpdesk-similar.json"));
  expect(similar).toEqual(cohort.json("helpdesk-similar.json"));
  expect(similar.map(item => [item.ticketKey.startsWith("SOP-"), item.state])).toEqual([[true, "inProgress"], [true, "received"], [true, "received"]]);
  const mine = readHelpdeskRequestPage(cohort.json("helpdesk-requests-mine.json"));
  expect(mine).toEqual(cohort.json("helpdesk-requests-mine.json"));
  // Who asked comes in «Míos» too, with followed requests; what is new comes only when there is something for whoever lists.
  expect(mine.items.map(item => [item.ticketKey, item.state, item.requesterName, "hasNews" in item && item.hasNews]))
    .toEqual([[null, "sending", "Ana Pruebas", false], ["SOP-132", "received", "Bruno Pruebas", false], ["SOP-131", "inProgress", "Ana Pruebas", true]]);
  const all = readHelpdeskRequestPage(cohort.json("helpdesk-requests-all.json"));
  expect(all).toEqual(cohort.json("helpdesk-requests-all.json"));
  expect(all.items.map(item => [item.ticketKey, item.state, item.requesterName, "hasNews" in item && item.hasNews]))
    .toEqual([[null, "sending", "Bruno Pruebas", false], ["SOP-140", "resolved", "Ana Pruebas", true]]);
});

it("reads the limits with whether the installation sorts the tickets with its AI, and without it as not sorting (phase 5)", () => {
  // The backend adds `classifies: true` while the installation's AI is available and leaves the field out otherwise (AB-197).
  const limits = cohort.json("helpdesk-limits.json") as object;
  const classifying = cohort.json("helpdesk-limits-classifies.json") as object;
  expect(readHelpdeskLimits(classifying)).toEqual(classifying);
  expect(readHelpdeskLimits(limits)).toEqual({ ...limits, classifies: false });
  // Only the field tells them apart, as the doubles of «Nuevo pedido» and its scenes build it from the exported limits.
  expect(classifying).toEqual({ ...limits, classifies: true });
});

it("reads the limits of an installation without private storage, which leaves out the video's, as no video (AB-257)", () => {
  // The exported limits have private storage; without it the backend leaves out the size, the minutes and the types of the video.
  const { maxVideoBytes, maxRecordingSeconds, videoTypes, ...withoutStorage } = cohort.json("helpdesk-limits.json") as HelpdeskLimitsBody;
  expect([maxVideoBytes, maxRecordingSeconds, videoTypes]).toEqual([104857600, 300, ["video/mp4", "video/quicktime", "video/webm"]]);
  expect(readHelpdeskLimits(withoutStorage)).toEqual({ ...withoutStorage, maxVideoBytes: 0, maxRecordingSeconds: 0, videoTypes: [], classifies: false });
});

it("reads the request details (own, colleague's, followed, video and WhatsApp), the accepted reply and the accepted join as they come", () => {
  // `video` comes only when the request has one (AB-257): without it, it reads as null.
  const detail = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail.json"));
  expect("video" in (cohort.json("helpdesk-request-detail.json") as object)).toBe(false);
  expect(detail).toEqual({ ...(cohort.json("helpdesk-request-detail.json") as object), video: null });
  expect([detail.ticketKey?.startsWith("SOP-"), detail.state, detail.isMine, detail.canReply, "isFollowing" in detail, "canJoin" in detail,
    detail.video, detail.captures.map(capture => capture.contentType)])
    .toEqual([true, "inProgress", true, true, false, false, null, ["image/png", "image/png"]]);
  expect(detail.messages.map(message => [message.author, message.state, message.authorName, message.isMine, message.kind]))
    .toEqual([["support", null, undefined, undefined, undefined], ["requester", "sending", "Ana Pruebas", true, undefined]]);

  const colleague = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-colleague.json"));
  expect(colleague).toEqual({ ...(cohort.json("helpdesk-request-detail-colleague.json") as object), video: null });
  expect([colleague.isMine, colleague.canJoin, "isFollowing" in colleague, "canReply" in colleague]).toEqual([false, true, false, false]);

  const followed = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-followed.json"));
  expect(followed).toEqual({ ...(cohort.json("helpdesk-request-detail-followed.json") as object), video: null });
  expect([followed.isMine, followed.isFollowing, followed.canReply, "canJoin" in followed]).toEqual([false, true, true, false]);
  expect(followed.messages.map(message => [message.author, message.state, message.authorName, message.isMine, message.kind])).toEqual([
    ["requester", "sent", "Bruno Pruebas", true, "meToo"],
    ["support", null, undefined, undefined, undefined],
    ["requester", "sent", "Ana Pruebas", undefined, undefined],
    ["requester", "sending", "Bruno Pruebas", true, undefined],
  ]);

  const withVideo = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-video.json"));
  expect(withVideo).toEqual(cohort.json("helpdesk-request-detail-video.json"));
  expect(withVideo.video?.contentType).toBe("video/mp4");
  const fromWhatsApp = readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail-whatsapp.json"));
  expect(fromWhatsApp).toEqual({ ...(cohort.json("helpdesk-request-detail-whatsapp.json") as object), video: null });
  expect(fromWhatsApp.origin).toBe("whatsapp");
  expect("origin" in detail).toBe(false);

  expect(readHelpdeskMessage(cohort.json("helpdesk-reply-accepted.json"))).toEqual(cohort.json("helpdesk-reply-accepted.json"));
  const joined = readHelpdeskMessage(cohort.json("helpdesk-join-accepted.json"));
  expect(joined).toEqual(cohort.json("helpdesk-join-accepted.json"));
  expect([joined.author, joined.state, joined.authorName, joined.isMine, joined.kind]).toEqual(["requester", "sending", "Bruno Pruebas", true, "meToo"]);
  // Joining without optional text keeps an empty `text` on `kind: "meToo"`.
  expect(readHelpdeskMessage({ ...joined, text: "" }).text).toBe("");
});

it("reads the request of an account without a name, and its row, without who asked and without the author of its messages (AB-258)", () => {
  // The backend leaves out `requesterName` and `authorName` when the account has no name: who asked reads as null.
  const unnamedBody = cohort.json("helpdesk-request-detail-unnamed.json") as object;
  const unnamed = readHelpdeskRequestDetail(unnamedBody);
  expect("requesterName" in unnamedBody).toBe(false);
  expect(unnamed).toEqual({ ...unnamedBody, requesterName: null, video: null });
  expect([unnamed.isMine, unnamed.canReply, unnamed.captures]).toEqual([true, true, []]);
  expect(unnamed.messages.map(message => [message.author, message.state, message.authorName, message.isMine, message.kind]))
    .toEqual([["support", null, undefined, undefined, undefined], ["requester", "sent", undefined, true, undefined]]);

  const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
  const { requesterName: _requesterName, ...unnamedRow } = mine.items[0];
  const page = readHelpdeskRequestPage({ ...mine, items: [unnamedRow] });
  expect(page.items).toEqual([{ ...unnamedRow, requesterName: null }]);
});

it("reads the request that asks «¿Se arregló?» and the accepted confirmation as they come (phase 6)", () => {
  const confirmBody = cohort.json("helpdesk-request-detail-confirm.json") as object;
  const confirm = readHelpdeskRequestDetail(confirmBody);
  expect(confirm).toEqual({ ...confirmBody, video: null });
  expect([confirm.state, confirm.type, confirm.isMine, confirm.canReply, confirm.canConfirm]).toEqual(["resolved", "problem", true, true, true]);
  // The server decides the question: `canConfirm` only comes when it is due.
  expect("canConfirm" in readHelpdeskRequestDetail(cohort.json("helpdesk-request-detail.json"))).toBe(false);

  const accepted = readHelpdeskMessage(cohort.json("helpdesk-confirmation-accepted.json"));
  expect(accepted).toEqual(cohort.json("helpdesk-confirmation-accepted.json"));
  expect([accepted.author, accepted.text, accepted.state, accepted.authorName, accepted.isMine, accepted.kind])
    .toEqual(["requester", "Se arregló.", "sending", "Ana Pruebas", true, "fixed"]);
  // «Sigue pasando» comes back the same way, with its kind and what still happens after «Sigue pasando. ».
  const stillHappening = { ...(cohort.json("helpdesk-confirmation-accepted.json") as object), text: "Sigue pasando. Sale sin la firma.", kind: "stillHappening" };
  expect(readHelpdeskMessage(stillHappening)).toEqual(stillHappening);
  // «Sigue pasando. » goes before the text, inside the 4,000 characters of a reply (`MaxStillHappeningLength`).
  expect(helpdeskStillHappeningMaxLength).toBe(3985);
});

it("reads a «Sistema» request, its row in «De todos» and the failure that recurred, without a person (phase 6)", () => {
  const systemBody = cohort.json("helpdesk-request-detail-system.json") as object;
  const system = readHelpdeskRequestDetail(systemBody);
  expect("requesterName" in systemBody).toBe(false);
  expect(system).toEqual({ ...systemBody, requesterName: null, video: null });
  expect([system.origin, system.isMine, "canReply" in system, "canJoin" in system, "canConfirm" in system]).toEqual(["system", false, false, false, false]);
  // «Volvió a pasar» has no author: nobody asked.
  expect(system.messages.map(message => [message.author, message.state, message.authorName, message.isMine, message.kind]))
    .toEqual([["requester", "sending", undefined, undefined, "recurred"]]);

  const pageBody = cohort.json("helpdesk-requests-all-system.json") as HelpdeskRequestPage;
  const page = readHelpdeskRequestPage(pageBody);
  expect(page).toEqual({ ...pageBody, items: pageBody.items.map(item => ({ ...item, requesterName: null })) });
  expect(page.items.map(item => [item.origin, item.requesterName, "hasNews" in item])).toEqual([["system", null, false]]);
  // The list carries the origin of a WhatsApp request too, and leaves it out for one of the app.
  const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
  expect(mine.items.some(item => "origin" in item)).toBe(false);
  const fromWhatsApp = { ...mine, items: [{ ...mine.items[0], origin: "whatsapp" }] };
  expect(readHelpdeskRequestPage(fromWhatsApp)).toEqual(fromWhatsApp);
});

it("still accepts phase 2 bodies without the additive fields of phase 4", () => {
  const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
  const phase2Mine = { ...mine, items: mine.items.map(({ hasNews: _news, ...item }) => ({ ...item, requesterName: null })) };
  expect(readHelpdeskRequestPage(phase2Mine)).toEqual(phase2Mine);

  const detail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
  const { canReply: _canReply, ...phase2DetailBase } = detail;
  const phase2Detail = {
    ...phase2DetailBase,
    messages: detail.messages.map(({ authorName: _authorName, isMine: _isMine, kind: _kind, ...message }) => message),
  };
  expect(readHelpdeskRequestDetail(phase2Detail)).toEqual({ ...phase2Detail, video: null });

  const reply = cohort.json("helpdesk-reply-accepted.json") as Record<string, unknown>;
  const { authorName: _replyAuthor, isMine: _replyIsMine, ...phase2Reply } = reply;
  expect(readHelpdeskMessage(phase2Reply)).toEqual(phase2Reply);
});

it("rejects a body with a field or a value the contract does not have", () => {
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), classifies: null })).toThrow();
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), maxVideoBytes: null })).toThrow();
  expect(() => readHelpdeskLimits({ ...(cohort.json("helpdesk-limits.json") as object), videoTypes: null })).toThrow();
  expect(() => readHelpdeskRequest({ ...(cohort.json("helpdesk-request-accepted.json") as object), state: "pending" })).toThrow();
  const similar = cohort.json("helpdesk-similar.json") as Record<string, unknown>[];
  expect(() => readSimilarHelpdeskRequests([{ ...similar[0], extra: true }])).toThrow();
  expect(() => readSimilarHelpdeskRequests([{ ...similar[0], state: "resolved" }])).toThrow();
  expect(() => readSimilarHelpdeskRequests([{ ...similar[0], ticketKey: null }])).toThrow();
  expect(() => readSimilarHelpdeskRequests([...similar, similar[0]])).toThrow();
  const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
  // `hasNews` only comes when it is true; `origin` is left out for a request of the app.
  expect(() => readHelpdeskRequestPage({ ...mine, items: [{ ...mine.items[0], hasNews: false }] })).toThrow();
  expect(() => readHelpdeskRequestPage({ ...mine, items: [{ ...mine.items[0], origin: "app" }] })).toThrow();
  expect(() => readHelpdeskRequestPage({ ...mine, items: [{ ...mine.items[0], origin: null }] })).toThrow();
  const detail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
  expect(() => readHelpdeskRequestDetail({ ...detail, extra: true })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, requesterName: "" })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, origin: null })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, origin: "app" })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, isFollowing: false })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, canJoin: false })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, canReply: false })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, canConfirm: false })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, captures: [{ ...detail.captures[0], contentType: "image/gif" }] })).toThrow();
  expect(() => readHelpdeskRequestDetail({ ...detail, messages: [{ ...detail.messages[0], author: "agent" }] })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-reply-accepted.json") as object), state: "pending" })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-reply-accepted.json") as object), isMine: false })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-reply-accepted.json") as object), kind: "reply" })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-confirmation-accepted.json") as object), kind: "reopened" })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-confirmation-accepted.json") as object), text: "" })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-reply-accepted.json") as object), text: "" })).toThrow();
  expect(() => readHelpdeskMessage({ ...(cohort.json("helpdesk-join-accepted.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), extra: true })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), maxVideoMiB: 101 })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), confirmationDays: 0 })).toThrow();
  expect(() => readHelpdeskSettings({ ...(cohort.json("helpdesk-settings.json") as object), confirmationDays: 91 })).toThrow();
  const { confirmationDays: _days, ...phase3Settings } = cohort.json("helpdesk-settings.json") as Record<string, number>;
  expect(() => readHelpdeskSettings(phase3Settings)).toThrow();
});

it("goes through the clients with the actual bodies and the names of the backend", async () => {
  server.use(
    http.get("/api/helpdesk/requests", ({ request }) => {
      // A filter with several travels once per value.
      expect([...new URL(request.url).searchParams]).toEqual([["page", "2"], ["pageSize", "20"], ["sort", "ticketNumber"], ["search", "planilla"],
        ["type", "problem"], ["state", "sending"], ["state", "failed"], ["scope", "all"]]);
      return cohort.response("helpdesk-requests-all.json");
    }),
    http.get("/api/helpdesk/requests/similar", ({ request }) => {
      expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({ title: "Los totales del tablero" });
      return cohort.response("helpdesk-similar.json");
    }),
    http.get("/api/helpdesk/limits", () => cohort.response("helpdesk-limits.json")),
    http.get("/api/helpdesk/settings", () => cohort.response("helpdesk-settings.json")),
    http.put("/api/helpdesk/settings", async ({ request }) => {
      expect(await request.json()).toEqual({ expectedRevision: 0, maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90, confirmationDays: 14 });
      return HttpResponse.json({ maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90, confirmationDays: 14, revision: 1 });
    }),
    http.post("/api/helpdesk/videos", () => cohort.response("helpdesk-video-upload.json")),
  );
  expect(helpdeskSimilarQueryKey("tablero")).toEqual([...helpdeskSimilarRequestsQueryKey, "tablero"]);
  const page = await fetchHelpdeskRequests({ page: 2, pageSize: 20, sort: "ticketNumber", search: "planilla", type: "problem", state: ["sending", "failed"], scope: "all" });
  expect(page.totalCount).toBe(2);
  const similar = await fetchSimilarHelpdeskRequests("Los totales del tablero");
  expect(similar).toHaveLength(3);
  expect(await fetchHelpdeskLimits()).toMatchObject({ maxCaptures: 5, classifies: false });
  expect(await fetchHelpdeskSettings()).toMatchObject({ maxVideoMiB: 100, confirmationDays: 7 });
  expect(await updateHelpdeskSettings({ maxVideoMiB: 80, maxRecordingMinutes: 5, closedRequestRetentionDays: 90, confirmationDays: 14 }, 0))
    .toMatchObject({ confirmationDays: 14, revision: 1 });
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

it("asks Jira, opens the request and its capture, replies, confirms and joins with the routes of the backend", async () => {
  const detail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
  const colleague = cohort.json("helpdesk-request-detail-colleague.json") as HelpdeskRequestDetail;
  const [capture] = detail.captures;
  // The bytes of a capture are not exported: these only show that they arrive as they are.
  const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const refreshes: string[] = [];
  const deletedIds: string[] = [];
  const confirmations: unknown[] = [];
  server.use(
    http.post("/api/helpdesk/refresh", async ({ request }) => { refreshes.push(await request.text()); return HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false }); }),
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
    http.post("/api/helpdesk/requests/:id/confirmation", async ({ params, request }) => {
      expect(params.id).toBe(detail.id);
      confirmations.push(await request.json());
      return cohort.response("helpdesk-confirmation-accepted.json", 202);
    }),
    http.post("/api/helpdesk/requests/:id/joins", async ({ params, request }) => {
      expect(params.id).toBe(colleague.id);
      expect(await request.json()).toEqual({
        text: "Me pasa también al guardar desde la planilla.",
        screenName: "Respuestas",
        screenPath: "/formularios/respuestas",
        lastTraceId: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
      });
      return cohort.response("helpdesk-join-accepted.json", 202);
    }),
  );
  const refreshStatus = { syncRevision: 0, syncing: false, lastSyncFailed: false };
  await expect(refreshHelpdeskRequests()).resolves.toEqual(refreshStatus);
  await expect(refreshHelpdeskRequests(detail.id)).resolves.toEqual(refreshStatus);
  await expect(refreshHelpdeskRequests(undefined, undefined, true)).resolves.toEqual(refreshStatus);
  expect(refreshes).toEqual(["", JSON.stringify({ requestId: detail.id }), JSON.stringify({ statusOnly: true })]);
  expect(await fetchHelpdeskRequest(detail.id)).toEqual({ ...detail, video: null });
  const blob = await fetchHelpdeskCapture(detail.id, capture.id);
  expect([blob.type, new Uint8Array(await blob.arrayBuffer())]).toEqual(["image/png", image]);
  expect(await replyToHelpdeskRequest(detail.id, "Gracias, quedo atenta")).toEqual(cohort.json("helpdesk-reply-accepted.json"));
  // «Se arregló» sends only `fixed`; «Sigue pasando», `fixed: false` and what still happens.
  expect(await confirmHelpdeskRequest(detail.id, { fixed: true })).toEqual(cohort.json("helpdesk-confirmation-accepted.json"));
  await confirmHelpdeskRequest(detail.id, { fixed: false, text: "Sale sin la firma." });
  expect(confirmations).toEqual([{ fixed: true }, { fixed: false, text: "Sale sin la firma." }]);
  expect(await joinHelpdeskRequest(colleague.id, {
    text: "Me pasa también al guardar desde la planilla.",
    screenName: "Respuestas",
    screenPath: "/formularios/respuestas",
    lastTraceId: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
  })).toEqual(cohort.json("helpdesk-join-accepted.json"));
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
