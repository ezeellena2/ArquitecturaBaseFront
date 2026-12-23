import { z } from "zod";
import { api } from "@/shared/api/httpClient";

// Soporte (ADR 0036, phases 1 to 7): the requests to the support of the app, the similar open requests, following/joining a
// colleague's request, their conversation, «¿Se arregló?» and the «Sistema» requests. The contract is the backend's DTO
// (`HelpdeskRequestResponse`, `HelpdeskSimilarRequestResponse`, `HelpdeskRequestListItemResponse`, `HelpdeskRequestDetailResponse`,
// `HelpdeskMessageResponse`, `HelpdeskLimitsResponse`, `HelpdeskSettingsResponse`) and the bodies it exports to
// `src/test/fixtures/helpdesk-http`; the guards are strict, so a field that changes is an error and not a silent blank.

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const requestType = z.enum(["problem", "improvement"]);
/** `sending` and `failed` are the delivery to Jira; `received`, `inProgress`, `resolved` and `deleted`, the ticket in Jira. */
const requestState = z.enum(["sending", "received", "inProgress", "resolved", "failed", "deleted"]);
const similarRequestState = z.enum(["received", "inProgress"]);
/** Where a request came from besides the app, which leaves it out: WhatsApp (SO72-A) or a failure the app logged by itself (SO62-A). */
const requestOrigin = z.enum(["whatsapp", "system"]);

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
const similarItemSchema = z.strictObject({
  id: z.uuid(),
  ticketKey: z.string().min(1),
  title: z.string().min(1),
  state: similarRequestState,
});
const similarListSchema = z.array(similarItemSchema).max(3);
const listItemSchema = z.strictObject({
  ...requestFields,
  // Who asked comes in «Míos» too since phase 4; the backend leaves it out when their account has no name, and for a «Sistema»
  // request, which nobody asked: absent reads as null (AB-258).
  requesterName: z.string().min(1).nullable().default(null),
  /** Something new for whoever lists since they last opened it (own or followed); it only comes when true. */
  hasNews: z.literal(true).optional(),
  origin: requestOrigin.optional(),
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
  /** The video's limits come only with private storage (AB-257): absent, they read as no video (0 and no types). */
  maxVideoBytes: count.default(0),
  maxRecordingSeconds: count.default(0),
  videoTypes: z.array(z.string().min(1)).default(() => []),
  maxTitleLength: count.min(1),
  maxDescriptionLength: count.min(1),
  version: z.string().min(1),
  /** Whether the installation's AI sorts the tickets (phase 5, SO50-A): the backend only sends it when true, and absent reads as false. */
  classifies: z.boolean().default(false),
});
/**
 * A message of the conversation, in date order: the support's has no state; a reply carries its author and delivery. Besides a
 * plain reply, `kind` says it is an adhesion (`meToo`), the answer to «¿Se arregló?» (`fixed`, «Se arregló.»; `stillHappening`,
 * «Sigue pasando. …») or a «Sistema» failure that came back (`recurred`, «Volvió a pasar. Código: …», without author).
 * `authorName` is left out when the author's account has no name (AB-258) and in `recurred`.
 */
