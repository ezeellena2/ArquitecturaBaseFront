
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser, currentUserQueryKeyRoot } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useFilters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataTable } from "@/shared/ui/DataTable";
import { Fab } from "@/shared/ui/Fab";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import {
  deleteExternalDatabase, externalDatabaseKey, externalDatabaseSettings, externalDatabasesKey, externalDatabasesListKey,
  fetchExternalDatabases, testExternalDatabase, updateExternalDatabase, type ExternalDatabase,
} from "../api/externalDatabases";
import { ExternalDatabaseDialog } from "../components/ExternalDatabaseDialog";
import { ExternalDatabaseCards, ExternalDatabaseFilters } from "../components/ExternalDatabaseList";
import { databaseActionControlId, databaseRowActions, externalDatabaseColumns } from "../columns";
import { testFailureReason } from "../errors";

const defaultSort = "name";
const listingNotice = "external-databases:list";
const externalDatabaseFilterKeys = ["status"] as const;

export function ExternalDatabasesPage() {
  const { t, i18n } = useTranslation(["externalDatabases", "common"]);
  const { data: user } = useCurrentUser();
  const { has } = usePermissions();
  const canManage = has("externaldatabases.manage");
  const phone = useMediaQuery("(width < 640px)");
  const client = useQueryClient();
  const presentation = useSystemPresentation();
  const { page, pageSize, sort = defaultSort, search, ready, setPage, setPageSize, setSearch, setSort, toggleSort } =
    usePagination(presentation.data?.defaultPageSize, presentation.isPending, defaultSort);
  const filters = useFilters(externalDatabaseFilterKeys);
  const status = filters.values.status;
  const query = { page, pageSize, sort, search, status };
  const { data, error, isLoading, isPlaceholderData, refetch } = useQuery({
    queryKey: externalDatabasesKey(query),
    queryFn: ({ signal }) => fetchExternalDatabases(query, signal),
    enabled: ready,
    placeholderData: keepPreviousData,
    meta: { errorOwner: "local" },
  });

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ExternalDatabase>();
  const [deleting, setDeleting] = useState<ExternalDatabase>();
  const [deleteConflicts, setDeleteConflicts] = useState<string[]>([]);
  const addButton = useRef<HTMLButtonElement>(null);
  type RowFocus = { controlId: string; action: "status" | "test"; list: typeof data; previousSubmission: number };
  const [rowFocus, setRowFocus] = useState<RowFocus>();
  const handledRowFocus = useRef<RowFocus>(undefined);
  const testWait = useCountdown(0);
  const waitText = useWaitText("long");
  const hasData = data !== undefined;
  const loadError = t("notice.load");

  useEffect(() => {
    if (error && errorFeedback(error).kind === "error") {
      notify({
        id: listingNotice, kind: "error", message: hasData ? t("notice.refresh") : loadError,
        description: readErrorMessage(error, t),
      });
    } else {
      dismissNotification(listingNotice);
    }
  }, [error, hasData, loadError, t]);
  useEffect(() => () => { dismissNotification(listingNotice); }, []);
  useEffect(() => {
    if (!data || isPlaceholderData || error) return;
    const lastPage = Math.max(1, data.totalPages);
    if (page > lastPage) setPage(lastPage);
  }, [data, error, isPlaceholderData, page, setPage]);

  async function refresh(result?: ExternalDatabase) {
    if (result) client.setQueryData(externalDatabaseKey(result.id), result);
    await client.invalidateQueries({ queryKey: externalDatabasesListKey });
  }

  function actionError(error: unknown, row: ExternalDatabase, operation: "status" | "delete" | "test") {
    const feedback = errorFeedback(error, { writing: true });
    if (feedback.kind === "forbidden") {
      void client.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
      return;
    }
    if (feedback.kind === "wait" && operation === "test") {
      const seconds = Math.max(1, Math.ceil(feedback.retryAfterSeconds ?? 30));
      testWait.restart(seconds);
      notify({ id: `external-databases:test:${row.id}`, kind: "error", message: t("notice.testRateLimited"),
        description: t("actions.testWait", { wait: waitText(seconds) }) });
      return;
    }
    if (["session", "cancelled"].includes(feedback.kind)) return;
    if (feedback.kind === "uncertain" || (error instanceof ApiError && [404, 409].includes(error.status))) void refresh();
    notify({
      id: `external-databases:${operation}:${row.id}`, kind: "error",
      message: operationalErrorMessage(error, t),
    });
  }

  const testing = useMutation({
    mutationFn: (row: ExternalDatabase) => testExternalDatabase(row.id),
    onSuccess: async (result) => {
      const id = `external-databases:test:${result.id}`;
      if (result.lastTestStatus === "Succeeded") {
        notify({ id, kind: "success", message: t("notice.responded", { name: result.name, latency: result.lastTestLatencyMs }), description: t("notice.onlyReads") });
      } else {
        notify({ id, kind: "error", message: t("notice.testFailed", { name: result.name }),
          description: t(`testFailure.${testFailureReason(result.lastTestErrorCode)}.detail`) });
      }
      await refresh(result);
    },
    onError: (error, row) => actionError(error, row, "test"),
  });

  const toggling = useMutation({
    mutationFn: (row: ExternalDatabase) => updateExternalDatabase(row.id, {
      ...externalDatabaseSettings(row), isEnabled: !row.isEnabled, password: null, serverCertificate: null,
    }, row.revision),
    onSuccess: async (result) => {
      await refresh(result);
      notify({ id: `external-databases:status:${result.id}`, kind: "success",
        message: t(result.isEnabled ? "notice.activated" : "notice.paused", { name: result.name }) });
    },
    onError: (error, row) => actionError(error, row, "status"),
  });

  const removal = useMutation({
    mutationFn: (row: ExternalDatabase) => deleteExternalDatabase(row.id, row.revision),
    onSuccess: async (_, row) => {
      setDeleteConflicts(ids => ids.filter(id => id !== row.id));
      client.removeQueries({ queryKey: externalDatabaseKey(row.id) });
      await refresh();
      notify({ id: `external-databases:delete:${row.id}`, kind: "success", message: t("notice.deleted", { name: row.name }) });
    },
    onError: (error, row) => {
      if (error instanceof ApiError && error.status === 409) {
        setDeleteConflicts(ids => ids.includes(row.id) ? ids : [...ids, row.id]);
      }
      actionError(error, row, "delete");
    },
  });

  useLayoutEffect(() => {
    if (!rowFocus || handledRowFocus.current === rowFocus) return;
    const outcome = rowFocus.action === "test" ? testing.status : toggling.status;
    const submission = rowFocus.action === "test" ? testing.submittedAt : toggling.submittedAt;
    if (submission === rowFocus.previousSubmission) return;
    if (outcome !== "error" && (outcome !== "success" || (rowFocus.list === data && !error))) return;
    handledRowFocus.current = rowFocus;
    if (document.activeElement === document.body) {
      (document.getElementById(rowFocus.controlId) ?? addButton.current)?.focus();
    }
  }, [data, error, rowFocus, testing.status, testing.submittedAt, toggling.status, toggling.submittedAt]);

  function rememberRowFocus(row: ExternalDatabase, action: "status" | "test") {
    const controlId = databaseActionControlId(row.id, action);
    const previousSubmission = action === "test" ? testing.submittedAt : toggling.submittedAt;
    setRowFocus(document.activeElement?.id === controlId ? { controlId, action, list: data, previousSubmission } : undefined);
  }

  if (error instanceof ApiError && error.status === 403) return <ForbiddenPage title={t("title")} />;

  const actions = canManage ? {
    test: (row: ExternalDatabase) => { rememberRowFocus(row, "test"); testing.mutate(row); },
    edit: setEditing,
    toggle: (row: ExternalDatabase) => { rememberRowFocus(row, "status"); toggling.mutate(row); },
    remove: setDeleting,
    testingId: testing.isPending ? testing.variables.id : undefined,
    toggleId: toggling.isPending ? toggling.variables.id : undefined,
    waitReason: testWait.isRunning ? t("actions.testWait", { wait: waitText(testWait.seconds) }) : undefined,
  } : undefined;
  const columns = externalDatabaseColumns(t, i18n.language, user?.timeZoneId);
  if (actions) columns.push({
    id: "actions", header: t("columns.actions"), align: "right", sortable: false,
    cell: row => databaseRowActions(row, t, actions),
  });
  const rows = data?.items ?? [];
  const titleKey = search && status ? "empty.filtered" : search ? "empty.search" : status ? "empty.status" : "empty.initial";
  const addLabel = t("actions.add");
  const startCreating = () => setCreating(true);
  const pager = data && data.totalCount > 0 && data.page <= data.totalPages ? (
    <Pagination page={data.page} pageSize={data.pageSize} totalCount={data.totalCount} totalPages={data.totalPages}
      hasPrevious={data.hasPrevious} hasNext={data.hasNext} onPageChange={setPage} onPageSizeChange={setPageSize} />
  ) : null;

  return (
    <Page title={t("title")} actions={canManage && !phone ? <Button ref={addButton} type="button" onClick={startCreating}>{addLabel}</Button> : undefined}>
      <div className={phone && canManage ? "pb-18" : undefined}>
        <ExternalDatabaseFilters filters={filters} search={search ?? ""} onSearchChange={setSearch} columns={columns} sort={sort} onSortChange={setSort} phone={phone} />
        {phone && rows.length > 0 ? (
          <div className="grid gap-4">
            <ExternalDatabaseCards rows={rows} columns={columns} actions={actions} refreshing={isPlaceholderData} />
            {pager}
          </div>
        ) : (
          <Surface>
            <DataTable columns={columns} rows={rows} rowKey={row => row.id} isLoading={isLoading || !ready}
              loadingRows={3} keepHeaderWhenEmpty={!phone} hasData={hasData} refreshing={isPlaceholderData}
              sort={sort} onSortChange={phone ? undefined : toggleSort} error={error ? loadError : undefined}
              scrollLabel={t("title")}
              onRetry={() => { dismissNotification(listingNotice); void refetch(); }} emptyTitle={t(titleKey)}
              emptyAction={search || status ? <Button type="button" variant="outline" onClick={filters.clear}>{t("filters.clear")}</Button> : undefined} />
            {pager}
          </Surface>
        )}
      </div>
      {canManage && phone ? <Fab ref={addButton} label={addLabel} onClick={startCreating} /> : null}
      {canManage && creating ? <ExternalDatabaseDialog onClose={() => setCreating(false)} /> : null}
      {canManage && editing ? <ExternalDatabaseDialog key={editing.id} connection={editing} focusFallback={addButton} onClose={() => setEditing(undefined)} /> : null}
      {canManage && deleting ? (
        <ConfirmDialog open onOpenChange={open => { if (!open) setDeleting(undefined); }}
          title={t("delete.title", { name: deleting.name })} confirmLabel={t("actions.delete")}
          description={deleteConflicts.includes(deleting.id)
            ? t("delete.changedDestination", {
              host: deleting.host.includes(":") ? `[${deleting.host}]` : deleting.host,
              port: String(deleting.port), database: deleting.databaseName,
            })
            : t("delete.description")}
          destructive pending={removal.isPending} pendingLabel={t("actions.deleting")} focusFallback={addButton}
          onConfirm={() => removal.mutate(deleting, { onSettled: () => setDeleting(undefined) })} />
      ) : null}
    </Page>
  );
}
