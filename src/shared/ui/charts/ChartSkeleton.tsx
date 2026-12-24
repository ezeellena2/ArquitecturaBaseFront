import type { ReactNode } from "react";
import { Skeleton } from "../skeleton";

const heights = [62, 90, 40, 74, 55, 30], widths = [45, 38, 52, 30, 40, 44, 36];

/** The place of a chart while it arrives for the first time, with the shape of what comes: bars by period or a list of options. It fills its card. */
export function ChartSkeleton({ byPeriod = false }: { byPeriod?: boolean }): ReactNode {
  if (byPeriod) return (
    <div aria-hidden="true" className="flex min-h-50 flex-1 items-end gap-3 p-4">
      {heights.map((height, index) => <Skeleton key={index} className="flex-1" style={{ height: `${height * 0.1}rem` }} />)}
    </div>
  );
  return (
    <div aria-hidden="true" className="flex flex-1 flex-col divide-y divide-[var(--color-border)]/50">
      {widths.map((width, index) => (
        <div key={index} className="flex flex-1 items-center justify-between gap-6 px-4 py-2">
          <Skeleton className="h-4" style={{ width: `${width}%` }} />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}
