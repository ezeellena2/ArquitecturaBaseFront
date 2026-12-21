import { useState } from "react";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { checkCatalogPresentation, fetchCatalog, fetchCatalogItems, fetchCatalogLookup, fetchCatalogPage, type CatalogItemsQuery, type CatalogListQuery, fetchCatalogFilterOptions, fetchCatalogFilterSamples, type CatalogFilterSamplesQuery } from "../api/catalogs";
import type { CatalogPresentation } from "../api/catalogResponse";
import type { CatalogReadScope } from "./useCatalogDraftEditor";
import { useUnobservedQueryCleanup } from "./useUnobservedQueryCleanup";

export const catalogActorKey = (actorId: string | null) => ["form-catalogs", actorId] as const;
export const catalogScopeKey = (scope: CatalogReadScope) => [...catalogActorKey(scope.actorId), [...new Set(scope.permissions)].sort().join(","), scope.culture] as const;
const canRead = (scope: CatalogReadScope) => scope.actorId !== null && scope.permissions.includes("formcatalogs.read");
// The detail checks the presentation over every option and a page of options is the baseline of the editor: going back to the
// window does not read them again (R7). Mounting again, another page or search, saving and «Volver a leer» do.
export function useCatalogDetail(scope: CatalogReadScope, id: string, errorOwner: "local" | "global" = "local") {
  const key = [...catalogScopeKey(scope), "detail", id] as const;
  useUnobservedQueryCleanup(key);
  return useQuery({ queryKey: key, queryFn: ({ signal }) => fetchCatalog(id, signal), enabled: canRead(scope) && id !== "", staleTime: 0, gcTime: 0,
    refetchOnWindowFocus: false, meta: { errorOwner } });
}
/** The names of several catalogs, read like their detail: the questions a list can depend on say what they choose from (CW7). */
export function useCatalogNames(scope: CatalogReadScope, ids: readonly string[]): Readonly<Record<string, Readonly<Record<string, string>>>> {
  return useQueries({
    queries: [...new Set(ids)].map(id => ({ queryKey: [...catalogScopeKey(scope), "detail", id] as const, queryFn: ({ signal }: { signal: AbortSignal }) => fetchCatalog(id, signal),
      enabled: canRead(scope) && id !== "", staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, meta: { errorOwner: "local" as const } })),
    combine: results => Object.fromEntries(results.flatMap(result => result.data ? [[result.data.id, result.data.name]] : [])),
  });
}
export function useCatalogItems(scope: CatalogReadScope, id: string, revision: number | null, query: CatalogItemsQuery, errorOwner: "local" | "global" = "local") {
  const root = [...catalogScopeKey(scope), "items", id, revision] as const;
  useUnobservedQueryCleanup(root);
  const owner = JSON.stringify(root);
  // Another page, size or search of the same revision keeps the rows on screen until the next ones arrive. Another revision
  // does not: the editor takes each page it reads as the baseline of that revision.
  return useQuery({ queryKey: [...root, query], queryFn: ({ signal }) => fetchCatalogItems(id, query, signal), enabled: canRead(scope) && id !== "" && revision !== null,
    placeholderData: (previous, previousQuery) => JSON.stringify(previousQuery?.queryKey.slice(0, root.length)) === owner ? keepPreviousData(previous) : undefined,
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, meta: { errorOwner } });
}
export function useCatalogOpeningItems(scope: CatalogReadScope, id: string, query: CatalogItemsQuery) {
  const key = [...catalogScopeKey(scope), "opening-items", id, query] as const;
  useUnobservedQueryCleanup(key);
  return useQuery({
    queryKey: key, queryFn: ({ signal }) => fetchCatalogItems(id, { ...query, includeRevision: true }, signal),
    enabled: canRead(scope) && id !== "", staleTime: Infinity, gcTime: 0, retry: false, meta: { errorOwner: "local" },
  });
}
export function useCatalogItemsById(scope: CatalogReadScope, id: string, itemIds: readonly string[], errorOwner: "local" | "global" = "global") {
  const root = [...catalogScopeKey(scope), "items-by-id", id, itemIds] as const;
  useUnobservedQueryCleanup(root);
  return useQuery({ queryKey: root, queryFn: ({ signal }) => fetchCatalogItems(id, { page: 1, pageSize: itemIds.length, ids: itemIds }, signal), enabled: canRead(scope) && id !== "" && itemIds.length > 0, staleTime: 0, gcTime: 0, meta: { errorOwner } });
}
// «Completar con …» (CA1): which registry completes the catalog, or null. Only whoever manages catalogs asks; a failed read leaves
// the option without the button, to complete by hand as always.
export function useCatalogLookup(scope: CatalogReadScope, id: string) {
  const key = [...catalogScopeKey(scope), "lookup", id] as const;
  useUnobservedQueryCleanup(key);
  return useQuery({ queryKey: key, queryFn: ({ signal }) => fetchCatalogLookup(id, signal), enabled: canRead(scope) && scope.permissions.includes("formcatalogs.manage") && id !== "",
    retry: false, gcTime: 0, meta: { errorOwner: "local" } });
}
// The server's length check of a question's own presentation over every active option of the catalog revision.
export function useCatalogPresentationCheck(scope: CatalogReadScope, id: string, revision: number | null, presentation: CatalogPresentation | null) {
  const root = [...catalogScopeKey(scope), "presentation-check", id, revision] as const;
  useUnobservedQueryCleanup(root);
  return useQuery({ queryKey: [...root, JSON.stringify(presentation)], queryFn: ({ signal }) => checkCatalogPresentation(id, presentation!, signal), enabled: canRead(scope) && id !== "" && revision !== null && presentation !== null, gcTime: 0, meta: { errorOwner: "local" } });
}

