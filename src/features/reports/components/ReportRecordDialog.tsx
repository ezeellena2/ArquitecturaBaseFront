import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { readErrorMessage } from "@/shared/api/errorFeedback";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { openReportRecord, reportQueryKey, type ReportQuery, type ReportRecord, type ReportTab } from "@/shared/reports/api";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { DataTable } from "@/shared/ui/DataTable";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Skeleton } from "@/shared/ui/skeleton";
import { Surface } from "@/shared/ui/Surface";
import { ReportValue } from "./ReportValue";

/**
 * A record of a report, opened from its row (RS1-A): how it is called with its state, all its data, also the ones the table leaves out, and
 * what it has inside. It is read with the filters of the list, because they can change what it adds up.
 */
export function ReportRecordDialog({ report, language, tab, query, record, onClose }: {
  report: string;
  language: string;
  tab: ReportTab;
  query: ReportQuery;
  record: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("reports");
  const restore = useRestoreFocusOnClose();
  const request = { ...query, sort: undefined, record };
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: [...reportQueryKey(report, language), "record", request], queryFn: ({ signal }) => openReportRecord(report, request, signal),
    refetchOnWindowFocus: false, meta: { errorOwner: "local" },
  });
  // Asking again changes nothing when it is not in the list any more or cannot be seen.
  const final = error instanceof ApiError && (error.status === 403 || error.status === 404);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent mobileFullscreen aria-describedby={undefined} onCloseAutoFocus={restore} className="flex flex-col sm:max-w-2xl"
      // It opens on itself: on the ×, its tooltip would cover the title.
      onOpenAutoFocus={event => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }}>
      <DialogHeader className="text-left">
        <DialogTitle className="flex flex-wrap items-center gap-2 pr-8">{data?.title ?? tab.one.charAt(0).toLocaleUpperCase(language) + tab.one.slice(1)}{data?.state ? <> <ReportValue type="State" cell={data.state}/></> : null}</DialogTitle>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        {data ? <Content record={data}/> : error && !isFetching ? <EmptyState embedded title={readErrorMessage(error, t)}
          action={final ? undefined : <Button type="button" variant="outline" onClick={() => { void refetch(); }}>{t("common:actions.retry")}</Button>}/>
          // Its first datum is in its title, and its state beside it.
          : <div role="status" aria-label={t("common:states.loading")}><DataList items={tab.columns.slice(2).map(column => ({ key: column.id, label: <Skeleton className="h-5 w-24"/>, value: <Skeleton className="h-5 w-32"/> }))}/></div>}
      </div>
    </DialogContent>
  </Dialog>;
}

function Content({ record: { data, inside } }: { record: ReportRecord }) {
  const { t } = useTranslation("reports");
  const rows = inside?.rows.map((cells, index) => ({ id: String(index), cells })) ?? [];
  return <>
    <DataList items={data.map(({ title, value }) => ({ key: title, label: title, value: <ReportValue type="Text" cell={value}/> }))}/>
    {inside ? <Surface title={inside.title} headingLevel={3}>
      <DataTable rows={rows} rowKey={row => row.id} scrollLabel={inside.title} emptyTitle={t("page.noData")}
        columns={inside.columns.map(({ title, numeric }, index) => ({ id: String(index), header: title, numeric, sortable: false as const, cell: (row: typeof rows[number]) => <ReportValue cell={row.cells[index]!}/> }))}/>
    </Surface> : null}
  </>;
}
