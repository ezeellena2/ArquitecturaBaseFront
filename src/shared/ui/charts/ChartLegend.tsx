import type { ReactNode } from "react";

/**
 * What each color of the bars of a card is, for its band, when a part of them stands out (RS1-A): «Vencido» and «Al día». A chart of one
 * series has none: the title of its card names it.
 */
export function ChartLegend({ marked, rest }: { marked: string; rest: string }): ReactNode {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-surface-header-foreground)]">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-4 rounded-[2px] bg-chart-marked" />{marked}</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-4 rounded-[2px] bg-chart-1" />{rest}</span>
    </span>
  );
}
