import { api } from "@/shared/api/httpClient";
import type { DraftEditorValue, DraftWriteBody, FormDraft, FormPublicationWriteBody } from "../model";
import { formId, readFormDeactivation, readFormDeactivationPreview, readFormPreview, publicationPath, readFormPublicationReceipt, readFormPublicationStatus, readFormPublicationCheck, readFormCommit, readFormDetail, readFormFacets, readFormPage, readFormRecovery, recoveryPath } from "./response";

/// The fields the server orders the list by (OT1-C), each the id of its column.
export type FormSortField = "name" | "questionCount" | "displayState" | "completedIn" | "activeVersion" | "pendingDecisionCount" | "responseCount" | "lastChangedAtUtc" | "lastChangedBy";
export interface FormListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly sort?: FormSortField | `-${FormSortField}`;
  readonly publicationFilter: "Active" | "Published" | "Drafts" | "Pending" | "Deactivated";
  readonly includeDeactivatedPendingCount?: true;
  /// CP1-A: a folder with its subfolders, or the forms without one; never both.
  readonly folderId?: string;
  readonly withoutFolder?: true;
}
function queryString(query: FormListQuery): string {
  return new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)])).toString();
}
export const fetchFormDefinitions = async (query: FormListQuery, signal?: AbortSignal) => readFormPage(await api.get<unknown>(`/api/forms/definitions?${queryString(query)}`, { signal }));
// Only the search and the folder count: the listing's page, order and state do not reach the facets.
export const fetchFormFacets = async ({ search, folderId, withoutFolder }: Pick<FormListQuery, "search" | "folderId" | "withoutFolder">, signal?: AbortSignal) =>
  readFormFacets(await api.get<unknown>(`/api/forms/definitions/facets?${new URLSearchParams(Object.entries({ search, folderId, withoutFolder })
    .filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => [key, String(value)]))}`, { signal }));
export const fetchFormDefinition = async (id: string, signal?: AbortSignal) => readFormDetail(await api.get<unknown>(`/api/forms/definitions/${formId(id)}`, { signal }));
/** The draft as the server takes it: the titles' local identities never travel, and without titles there is no list (CW15-B). */
export function draftWire<TQuestion>(draft: FormDraft<TQuestion, { readonly start: number; readonly title: Readonly<Record<string, string>> }>): FormDraft<TQuestion> {
  const { sections, ...rest } = draft;
  return sections?.length ? { ...rest, sections: sections.map(({ start, title }) => ({ start, title })) } : rest;
}
export const createFormDraft = async (body: DraftWriteBody, signal?: AbortSignal) => readFormCommit(await api.post<unknown>("/api/forms/definitions", { ...body, draft: draftWire(body.draft) }, { signal }));
export const updateFormDraft = async (id: string, body: DraftWriteBody & { readonly expectedRevision: number }, signal?: AbortSignal) => readFormCommit(await api.put<unknown>(`/api/forms/definitions/${formId(id)}/draft`, { ...body, draft: draftWire(body.draft) }, { signal }));
export const recoverFormDraft = async (requestId: string, signal?: AbortSignal) => readFormRecovery(await api.get<unknown>(recoveryPath(requestId), { signal }));

export const checkFormPublication = async (id: string, body: DraftEditorValue & { readonly expectedRevision: number }, signal?: AbortSignal) => readFormPublicationCheck(await api.post<unknown>(`/api/forms/definitions/${formId(id)}/publication-checks`, { name: body.name, prefix: body.prefix, draft: draftWire(body.draft), expectedRevision: body.expectedRevision }, { signal }), id, body.expectedRevision, body.draft.fields);

export const acceptFormPublication = async (id: string, body: FormPublicationWriteBody, signal?: AbortSignal) => readFormPublicationReceipt(await api.post<unknown>(`/api/forms/definitions/${formId(id)}/publications`, { name: body.name, prefix: body.prefix, draft: draftWire(body.draft), expectedRevision: body.expectedRevision, requestId: body.requestId, checkToken: body.checkToken }, { signal }), id, body.requestId, body.expectedRevision);
export const discardFormPublication = async (id: string, requestId: string, expectedRevision: number, signal?: AbortSignal) => {
  await api.post<unknown>(`${publicationPath(id, requestId)}/discard`, { expectedRevision }, { signal });
};
export const fetchFormPublication = async (id: string, requestId: string, signal?: AbortSignal) => readFormPublicationStatus(await api.get<unknown>(publicationPath(id, requestId), { signal }), id, requestId);

export async function fetchFormPreview(id: string, versionId: string, culture: "es" | "en", signal?: AbortSignal) { return readFormPreview(await api.get<unknown>(`/api/forms/definitions/${formId(id)}/versions/${formId(versionId)}/preview?${new URLSearchParams({culture})}`, { signal, cache: "no-store" })); }

export const fetchFormDeactivation = async (id: string, signal?: AbortSignal) => readFormDeactivationPreview(await api.get<unknown>(`/api/forms/definitions/${formId(id)}/deactivation`, { signal, cache: "no-store" }), id);
export const deactivateForm = async (id: string, expectedRevision: number, signal?: AbortSignal) => readFormDeactivation(await api.post<unknown>(`/api/forms/definitions/${formId(id)}/deactivation`, { expectedRevision }, { signal }), id);

export const deleteForm = (id: string, expectedRevision: number, signal?: AbortSignal) => api.delete<void>(`/api/forms/definitions/${formId(id)}`, { body: JSON.stringify({ expectedRevision }), signal });
