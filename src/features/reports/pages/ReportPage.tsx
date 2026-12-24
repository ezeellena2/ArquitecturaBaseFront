import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { ApiError } from "@/shared/api/ApiError";
import { readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useFilters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { useQueryUpdate } from "@/shared/hooks/useQueryUpdate";
import type { SortKind } from "@/shared/lib/sort";
import { cn } from "@/shared/lib/utils";
import { fetchReport, reportQueryKey, searchReport, tabOf, type ReportColumn, type ReportColumnType, type ReportDefinition, type ReportFilter, type ReportQuery, type ReportRow, type ReportSearch } from "@/shared/reports/api";
import { ReportExport } from "@/shared/reports/ReportExport";
import { Button } from "@/shared/ui/button";
import { StatCard } from "@/shared/ui/charts/StatCard";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FilterBar } from "@/shared/ui/FilterBar";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { RefreshIcon } from "@/shared/ui/icons";
import { Page } from "@/shared/ui/Page";
import { PageLoading } from "@/shared/ui/PageLoading";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/Tabs";
import { ReportCharts } from "../components/ReportCharts";
import { ReportRecordDialog } from "../components/ReportRecordDialog";
import { ReportValue } from "../components/ReportValue";

const sortKinds: Record<ReportColumnType, SortKind> = { Text: "text", Code: "text", Number: "number", Date: "date", Moment: "date", State: "state" };
/// A table without a search box and with no more rows than the smallest page is a summary, such as a row per cash box: it has no pages.
const summaryRows = 10;

/**
 * `/reportes/<key>`: the screen of any report, from its sheet (ADR 0055): its filters, its totals, its charts and its table, with
 * «Exportar» for who can. It knows no report: a new one has its screen without another line here. What it says comes written by the
 * server, so the screen, the PDF and the Excel say the same.
 */
export function ReportPage() {
  const report = useParams().report!;
  const { t, i18n } = useTranslation("reports");
  const language = i18n.resolvedLanguage ?? i18n.language;
  const definition = useQuery({ queryKey: reportQueryKey(report, language), queryFn: ({ signal }) => fetchReport(report, signal), meta: { errorOwner: "local" } });
  useBreadcrumbLeaf(definition.data?.title);
  if (definition.data) return <ReportScreen key={`${report} ${language}`} definition={definition.data} language={language}/>;
  if (!definition.error) return <PageLoading/>;
  const status = definition.error instanceof ApiError ? definition.error.status : undefined;
  if (status === 403) return <ForbiddenPage title={t("page.title")}/>;
  return <Page title={t("page.title")}>
    <EmptyState title={readErrorMessage(definition.error, t)}
      action={status === 404 ? undefined : <Button type="button" variant="outline" onClick={() => { void definition.refetch(); }}>{t("common:actions.retry")}</Button>}/>
  </Page>;
}

