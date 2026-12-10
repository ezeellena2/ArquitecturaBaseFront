import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { ApiError } from "@/shared/api/ApiError";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useFilters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { formatNumber } from "@/shared/lib/numberFormat";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataList } from "@/shared/ui/DataList";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { Fab } from "@/shared/ui/Fab";
import { FilterBar } from "@/shared/ui/FilterBar";
import { FilterChip } from "@/shared/ui/FilterChip";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { CheckIcon, PencilIcon, PowerIcon, RefreshIcon, TrashIcon } from "@/shared/ui/icons";
import { Page } from "@/shared/ui/Page";
import { Pagination } from "@/shared/ui/Pagination";
import { Picker } from "@/shared/ui/Picker";
import { RowActions } from "@/shared/ui/RowActions";
import { SearchInput } from "@/shared/ui/SearchInput";
import { SortMenu } from "@/shared/ui/SortMenu";
import { Surface } from "@/shared/ui/Surface";
import { mcpListQuery, mcpListRoute, type McpConnection } from "../api/mcp";
import { McpAddress, McpChecked, McpConnectionState, McpQuota } from "../components/McpConnectionCells";
import { McpConnectionDialog } from "../components/McpConnectionDialog";
import { useMcpConnectionActions, useMcpReadNotice } from "../useMcpConnections";

const filterKeys = ["status"] as const;
const statuses = ["active", "paused"] as const;
const defaultSort = "name";
const sortFields = ["name", "url", "authMode", "isEnabled", "enabledToolCount", "lastDiscoveredAtUtc"];

