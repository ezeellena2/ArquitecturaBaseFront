import { z } from "zod";
import { api } from "@/shared/api/httpClient";

// Soporte (ADR 0036, phases 1 and 2): the requests to the support of the app and their conversation. The contract is the
// backend's DTO (`HelpdeskRequestResponse`, `HelpdeskRequestListItemResponse`, `HelpdeskRequestDetailResponse`,
// `HelpdeskMessageResponse`, `HelpdeskLimitsResponse`) and the bodies it exports to `src/test/fixtures/helpdesk-http`; the
// guards are strict, so a field that changes is an error and not a silent blank.

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const requestType = z.enum(["problem", "improvement"]);
/** `sending` and `failed` are the delivery to Jira; `received`, `inProgress`, `resolved` and `deleted`, the ticket in Jira. */
const requestState = z.enum(["sending", "received", "inProgress", "resolved", "failed", "deleted"]);

const requestFields = {
  id: z.uuid(),
  /** The key of the ticket in the support's Jira (`SOP-132`); null while it does not exist. */
  ticketKey: z.string().min(1).nullable(),
  type: requestType,
  title: z.string().min(1),
  createdAtUtc: z.iso.datetime(),
  state: requestState,
};

const requestSchema = z.strictObject(requestFields);
const listItemSchema = z.strictObject({
  ...requestFields,
  // Who asked comes only with «De todos» (`scope=all`).
  requesterName: z.string().min(1).nullable(),
  /** Something new for whoever asked since they last opened it; it only comes when true, and only in their own requests. */
  hasNews: z.literal(true).optional(),
});
const pageSchema = z.strictObject({
  items: z.array(listItemSchema),
  page: count.min(1),
  pageSize: count.min(1),
  totalCount: count,
  totalPages: count,
  hasPrevious: z.boolean(),
  hasNext: z.boolean(),
});
const limitsSchema = z.strictObject({
  /** 0 when the installation has no private storage. */
  maxCaptures: count,
  maxCaptureBytes: count,
  acceptedTypes: z.array(z.string().min(1)),
  maxVideoBytes: count,
  maxRecordingSeconds: count,
  videoTypes: z.array(z.string().min(1)),
  maxTitleLength: count.min(1),
  maxDescriptionLength: count.min(1),
  version: z.string().min(1),
});
/** A message of the conversation, in date order: the support's has no state; a reply of whoever asked, the one of its delivery. */
const messageSchema = z.strictObject({
  id: z.uuid(),
  author: z.enum(["support", "requester"]),
  text: z.string().min(1),
  createdAtUtc: z.iso.datetime(),
  state: z.enum(["sending", "sent", "failed"]).nullable(),
});
const videoSchema = z.strictObject({
  id: z.uuid(),
  contentType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
});
const videoUploadSchema = z.strictObject({
  key: z.string().min(1),
  uploadUrl: z.url(),
  expiresAtUtc: z.iso.datetime(),
});
export const helpdeskSettingFields = ["maxVideoMiB", "maxRecordingMinutes", "closedRequestRetentionDays"] as const;
export type HelpdeskSettingField = (typeof helpdeskSettingFields)[number];
export const helpdeskSettingsRanges: Record<HelpdeskSettingField, { readonly min: number; readonly max: number }> = {
  maxVideoMiB: { min: 1, max: 100 },
  maxRecordingMinutes: { min: 1, max: 10 },
  closedRequestRetentionDays: { min: 1, max: 3650 },
};
const settingsSchema = z.strictObject({
  maxVideoMiB: count.min(helpdeskSettingsRanges.maxVideoMiB.min).max(helpdeskSettingsRanges.maxVideoMiB.max),
  maxRecordingMinutes: count.min(helpdeskSettingsRanges.maxRecordingMinutes.min).max(helpdeskSettingsRanges.maxRecordingMinutes.max),
  closedRequestRetentionDays: count.min(helpdeskSettingsRanges.closedRequestRetentionDays.min).max(helpdeskSettingsRanges.closedRequestRetentionDays.max),
  revision: count,
});
const detailSchema = z.strictObject({
  ...requestFields,
  /** Only when the request arrived by WhatsApp (SO72-A); omitted for requests created in the app. */
  origin: z.literal("whatsapp").optional(),
  requesterName: z.string().min(1),
  /** Whether it is of whoever opens it; someone else's request is read only with `helpdesk.readall`. */
  isMine: z.boolean(),
  description: z.string().min(1),
  /** The id of each capture is the one of its file, which opens with `fetchHelpdeskCapture`. */
  captures: z.array(z.strictObject({ id: z.uuid(), contentType: z.enum(["image/png", "image/jpeg"]) })),
  video: videoSchema.nullable(),
  messages: z.array(messageSchema),
});

