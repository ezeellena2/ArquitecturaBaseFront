import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { DataTable } from "../DataTable";

/** A bar's color: the one of the charts, grey for what is left («Otras 3 opciones») and the roles of a state. */
export type ChartTone = "default" | "muted" | "success" | "warning" | "danger";

export interface BarListItem {
  key: string;
  label: string;
  /** How long its bar is, against the longest of the list; null when it could not be calculated. */
  value: number | null;
  /** The value, already formatted («38», «4.400.000», «—»). */
  valueLabel: string;
  /** Its share of the whole, already formatted («31%»), when there is one. */
  share?: string;
  tone?: ChartTone;
  /** How much of its value stands out, in red and striped from the start of its bar, and how the reader says it («vencido 88.240»). */
  marked?: { value: number; text?: string };
}

export interface BarListProps {
  /** The name of the list: the title of its card. */
  label: string;
  items: readonly BarListItem[];
  /** Its twin for a screen reader, the keyboard and the eye that prefers numbers (DOC7-A, «Ver como tabla»). */
  asTable?: boolean;
  labelHeader: string;
  valueHeader: string;
  shareHeader: string;
  /** What it says without items. */
  empty: string;
  /** A fact about what it shows, in grey under it. */
  note?: string;
  /** Touching a row filters by its option, and touching it again lets it go (RS1-A). What is left, in grey, is not one. */
  onToggle?: (key: string) => void;
  chosen?: readonly string[];
  /** Its rows share the height of the card, beside a taller one. */
  fill?: boolean;
}

const tones: Record<ChartTone, string> = {
  default: "bg-chart-1", muted: "bg-chart-5", success: "bg-chart-2", warning: "bg-chart-3", danger: "bg-chart-4",
};

/**
 * A distribution in bars (DOC7-A): one row per option, with its name, its bar against the longest and «38 · 31%», a line
 * between rows; where the list is narrow, the bar goes under the name. The bars are ranked by their owner, who formats every
 * value; the color of a bar never says something alone: each row says its name and its numbers. `asTable` shows the same
 * numbers as a table, one datum per column. With `onToggle` each row is a button.
 */
export function BarList({ label, items, asTable = false, labelHeader, valueHeader, shareHeader, empty, note, onToggle, chosen = [], fill = false }: BarListProps): ReactNode {
  const noteLine = note ? <p className="px-4 pb-3 text-xs text-[var(--color-content-muted)]">{note}</p> : null;
  if (asTable) return <>
    <DataTable rows={items} rowKey={item => item.key} emptyTitle={empty} columns={[
      { sortable: false, id: "label", header: labelHeader, cell: item => item.label },
      { sortable: false, id: "value", header: valueHeader, numeric: true, cell: item => item.valueLabel },
      ...items.some(item => item.share) ? [{ sortable: false as const, id: "share", header: shareHeader, numeric: true, cell: (item: BarListItem) => item.share ?? "—" }] : [],
    ]} />
    {noteLine}
  </>;
  if (items.length === 0) return <p className="px-4 py-3 text-sm text-[var(--color-content-muted)]">{empty}</p>;
  const max = Math.max(0, ...items.map(item => item.value ?? 0));
  // A row that is touched goes from edge to edge of its card; the ones that are only read keep its margin.
  const row = cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm @min-[24rem]:col-span-full @min-[24rem]:grid-cols-subgrid", onToggle ? "px-4 py-1.5 @max-[24rem]:min-h-11" : "py-2");
  return (
    <div className={cn("@container flex flex-col gap-1", !onToggle && "px-4 py-1", fill && "flex-1")}>
      {/* Side by side, every bar starts and ends at the same place, however long its number is. To fill its card a row grows up to 2.75rem:
          a few of them do not stretch over all of it. */}
      <ul aria-label={label} style={fill ? { "--rows": items.length } as CSSProperties : undefined}
        className={cn("divide-y divide-[var(--color-border)]/50 @min-[24rem]:grid @min-[24rem]:grid-cols-[minmax(0,1fr)_minmax(4rem,10rem)_auto] @min-[24rem]:gap-x-3",
          fill && "min-h-max flex-1 @min-[24rem]:max-h-[calc(var(--rows)*2.75rem)]")}>
        {items.map(item => {
          const width = item.value !== null && item.value > 0 && max > 0 ? item.value / max * 100 : 0;
          const on = chosen.includes(item.key), dimmed = onToggle && chosen.length > 0 && !on, marked = width > 0 && item.marked ? Math.min(1, item.marked.value / item.value!) * 100 : 0;
          const content = <>
            <span className="min-w-0 break-words">{item.label}</span>{onToggle ? " " : null}
            <span aria-hidden="true" className="col-span-2 row-start-2 block h-2 overflow-hidden rounded-sm bg-chart-track @min-[24rem]:col-span-1 @min-[24rem]:row-start-auto">
              <span data-dimmed={dimmed || undefined} className={cn("flex h-full gap-0.5", dimmed && "opacity-35")} style={{ width: `${width}%` }}>
                {marked > 0 ? <span data-marked="" className="h-full min-w-0.5 shrink-0 rounded-sm bg-chart-marked" style={{ width: `${marked}%` }} /> : null}
                {marked < 100 ? <span className={cn("h-full min-w-0 flex-1 rounded-sm", tones[item.tone ?? "default"])} /> : null}
              </span>
            </span>
            <span className="text-right whitespace-nowrap tabular-nums">
              {item.valueLabel}
              {item.share ? <span className="font-normal text-[var(--color-content-muted)]"> · {item.share}</span> : null}
              {item.marked?.text ? <span className="sr-only">, {item.marked.text}</span> : null}
            </span>
          </>;
          if (!onToggle || item.tone === "muted") return <li key={item.key} className={row}>{content}</li>;
          return (
            <li key={item.key} className="flex @min-[24rem]:col-span-full @min-[24rem]:grid @min-[24rem]:grid-cols-subgrid">
              <button type="button" aria-pressed={on} onClick={() => onToggle(item.key)} className={cn(row, "w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
                on ? "bg-[var(--color-brand-50)] font-semibold shadow-[inset_3px_0_0_var(--color-brand-600)]" : "hover:bg-[var(--color-surface-muted)]")}>{content}</button>
            </li>
          );
        })}
      </ul>
      {note ? <p className={cn("pb-2 text-xs text-[var(--color-content-muted)]", onToggle && "px-4")}>{note}</p> : null}
    </div>
  );
}
