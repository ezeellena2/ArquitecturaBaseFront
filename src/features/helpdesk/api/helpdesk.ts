import { z } from "zod";
import { api } from "@/shared/api/httpClient";

// Soporte (ADR 0036, phase 1): the requests to the support of the app. The contract is the backend's DTO
// (`HelpdeskRequestResponse`, `HelpdeskRequestListItemResponse`, `HelpdeskLimitsResponse`) and the bodies it exports to
// `src/test/fixtures/helpdesk-http`; the guards are strict, so a field that changes is an error and not a silent blank.

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const requestType = z.enum(["problem", "improvement"]);
const requestState = z.enum(["sending", "received", "failed"]);

const requestFields = {
  id: z.uuid(),
  /** The key of the ticket in the support's Jira (`SOP-132`); null while it does not exist. */
  ticketKey: z.string().min(1).nullable(),
  type: requestType,
  title: z.string().min(1),
  createdAtUtc: z.iso.datetime(),
  /** The state of the delivery to Jira, not of the ticket: those arrive with phase 2. */
  state: requestState,
};

const requestSchema = z.strictObject(requestFields);
// Who asked comes only with «De todos» (`scope=all`).
const listItemSchema = z.strictObject({ ...requestFields, requesterName: z.string().min(1).nullable() });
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
  maxTitleLength: count.min(1),
  maxDescriptionLength: count.min(1),
  version: z.string().min(1),
});

export type HelpdeskRequestType = z.infer<typeof requestType>;
export type HelpdeskRequestState = z.infer<typeof requestState>;
export type HelpdeskRequest = z.infer<typeof requestSchema>;
export type HelpdeskRequestListItem = z.infer<typeof listItemSchema>;
export type HelpdeskRequestPage = z.infer<typeof pageSchema>;
export type HelpdeskLimits = z.infer<typeof limitsSchema>;

export const readHelpdeskRequest = (body: unknown): HelpdeskRequest => requestSchema.parse(body);
export const readHelpdeskRequestPage = (body: unknown): HelpdeskRequestPage => pageSchema.parse(body);
export const readHelpdeskLimits = (body: unknown): HelpdeskLimits => limitsSchema.parse(body);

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
}

export const helpdeskQueryKeyRoot = ["helpdesk"] as const;
export const helpdeskRequestsQueryKey = (query: HelpdeskRequestsQuery) => [...helpdeskQueryKeyRoot, "requests", query] as const;
export const helpdeskLimitsQueryKey = [...helpdeskQueryKeyRoot, "limits"] as const;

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
  return readHelpdeskRequest(await api.upload<unknown>("/api/helpdesk/requests", body, () => {}));
}
