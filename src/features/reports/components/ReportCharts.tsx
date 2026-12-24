import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { ReportChart, ReportTab } from "@/shared/reports/api";
import { BarChart } from "@/shared/ui/charts/BarChart";
import { BarList } from "@/shared/ui/charts/BarList";
import { ChartLegend } from "@/shared/ui/charts/ChartLegend";
import { ChartRefreshing } from "@/shared/ui/charts/ChartRefreshing";
import { ChartSkeleton } from "@/shared/ui/charts/ChartSkeleton";
import { Surface } from "@/shared/ui/Surface";

const grid = "grid grid-cols-1 gap-4 lg:grid-cols-2";

/**
 * The charts of a report (RS1-A), side by side and as tall as each other. A bar is touched to leave only its option and touched again to let
 * it go; the others stay in sight, dimmed, to go to them. While they arrive for the first time, their cards are already there.
 */
export function ReportCharts({ sheet, charts, refreshing, chosen, onToggle }: {
  sheet: ReportTab["charts"];
  charts: readonly ReportChart[] | undefined;
  refreshing: boolean;
  chosen: Readonly<Record<string, readonly string[]>>;
  onToggle: (filter: string, option: string) => void;
}) {
  if (!charts) return <div className={grid}>{sheet.map(chart => <Card key={`${chart.filter} ${chart.measure}`} chart={chart}><ChartSkeleton byPeriod={chart.byPeriod}/></Card>)}</div>;
  return <ChartRefreshing active={refreshing} reachable className={grid}>
    {charts.map(chart => <Card key={`${chart.filter} ${chart.measure}`} chart={chart}><Bars chart={chart} chosen={chosen[chart.filter]} onToggle={option => onToggle(chart.filter, option)}/></Card>)}
  </ChartRefreshing>;
}

function Card({ chart: { title, legend }, children }: { chart: Omit<ReportChart, "bars">; children: ReactNode }) {
  const { t } = useTranslation("reports");
  return <Surface title={title} help={t("page.touch")} actions={legend ? <ChartLegend marked={legend.marked} rest={legend.rest}/> : undefined}>{children}</Surface>;
}

/** Every number comes written; the drawing only takes how long each bar is. */
function Bars({ chart: { title, byPeriod, legend, bars }, chosen, onToggle }: { chart: ReportChart; chosen: readonly string[] | undefined; onToggle: (option: string) => void }) {
  const { t, i18n } = useTranslation("reports");
  const markOf = ({ marked }: ReportChart["bars"][number]) => marked ? { value: marked.value, text: legend ? `${legend.marked.toLocaleLowerCase(i18n.language)} ${marked.exact}` : undefined } : undefined;
  const shared = { label: title, valueHeader: t("page.value"), empty: t("page.noData"), chosen, onToggle, fill: true };
  if (byPeriod) return <BarChart {...shared} periodHeader={t("page.month")}
    buckets={bars.map(bar => ({ key: bar.option ?? bar.label, value: bar.value, cap: bar.brief, exact: bar.exact, axis: bar.label, period: bar.label, marked: markOf(bar) }))}/>;
  return <BarList {...shared} labelHeader={t("page.option")} shareHeader={t("page.share")} items={bars.map(bar => ({
    key: bar.option ?? "rest", label: bar.label, value: bar.value, valueLabel: bar.exact, share: bar.share ?? undefined, tone: bar.option === null ? "muted" as const : undefined, marked: markOf(bar),
  }))}/>;
}
