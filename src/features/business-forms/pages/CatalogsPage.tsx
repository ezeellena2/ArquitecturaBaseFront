import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { assistantDraftState, canAskAssistant } from "@/shared/hooks/assistantDraftState";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useFilters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { useQueryUpdate } from "@/shared/hooks/useQueryUpdate";
import { toggledSort } from "@/shared/lib/sort";
import { Button } from "@/shared/ui/button";
import { Fab } from "@/shared/ui/Fab";
import { FilterBar } from "@/shared/ui/FilterBar";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import type { CatalogListQuery } from "../api/catalogs";
import { catalogOriginKey } from "../catalogOrigin";
import { CatalogListTable } from "../components/CatalogListTable";
import { CatalogDeletionDialog } from "../components/CatalogDeletionDialog";
import { catalogListColumns, type CatalogListActions } from "../components/catalogListColumns";
import { ItemFoldersDialog } from "../components/ItemFoldersDialog";
import { ItemIconDialog } from "../components/ItemIconDialog";
import { folderListQuery } from "../folderTree";
import { useFolderFilter } from "../hooks/useFolderFilter";
import { folderActorKey, useFolderEmpty, useListingFolders } from "../hooks/useFormFolders";
import { CatalogOriginDialog } from "../components/CatalogOriginDialog";
import { catalogActorKey, useCatalogPage } from "../hooks/useCatalogQueries";
import type { CatalogReadScope } from "../hooks/useCatalogDraftEditor";

