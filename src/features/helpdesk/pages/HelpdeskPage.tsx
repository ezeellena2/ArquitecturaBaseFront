import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch, useNavigate, useSearchParams } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useFilters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { useSidePanelNavigation } from "@/shared/hooks/useSidePanelNavigation";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { Button } from "@/shared/ui/button";
import { DataTable } from "@/shared/ui/DataTable";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { fetchHelpdeskRequests, helpdeskRequestDetailsQueryKey, helpdeskRequestFilterKeys, helpdeskRequestListsQueryKey, helpdeskRequestsQueryKey,
  refreshHelpdeskRequests } from "../api/helpdesk";
import { requestColumns } from "../columns";
import { NewRequestDialog } from "../components/NewRequestDialog";
import { RequestFilterBar } from "../components/RequestFilterBar";
import { RequestPanel } from "../components/RequestPanel";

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

/// «Actualizar» (SO7-A): asks the support's Jira what changed and, once it answers, reads the list and the open request again, which
/// update where they are. It asks once more when the page opens and each time a request opens (SO6-A), not when it closes; a ref keeps
/// StrictMode from asking twice, and the server asks Jira at most once a minute. What is in sight never waits for it; until that first
/// question goes out it already counts as asking, so «Actualizar» does not flash on. If Jira does not answer, what is kept stays as it
/// was and the notice says so, with its code.
function useRefresh(requestId: string | undefined) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const client = useQueryClient();
  const { mutate, isIdle, isPending } = useMutation({
    mutationFn: () => refreshHelpdeskRequests(),
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey }), client.invalidateQueries({ queryKey: helpdeskRequestDetailsQueryKey })]),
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
  // What was asked about last: null before the page asked, "" for the list alone and the id of the request open.
  const asked = useRef<string | null>(null);
  useEffect(() => {
    const opened = requestId ?? "";
    if (asked.current === opened) return;
    const first = asked.current === null;
    asked.current = opened;
    if (first || requestId) refresh();
  }, [requestId, refresh]);
  useEffect(() => () => dismissNotification(refreshNoticeId), []);
  return { refresh, refreshing: isIdle || isPending };
}

/// The request open in its panel (`/soporte/<id>`, SO7-A): its row or its title opens it with the filters, the order and the page
/// still in the address, and its row stays marked, as in «Documentos recibidos». ↑ ↓ move to another one, with the page it is in;
/// `close` goes back to the list with them.
function useOpenRequest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requestId = useMatch(helpdeskPath + "/:requestId")?.params.requestId;
  const search = params.toString();
  return {
    requestId,
    path: (id: string) => ({ pathname: `${helpdeskPath}/${id}`, search }),
    open: (id: string) => navigate({ pathname: `${helpdeskPath}/${id}`, search }),
    move: (id: string, page: number) => {
      const next = new URLSearchParams(params);
      if (page === 1) next.delete("page"); else next.set("page", String(page));
      navigate({ pathname: `${helpdeskPath}/${id}`, search: next.toString() }, { replace: true });
    },
    close: () => navigate({ pathname: helpdeskPath, search }),
  };
}

