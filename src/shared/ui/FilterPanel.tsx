import { Fragment, useState, type ReactNode } from "react";
import { Popover as PopoverPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { ChevronRightIcon, SlidersIcon } from "./icons";

/** One thing that can be filtered: its name in the list, whether it is applied and what is chosen in it. */
export interface FilterPanelSection {
  key: string;
  label: string;
  applied: boolean;
  content: ReactNode;
  /** Takes this filter away; «Quitar» offers it while it is applied. */
  onClear: () => void;
  /** Starts a group after a line, as «Cargó» and «Versión» after the questions of a form. */
  separated?: boolean;
  /** Goes indented under a name that is not chosen, as the questions of a block of rows under the block (RG4-A). */
  group?: string;
  /** A grey line under the name in its pane, as «En algún ítem de Artículos». */
  note?: string;
}

/**
 * «Filtros» (board PL1-A): a button that says how many are applied and opens, like «Columnas», what can be filtered on
 * the left and what is chosen in the marked one on the right. The owner applies each change at once: there is no Apply. `FilterBar`
 * draws it on a computer; on the phone, the same filters are the rows of «Filtros y orden» (`FilterSheet`).
 */
export function FilterPanel({ label, sections, disabled }: { label: string; sections: readonly FilterPanelSection[]; disabled?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const applied = sections.filter(section => section.applied).length;
  const current = sections.find(section => section.key === selected) ?? sections[0];
  const trigger = <Button type="button" variant="outline" disabled={disabled}>
    <SlidersIcon className="size-4"/>{label}
    {applied ? <>{" "}<span className="inline-flex size-4 items-center justify-center rounded-[var(--radius-control)] bg-[var(--color-brand-600)] text-[length:var(--text-caption)] font-semibold text-white">{applied}</span></> : null}
  </Button>;
  const list = <ul className="flex flex-col py-1">{sections.map((section, index) => <Fragment key={section.key}>
    {section.separated ? <li role="presentation" className="my-1 h-px bg-[var(--color-border)]"/> : null}
    {section.group && section.group !== sections[index - 1]?.group
      ? <li className="truncate px-3 pt-2 pb-1 text-[length:var(--text-caption)] font-semibold text-[var(--color-content-muted)]">{section.group}</li> : null}
    <li><button type="button" aria-current={section === current ? "true" : undefined} onClick={() => setSelected(section.key)}
      className={cn("flex min-h-8 w-full items-center gap-2 px-3 py-1.5 text-left text-sm outline-none hover:bg-[var(--color-surface-muted)] focus-visible:ring-2 focus-visible:ring-ring",
        section.group && "pl-6", section === current && "bg-[var(--color-brand-50)] shadow-[inset_2px_0_0_var(--color-brand-600)]")}>
      <span className={cn("min-w-0 flex-1 truncate", section.applied && "font-semibold")}>{section.label}</span>
      {section.applied ? <>{" "}<span className="size-1.5 shrink-0 rounded-full bg-[var(--color-brand-600)]"><span className="sr-only">{t("filterPanel.applied")}</span></span></> : null}
      <ChevronRightIcon className="size-3.5 shrink-0 text-[var(--color-content-muted)]"/>
    </button></li>
  </Fragment>)}</ul>;
  // Keyed by section, so what is typed in one never stays in the next.
  const pane = (section: FilterPanelSection) => <section key={section.key} aria-label={section.label} className="flex flex-col gap-3 p-3">
    <div className="flex min-h-7.5 items-center gap-1">
      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{section.label}</h3>
      {section.applied ? <Button type="button" variant="link" size="inline" onClick={section.onClear}>{t("filterPanel.clear")}</Button> : null}
    </div>
    {section.note ? <p className="-mt-2 text-xs text-[var(--color-content-muted)]">{section.note}</p> : null}
    {section.content}
  </section>;
  return <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
    <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content align="start" sideOffset={4} collisionPadding={8} aria-label={label}
        className="z-50 flex max-h-[min(34rem,var(--radix-popover-content-available-height))] w-[36rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-md border border-input bg-popover text-popover-foreground shadow-md outline-none">
        <div className="w-52 shrink-0 overflow-y-auto border-r border-[var(--color-border)]">{list}</div>
        <div className="min-w-0 flex-1 overflow-y-auto">{current ? pane(current) : null}</div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  </PopoverPrimitive.Root>;
}
