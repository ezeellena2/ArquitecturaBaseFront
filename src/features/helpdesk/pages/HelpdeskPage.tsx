import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch, useNavigate, useSearchParams } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useFilters } from "@/shared/hooks/useFilters";
import { usePagination } from "@/shared/hooks/usePagination";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { Button } from "@/shared/ui/button";
import { DataTable } from "@/shared/ui/DataTable";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { fetchHelpdeskRequests, helpdeskQueryKeyRoot, helpdeskRequestFilterKeys, helpdeskRequestsQueryKey, refreshHelpdeskRequests } from "../api/helpdesk";
import { requestColumns } from "../columns";
import { NewRequestDialog } from "../components/NewRequestDialog";
import { RequestFilterBar } from "../components/RequestFilterBar";

/// The usual order, the most recent first: it is a column, so its arrow shows and the first touch inverts it (OT1-C).
const usualSort = "-createdAtUtc";
/// While a request is being sent, the list is read again with the interval of the workflow of a response, so its number shows
/// by itself (SO1); it stops when none is left.
const sendingRefetchMs = 2000;
/// «Míos» or «De todos»: a view, apart from the filters that take requests out.
const scopeKeys = ["scope"] as const;
/// Where Soporte lives; a request opens at `/soporte/<id>` (SO7-A).
const helpdeskPath = "/soporte";
/// The notice of a question to Jira that failed has one owner, this page: it retires it on leaving and when a later one answers.
const refreshNoticeId = "helpdesk:refresh";
/// The code of the backend when Jira does not answer: the notice is its text, which the server translates, with the code to report.
const jiraUnavailable = "Helpdesk.Sync.JiraUnavailable";
/// The column of the dot has no title in sight (SO7-A) and `DataTable` has no option for a title only for the screen reader: its
/// header, the first one, keeps «Novedad» for the reader in a transparent letter of one pixel, so the column keeps the width of
/// the dot. A letter of size zero or a hidden header would take the title from the reader.
const newsHeaderOutOfSight = "contents [&_thead_th:first-child]:text-[length:1px] [&_thead_th:first-child]:text-transparent";

/// «Actualizar» (SO7-A): asks the support's Jira what changed and, once it answers, reads the list again, which updates where it
/// is. It asks once more when the page opens (a ref keeps StrictMode from asking twice; the server asks Jira at most once a
/// minute) and the list in sight never waits for it; until that first question goes out it already counts as asking, so
/// «Actualizar» does not flash on. If Jira does not answer, what is kept stays as it was and the notice says so, with its code.
function useRefresh() {
  const { t } = useTranslation(["helpdesk", "common"]);
  const client = useQueryClient();
  const { mutate, isIdle, isPending } = useMutation({
    mutationFn: () => refreshHelpdeskRequests(),
    onSettled: () => client.invalidateQueries({ queryKey: [...helpdeskQueryKeyRoot, "requests"] }),
  });
  const refresh = useCallback(() => mutate(undefined, {
    onSuccess: () => dismissNotification(refreshNoticeId),
    onError: error => {
      const feedback = errorFeedback(error);
      if (["session", "forbidden", "cancelled"].includes(feedback.kind)) return;
      const detail = error instanceof ApiError && error.code === jiraUnavailable ? feedback.detail : undefined;
      notify({ id: refreshNoticeId, kind: "error", message: detail ?? readErrorMessage(error, t),
        description: detail && feedback.traceId ? t("common:errors.traceId", { traceId: feedback.traceId }) : undefined });
    },
  }), [mutate, t]);
  const asked = useRef(false);
  useEffect(() => { if (!asked.current) { asked.current = true; refresh(); } }, [refresh]);
  useEffect(() => () => dismissNotification(refreshNoticeId), []);
  return { refresh, refreshing: isIdle || isPending };
}

/// The request open in its panel (`/soporte/<id>`, SO7-A): a click on its row opens it with the filters, the order and the page
/// still in the address, and its row stays marked, as in «Documentos recibidos»; `close` goes back to the list with them. The
/// panel (SO6-A) mounts next to the list with `requestId` and `close`.
function useOpenRequest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestId = useMatch(helpdeskPath + "/:requestId")?.params.requestId;
  const search = params.toString();
  return {
    requestId,
    open: (id: string) => navigate({ pathname: `${helpdeskPath}/${id}`, search }),
    close: () => navigate({ pathname: helpdeskPath, search }),
  };
}

