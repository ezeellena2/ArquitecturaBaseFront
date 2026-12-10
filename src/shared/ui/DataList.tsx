import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export interface DataListItem {
  key?: string;
  label: ReactNode;
  value: ReactNode;
}

/**
 * The data of a record, in its box like a table of two columns (TC5-A, 2026-11-25, the rule of the whole app since LR1): the
 * datum in grey, as large as its value, in a tinted column of its own, the value in the text color beside it, a line between
 * rows and another between the two columns. Inside a card, a zone with its band or a table cell it runs from edge to edge,
 * like a table. `flush` says that it is the body of a frame of its own (the row of a spreadsheet, the review of an import, the
 * form of a card in a message): it runs from edge to edge too, and the frame and what goes above it draw its lines. `index.css`
 * draws it. A short label never goes loose next to its value, as in «Cliente: Pérez Hnos.».
 */
export function DataList({ items, flush = false, refreshing = false }: { items: readonly DataListItem[]; flush?: boolean; refreshing?: boolean }) {
  return <dl data-slot="data-list" data-flush={flush || undefined} aria-busy={refreshing || undefined} className={cn("text-sm",
    refreshing && "relative before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-0.5 before:bg-[var(--color-brand-100)] after:pointer-events-none after:absolute after:top-0 after:left-0 after:z-10 after:h-0.5 after:w-1/3 after:animate-[table-refresh_1.2s_ease-in-out_infinite] after:bg-[var(--color-brand-500)] motion-reduce:after:animate-none")}>
    {items.map((item, index) => <div key={item.key ?? index} data-slot="data-list-row" inert={refreshing || undefined} className={cn(refreshing && "opacity-45")}>
      <dt className="min-w-0 break-words">{item.label}</dt>
      <dd className="min-w-0 break-words">{item.value}</dd>
    </div>)}
  </dl>;
}
