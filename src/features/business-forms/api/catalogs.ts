import type { CatalogValueType } from "../catalogValues";
import type { FormCulture } from "../model";
import { ApiError } from "@/shared/api/ApiError";
import { api } from "@/shared/api/httpClient";
import { catalogId, readCatalog, readCatalogItems, readCatalogLookup, readCatalogLookupResult, readCatalogPage, readCatalogPresentationCheck, readCatalogSave, readCatalogFilterOptions, readCatalogFilterPreview, readCatalogFilterSamples, readCatalogFiltersSave, UnsupportedCatalogResponse } from "./catalogResponse";

import type { CatalogFiltersBody } from "../catalogFilterDraft";
import type { CatalogFieldBody } from "../catalogFields";
import type { CatalogPresentation } from "./catalogResponse";

export interface CatalogManualItemBody {
  readonly localId: string;
  readonly itemId: string | null;
  readonly code: string;
  readonly value?: string | null;
  readonly text: Readonly<Record<string, string | null>>;
  readonly detail: Readonly<Record<string, string | null>>;
  readonly isActive: boolean;
  readonly fields?: Readonly<Record<string, string | null>>;
}
export interface ManualCatalogBody {
  readonly name: Readonly<Partial<Record<FormCulture, string>>>;
  readonly description: Readonly<Partial<Record<FormCulture, string>>>;
  readonly items: readonly CatalogManualItemBody[];
  readonly fields?: readonly CatalogFieldBody[];
  readonly presentation?: CatalogPresentation | null;
}
export interface CreateManualCatalogBody extends ManualCatalogBody { readonly valueType?: CatalogValueType; readonly requestId?: string }
export interface CatalogItemMove { readonly itemId: string; readonly direction: "up" | "down" }
/** «Ordenar por…»: `column` is "text", "code" or the id of an active saved field. Ties keep their order and empty values go last. */
export interface CatalogItemSort { readonly column: string; readonly descending: boolean }
export interface UpdateManualCatalogBody extends ManualCatalogBody { readonly expectedRevision: number; readonly isActive?: boolean; readonly moves?: readonly CatalogItemMove[]; readonly sort?: CatalogItemSort; readonly confirmFieldRemovals?: readonly string[]; readonly deleteItemIds?: readonly string[] }
export interface CatalogItemsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly sort?: "position" | "-position" | "code" | "-code" | "text" | "-text" | "isActive" | "-isActive";
  readonly isActive?: boolean;
  readonly ids?: readonly string[];
  readonly includeRevision?: true;
}
export const fetchCatalog = async (id: string, signal?: AbortSignal) => readCatalog(await api.get<unknown>(`/api/forms/catalogs/${catalogId(id)}`, { signal }), id);
export const fetchCatalogItems = async (id: string, query: CatalogItemsQuery, signal?: AbortSignal) => {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).flatMap(([key, value]) => Array.isArray(value) ? value.map(item => [key, String(item)]) : [[key, String(value)]]));
  return readCatalogItems(await api.get<unknown>(`/api/forms/catalogs/${catalogId(id)}/items?${params}`, { signal }));
};
// A question's own presentation, checked by the server over every active option of the catalog, in each catalog language.
export const checkCatalogPresentation = async (id: string, presentation: CatalogPresentation, signal?: AbortSignal) => readCatalogPresentationCheck(await api.post<unknown>(`/api/forms/catalogs/${catalogId(id)}/presentation-checks`, { presentation }, { signal }));
export const createManualCatalog = async (body: CreateManualCatalogBody, signal?: AbortSignal) => readCatalogSave(await api.post<unknown>("/api/forms/catalogs", body, { signal }), body.items.filter(item => item.itemId === null).map(item => item.localId), undefined, undefined, body.fields?.filter(field => field.id === null).map(field => field.localId) ?? []);
export const updateManualCatalog = async (id: string, body: UpdateManualCatalogBody, signal?: AbortSignal) => readCatalogSave(await api.put<unknown>(`/api/forms/catalogs/${catalogId(id)}`, body, { signal }), body.items.filter(item => item.itemId === null).map(item => item.localId), id, body.expectedRevision, body.fields?.filter(field => field.id === null).map(field => field.localId) ?? []);
export const deleteCatalog = (id: string, expectedRevision: number, signal?: AbortSignal) => api.delete<void>(`/api/forms/catalogs/${catalogId(id)}`, { body: JSON.stringify({ expectedRevision }), signal });

/// The fields the server orders the list by (OT1-C); `kind` and `state` follow their circuit, not their text.
export type CatalogSortField = "name" | "kind" | "revision" | "optionsCount" | "usageCount" | "state";
export interface CatalogListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly sort?: CatalogSortField | `-${CatalogSortField}`;
  readonly kind?: "Manual" | "Filters" | "External";
  readonly state?: "Active" | "Inactive" | "Unavailable";
  /// CP1-A: a folder with its subfolders, or the catalogs without one; never both.
  readonly folderId?: string;
  readonly withoutFolder?: true;
}
export async function fetchCatalogPage(query: CatalogListQuery, signal?: AbortSignal) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return readCatalogPage(await api.get<unknown>(`/api/forms/catalogs?${params}`, { signal }));
}

