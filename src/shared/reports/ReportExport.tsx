import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { DownloadIcon } from "@/shared/ui/icons";
import type { ReportQuery } from "./api";

const ReportExportDialog = lazy(async () => ({ default: (await import("./ReportExportDialog")).ReportExportDialog }));

/**
 * «Exportar», for the actions of `Page` in any screen whose data have a report in the server: it takes out what the screen shows, with
 * its filters and its order. Whoever cannot export does not see it: the screen asks for that permission before putting it.
 */
export function ReportExport({ report, query, count, many, columns }: {
  /** The key of its report in the server. */
  report: string;
  /** What the screen filters, searches and orders by, with the ids of the report. */
  query: ReportQuery;
  /** How many records the screen shows; undefined while they arrive. */
  count: number | undefined;
  /** What they are, in lower case («ventas»), for when there are none. */
  many: string;
  /** The columns the screen has in sight, when it lets choose them. */
  columns?: readonly string[];
}) {
  const { t } = useTranslation("reports");
  const [open, setOpen] = useState(false);
  return <>
    <DisabledReason reason={count === 0 ? t("export.empty", { many }) : null} className="max-sm:w-full max-sm:*:w-full">
      <Button type="button" variant="outline" disabled={!count} onClick={() => setOpen(true)}><DownloadIcon className="size-4"/>{t("export.action")}</Button>
    </DisabledReason>
    {open && count ? <Suspense fallback={null}><ReportExportDialog report={report} query={query} count={count} columns={columns} onClose={() => setOpen(false)}/></Suspense> : null}
  </>;
}