/// «Soporte» (`/soporte`, SO1, SO6-A and SO7-A): the band with «Actualizar» and «Nuevo pedido» and «Mis pedidos», with its filters, its
/// order and its page in the address, with the names of the backend and without what goes by default; the open request, in its panel.
export function HelpdeskPage() {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const opened = useOpenRequest();
  const { refresh, refreshing } = useRefresh(opened.requestId);
  const client = useQueryClient();
  const mobile = useMediaQuery("(width < 640px)");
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
  // A 403 of the open request takes the page away, as one of the list does.
  const [denied, setDenied] = useState(false);
  const deny = useCallback(() => setDenied(true), []);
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

  // Closing the panel gives the focus back to the title of its row, or to the page.
  const container = useRef<HTMLDivElement | null>(null);
  const lastOpened = useRef(opened.requestId);
  useLayoutEffect(() => {
    if (opened.requestId) lastOpened.current = opened.requestId;
    else if (lastOpened.current) {
      (container.current?.querySelector<HTMLElement>(`[data-request-id="${lastOpened.current}"]`) ?? container.current)?.focus();
      lastOpened.current = undefined;
    }
  }, [opened.requestId]);
  const data = list.data;
  const items = data?.items ?? [];
  const index = items.findIndex(item => item.id === opened.requestId);
  const totalPages = data?.totalPages ?? 1;
  // ↑ ↓ through the list: the neighbor in the page and, at its edge, the last or first request of the page before or after.
  const motion = useSidePanelNavigation({
    contextKey: JSON.stringify([opened.requestId, query]), ids: items.map(item => item.id), index, page: data?.page ?? page,
    disabled: !data || list.isPlaceholderData,
    loadPage: async next => {
      const nextQuery = { ...query, page: next };
      const result = await client.fetchQuery({ queryKey: helpdeskRequestsQueryKey(nextQuery), queryFn: ({ signal }) => fetchHelpdeskRequests(nextQuery, signal),
        meta: { errorOwner: "local" } });
      return { ids: result.items.map(item => item.id), totalCount: result.totalCount };
    },
    onNavigate: opened.move,
  });

  // The server decides: a 403 shows the same lack of permission as the route.
  if (apiError?.status === 403 || denied) return <ForbiddenPage title={t("title")} />;

  const columns = requestColumns(t, i18n.language, user?.timeZoneId, everyone, opened.path);
  // The search counts as a filter for the empty state: «Ningún pedido coincide» also with only the search.
  const appliedCount = filters.active.length + (search ? 1 : 0);
  const filtered = appliedCount > 0;

  return <div ref={container} tabIndex={-1} className="relative h-full min-h-0 outline-none">
    <div inert={mobile && !!opened.requestId} className="h-full overflow-y-auto">
      <Page title={t("title")} actions={<>
        <Button type="button" variant="outline" pending={refreshing} onClick={refresh}>{refreshing ? t("refreshing") : t("refresh")}</Button>
        <Button ref={band} type="button" onClick={() => setCreating(true)}>{t("newRequest")}</Button>
      </>}>
        <RequestFilterBar filters={filters} search={search ?? ""} onSearchChange={setSearch}
          scope={readsAll ? { value: everyone ? "all" : "mine", onChange: next => scope.setFilter("scope", next === "all" ? "all" : undefined) } : undefined}
          columns={columns} sort={sort ?? usualSort} onSortChange={setSort} />
        <Surface>
          <DataTable columns={columns} rows={items} hasData={data !== undefined} rowKey={request => request.id}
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
          {data ? <Pagination page={data.page} pageSize={data.pageSize} totalCount={data.totalCount} totalPages={data.totalPages}
            hasPrevious={data.hasPrevious} hasNext={data.hasNext} onPageChange={setPage} onPageSizeChange={setPageSize} /> : null}
        </Surface>
        {creating ? <NewRequestDialog fallbackFocus={band} onClose={() => setCreating(false)} onSent={() => setCreating(false)} /> : null}
      </Page>
    </div>
    {opened.requestId ? <RequestPanel requestId={opened.requestId} onDenied={deny} navigation={{
      selectionId: opened.requestId, previous: index > 0 || index === 0 && (data?.page ?? 1) > 1, next: index >= 0 && (index < items.length - 1 || (data?.page ?? 1) < totalPages),
      busy: motion.busy, position: index >= 0 && data ? (data.page - 1) * data.pageSize + index + 1 : undefined, count: index >= 0 ? data?.totalCount : undefined,
      onMove: direction => { void motion.move(direction); }, onClose: opened.close, error: motion.error, onRetry: motion.error ? motion.retry : undefined,
    }} /> : null}
  </div>;
}
