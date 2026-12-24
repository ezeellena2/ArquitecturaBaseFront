import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatPercent } from "@/shared/lib/numberFormat";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { IconButton } from "@/shared/ui/IconButton";
import { ChevronLeftIcon, ChevronRightIcon, ZoomInIcon, ZoomOutIcon } from "@/shared/ui/icons";
import { Spinner } from "@/shared/ui/Spinner";
import type { ReportPreview as Preview } from "./api";

const zooms = [0.5, 0.75, 1, 1.5, 2, 3] as const;
const wholeWidth = zooms.indexOf(1);
/// What the server sends of the Excel.
const firstRows = 20;

/** The box of a preview (XP1-A): its bar and its content, with the same height while it arrives, if it fails and when it is there. */
function Frame({ bar, children, centered = false }: { bar: ReactNode; children: ReactNode; centered?: boolean }) {
  const { t } = useTranslation("reports");
  return <div role="group" aria-label={t("preview.label")} className="flex min-h-0 min-w-0 flex-col overflow-hidden max-sm:flex-1 sm:rounded-[var(--radius-control)] sm:border sm:border-[var(--color-border)]">
    <div className="flex min-h-10 shrink-0 items-center gap-1 border-b border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-content-muted)] tabular-nums max-sm:min-h-12 max-sm:text-sm">{bar}</div>
    <div tabIndex={0} role="region" aria-label={t("preview.content")} className={cn("min-h-0 flex-1 overflow-auto bg-[var(--color-surface-muted)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
      centered && "flex flex-col items-center justify-center gap-3 px-4 text-center text-sm")}>{children}</div>
  </div>;
}

/**
 * What a file of a report will have, before exporting it: a sheet of its PDF, with the others one step away and its zoom, or the first
 * rows of its Excel, as Excel shows them. Presentation only: its owner reads it and says how that went.
 */
export function ReportPreview({ title, pages, page = 1, preview, loading, problem, onSheet, onRetry, retryReason, phone }: {
  title: string;
  /** Whether the file has sheets: the bar keeps its place while the first one arrives. */
  pages: boolean;
  /** The sheet asked for: the bar says it at once and the one before stays in sight until it arrives. */
  page?: number;
  preview?: Preview;
  loading: boolean;
  /** Why there is no preview, in the words of whoever knows it; with `onRetry` it can be asked for again. */
  problem?: string;
  onSheet: (sheet: number) => void;
  onRetry?: () => void;
  retryReason?: string | null;
  phone: boolean;
}) {
  const { t, i18n } = useTranslation("reports");
  const [zoom, setZoom] = useState(wholeWidth);
  const sheet = problem ? null : preview?.sheet, rows = problem ? null : preview?.rows;
  const waiting = <p role="status" className="flex items-center gap-2 text-[var(--color-content-muted)]"><Spinner decorative/>{t("preview.loading")}</p>;
  const failed = <>
    <p>{problem}</p>
    {onRetry ? <DisabledReason reason={retryReason}><Button type="button" variant="outline" size={phone ? "touch" : undefined} disabled={!!retryReason} onClick={onRetry}>{t("common:actions.retry")}</Button></DisabledReason> : null}
  </>;

  if (!pages) return <Frame centered={!rows} bar={<span className="px-1">{rows ? rows.items.length < firstRows ? t("preview.allRows") : t("preview.firstRows", { total: firstRows }) : null}</span>}>
    {/* The file has only rows: what it leaves out is said under them. */}
    {rows ? <><Rows rows={rows}/>{rows.note ? <p className="px-3 py-2 text-xs text-[var(--color-content-muted)]">{rows.note}</p> : null}</> : problem ? failed : waiting}
  </Frame>;

  const size = phone ? "icon-touch" : "icon-sm";
  const count = sheet?.count ?? 1;
  return <Frame centered={!sheet} bar={<>
    <IconButton label={t("preview.previous")} disabledLabel={t("preview.noPrevious")} size={size} disabled={!sheet || page === 1} onClick={() => onSheet(page - 1)}><ChevronLeftIcon className="size-4"/></IconButton>
    {sheet ? <span role="status" className="whitespace-nowrap">{t("preview.page", { page, pages: count })}</span> : null}
    <IconButton label={t("preview.next")} disabledLabel={t("preview.noNext")} size={size} disabled={!sheet || page >= count} onClick={() => onSheet(page + 1)}><ChevronRightIcon className="size-4"/></IconButton>
    <span className="ml-auto flex items-center gap-1">
      <IconButton label={t("preview.zoomOut")} size={size} disabled={!sheet || zoom === 0} onClick={() => setZoom(zoom - 1)}><ZoomOutIcon className="size-4"/></IconButton>
      <span aria-live="polite" className="min-w-10 text-center max-[359px]:hidden">{formatPercent(zooms[zoom]!, i18n.language)}</span>
      <IconButton label={t("preview.zoomIn")} size={size} disabled={!sheet || zoom === zooms.length - 1} onClick={() => setZoom(zoom + 1)}><ZoomInIcon className="size-4"/></IconButton>
    </span>
  </>}>
    {/* 100% is the width of the box: bigger, it scrolls inside it. Another sheet leaves the one before in sight, dimmed. */}
    {sheet ? <div aria-busy={loading || undefined} className={cn("p-3 sm:p-4", loading && "opacity-45")} style={{ width: `${Math.max(1, zooms[zoom]!) * 100}%` }}>
      <img src={`data:image/png;base64,${sheet.image}`} alt={t("preview.image", { page: sheet.number, title })} className="mx-auto block w-full max-w-none border border-[var(--color-border)] bg-white"
        style={{ width: `${Math.min(1, zooms[zoom]!) * 100}%` }}/>
    </div> : problem ? failed : waiting}
  </Frame>;
}

/** The first rows of the Excel with its letters and its numbers: the header stays in the first one, as in the file. */
function Rows({ rows }: { rows: NonNullable<Preview["rows"]> }) {
  const cell = "border-r border-b border-[var(--color-border)]/40 px-2 whitespace-nowrap";
  const edge = cn(cell, "bg-[var(--color-surface-muted)] text-center font-normal text-[var(--color-content-muted)]");
  return <table className="border-separate border-spacing-0 bg-[var(--color-surface)] text-xs leading-6 tabular-nums">
    <thead>
      <tr aria-hidden="true"><td className={edge}/>{rows.columns.map((_, index) => <td key={index} className={edge}>{columnLetters(index)}</td>)}</tr>
      <tr className="text-left"><td aria-hidden="true" className={edge}>1</td>
        {rows.columns.map((column, index) => <th key={index} scope="col" className={cn(cell, "bg-[var(--color-surface-header)] font-semibold", column.numeric && "text-right")}>{column.title}</th>)}
      </tr>
    </thead>
    <tbody>{rows.items.map((row, index) => <tr key={index} className={cn(row.starts && index > 0 && "[&>td]:border-t [&>td]:border-t-[var(--color-border)]")}>
      <td aria-hidden="true" className={edge}>{index + 2}</td>
      {row.cells.map((text, column) => <td key={column} className={cn(cell, rows.columns[column]!.numeric && "text-right")}>{text}</td>)}
    </tr>)}</tbody>
  </table>;
}

/** A, B… Z, AA: the name Excel gives to a column. */
function columnLetters(index: number): string {
  let letters = "";
  for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) letters = String.fromCharCode(65 + (rest - 1) % 26) + letters;
  return letters;
}
