import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { shortChoices } from "@/shared/lib/summarizeChoices";
import { cn } from "@/shared/lib/utils";
import { ActionTooltip } from "./ActionTooltip";

/// Un filtro aplicado. Con `onRemove`, la cruz lo quita; sin ella se lee igual, donde el filtro no se quita, como en el
/// diálogo de exportar (EX1-A). `size="touch"` es el del celular (FV2-A): 36 px de alto, sin partirse en renglones, y la cruz se
/// toca en 44 px aunque se dibuje más chica.
export function FilterChip({ children, removeLabel, onRemove, size = "default" }: { children: ReactNode; size?: "default" | "touch" } & (
  { removeLabel: string; onRemove: () => void } | { removeLabel?: never; onRemove?: never })) {
  const touch = size === "touch";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-brand-500)]/30 bg-[var(--color-brand-50)] pl-2.5 text-[var(--color-brand-700)]",
      touch ? "min-h-9 shrink-0 text-sm whitespace-nowrap" : "min-h-6 text-xs", onRemove ? "pr-1" : "pr-2.5")}>
      <span>{children}</span>
      {onRemove ? (
        <ActionTooltip label={removeLabel}>
          <button type="button" aria-label={removeLabel} onClick={onRemove} className={cn("inline-flex items-center justify-center rounded-[var(--radius-control)] hover:bg-[var(--color-brand-500)]/20 focus-visible:outline-2 focus-visible:outline-[var(--color-brand-500)]",
            touch ? "relative size-8 after:absolute after:-inset-1.5" : "size-5")}>
            <span aria-hidden="true" className="text-sm leading-none">×</span>
          </button>
        </ActionTooltip>
      ) : null}
    </span>
  );
}

/// Lo que dice el recuadro de un filtro: su nombre y lo elegido en su forma corta, «Rol: **Compras, Consulta y 3 más**» (FV1-A).
/// `narrow` es el del celular, con menos nombres; sin `label` dice sólo lo elegido. `aside` va al final, entre paréntesis.
export function FilterChipText({ label, names, aside, narrow = false }: { label?: string; names: readonly string[]; aside?: string; narrow?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      {label ? <><span className="opacity-70">{label}:</span>{" "}</> : null}
      <strong className="font-semibold">{shortChoices(names, (count) => t("picker.andMore", { count }), narrow)}</strong>
      {aside ? ` (${aside})` : null}
    </>
  );
}