const messageSchema = z.strictObject({
  id: z.uuid(),
  author: z.enum(["support", "requester"]),
  text: z.string(),
  createdAtUtc: z.iso.datetime(),
  state: z.enum(["sending", "sent", "failed"]).nullable(),
  authorName: z.string().min(1).optional(),
  isMine: z.literal(true).optional(),
  kind: z.enum(["meToo", "fixed", "stillHappening", "recurred"]).optional(),
}).refine(message => message.kind === "meToo" || message.text.length > 0);
const videoSchema = z.strictObject({
  id: z.uuid(),
  contentType: z.enum(["video/mp4", "video/quicktime", "video/webm"]),
  size: z.int().positive(),
});
const videoUploadSchema = z.strictObject({
  key: z.string().min(1),
  uploadUrl: z.url(),
  expiresAtUtc: z.iso.datetime(),
});
/** Every number of Configuración › Soporte, which the `PUT` requires: `confirmationDays` is how long «¿Se arregló?» waits (SO63). */
export const helpdeskSettingFields = ["maxVideoMiB", "maxRecordingMinutes", "closedRequestRetentionDays", "confirmationDays"] as const;
export type HelpdeskSettingField = (typeof helpdeskSettingFields)[number];
export const helpdeskSettingsRanges: Record<HelpdeskSettingField, { readonly min: number; readonly max: number }> = {
  maxVideoMiB: { min: 1, max: 100 },
  maxRecordingMinutes: { min: 1, max: 10 },
  closedRequestRetentionDays: { min: 1, max: 3650 },
  confirmationDays: { min: 1, max: 90 },
};
const settingsSchema = z.strictObject({
  maxVideoMiB: count.min(helpdeskSettingsRanges.maxVideoMiB.min).max(helpdeskSettingsRanges.maxVideoMiB.max),
  maxRecordingMinutes: count.min(helpdeskSettingsRanges.maxRecordingMinutes.min).max(helpdeskSettingsRanges.maxRecordingMinutes.max),
  closedRequestRetentionDays: count.min(helpdeskSettingsRanges.closedRequestRetentionDays.min).max(helpdeskSettingsRanges.closedRequestRetentionDays.max),
  confirmationDays: count.min(helpdeskSettingsRanges.confirmationDays.min).max(helpdeskSettingsRanges.confirmationDays.max),
  revision: count,
});
const detailSchema = z.strictObject({
  ...requestFields,
  /** Only when the request arrived by WhatsApp (SO72-A) or is a «Sistema» one (SO62-A); omitted for requests created in the app. */
  origin: requestOrigin.optional(),
  /** Left out when the account of whoever asked has no name (AB-258), and in a «Sistema» request: absent reads as null. */
  requesterName: z.string().min(1).nullable().default(null),
  /** Whether it is of whoever opens it; an open request of the company or a followed one is also readable with `helpdesk.request`. */
  isMine: z.boolean(),
  /** Only true when whoever opens it follows the request (`POST .../joins`, phase 4). */
  isFollowing: z.literal(true).optional(),
  /** Only true on an open request that is neither own nor already followed (SO41). */
  canJoin: z.literal(true).optional(),
  /** Only true when whoever opens it asked or follows the request and the ticket exists (SO42). */
  canReply: z.literal(true).optional(),
  /** Only true while «¿Se arregló?» waits for whoever asked a resolved problem (SO61-A): the server decides it, the panel counts no days. */
  canConfirm: z.literal(true).optional(),
  description: z.string().min(1),
  /** The id of each capture is the one of its file, which opens with `fetchHelpdeskCapture`. */
  captures: z.array(z.strictObject({ id: z.uuid(), contentType: z.enum(["image/png", "image/jpeg"]) })),
  /** Only when the request has a video (AB-257): absent reads as null. */
  video: videoSchema.nullable().default(null),
  messages: z.array(messageSchema),
});

export type HelpdeskRequestType = z.infer<typeof requestType>;
export type HelpdeskRequestState = z.infer<typeof requestState>;
export type HelpdeskSimilarRequestState = z.infer<typeof similarRequestState>;
export type HelpdeskRequestOrigin = NonNullable<HelpdeskRequestDetail["origin"]>;
export type HelpdeskMessageKind = NonNullable<HelpdeskMessage["kind"]>;
export type HelpdeskRequest = z.infer<typeof requestSchema>;
export type HelpdeskSimilarRequest = z.infer<typeof similarItemSchema>;
export type HelpdeskRequestListItem = z.infer<typeof listItemSchema>;
export type HelpdeskRequestPage = z.infer<typeof pageSchema>;
export type HelpdeskLimits = z.infer<typeof limitsSchema>;
/** The limits as the backend sends them: without `classifies` when the installation does not sort the tickets, and without the video's without private storage. */
export type HelpdeskLimitsBody = z.input<typeof limitsSchema>;
export type HelpdeskRequestDetail = z.infer<typeof detailSchema>;
export type HelpdeskCapture = HelpdeskRequestDetail["captures"][number];
export type HelpdeskVideo = z.infer<typeof videoSchema>;
export type HelpdeskVideoUpload = z.infer<typeof videoUploadSchema>;
export type HelpdeskSettings = z.infer<typeof settingsSchema>;
export type HelpdeskSettingValues = Omit<HelpdeskSettings, "revision">;
export type HelpdeskMessage = z.infer<typeof messageSchema>;