export type HelpdeskRequestType = z.infer<typeof requestType>;
export type HelpdeskRequestState = z.infer<typeof requestState>;
export type HelpdeskRequestOrigin = NonNullable<HelpdeskRequestDetail["origin"]>;
export type HelpdeskRequest = z.infer<typeof requestSchema>;
export type HelpdeskRequestListItem = z.infer<typeof listItemSchema>;
export type HelpdeskRequestPage = z.infer<typeof pageSchema>;
export type HelpdeskLimits = z.infer<typeof limitsSchema>;
export type HelpdeskRequestDetail = z.infer<typeof detailSchema>;
export type HelpdeskCapture = HelpdeskRequestDetail["captures"][number];
export type HelpdeskVideo = z.infer<typeof videoSchema>;
export type HelpdeskVideoUpload = z.infer<typeof videoUploadSchema>;
export type HelpdeskSettings = z.infer<typeof settingsSchema>;
export type HelpdeskSettingValues = Omit<HelpdeskSettings, "revision">;
export type HelpdeskMessage = z.infer<typeof messageSchema>;

export const readHelpdeskRequest = (body: unknown): HelpdeskRequest => requestSchema.parse(body);
export const readHelpdeskRequestPage = (body: unknown): HelpdeskRequestPage => pageSchema.parse(body);
export const readHelpdeskLimits = (body: unknown): HelpdeskLimits => limitsSchema.parse(body);
export const readHelpdeskRequestDetail = (body: unknown): HelpdeskRequestDetail => detailSchema.parse(body);
export const readHelpdeskMessage = (body: unknown): HelpdeskMessage => messageSchema.parse(body);
export const readHelpdeskVideoUpload = (body: unknown): HelpdeskVideoUpload => videoUploadSchema.parse(body);
export const readHelpdeskSettings = (body: unknown): HelpdeskSettings => settingsSchema.parse(body);

/** The filters of «Mis pedidos», with the names of the backend; what goes by default does not travel. */
export interface HelpdeskRequestFilters {
  readonly search?: string;
  readonly type?: string;
  readonly state?: string;
  /** `all` («De todos»), with `helpdesk.readall`; without it, «Míos». */
  readonly scope?: string;
}

/** The filters that take requests out of «Mis pedidos», in the order of their chips; the scope goes apart: it is a view. */
export const helpdeskRequestFilterKeys = ["type", "state"] as const;
export type HelpdeskRequestFilterKey = (typeof helpdeskRequestFilterKeys)[number];

export interface HelpdeskRequestsQuery extends HelpdeskRequestFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly sort?: string;
}

/** What a request carries besides what the person writes: the screen before Soporte and the traceId of the last error. */
export interface HelpdeskRequestSend {
  readonly type: HelpdeskRequestType;
  readonly title: string;
  readonly description: string;
  readonly screenName: string;
  readonly screenPath: string;
  readonly lastTraceId: string | null;
  readonly files: readonly File[];
  readonly videoKey?: string | null;
}

export const helpdeskQueryKeyRoot = ["helpdesk"] as const;
/** Every page of «Mis pedidos»; a question to Jira reads them again. */
export const helpdeskRequestListsQueryKey = [...helpdeskQueryKeyRoot, "requests"] as const;
export const helpdeskRequestsQueryKey = (query: HelpdeskRequestsQuery) => [...helpdeskRequestListsQueryKey, query] as const;
/** Every open request with its conversation; a question to Jira reads them again too. */
export const helpdeskRequestDetailsQueryKey = [...helpdeskQueryKeyRoot, "request"] as const;
export const helpdeskRequestQueryKey = (id: string) => [...helpdeskRequestDetailsQueryKey, id] as const;
/** The bytes of a capture never change, so they stay apart from what a question to Jira reads again. */
export const helpdeskCaptureQueryKey = (requestId: string, fileId: string) => [...helpdeskQueryKeyRoot, "capture", requestId, fileId] as const;
export const helpdeskLimitsQueryKey = [...helpdeskQueryKeyRoot, "limits"] as const;
export const helpdeskSettingsQueryKey = [...helpdeskQueryKeyRoot, "settings"] as const;