const filterKeys = ["kind", "state"] as const;
const catalogStates = ["Active", "Inactive", "Unavailable"] as const;
const catalogKinds = ["Manual", "Filters", "External"] as const;
const sortFields = ["name", "-name", "kind", "-kind", "revision", "-revision", "optionsCount", "-optionsCount", "usageCount", "-usageCount", "state", "-state"] as const;
// Without an order chosen the server orders by name: it is a column, so its arrow shows and the first touch inverts it (OT1-C).
const usualSort = "name";
export function CatalogsPage() {
  const { t, i18n } = useTranslation("forms");
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const presentation = useSystemPresentation();
  const pagination = usePagination(presentation.data?.defaultPageSize, true, usualSort);
  const navigate = useNavigate();
  const phone = useMediaQuery("(width < 640px)");
  const filters = useFilters(filterKeys);
  const update = useQueryUpdate();
  const state = catalogStates.find(value => value === filters.values.state);
  const kind = catalogKinds.find(value => value === filters.values.kind);
  const [choosingOrigin, setChoosingOrigin] = useState(false);
  // CM3: the «Carpeta» filter of the address filters the listing, with its subfolders, before paging.
  const folders = useListingFolders("catalogs");
  const folderFilter = useFolderFilter(folders);
  const [foldersOf, setFoldersOf] = useState<{ id: string; name: string } | null>(null);
  const [iconOf, setIconOf] = useState<{ id: string; name: string; icon: string | null } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string; revision: number; itemsCount: number | null } | null>(null);
  const scope: CatalogReadScope = { actorId: pagination.ready ? user?.id ?? null : null, culture: i18n.language.startsWith("en") ? "en" : "es", permissions: user?.permissions ?? [] };
  const query: CatalogListQuery = { page: pagination.page, pageSize: pagination.pageSize, search: pagination.search, sort: sortFields.find(field => field === pagination.sort), kind, state, ...folderListQuery(folders.selection) };
  const list = useCatalogPage(scope, query);
  const hasFilters = !!query.search || kind !== undefined || state !== undefined;
  const folderEmpty = useFolderEmpty(folders, "catalogs", hasFilters);
  const visiblePage = list.data ? { ...list.data, items: list.data.items.map(row => ({ ...row, stateReason: row.state === "Unavailable" && row.stateReason ? t("catalogs.unavailableReason") : null })) } : undefined;
  const canManage = !!user?.permissions.includes("formcatalogs.manage");
  const rowActions: CatalogListActions = { canManage, onEdit: id => { void navigate("/catalogos/" + id); }, onViewUsage: id => { void navigate("/catalogos/" + id); },
    onFolders: row => setFoldersOf({ id: row.id, name: row.name }),
    onIcon: row => setIconOf({ id: row.id, name: row.name, icon: row.icon ?? null }),
    onDelete: row => { if (row.deletion?.canDelete) setDeleting({ id: row.id, name: row.name, revision: row.deletion.revision, itemsCount: row.deletion.itemsCount }); } };
  // The catalogs a module keeps (External) are a choice only when the server counts some, or when the address already chose them.
  const kindOptions = ["Manual", "Filters", ...(list.data?.filterCounts.byKind.external !== undefined || kind === "External" ? ["External"] as const : [])] as const;
  const feedbackId = `catalogs:list:${scope.actorId}:${scope.culture}`;
  useEffect(() => () => { dismissNotification(feedbackId); }, [feedbackId]);
  useEffect(() => {
    if (!list.error) { dismissNotification(feedbackId); return; }
    if (["cancelled", "session", "forbidden"].includes(errorFeedback(list.error).kind)) return;
    notify({ id: feedbackId, kind: "error", message: readErrorMessage(list.error, t) });
  }, [list.error, list.data, feedbackId, t]);
  if (!user?.permissions.includes("formcatalogs.read") || (list.error instanceof ApiError && list.error.status === 403)) return <ForbiddenPage title={t("catalogs.title")} />;
  // «Armar con la IA» goes before «Nuevo catálogo» and opens Home with the request begun (IA4).
  const assistant = canManage && canAskAssistant(presentation.data?.installedFeatures, user?.permissions)
    ? <Button asChild variant="outline"><Link to="/" state={assistantDraftState(t("assistantProposals.entries.catalog"))}>{t("assistantProposals.entries.label")}</Link></Button> : null;
  const newAction = canManage ? <>{assistant}<Button type="button" onClick={() => setChoosingOrigin(true)}>{t("catalogs.new")}</Button></> : undefined;
  // On the phone creating is the round + over the listing (2026-12-07).
  return <Page title={t("catalogs.title")} actions={phone ? assistant : newAction}>
    <FilterBar search={{ value: query.search ?? "", onChange: pagination.setSearch, label: t("catalogs.search") }}
      onClear={() => update({ search: undefined, kind: undefined, state: undefined, carpeta: undefined, page: undefined })}
      filters={[{
        key: "kind", label: t("catalogs.columns.origin"), any: t("all"), pinned: true, value: kind ? [kind] : [],
        options: kindOptions.map(value => ({ id: value, label: t(catalogOriginKey(value)) })), onChange: ([id]) => filters.setFilter("kind", id),
      }, {
        key: "state", label: t("catalogs.columns.state"), any: t("catalogs.allStates"), pinned: true, value: state ? [state] : [],
        options: catalogStates.map(value => ({ id: value, label: t("catalogs.state." + value) })), onChange: ([id]) => filters.setFilter("state", id),
      }, folderFilter]}
      sort={{ columns: catalogListColumns(t, rowActions), value: query.sort ?? usualSort, onChange: pagination.setSort }} />
    <CatalogListTable {...rowActions} page={visiblePage} loading={list.isPending} refreshing={list.isPlaceholderData} error={list.error ? t("catalogs.loadFailed") : undefined}
      onRetry={() => { void list.refetch(); }} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize}
      sort={query.sort ?? usualSort}
      // From the order shown: an old order by origin, left out of the request, does not count for the first touch.
      onSortChange={(field, kind) => pagination.setSort(toggledSort(query.sort ?? usualSort, field, kind))} hasFilters={hasFilters}
      emptyTitle={folderEmpty?.title}
      emptyAction={folderEmpty?.searchAll ? <div className="flex flex-wrap justify-center gap-2"><Button type="button" variant="outline" onClick={folderEmpty.searchAll.run}>{folderEmpty.searchAll.label}</Button><Button type="button" variant="outline" onClick={filters.clear}>{t("clearFilters")}</Button></div>
        : folderEmpty ? undefined : hasFilters ? <Button type="button" variant="outline" onClick={filters.clear}>{t("clearFilters")}</Button> : newAction} />
    {canManage && phone ? <Fab label={t("catalogs.new")} onClick={() => setChoosingOrigin(true)} /> : null}
    {foldersOf && canManage ? <ItemFoldersDialog kind="catalogs" id={foldersOf.id} name={foldersOf.name} onClose={() => setFoldersOf(null)} /> : null}
    {iconOf && canManage ? <ItemIconDialog kind="catalogs" {...iconOf} onClose={() => setIconOf(null)} /> : null}
    {deleting && canManage ? <CatalogDeletionDialog id={deleting.id} name={deleting.name} revision={deleting.revision} itemsCount={deleting.itemsCount} scope={scope}
      onChanged={() => { void queryClient.invalidateQueries({ queryKey: catalogActorKey(scope.actorId) }); }}
      onDeleted={() => { void queryClient.invalidateQueries({ queryKey: catalogActorKey(scope.actorId) }); void queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }); }}
      onClose={() => setDeleting(null)} /> : null}
    {choosingOrigin && canManage ? <CatalogOriginDialog onOpenChange={setChoosingOrigin} onSelect={(origin, valueType) => { void navigate(origin === "Filters" ? "/catalogos/nuevo?kind=Filters" : "/catalogos/nuevo" + (valueType === "Text" ? "" : "?valueType=" + valueType)); }} /> : null}
  </Page>;
}