export function useCatalogPage(scope: CatalogReadScope, query: CatalogListQuery, errorOwner: "local" | "global" = "local", enabled = true) {
  const root = [...catalogScopeKey(scope), "list"] as const;
  useUnobservedQueryCleanup(root);
  const owner = JSON.stringify(root);
  const [lastLoaded, setLastLoaded] = useState<{ owner: string; data: Awaited<ReturnType<typeof fetchCatalogPage>> } | null>(null);
  const list = useQuery({ queryKey: [...root, query], queryFn: ({ signal }) => fetchCatalogPage(query, signal), enabled: enabled && canRead(scope),
    placeholderData: (previous, previousQuery) => JSON.stringify(previousQuery?.queryKey.slice(0, root.length)) === owner ? keepPreviousData(previous) : undefined,
    gcTime: 0, meta: { errorOwner } });
  if (list.data && !list.isPlaceholderData && (lastLoaded?.owner !== owner || lastLoaded.data !== list.data)) setLastLoaded({ owner, data: list.data });
  return { ...list, data: list.data ?? (lastLoaded?.owner === owner ? lastLoaded.data : undefined) };
}

/** The columns of a Filters catalog, which its editor needs as it mounts. */
export function useCatalogFilterOptions(scope: CatalogReadScope) {
  const key = [...catalogScopeKey(scope), "filter-options"] as const;
  useUnobservedQueryCleanup(key);
  return useQuery({ queryKey: key, queryFn: ({ signal }) => fetchCatalogFilterOptions(signal), enabled: canRead(scope), gcTime: 0, meta: { errorOwner: "local" } });
}
/**
 * The people to try a Filters catalog as, a page at a time and only while their list is open (`enabled`, R5); only whoever
 * manages catalogs reads them. Another page or search of the same owner keeps the previous one in sight while it arrives.
 */
export function useCatalogFilterSamples(scope: CatalogReadScope, query: CatalogFilterSamplesQuery, enabled: boolean) {
  const root = [...catalogScopeKey(scope), "filter-samples"] as const;
  useUnobservedQueryCleanup(root);
  const owner = JSON.stringify(root);
  return useQuery({ queryKey: [...root, query], queryFn: ({ signal }) => fetchCatalogFilterSamples(query, signal),
    enabled: enabled && canRead(scope) && scope.permissions.includes("formcatalogs.manage"),
    placeholderData: (previous, previousQuery) => JSON.stringify(previousQuery?.queryKey.slice(0, root.length)) === owner ? keepPreviousData(previous) : undefined,
    gcTime: 0, meta: { errorOwner: "local" } });
}