export async function fetchHelpdeskRequests(query: HelpdeskRequestsQuery, signal?: AbortSignal): Promise<HelpdeskRequestPage> {
  const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
  for (const key of ["sort", "search", "type", "state", "scope"] as const) {
    const value = query[key];
    if (value) params.set(key, value);
  }
  return readHelpdeskRequestPage(await api.get<unknown>("/api/helpdesk/requests?" + params, { signal }));
}

export async function fetchHelpdeskLimits(signal?: AbortSignal): Promise<HelpdeskLimits> {
  return readHelpdeskLimits(await api.get<unknown>("/api/helpdesk/limits", { signal }));
}

export async function fetchHelpdeskSettings(signal?: AbortSignal): Promise<HelpdeskSettings> {
  return readHelpdeskSettings(await api.get<unknown>("/api/helpdesk/settings", { signal }));
}

export async function updateHelpdeskSettings(values: HelpdeskSettingValues, expectedRevision: number): Promise<HelpdeskSettings> {
  return readHelpdeskSettings(await api.put<unknown>("/api/helpdesk/settings", { expectedRevision, ...values }));
}

/** Single-use SAS grant for uploading one video directly to private Storage before creating the request (JT34). */
export async function requestHelpdeskVideoUpload(): Promise<HelpdeskVideoUpload> {
  return readHelpdeskVideoUpload(await api.post<unknown>("/api/helpdesk/videos", undefined));
}

/**
 * Asks the support's Jira what changed, at most once a minute in each installation (within the minute it answers what the
 * previous one did). 204; if Jira does not answer, a 500 with `Helpdesk.Sync.JiraUnavailable` and what is kept stays as it was.
 */
export async function refreshHelpdeskRequests(requestId?: string, signal?: AbortSignal): Promise<void> {
  await api.post<void>("/api/helpdesk/refresh", requestId ? { requestId } : undefined, { signal });
}

const requestPath = (id: string) => "/api/helpdesk/requests/" + encodeURIComponent(id);

/** Deletes a closed or Jira-deleted request from the installation (SO35 / JT35-JT36). 204; 409 if still open. */
export async function deleteHelpdeskRequest(id: string): Promise<void> {
  await api.delete<void>(requestPath(id));
}

/** The request and its conversation; 404 if it does not exist or is someone else's without `helpdesk.readall`. */
export async function fetchHelpdeskRequest(id: string, signal?: AbortSignal): Promise<HelpdeskRequestDetail> {
  return readHelpdeskRequestDetail(await api.get<unknown>(requestPath(id), { signal }));
}

/** A capture of the request, with the visibility of the request: private bytes for `PrivateImage`, like the photos of Formularios. */
export const fetchHelpdeskCapture = (requestId: string, fileId: string, signal?: AbortSignal): Promise<Blob> =>
  api.blob(requestPath(requestId) + "/captures/" + encodeURIComponent(fileId), { signal });

/** The longest reply the server takes, trimmed (`HelpdeskReply.MaxTextLength`). */
export const helpdeskReplyMaxLength = 4000;

/** The reply of whoever asked: 202 with the message «Enviando», which reaches Jira on its own; 409 while there is no ticket. */
export async function replyToHelpdeskRequest(id: string, text: string): Promise<HelpdeskMessage> {
  return readHelpdeskMessage(await api.post<unknown>(requestPath(id) + "/replies", { text }));
}

/**
 * The request, in multipart with the names of the contract; the captures go in order in `files`. It answers 202. It goes up
 * like every send with files (`api.upload`), without showing its progress: «Enviando…» is enough for a few screenshots.
 */
export async function createHelpdeskRequest(send: HelpdeskRequestSend): Promise<HelpdeskRequest> {
  const body = new FormData();
  body.append("type", send.type);
  body.append("title", send.title);
  body.append("description", send.description);
  body.append("screenName", send.screenName);
  body.append("screenPath", send.screenPath);
  if (send.lastTraceId !== null) body.append("lastTraceId", send.lastTraceId);
  for (const file of send.files) body.append("files", file);
  if (send.videoKey) body.append("videoKey", send.videoKey);
  return readHelpdeskRequest(await api.upload<unknown>("/api/helpdesk/requests", body, () => {}));
}