/** Mounted once per report and language. Which tab is open, its filters and the record that is open live in the address (RS1-A). */
function ReportScreen({ definition, language }: { definition: ReportDefinition; language: string }) {
  const { t } = useTranslation("reports");
  const { key: report, title, tabs } = definition;
  const client = useQueryClient();
  const phone = useMediaQuery("(width < 640px)");
  const presentation = useSystemPresentation();
  const [params] = useSearchParams();
  const update = useQueryUpdate();
  const tab = tabOf(definition, params.get("tab")), { many } = tab;
  const usualSort = tab.sort ?? undefined;
  const { page, pageSize, sort, search, ready, setPage, setPageSize, setSearch, toggleSort, setSort } = usePagination(presentation.data?.defaultPageSize, presentation.isPending, usualSort);
  // The bar has the filters of its tab. What is asked takes the ones of all of them: a tab that says how many it has counts with its own.
  const every = named(tabs.flatMap(tab => tab.filters)), own = named(tab.filters);
  const { values } = useFilters<string, string>(every.keys, every.several), filters = useFilters<string, string>(own.keys, own.several);
  const chosen = Object.fromEntries(every.keys.map(key => [key, listOf(values[key])]).filter(([, values]) => values!.length > 0)) as Record<string, readonly string[]>;
  const query: ReportQuery = { ...tabs.length > 1 ? { tab: tab.id } : {}, filters: chosen, search, sort };
  const asked = [...reportQueryKey(report, language), "search", { ...query, page, pageSize }];
  const { data: read, error, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: asked, queryFn: async ({ signal }) => ({ tab: tab.id, answer: await searchReport(report, { ...query, page, pageSize }, signal) }),
    placeholderData: keepPreviousData, enabled: ready, refetchOnWindowFocus: false,
    // Without anything in sight the table says what failed; with it, the common notice does and what was there stays.
    meta: client.getQueryData(asked) ? undefined : { errorOwner: "local" },
  });
  const counts = new Map(read?.answer.counts.map(count => [count.tab, count.records])), ownCount = counts.get(tab.id);
  // Where the tabs do not all fit, the open one goes to the middle, also when the address opens it and when its count makes it longer. Only
  // the list moves: whoever is further down stays there.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const open = list.current?.querySelector("[data-state=active]")?.getBoundingClientRect();
    if (!list.current || !open) return;
    const frame = list.current.getBoundingClientRect();
    list.current.scrollLeft += open.left + open.width / 2 - (frame.left + frame.width / 2);
  }, [tab.id, ownCount]);
  if (error instanceof ApiError && error.status === 403) return <ForbiddenPage title={title}/>;

  // What the tab before showed is not this one's, but it does say how many the others have.
  const data = read?.tab === tab.id ? read.answer : undefined, loading = !data && !error, refreshing = isFetching && !isPlaceholderData;
  const filtered = filters.active.length > 0 || !!search;
  const addressOf = (record: string) => { const next = new URLSearchParams(params); next.set("record", record); return next.toString(); };
  const columns = tab.columns.filter(column => !column.hidden).map((column, index) => toColumn(column, index, addressOf));
  // On the phone the main number goes beside the first datum: it is read without moving the table.
  const strong = tab.columns.filter(column => !column.hidden).findIndex(column => column.strong);
  const seen = phone && strong > 1 ? [columns[0]!, columns[strong]!, ...columns.filter((_, index) => index > 0 && index !== strong)] : columns;
  /// It leaves only that option, whatever was chosen. Touched again, it lets it go.
  const toggle = (filter: string, option: string) => filters.setFilter(filter, chosen[filter]?.length === 1 && chosen[filter][0] === option ? [] : [option]);
  const showTab = (id: string) => update({ tab: id === tabs[0]!.id ? undefined : id, search: undefined, sort: undefined, page: undefined, record: undefined }, { replace: false });
  const open = (record: string | undefined) => update({ record }, { replace: false });
  const opened = params.get("record");

  const content = <>
    <FilterBar search={tab.searchLabel === null ? undefined : { value: search ?? "", onChange: setSearch, label: tab.searchLabel }}
      sort={{ columns, value: sort ?? usualSort, onChange: setSort }} onClear={filters.clear}
      filters={tab.filters.map(({ id, title: label, any, pinned, several: takesSeveral }) => ({
        key: id, label, any, pinned, several: takesSeveral, loading, value: chosen[id] ?? [],
        options: optionsOf(data, id, chosen[id] ?? []),
        onChange: (values: string[]) => filters.setFilter(id, values),
      }))}/>
    <div className="flex flex-col gap-4">
      {tab.totals > 0 && (data || loading) ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={isPlaceholderData || loading || undefined}>
        {data ? data.totals.map(({ title, value, detail, choice }) => <StatCard key={title} label={title} value={value} detail={detail}
          chosen={!!choice && !!chosen[choice.filter]?.includes(choice.option)} onToggle={choice ? () => toggle(choice.filter, choice.option) : undefined}/>)
          : Array.from({ length: tab.totals }, (_, index) => <StatCard key={index} label="" loading/>)}
      </div> : null}
      {tab.charts.length > 0 && (data ? data.page.totalCount > 0 : loading) ? <ReportCharts sheet={tab.charts} charts={data?.charts} refreshing={isPlaceholderData} chosen={chosen} onToggle={toggle}/> : null}
      <Surface title={tab.title}>
        <DataTable columns={seen} rows={data?.page.items ?? []} rowKey={row => row.key} onRowClick={row => open(row.key)} size={phone ? "touch" : "default"} scrollLabel={tab.title} sort={sort ?? usualSort} onSortChange={toggleSort}
          isLoading={loading} refreshing={isPlaceholderData} error={error && !data ? t("page.failed") : undefined} errorDescription={error ? readErrorMessage(error, t) : undefined} onRetry={() => { void refetch(); }}
          emptyTitle={filtered ? t("page.none", { many }) : tab.empty ?? t("page.empty", { many })}
          emptyAction={filtered ? <Button type="button" variant="outline" onClick={filters.clear}>{t("page.clear")}</Button> : undefined}/>
        {data?.note ? <p className="border-t border-[var(--color-border)]/50 px-4 py-2 text-sm text-[var(--color-content-muted)]">{data.note}</p> : null}
        {data && data.page.totalCount > (tab.searchLabel === null ? summaryRows : 0) ? <Pagination {...data.page} onPageChange={setPage} onPageSizeChange={setPageSize}/> : null}
      </Surface>
    </div>
  </>;
  return <Page title={title} fullWidthActionsOnMobile status={data ? <span className="text-sm text-[var(--color-content-muted)]">{data.dataFrom}</span> : undefined} actions={<>
    <Button type="button" variant="outline" disabled={refreshing} aria-busy={refreshing || undefined} onClick={() => { void client.invalidateQueries({ queryKey: reportQueryKey(report, language) }); }}>
      <RefreshIcon className={cn("size-4", refreshing && "animate-spin motion-reduce:animate-none")}/>{t(refreshing ? "page.refreshing" : "page.refresh")}
    </Button>
    {definition.canExport ? <ReportExport report={report} query={query} count={data?.page.totalCount} many={many}/> : null}
  </>}>
    {tabs.length > 1 ? <Tabs value={tab.id} onValueChange={showTab}>
      <TabsList ref={list} aria-label={title}>{tabs.map(({ id, name }) => <TabsTrigger key={id} value={id}>{counts.has(id) ? t("page.tabCount", { name, total: counts.get(id) }) : name}</TabsTrigger>)}</TabsList>
      <TabsContent key={tab.id} value={tab.id} className="flex flex-col">{content}</TabsContent>
    </Tabs> : content}
    {opened ? <ReportRecordDialog key={opened} report={report} language={language} tab={tab} query={query} record={opened} onClose={() => open(undefined)}/> : null}
  </Page>;
}

