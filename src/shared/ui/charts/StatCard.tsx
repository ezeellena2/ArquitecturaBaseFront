import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";
import { CloseIcon, SlidersIcon } from "../icons";
import { Skeleton } from "../skeleton";

export interface StatCardProps {
  /** What the number is: «Respuestas», «Total de Monto (pesos)». */
  label: string;
  /** The number, already formatted by its owner; «—» when it could not be calculated. */
  value?: string;
  /** A line in grey under the number: its change against the previous period, or why it shows «—». */
  detail?: string;
  /** While it arrives, it keeps the place and the size of what comes. */
  loading?: boolean;
  /** One cell of a frame of its own that draws the border and the lines between its numbers, such as the summary of Consumo
   * (CO1-B): without its own border or corners. */
  flush?: boolean;
  /** Touching it filters by what it counts, and touching it again lets it go (RS1-A): it says so with its icon. */
  onToggle?: () => void;
  chosen?: boolean;
}

/**
 * A number with its variation (DOC7-A): the name in grey, the number at the level of a screen title, with the proportional
 * figures of the font, and its detail in grey. It does not format nor compare: its owner says the number, the sign and against
 * which period it compares («+18% que 01/09/2026 – 30/09/2026»).
 */
export function StatCard({ label, value, detail, loading = false, flush = false, onToggle, chosen = false }: StatCardProps): ReactNode {
  const frame = cn("flex min-w-0 flex-col gap-1 bg-[var(--color-surface)] px-4 py-3", !flush && "rounded-[var(--radius-card)] border border-[var(--color-border)]");
  // Inside a button only phrases go; the spaces, which are not drawn, are for whoever hears them as one name.
  const Line = onToggle ? "span" : "p", space = onToggle ? " " : null, Icon = chosen ? CloseIcon : SlidersIcon;
  const said = <>
    <Line className={cn("break-words text-xs text-[var(--color-content-muted)]", onToggle && "pr-5")}>{label}</Line>{space}
    <Line className="break-words text-2xl font-semibold text-[var(--color-content)]">{value}</Line>{space}
    {detail ? <Line className="break-words text-xs text-[var(--color-content-muted)]">{detail}</Line> : null}
  </>;
  if (onToggle && !loading) return (
    <button type="button" data-slot="stat-card" aria-pressed={chosen} onClick={onToggle} className={cn(frame, "relative text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
      chosen ? "border-[var(--color-brand-600)] bg-[var(--color-brand-50)] shadow-[inset_0_0_0_1px_var(--color-brand-600)]" : "hover:bg-[var(--color-surface-muted)]")}>
      {said}
      <Icon className={cn("absolute top-3 right-3 size-3.5", chosen ? "text-[var(--color-brand-700)]" : "text-[var(--color-content-muted)]")} />
    </button>
  );
  return (
    <div data-slot="stat-card" data-flush={flush || undefined} className={frame}>
      {loading ? (
        <>
          <Skeleton aria-hidden="true" className="h-4 w-2/3" />
          <Skeleton aria-hidden="true" className="h-7 w-1/2" />
          <Skeleton aria-hidden="true" className="h-4 w-3/4" />
        </>
      ) : said}
    </div>
  );
}
