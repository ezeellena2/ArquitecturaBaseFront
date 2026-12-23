import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { ApiError } from "@/shared/api/ApiError";
import { readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useFilters } from "@/shared/hooks/useFilters";
import { usePagination } from "@/shared/hooks/usePagination";
import type { SortKind } from "@/shared/lib/sort";
import { fetchReport, reportQueryKey, searchReport, type ReportChart, type ReportColumn, type ReportColumnType, type ReportDefinition, type ReportRow, type ReportSearch, type ReportTone } from "@/shared/reports/api";
import { ReportExport } from "@/shared/reports/ReportExport";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { CellText } from "@/shared/ui/CellText";
import { BarChart } from "@/shared/ui/charts/BarChart";
import { BarList } from "@/shared/ui/charts/BarList";
import { ChartRefreshing } from "@/shared/ui/charts/ChartRefreshing";
import { StatCard } from "@/shared/ui/charts/StatCard";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FilterBar } from "@/shared/ui/FilterBar";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { PageLoading } from "@/shared/ui/PageLoading";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";

const sortKinds: Record<ReportColumnType, SortKind> = { Text: "text", Code: "text", Number: "number", Date: "date", Moment: "date", State: "state" };
const tones: Record<ReportTone, "outline" | "success" | "warning" | "danger"> = { Neutral: "outline", Success: "success", Warning: "warning", Danger: "danger" };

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

/** Mounted once per report and language: its filters are the ones of its sheet from the first render. */
function ReportScreen({ definition, language }: { definition: ReportDefinition; language: string }) {
  const { t } = useTranslation("reports");
  const { key: report, title, many } = definition;
  const presentation = useSystemPresentation();
  const usualSort = definition.sort ?? undefined;
  const { page, pageSize, sort, search, ready, setPage, setPageSize, setSearch, toggleSort, setSort } = usePagination(presentation.data?.defaultPageSize, presentation.isPending, usualSort);
  const keys = useMemo(() => definition.filters.map(filter => filter.id), [definition]);
  const several = useMemo(() => definition.filters.filter(filter => filter.several).map(filter => filter.id), [definition]);
  const filters = useFilters<string, string>(keys, several);
  const chosen = Object.fromEntries(keys.map(key => [key, listOf(filters.values[key])]).filter(([, values]) => values!.length > 0)) as Record<string, readonly string[]>;
  const query = { filters: chosen, search, sort };
  const { data, error, isLoading, isPlaceholderData, refetch } = useQuery({
    queryKey: [...reportQueryKey(report, language), "search", { ...query, page, pageSize }],
    queryFn: ({ signal }) => searchReport(report, { ...query, page, pageSize }, signal),
    placeholderData: keepPreviousData, enabled: ready, meta: { errorOwner: "local" },
  });
  if (error instanceof ApiError && error.status === 403) return <ForbiddenPage title={title}/>;

  const visible = definition.columns.filter(column => !column.hidden);
  const columns = visible.map(toColumn);
  const filtered = filters.active.length > 0 || !!search;
  const clear = filtered ? <Button type="button" variant="outline" onClick={filters.clear}>{t("page.clear")}</Button> : undefined;
  return <Page title={title} fullWidthActionsOnMobile actions={definition.canExport ? <ReportExport report={report} query={query} count={data?.page.totalCount} many={many}/> : undefined}>
    <FilterBar search={definition.searchLabel === null ? undefined : { value: search ?? "", onChange: setSearch, label: definition.searchLabel }}
      sort={{ columns, value: sort ?? usualSort, onChange: setSort }} onClear={filters.clear}
      filters={definition.filters.map(({ id, title: label, any, pinned, several: takesSeveral }) => ({
        key: id, label, any, pinned, several: takesSeveral, loading: !data && !error, value: chosen[id] ?? [],
        options: optionsOf(data, id, chosen[id] ?? []),
        onChange: (values: string[]) => filters.setFilter(id, values),
      }))}/>
    <div className="flex flex-col gap-4">
      {definition.hasTotals && !error ? <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={isPlaceholderData || undefined}>
        {data ? data.totals.map(total => <StatCard key={total.title} label={total.title} value={total.value} detail={total.detail}/>)
          : Array.from({ length: 4 }, (_, index) => <StatCard key={index} label="" loading/>)}
      </div> : null}
      {data && data.charts.length > 0 && !error ? <ChartRefreshing active={isPlaceholderData} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.charts.map(chart => <Surface key={`${chart.filter} ${chart.measure}`} title={chart.title}><Chart chart={chart}/></Surface>)}
      </ChartRefreshing> : null}
      <Surface title={title}>
        <DataTable columns={columns} rows={data?.page.items ?? []} rowKey={row => row.key} scrollLabel={title} sort={sort ?? usualSort} onSortChange={toggleSort} isLoading={isLoading || !ready} refreshing={isPlaceholderData}
          error={error && !data ? t("page.failed") : undefined} errorDescription={error ? readErrorMessage(error, t) : undefined} onRetry={() => { void refetch(); }}
          emptyTitle={t(filtered ? "page.none" : "page.empty", { many })} emptyAction={clear}/>
        {data && data.page.totalCount > 0 ? <Pagination {...data.page} onPageChange={setPage} onPageSizeChange={setPageSize}/> : null}
      </Surface>
    </div>
  </Page>;
}

const listOf = (value: string | readonly string[] | undefined): readonly string[] => value === undefined ? [] : typeof value === "string" ? [value] : value;

/** The options of a filter and, at the end, a chosen one that is no longer there: what filters is always said and can be taken off. */
function optionsOf(data: ReportSearch | undefined, filter: string, chosen: readonly string[]) {
  const options = data?.options.find(options => options.filter === filter)?.options.map(({ value, label }) => ({ id: value, label })) ?? [];
  return data ? [...options, ...chosen.filter(value => !options.some(option => option.id === value)).map(value => ({ id: value, label: value }))] : options;
}

function toColumn(column: ReportColumn, index: number): Column<ReportRow> {
  return {
    id: column.id, header: column.title, sortable: true, sortKind: sortKinds[column.type], numeric: column.type === "Number",
    cell: row => {
      const { text, tone } = row.cells[index]!;
      if (text === null) return "—";
      if (column.type === "State") return <Badge variant={tones[tone]}>{text}</Badge>;
      const content = column.type === "Text" ? <CellText text={text}/> : <span className="whitespace-nowrap">{text}</span>;
      return column.strong ? <span className="font-semibold">{content}</span> : content;
    },
  };
}

/** Every number comes written; the drawing only takes how long each bar is. */
function Chart({ chart }: { chart: ReportChart }) {
  const { t } = useTranslation("reports");
  if (chart.byPeriod) return <BarChart label={chart.title} periodHeader={t("page.month")} valueHeader={t("page.value")} empty={t("page.noData")}
    buckets={chart.bars.map(bar => ({ key: bar.option ?? bar.label, value: bar.value, cap: bar.brief, exact: bar.exact, axis: bar.label, period: bar.label }))}/>;
  return <BarList label={chart.title} labelHeader={t("page.option")} valueHeader={t("page.value")} shareHeader={t("page.share")} empty={t("page.noData")}
    items={chart.bars.map(bar => ({ key: bar.option ?? "rest", label: bar.label, value: bar.value, valueLabel: bar.exact, share: bar.share ?? undefined, tone: bar.option === null ? "muted" as const : undefined }))}/>;
}