export const readHelpdeskRequest = (body: unknown): HelpdeskRequest => requestSchema.parse(body);
export const readSimilarHelpdeskRequests = (body: unknown): HelpdeskSimilarRequest[] => similarListSchema.parse(body);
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
  /** Any of these: it travels once per state. */
  readonly state?: readonly string[];
  /** `all` («De todos»), with `helpdesk.readall`; without it, «Míos». */
  readonly scope?: string;
}

/** The filters that take requests out of «Mis pedidos», in the order of their chips; the scope goes apart: it is a view. */
export const helpdeskRequestFilterKeys = ["type", "state"] as const;
export type HelpdeskRequestFilterKey = (typeof helpdeskRequestFilterKeys)[number];
/** The ones that take several options: with two states, the requests in either (AB-447). */
export const helpdeskRequestSeveralFilterKeys = ["state"] as const;
export type HelpdeskRequestSeveralFilterKey = (typeof helpdeskRequestSeveralFilterKeys)[number];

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

/** The answer to «¿Se arregló?» (SO61-A): «Se arregló» sends only `fixed`; «Sigue pasando», what still happens. */
export type HelpdeskConfirmationSend = { readonly fixed: true } | { readonly fixed: false; readonly text: string };

/** What «A mí también me pasa» sends to `POST api/helpdesk/requests/{id}/joins` (SO41 / JT42). */
export interface HelpdeskRequestJoinSend {
  readonly text?: string | null;
  readonly screenName: string;
  readonly screenPath: string;
  readonly lastTraceId: string | null;
}

export const helpdeskQueryKeyRoot = ["helpdesk"] as const;
/** Every page of «Mis pedidos»; a question to Jira reads them again. */
export const helpdeskRequestListsQueryKey = [...helpdeskQueryKeyRoot, "requests"] as const;
export const helpdeskRequestsQueryKey = (query: HelpdeskRequestsQuery) => [...helpdeskRequestListsQueryKey, query] as const;
/** Open requests of the company similar to the title being written (`GET api/helpdesk/requests/similar`). */
export const helpdeskSimilarRequestsQueryKey = [...helpdeskQueryKeyRoot, "similar"] as const;
export const helpdeskSimilarQueryKey = (title: string) => [...helpdeskSimilarRequestsQueryKey, title] as const;
/** Every open request with its conversation; a question to Jira reads them again too. */
export const helpdeskRequestDetailsQueryKey = [...helpdeskQueryKeyRoot, "request"] as const;
export const helpdeskRequestQueryKey = (id: string) => [...helpdeskRequestDetailsQueryKey, id] as const;
/** The bytes of a capture never change, so they stay apart from what a question to Jira reads again. */
export const helpdeskCaptureQueryKey = (requestId: string, fileId: string) => [...helpdeskQueryKeyRoot, "capture", requestId, fileId] as const;
export const helpdeskLimitsQueryKey = [...helpdeskQueryKeyRoot, "limits"] as const;
export const helpdeskSettingsQueryKey = [...helpdeskQueryKeyRoot, "settings"] as const;

export const helpdeskSimilarMinTitleLength = 3;

export async function fetchHelpdeskRequests(query: HelpdeskRequestsQuery, signal?: AbortSignal): Promise<HelpdeskRequestPage> {
  const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
  for (const key of ["sort", "search", "type", "state", "scope"] as const) {
    for (const value of [query[key]].flat()) if (value) params.append(key, value);
  }
  return readHelpdeskRequestPage(await api.get<unknown>("/api/helpdesk/requests?" + params, { signal }));
}

