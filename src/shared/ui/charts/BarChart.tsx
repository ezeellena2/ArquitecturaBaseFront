import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { DataTable } from "../DataTable";

export interface BarChartBucket {
  key: string;
  /**
   * How tall its bar is. Zero is a quiet bucket, a short bar in the soft tone; a negative value has no bar, only its cap at the
   * baseline; null is a value that could not be calculated, without a bar and with «—».
   */
  value: number | null;
  /** The value on the cap of its bar, short («7», «4,4 M»; «—» for null). A quiet bucket shows none. */
  cap: string;
  /** The exact value, for the table and what the bucket says on hover and to a screen reader («4.400.000»). */
  exact: string;
  /** The date the bucket starts, for the axis, with numbers only («01/10/2026»); or its name, when it is not a date («Vencido»). */
  axis: string;
  /** The whole bucket, for the table and its description («05/10/2026 – 11/10/2026»). */
  period: string;
  /** How much of its value stands out, in red and striped from the baseline, such as what is overdue (RS1-A), and how it is said beside its
   * value («vencido 88.240»), unless its name already does. */
  marked?: { value: number; text?: string };
}

export interface BarChartProps {
  /** The name of the chart: the title of its card. */
  label: string;
  buckets: readonly BarChartBucket[];
  /** Its twin for a screen reader, the keyboard and the eye that prefers numbers (DOC7-A, «Ver como tabla»). */
  asTable?: boolean;
  periodHeader: string;
  valueHeader: string;
  /** What it says without buckets. */
  empty: string;
  /** A fact about what it shows, in grey under it: that it shows the latest buckets, that some value did not fit. */
  note?: string;
  /** Touching a bar filters by its bucket, and touching it again lets it go (RS1-A). The chosen ones stay whole and the others, dimmed. */
  onToggle?: (key: string) => void;
  chosen?: readonly string[];
  /** It takes the height of its card, beside a taller one. */
  fill?: boolean;
}

// A cap shows only while the bar's slot is wide enough for it; the longest cap decides how wide (each slot is a container).
const capFits = ["@min-[1rem]:block", "@min-[1rem]:block", "@min-[1.5rem]:block", "@min-[1.75rem]:block", "@min-[2rem]:block", "@min-[2.5rem]:block", "@min-[2.75rem]:block", "@min-[3.25rem]:block"] as const;
const capFit = (caps: readonly string[]) => capFits[Math.min(capFits.length - 1, Math.max(0, ...caps.map(cap => cap.length - 1)))]!;
// The axis names a few buckets, more as the chart widens (the plot is their container): the first and the last always, then the
// middle, the quarters and the eighths, each with its full date, so they never touch.
const tickTiers = ["block", "hidden @min-[12rem]:block", "hidden @min-[28rem]:block", "hidden @min-[52rem]:block"] as const;
function ticks(count: number): Map<number, number> {
  const tiers = new Map<number, number>();
  for (let eighth = 0; eighth <= 8; eighth++) {
    const index = Math.round(eighth * (count - 1) / 8);
    const tier = eighth % 8 === 0 ? 0 : eighth % 4 === 0 ? 1 : eighth % 2 === 0 ? 2 : 3;
    tiers.set(index, Math.min(tiers.get(index) ?? tier, tier));
  }
  return tiers;
}

// Up to two years of months, a date left out in the middle reads as a hole: the axis names every bucket, or one of every two, four or
// eight, counting from the last one. Each shows from the width of the plot (in rem) where the ones of its step fit. A name that is not a
// date always shows, because the dates beside it do not tell which bucket it is: they make room for it.
const fewBuckets = 24;
const isName = (axis: string) => /^\p{L}/u.test(axis);
const shownFrom = [[10, "hidden @min-[10rem]:block"], [12, "hidden @min-[12rem]:block"], [15, "hidden @min-[15rem]:block"], [18, "hidden @min-[18rem]:block"],
  [21, "hidden @min-[21rem]:block"], [25, "hidden @min-[25rem]:block"], [29, "hidden @min-[29rem]:block"], [34, "hidden @min-[34rem]:block"],
  [40, "hidden @min-[40rem]:block"], [47, "hidden @min-[47rem]:block"], [55, "hidden @min-[55rem]:block"], [65, "hidden @min-[65rem]:block"]] as const;