/** «Completar con …» (CA1): which registry completes this catalog and its tax-id field, or null when none does (the button does not go). */
export async function fetchCatalogLookup(id: string, signal?: AbortSignal) {
  try {
    return readCatalogLookup(await api.get<unknown>(`/api/forms/catalogs/${catalogId(id)}/lookup`, { signal, cache: "no-store" }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.code === "Forms.Catalog.LookupUnavailable") return null;
    throw error;
  }
}
/** Asks the registry for a tax id as it was typed: nothing is saved, the option is filled and saved as always. */
export const lookupCatalogParty = async (id: string, taxId: string, signal?: AbortSignal) =>
  readCatalogLookupResult(await api.post<unknown>(`/api/forms/catalogs/${catalogId(id)}/lookup`, { taxId }, { signal, cache: "no-store" }));

export interface CatalogFilterSamplesQuery { readonly page: number; readonly pageSize: number; readonly search?: string; readonly sort?: "name" | "-name" }
export interface FiltersCatalogBody { readonly name: Readonly<Partial<Record<FormCulture, string>>>; readonly description: Readonly<Partial<Record<FormCulture, string>>>; readonly filters: CatalogFiltersBody; readonly requestId?: string }
export interface CatalogFilterPreviewBody { readonly sampleUserId: string; readonly filters: CatalogFiltersBody }
/** The columns of a Filters catalog, with the roles to filter by. */
export async function fetchCatalogFilterOptions(signal?: AbortSignal) {
  return readCatalogFilterOptions(await api.get<unknown>("/api/forms/catalog-filter-options", { signal }));
}
/** A page of the people to try a Filters catalog as, only for whoever manages catalogs. */
export async function fetchCatalogFilterSamples(query: CatalogFilterSamplesQuery, signal?: AbortSignal) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return readCatalogFilterSamples(await api.get<unknown>(`/api/forms/catalog-filter-samples?${params}`, { signal }));
}
export const previewCatalogFilters = async (body: CatalogFilterPreviewBody, signal?: AbortSignal) => readCatalogFilterPreview(await api.post<unknown>("/api/forms/catalog-previews", body, { signal }));
export const createFiltersCatalog = async (body: FiltersCatalogBody, signal?: AbortSignal) => readCatalogFiltersSave(await api.post<unknown>("/api/forms/catalogs/filters", body, { signal }));
export const updateFiltersCatalog = async (id: string, body: FiltersCatalogBody & { readonly expectedRevision: number; readonly isActive?: boolean }, signal?: AbortSignal) => readCatalogFiltersSave(await api.put<unknown>(`/api/forms/catalogs/${catalogId(id)}/filters`, body, { signal }), id, body.expectedRevision);

export interface ApproveCatalogProposalBody {
  readonly expectedRevision: number; readonly name: Readonly<Record<string, string>>;
  readonly description: Readonly<Record<string, string>>; readonly filters: CatalogFiltersBody; readonly sampleUserId: string;
}
export async function approveCatalogProposal(id: string, body: ApproveCatalogProposalBody, signal?: AbortSignal) {
  const saved = readCatalogFiltersSave(await api.post<unknown>("/api/forms/catalogs/" + catalogId(id) + "/proposal/approve", body, { signal }), id, body.expectedRevision);
  if (saved.catalog.revision !== body.expectedRevision + 1 || saved.catalog.proposal?.state !== "Approved") throw new UnsupportedCatalogResponse();
  return saved;
}
// A Manual proposal is edited like any Manual catalog: approving only activates it, with its options and fields as they are.
export async function approveManualCatalogProposal(id: string, expectedRevision: number, signal?: AbortSignal) {
  const saved = readCatalogSave(await api.post<unknown>("/api/forms/catalogs/" + catalogId(id) + "/proposal/approve", { expectedRevision }, { signal }), [], id, expectedRevision);
  if (saved.catalog.kind !== "Manual" || saved.catalog.revision !== expectedRevision + 1 || saved.catalog.proposal?.state !== "Approved" || !saved.catalog.isActive) throw new UnsupportedCatalogResponse();
  return saved;
}
export async function discardCatalogProposal(id: string, expectedRevision: number, signal?: AbortSignal) {
  const discarded = readCatalog(await api.post<unknown>("/api/forms/catalogs/" + catalogId(id) + "/proposal/discard", { expectedRevision }, { signal }), id);
  if (discarded.revision !== expectedRevision + 1 || discarded.proposal?.state !== "Discarded") throw new UnsupportedCatalogResponse();
  return discarded;
}
