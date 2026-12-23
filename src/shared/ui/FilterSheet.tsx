import { useContext, useState, type ComponentProps, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { ChoiceSummary } from "./ChoiceSummary";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { FilterSheetContext } from "./filterSheetContext";
import { IconButton } from "./IconButton";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./icons";

/** The whole screen of the phone, for «Filtros y orden» and for what each of its rows opens. */
export const filterSheetFrame = "inset-0 flex h-svh w-screen max-w-none flex-col gap-0 overflow-hidden border-0 p-0";

/** The band on top of the sheet and of what its rows open: the title, «‹» where there is something to go back to, and the ×. */
export function FilterSheetHeader({ title, onBack, onClose }: { title: string; onBack?: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return <header className="flex h-14 shrink-0 items-center gap-1 border-b border-[var(--color-border)] px-4">
    {onBack ? <IconButton label={t("filterPanel.back")} size="icon-touch" className="-ml-3" onClick={onBack}><ChevronLeftIcon className="size-5"/></IconButton> : null}
    <DialogTitle className="min-w-0 flex-1 truncate">{title}</DialogTitle>
    <IconButton label={t("actions.close")} size="icon-touch" className="-mr-3" onClick={onClose}><CloseIcon className="size-5"/></IconButton>
  </header>;
}

/** The band at the bottom: «Listo» and, before it, what takes away («Quitar», «Limpiar todo») while there is something to take. */
export function FilterSheetFooter({ clearLabel, onClear, onDone }: { clearLabel: string; onClear?: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  return <footer className="grid shrink-0 auto-cols-fr grid-flow-col gap-2 border-t border-[var(--color-border)] px-4 py-3">
    {onClear ? <Button type="button" variant="outline" size="touch" onClick={onClear}>{clearLabel}</Button> : null}
    <Button type="button" size="touch" onClick={onDone}>{t("filterPanel.done")}</Button>
  </footer>;
}

/**
 * A row of «Filtros y orden» (FV2-A): the name and, on the right, what is chosen in its short form, or in grey what it says without anything.
 * `children` are the hidden words that name the button when it is a list.
 */
export function FilterSheetRow({ label, names, empty, children, ...props }: Omit<ComponentProps<"button">, "className" | "type"> & {
  label: string; names: readonly string[]; empty?: string;
}) {
  const scope = useContext(FilterSheetContext);
  // A list names its row with its own words (`aria-labelledby`); the rest, with the name and what is chosen, which the reader hears whole.
  const spoken = names.length > 0 ? names.join(", ") : empty;
  return <button {...props} type="button" aria-label={props["aria-labelledby"] ? undefined : spoken ? `${label}: ${spoken}` : label}
    className="flex min-h-14 w-full items-center gap-3 border-b border-[var(--color-border)]/50 px-4 py-2 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-50">
    {children}
    <span className="min-w-0 break-words">{label}</span>
    <span className={cn("flex min-w-[40%] flex-1 justify-end text-sm", scope?.applied ? "font-semibold text-[var(--color-brand-700)]" : "text-[var(--color-content-muted)]")}>
      {names.length > 0 ? <ChoiceSummary labels={names} short className="justify-end"/> : <span className="truncate">{empty}</span>}
    </span>
    <ChevronRightIcon className="size-4 shrink-0 text-[var(--color-content-muted)]"/>
  </button>;
}

/**
 * What a row opens over the sheet: «‹» goes back to the rows; the × and «Listo» leave everything. Each change applies at once, so there is
 * nothing to confirm; «Quitar» takes the filter away while it is applied. It goes inside its own `Dialog`.
 */
export function FilterSheetStep({ title, onBack, onClear, children, ...content }: { title: string; onBack: () => void; onClear?: () => void; children: ReactNode }
  & Pick<ComponentProps<typeof DialogContent>, "onOpenAutoFocus" | "onCloseAutoFocus" | "onBlur"> & { "data-return-focus-to"?: string }) {
  const { t } = useTranslation();
  const scope = useContext(FilterSheetContext);
  const leave = () => { onBack(); scope?.leave(); };
  return <DialogContent {...content} placement="right" showCloseButton={false} aria-describedby={undefined} className={filterSheetFrame}>
    <FilterSheetHeader title={title} onBack={onBack} onClose={leave}/>
    {scope?.note ? <p className="border-b border-[var(--color-border)] px-4 py-2 text-sm text-[var(--color-content-muted)]">{scope.note}</p> : null}
    {/* The lists of its fields are fields again, not rows. */}
    <FilterSheetContext.Provider value={null}>{children}</FilterSheetContext.Provider>
    <FilterSheetFooter clearLabel={t("filterPanel.clear")} onClear={scope?.applied ? onClear : undefined} onDone={leave}/>
  </DialogContent>;
}

/** The row of a filter that is not a list, such as two dates: it opens its fields. */
export function FilterSheetFields({ label, names, empty, onClear, children }: {
  label: string; names: readonly string[]; empty?: string; onClear: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const restore = useRestoreFocusOnClose(open);
  return <>
    <FilterSheetRow label={label} names={names} empty={empty} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}/>
    <Dialog open={open} onOpenChange={setOpen}>
      <FilterSheetStep title={label} onBack={() => setOpen(false)} onClear={onClear} onCloseAutoFocus={restore}>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </FilterSheetStep>
    </Dialog>
  </>;
}

/** The name of a group of rows, such as «Orden» or the block whose questions follow. */
export function FilterSheetHeading({ children }: { children: ReactNode }) {
  return <p className="px-4 pt-5 pb-1 text-[length:var(--text-caption)] font-semibold tracking-[0.06em] text-[var(--color-content-muted)] uppercase">{children}</p>;
}