function evenTicks(axis: readonly string[]): (string | undefined)[] {
  const named = axis.map(isName), count = axis.length;
  // The dates count from the last one or from the name after it; the one right after a name at the start needs the room of all of them.
  const firstDate = named.indexOf(false), end = named.lastIndexOf(false) + 1, origin = end < count ? end : count - 1;
  const longest = Math.max(...axis.flatMap(text => text.split(" ")).map(word => word.length));
  return axis.map((_, index) => {
    const left = origin - index;
    if (named[index] || left === 0) return "block";
    const step = index === firstDate && index > 0 ? 1 : [8, 4, 2].find(step => left % step === 0) ?? 1;
    const needs = Math.ceil(count / step) * (longest * 0.4 + 0.3);
    return shownFrom.find(([width]) => width >= needs)?.[1];
  });
}

/**
 * Bars by period (DOC7-A): one bar per day, week or month, from a single baseline, with its value on the cap when it fits; a
 * bucket without responses is a short bar in the soft tone. The axis names a few buckets with their dates in numbers. Each bucket
 * says its period and its value on hover and to a screen reader, and `asTable` shows the same numbers as a table. Its owner
 * formats every value and date; one series, so it has no legend: the card's title names it. With `onToggle` each bar is a button.
 */
export function BarChart({ label, buckets, asTable = false, periodHeader, valueHeader, empty, note, onToggle, chosen = [], fill = false }: BarChartProps): ReactNode {
  const noteLine = note ? <p className="px-4 pb-3 text-xs text-[var(--color-content-muted)]">{note}</p> : null;
  if (asTable) return <>
    <DataTable columns={[{ sortable: false, id: "period", header: periodHeader, cell: bucket => bucket.period }, { sortable: false, id: "value", header: valueHeader, numeric: true, cell: bucket => bucket.exact }]}
      rows={buckets} rowKey={bucket => bucket.key} emptyTitle={empty} />
    {noteLine}
  </>;
  if (buckets.length === 0) return <p className="px-4 py-3 text-sm text-[var(--color-content-muted)]">{empty}</p>;
  const max = Math.max(0, ...buckets.map(bucket => bucket.value ?? 0));
  const fit = capFit(buckets.filter(bucket => bucket.value !== 0).map(bucket => bucket.cap));
  const axis = ticks(buckets.length), few = buckets.length <= fewBuckets ? evenTicks(buckets.map(bucket => bucket.axis)) : null;
  const names = buckets.some(bucket => isName(bucket.axis));
  return (
    <div className={cn("flex flex-col gap-1 px-4 pt-3 pb-3", fill && "flex-1")}>
      <div className={cn("@container", fill && "flex flex-1 flex-col")}>
        {/* The space between bars narrows with the buckets (at most a quarter of the plot), so four hundred still fit. */}
        <ol aria-label={label} className={cn("flex items-stretch border-b border-[var(--color-border)]/50 pt-4", fill ? "min-h-40 flex-1" : "h-40")} style={{ columnGap: `min(0.125rem, ${25 / buckets.length}%)` }}>
          {buckets.map((bucket, index) => {
            const height = bucket.value !== null && bucket.value > 0 && max > 0 ? bucket.value / max * 100 : 0;
            const quiet = bucket.value === 0, on = chosen.includes(bucket.key), marked = height > 0 && bucket.marked ? Math.min(1, bucket.marked.value / bucket.value!) : 0;
            const said = `${bucket.period}: ${bucket.exact}${bucket.marked?.text ? `, ${bucket.marked.text}` : ""}`;
            const dimmed = onToggle && chosen.length > 0 && !on;
            // The readout of the first buckets opens to the right and the one of the last, to the left, so the card never cuts it.
            const side = index < buckets.length / 3 ? "left-0" : index >= buckets.length * 2 / 3 ? "right-0" : "left-1/2 -translate-x-1/2";
            return (
              <li key={bucket.key} className="group @container relative min-w-0 flex-1">
                {/* The whole slot is touched, also over its bar; one without anything has nothing to leave, unless it was already chosen. */}
                {onToggle ? <button type="button" aria-label={said} aria-pressed={on} disabled={!bucket.value && !on} onClick={() => onToggle(bucket.key)}
                  className={cn("absolute inset-x-0 -top-4 bottom-0 rounded-t-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
                    on ? "bg-[var(--color-brand-50)] shadow-[inset_0_-3px_0_var(--color-brand-600)]" : "enabled:hover:bg-[var(--color-surface-muted)]")} />
                  : <span className="sr-only">{said}</span>}
                {bucket.value === null ? null : marked > 0 ? (
                  <span aria-hidden="true" data-dimmed={dimmed || undefined} className={cn("pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-6 flex-col-reverse gap-0.5", dimmed && "opacity-35")} style={{ height: `${height}%` }}>
                    <span data-marked="" className={cn("min-h-0.5 shrink-0 bg-chart-marked", marked === 1 && "rounded-t-sm")} style={{ height: `${marked * 100}%` }} />
                    {marked < 1 ? <span className="min-h-0 flex-1 rounded-t-sm bg-chart-1" /> : null}
                  </span>
                ) : (
                  <span aria-hidden="true" data-quiet={quiet || undefined} data-dimmed={dimmed && !quiet || undefined}
                    className={cn("absolute inset-x-0 bottom-0 mx-auto block max-w-6 rounded-t-sm", onToggle && "pointer-events-none", dimmed && !quiet && "opacity-35",
                      quiet ? "h-1 bg-chart-quiet" : "bg-chart-1 group-hover:bg-[var(--color-primary-hover)]")}
                    style={quiet ? undefined : { height: `${height}%` }} />
                )}
                {quiet ? null : (
                  <span aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 hidden text-center text-[length:var(--text-caption)] leading-4 whitespace-nowrap text-[var(--color-content-muted)] tabular-nums", fit)}
                    style={{ bottom: `calc(${height}% + 0.125rem)` }}>{bucket.cap}</span>
                )}
                <span aria-hidden="true" className={cn("pointer-events-none absolute -top-4 z-10 hidden w-max max-w-[min(18rem,80vw)] rounded-[var(--radius-control)] bg-[var(--color-content)] px-2 py-1.5 text-xs font-medium text-[var(--color-tooltip-foreground)] group-hover:block", side)}>
                  {said}
                </span>
              </li>
            );
          })}
        </ol>
        {/* The names that are not dates hold the height of the axis, each in its column: one of two words takes two lines where it is narrow. */}
        <div aria-hidden="true" className={cn("relative shrink-0 text-[length:var(--text-caption)] leading-4 whitespace-nowrap text-[var(--color-content-muted)] tabular-nums", names ? "grid min-h-4" : "h-4")}
          style={names ? { gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` } : undefined}>
          {buckets.map((bucket, index) => {
            const tier = axis.get(index), on = chosen.includes(bucket.key) && "font-semibold text-[var(--color-content)]";
            const shown = few ? few[index] : tier === undefined ? undefined : tickTiers[tier];
            if (!shown) return null;
            // Where there is little room they go against the side of their column: the first to the left and the others, one after the other, to the right.
            if (isName(bucket.axis)) return <span key={bucket.key} className={cn("row-start-1 flex justify-center text-center whitespace-normal",
              index === 0 ? "@max-[25rem]:justify-start @max-[25rem]:text-left" : "@max-[25rem]:justify-end @max-[25rem]:text-right", index > 0 && index < buckets.length - 1 && "@max-[25rem]:pr-1", on)}
              style={{ gridColumnStart: index + 1 }}><span>{bucket.axis}</span></span>;
            const edge = index === 0 || index === buckets.length - 1;
            // The first and the last date go under their bar while its slot fits them, and against the plot's edge when it does
            // not, never past it: auto margins center a date that fits and, when it does not, the flex start keeps it flush with
            // the edge (the left for the first; for the last, reversed, the right).
            if (edge) return <span key={bucket.key} className={cn("absolute top-0", index === 0 ? "left-0" : "right-0", shown, on)}
              style={{ width: `${100 / buckets.length}%` }}><span className={cn("flex", index > 0 && "flex-row-reverse")}><span className="mx-auto shrink-0">{bucket.axis}</span></span></span>;
            return <span key={bucket.key} className={cn("absolute top-0 -translate-x-1/2", shown, on)} style={{ left: `${(index + 0.5) / buckets.length * 100}%` }}>{bucket.axis}</span>;
          })}
        </div>
      </div>
      {note ? <p className="text-xs text-[var(--color-content-muted)]">{note}</p> : null}
    </div>
  );
}