/// «Soporte» (`/soporte`, SO1 and SO7-A): the band with «Actualizar» and «Nuevo pedido» and «Mis pedidos», with its filters, its
/// order and its page in the address, with the names of the backend and without what goes by default.
export function HelpdeskPage() {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const { refresh, refreshing } = useRefresh();
  const opened = useOpenRequest();
  const { data: user } = useCurrentUser();
  const { has } = usePermissions();
  const presentation = useSystemPresentation();
  const { page, pageSize, sort, search, ready, setPage, setPageSize, setSearch, toggleSort, setSort } = usePagination(presentation.data?.defaultPageSize, true, usualSort);
  const filters = useFilters(helpdeskRequestFilterKeys);
  const scope = useFilters(scopeKeys);
  const readsAll = has("helpdesk.readall");
  // «Nuevo pedido» opens from the band and from the empty list; closing gives the focus back to the button that opened it or,
  // if that one left with the empty list, to the band's.
  const [creating, setCreating] = useState(false);
  const band = useRef<HTMLButtonElement>(null);
  // «De todos» only for whoever can read the requests of the company: anyone else sees their own, whatever the address says.
  const everyone = readsAll && scope.values.scope === "all";
  const query = { page, pageSize, sort, search, ...filters.values, scope: everyone ? "all" : undefined };
  const list = useQuery({
    queryKey: helpdeskRequestsQueryKey(query),
    queryFn: ({ signal }) => fetchHelpdeskRequests(query, signal),
    placeholderData: keepPreviousData,
    enabled: ready,
    refetchInterval: current => current.state.data?.items.some(request => request.state === "sending") ? sendingRefetchMs : false,
  });
  const apiError = list.error instanceof ApiError ? list.error : undefined;
  // After a 429, «Reintentar» waits what the server asked; the notice with the cause is the one of the common owner.
  const wait = useCountdown(0);
  const waitText = useWaitText();
  const { restart } = wait;
  const waitAsked = apiError?.retryAfterSeconds;
  useEffect(() => { if (waitAsked !== undefined) restart(waitAsked); }, [waitAsked, list.errorUpdatedAt, restart]);

  // The server decides: a 403 shows the same lack of permission as the route.
  if (apiError?.status === 403) return <ForbiddenPage title={t("title")} />;

  const columns = requestColumns(t, i18n.language, user?.timeZoneId, everyone);
  // The search counts as a filter for the empty state: «Ningún pedido coincide» also with only the search.
  const appliedCount = filters.active.length + (search ? 1 : 0);
  const filtered = appliedCount > 0;
  const data = list.data;

  return (
    <Page title={t("title")} actions={<>
      <Button type="button" variant="outline" pending={refreshing} onClick={refresh}>{refreshing ? t("refreshing") : t("refresh")}</Button>
      <Button ref={band} type="button" onClick={() => setCreating(true)}>{t("newRequest")}</Button>
    </>}>
      <RequestFilterBar filters={filters} search={search ?? ""} onSearchChange={setSearch}
        scope={readsAll ? { value: everyone ? "all" : "mine", onChange: next => scope.setFilter("scope", next === "all" ? "all" : undefined) } : undefined}
        columns={columns} sort={sort ?? usualSort} onSortChange={setSort} />
      <Surface>
        <div className={newsHeaderOutOfSight}>
          <DataTable columns={columns} rows={data?.items ?? []} hasData={data !== undefined} rowKey={request => request.id}
            selectedRowKey={opened.requestId} onRowClick={request => opened.open(request.id)}
            isLoading={list.isPending} refreshing={list.isPlaceholderData} scrollLabel={t("table")}
            error={list.error ? t("loadFailed") : undefined} onRetry={() => void list.refetch()}
            retryReason={wait.isRunning ? t("common:code.retryIn", { wait: waitText(wait.seconds) }) : null}
            sort={sort ?? usualSort} onSortChange={toggleSort}
            emptyTitle={filtered ? t("empty.filteredTitle") : everyone ? t("empty.everyoneTitle") : t("empty.title")}
            emptyDescription={filtered ? t("empty.filteredDescription", { filters: t("filters.applied", { count: appliedCount }) }) : undefined}
            emptyAction={filtered
              ? <Button type="button" variant="outline" onClick={filters.clear}>{t("empty.clear")}</Button>
              : <Button type="button" onClick={() => setCreating(true)}>{t("newRequest")}</Button>} />
        </div>
        {data ? <Pagination page={data.page} pageSize={data.pageSize} totalCount={data.totalCount} totalPages={data.totalPages}
          hasPrevious={data.hasPrevious} hasNext={data.hasNext} onPageChange={setPage} onPageSizeChange={setPageSize} /> : null}
      </Surface>
      {creating ? <NewRequestDialog fallbackFocus={band} onClose={() => setCreating(false)} onSent={() => setCreating(false)} /> : null}
    </Page>
  );
}