const listOf = (value: string | readonly string[] | undefined): readonly string[] => value === undefined ? [] : typeof value === "string" ? [value] : value;

/** The names the filters have in the address, once each: two tabs can share one. */
function named(filters: readonly ReportFilter[]) {
  const names = (of: readonly ReportFilter[]) => [...new Set(of.map(filter => filter.id))];
  return { keys: names(filters), several: names(filters.filter(filter => filter.several)) };
}

/** The options of a filter and, at the end, a chosen one that is no longer there: what filters is always said and can be taken off. */
function optionsOf(data: ReportSearch | undefined, filter: string, chosen: readonly string[]) {
  const options = data?.options.find(options => options.filter === filter)?.options.map(({ value, label }) => ({ id: value, label })) ?? [];
  return data ? [...options, ...chosen.filter(value => !options.some(option => option.id === value)).map(value => ({ id: value, label: value }))] : options;
}

function toColumn({ id, title, type, strong, orderTexts }: ReportColumn, index: number, addressOf: (record: string) => string): Column<ReportRow> {
  return {
    id, header: title, sortable: true, sortKind: sortKinds[type], numeric: type === "Number", sortTexts: orderTexts ? { asc: orderTexts.ascending, desc: orderTexts.descending } : undefined,
    // The first datum opens the record, also from the keyboard, as in the other lists.
    cell: row => index > 0 ? <ReportValue cell={row.cells[index]!} type={type} strong={strong}/>
      : <Link to={{ search: addressOf(row.key) }} className="font-medium break-words text-[var(--color-brand-700)] underline">{row.cells[index]!.text ?? "—"}</Link>,
  };
}