export function McpConnectionsPage() {
  const { t, i18n } = useTranslation(["mcp", "common"]);
  const { data: user } = useCurrentUser();
  const canManage = usePermissions().has("mcp.manage");
  const phone = useMediaQuery("(width < 640px)");
  const narrow = useMediaQuery("(width < 360px)");
  const location = useLocation();
  const navigate = useNavigate();
  const presentation = useSystemPresentation();
  const pagination = usePagination(presentation.data?.defaultPageSize, presentation.isPending, defaultSort);
  const { page, pageSize, search, ready, setPage, setPageSize, setSearch, setSort, toggleSort } = pagination;
  const sort = sortFields.includes(pagination.sort?.replace(/^-/, "") ?? "") ? pagination.sort! : defaultSort;
  const filters = useFilters(filterKeys);
  const status = statuses.find(value => value === filters.values.status);
  const { data, error, isLoading, isPlaceholderData, refetch } = useQuery({
    ...mcpListQuery({ page, pageSize, search, status, sort }),
    enabled: ready,
    placeholderData: keepPreviousData,
    meta: { errorOwner: "local" },
  });
  const listing = data?.connections;
  const listNotice = t(data ? "notice.refresh" : "notice.load");
  useMcpReadNotice("mcp:list", listNotice, error);
  useEffect(() => {
    if (!listing || isPlaceholderData || error) return;
    const lastPage = Math.max(1, listing.totalPages);
    if (page > lastPage) setPage(lastPage);
  }, [error, isPlaceholderData, listing, page, setPage]);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<McpConnection>();
  const [deleting, setDeleting] = useState<McpConnection>();
  const addButton = useRef<HTMLButtonElement>(null);
  const actions = useMcpConnectionActions();
  if (error instanceof ApiError && error.status === 403) return <ForbiddenPage title={t("title")} />;

  const detailLink = (row: McpConnection) => (
    <Link to={`${mcpListRoute}/${row.id}`} state={{ listSearch: location.search }}
      className="font-medium text-[var(--color-brand-700)] underline-offset-4 hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">
      {row.name}
    </Link>
  );
  const columns: Column<McpConnection>[] = [
    { id: "name", header: t("columns.name"), sortable: true, sortKind: "text", cell: detailLink },
    { id: "url", header: t("columns.url"), sortable: true, sortKind: "text", cell: row => <McpAddress url={row.url} /> },
    { id: "authMode", header: t("columns.authMode"), sortable: true, sortKind: "text", cell: row => t(`auth.${row.authMode}`) },
    { id: "isEnabled", header: t("columns.isEnabled"), sortable: true, sortKind: "yesNo", cell: row => <McpConnectionState enabled={row.isEnabled} /> },
    { id: "enabledToolCount", header: t("columns.enabledToolCount"), sortable: true, sortKind: "number", numeric: true,
      cell: row => formatNumber(row.enabledToolCount, i18n.language) },
    { id: "lastDiscoveredAtUtc", header: t("columns.lastDiscoveredAtUtc"), sortable: true, sortKind: "date",
      cell: row => <McpChecked connection={row} language={i18n.language} zone={user?.timeZoneId} /> },
  ];
  const rowActions = (row: McpConnection) => {
    const discovering = actions.discovery.isPending && actions.discovery.variables.id === row.id;
    const toggling = actions.toggle.isPending && actions.toggle.variables.id === row.id;
    const discoveryReason = actions.waiting ? t("discovery.wait", { wait: actions.waiting })
      : actions.discovery.isPending && !discovering ? t("discovery.other") : undefined;
    return <RowActions size={phone ? "touch" : "default"} actions={[
      { label: t(discovering ? "actions.discovering" : "actions.discover"), accessibleName: t("actions.discoverOf", { name: row.name }),
        icon: RefreshIcon, pending: discovering, disabledReason: discoveryReason, disabled: toggling,
        onSelect: () => actions.startDiscovery(row) },
      { label: t("actions.edit"), accessibleName: t("actions.editOf", { name: row.name }), icon: PencilIcon,
        disabled: discovering || toggling, onSelect: () => setEditing(row) },
      { label: t(row.isEnabled ? "actions.pause" : "actions.activate"),
        accessibleName: t(row.isEnabled ? "actions.pauseOf" : "actions.activateOf", { name: row.name }),
        icon: row.isEnabled ? PowerIcon : CheckIcon, pending: toggling, disabled: actions.toggle.isPending || discovering,
        onSelect: () => actions.toggle.mutate(row) },
      { label: t("actions.delete"), accessibleName: t("actions.deleteOf", { name: row.name }), icon: TrashIcon,
        destructive: true, disabled: discovering || toggling, onSelect: () => setDeleting(row) },
    ]} />;
  };
  const tableColumns: Column<McpConnection>[] = canManage
    ? [...columns, { id: "actions", header: t("columns.actions"), sortable: false, align: "right", cell: rowActions }]
    : columns;
  const rows = listing?.items ?? [];
  const addLabel = t("actions.add");
  const filtered = !!search || !!status;
  const pager = listing && listing.totalCount > 0 && listing.page <= listing.totalPages ? (
    <Pagination page={listing.page} pageSize={listing.pageSize} totalCount={listing.totalCount} totalPages={listing.totalPages}
      hasPrevious={listing.hasPrevious} hasNext={listing.hasNext} onPageChange={setPage} onPageSizeChange={setPageSize} />
  ) : null;

  return (
    <Page title={t("title")} status={data || !error ? <McpQuota count={data?.enabledToolCount} limit={data?.toolLimit} /> : undefined}
      actions={canManage && !phone ? <Button ref={addButton} onClick={() => setCreating(true)}>{addLabel}</Button> : undefined}>
      <div className={phone && canManage ? "pb-18" : undefined}>
        <FilterBar className="max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
          <div className="grid items-center gap-2 max-sm:grid-cols-2 sm:flex sm:flex-wrap">
            <div className="min-w-0 max-sm:col-span-2 sm:w-80 sm:max-w-full">
              <SearchInput value={search ?? ""} onChange={setSearch} label={t("search")} maxLength={100} withIcon size={phone ? "touch" : "default"} />
            </div>
            <Picker trigger="button" size={phone ? "touch" : "default"} label={t("filters.label")}
              first={{ id: "", label: t("filters.all"), short: narrow ? t("filters.allShort") : undefined }}
              options={statuses.map(id => ({ id, label: t(`filters.${id}`) }))}
              value={status ?? ""} onChange={value => filters.setFilter("status", value || undefined)}
              className="max-sm:w-full max-sm:min-w-0 max-sm:justify-between" />
            {filtered ? <div className="flex flex-wrap items-center gap-2 max-sm:order-last max-sm:col-span-2">
              {status ? <FilterChip removeLabel={t("filters.remove", { status: t(`filters.${status}`) })}
                onRemove={() => filters.setFilter("status", undefined)}>{t(`filters.${status}`)}</FilterChip> : null}
              <Button variant="muted-link" size="inline" onClick={filters.clear}>{t("filters.clear")}</Button>
            </div> : null}
            <SortMenu columns={tableColumns} sort={sort} onSortChange={setSort} compactOnPhone />
          </div>
        </FilterBar>
        {phone && rows.length ? (
          <div className="grid gap-4" aria-busy={isPlaceholderData || undefined}>
            {rows.map(row => <div key={row.id} inert={isPlaceholderData || undefined}>
              <Surface title={detailLink(row)} titleVariant="record" actions={canManage ? rowActions(row) : undefined}>
                <DataList flush refreshing={isPlaceholderData} items={columns.slice(1).map(column => ({
                  key: column.id, label: column.header, value: column.cell(row),
                }))} />
              </Surface>
            </div>)}
            {pager}
          </div>
        ) : (
          <Surface>
            <DataTable columns={tableColumns} rows={rows} rowKey={row => row.id} isLoading={isLoading || !ready}
              loadingRows={3} keepHeaderWhenEmpty={!phone} hasData={!!listing} refreshing={isPlaceholderData}
              sort={sort} onSortChange={phone ? undefined : toggleSort} error={error ? t("notice.load") : undefined}
              scrollLabel={t("title")} onRetry={() => void refetch()}
              emptyTitle={t(filtered ? "empty.filtered" : "empty.initial")}
              emptyAction={filtered ? <Button variant="outline" onClick={filters.clear}>{t("filters.clear")}</Button> : undefined} />
            {pager}
          </Surface>
        )}
      </div>
      {canManage && phone ? <Fab ref={addButton} label={addLabel} onClick={() => setCreating(true)} /> : null}
      {canManage && (creating || editing) ? <McpConnectionDialog connection={editing} focusFallback={addButton}
        onClose={() => { setCreating(false); setEditing(undefined); }}
        onSaved={creating ? result => { void navigate(`${mcpListRoute}/${result.id}`, { state: { listSearch: location.search } }); } : undefined} /> : null}
      {canManage && deleting ? <ConfirmDialog open onOpenChange={open => { if (!open) setDeleting(undefined); }}
        title={t("delete.title", { name: deleting.name })} description={t("delete.description")}
        confirmLabel={t("actions.delete")} destructive pending={actions.remove.isPending} pendingLabel={t("actions.deleting")}
        focusFallback={addButton} onConfirm={() => actions.remove.mutate(deleting, {
          onSuccess: () => { setDeleting(undefined); actions.forget(deleting.id); },
        })} /> : null}
    </Page>
  );
}