export async function fetchSimilarHelpdeskRequests(title: string, signal?: AbortSignal): Promise<HelpdeskSimilarRequest[]> {
  const params = new URLSearchParams({ title });
  return readSimilarHelpdeskRequests(await api.get<unknown>("/api/helpdesk/requests/similar?" + params, { signal }));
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

const refreshSchema = z.strictObject({
  syncRevision: z.int().nonnegative(),
  syncing: z.boolean(),
  lastSyncFailed: z.boolean(),
});
export type HelpdeskRefreshStatus = z.infer<typeof refreshSchema>;
export const readHelpdeskRefresh = (body: unknown): HelpdeskRefreshStatus => refreshSchema.parse(body);

export async function refreshHelpdeskRequests(requestId?: string, signal?: AbortSignal, statusOnly = false): Promise<HelpdeskRefreshStatus> {
  const body = statusOnly ? { statusOnly: true } : requestId ? { requestId } : undefined;
  return readHelpdeskRefresh(await api.post<unknown>("/api/helpdesk/refresh", body, { signal }));
}

const requestPath = (id: string) => "/api/helpdesk/requests/" + encodeURIComponent(id);

/** Deletes a closed or Jira-deleted request from the installation (SO35 / JT35-JT36). 204; 409 if still open. */
export async function deleteHelpdeskRequest(id: string): Promise<void> {
  await api.delete<void>(requestPath(id));
}

/** The request and its conversation; 404 if it does not exist or is someone else's without visibility. */
export async function fetchHelpdeskRequest(id: string, signal?: AbortSignal): Promise<HelpdeskRequestDetail> {
  return readHelpdeskRequestDetail(await api.get<unknown>(requestPath(id), { signal }));
}

const capturePath = (requestId: string, fileId: string) =>
  requestPath(requestId) + "/captures/" + encodeURIComponent(fileId);

/** Private bytes for image previews and for an explicit download. */
export const fetchHelpdeskCapture = (requestId: string, fileId: string, signal?: AbortSignal): Promise<Blob> =>
  api.blob(capturePath(requestId, fileId), { signal });

/** The Bearer request grants playback at the same-origin URL used by the video element. */
export async function enableHelpdeskPlayback(requestId: string, fileId: string, signal?: AbortSignal): Promise<string> {
  const path = capturePath(requestId, fileId);
  await api.post<void>(path + "/playback", undefined, { signal });
  return path;
}

/** The longest reply or adhesion text the server takes, trimmed (`HelpdeskReply.MaxTextLength`). */
export const helpdeskReplyMaxLength = 4000;
/** The longest «Sigue pasando» text, trimmed: «Sigue pasando. » goes before it inside a reply's 4,000 (`MaxStillHappeningLength`). */
export const helpdeskStillHappeningMaxLength = helpdeskReplyMaxLength - "Sigue pasando. ".length;

/** The reply of whoever asked or follows: 202 with the message «Enviando», which reaches Jira on its own; 409 while there is no ticket. */
export async function replyToHelpdeskRequest(id: string, text: string): Promise<HelpdeskMessage> {
  return readHelpdeskMessage(await api.post<unknown>(requestPath(id) + "/replies", { text }));
}

/**
 * Answers «¿Se arregló?» (SO61-A): 202 with the `fixed` or `stillHappening` message «Enviando», which reaches Jira on its own;
 * 409 `Helpdesk.Request.ConfirmationNotDue` when the question is no longer due, and 404 if whoever asks cannot see the request.
 */
export async function confirmHelpdeskRequest(id: string, body: HelpdeskConfirmationSend): Promise<HelpdeskMessage> {
  return readHelpdeskMessage(await api.post<unknown>(requestPath(id) + "/confirmation", body));
}

/** Joins an open request with «A mí también me pasa» (SO41): 202 with the `meToo` message «Enviando»; 409 if own, closed or already joined. */
export async function joinHelpdeskRequest(id: string, body: HelpdeskRequestJoinSend): Promise<HelpdeskMessage> {
  return readHelpdeskMessage(await api.post<unknown>(requestPath(id) + "/joins", body));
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
