import { Fragment, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import type { Column } from "./DataTable";
import { Dialog, DialogContent } from "./dialog";
import { FilterChip, FilterChipText } from "./FilterChip";
import { FilterPanel } from "./FilterPanel";
import { FilterSheetFields, FilterSheetFooter, filterSheetFrame, FilterSheetHeader, FilterSheetHeading } from "./FilterSheet";
import { FilterSheetContext } from "./filterSheetContext";
import { SlidersIcon } from "./icons";
import { Picker, type PickerProps } from "./Picker";
import { SearchInput } from "./SearchInput";
import { SortMenu } from "./SortMenu";

/** What every filter of a listing says, whatever draws it. */
interface FilterBase {
  key: string;
  /** Its name («Rol»): of its list, of its row on the phone and of its chip. */
  label: string;
  /** What it says without anything chosen: «Cualquier rol». */
  any?: string;
  /** In sight on the bar, up to three; the rest go inside «Filtros». */
  pinned?: boolean;
  /** As in `FilterPanel`: after a line, under the name of a group, and with a grey line of its own. */
  separated?: boolean;
  group?: string;
  note?: string;
  /** What its chip adds at the end, such as the block its question is in. */
  aside?: string;
}

/** A list the screen has: one option or, with `several`, any of the chosen ones (AB-447). */
export interface ChoiceFilter extends FilterBase, Pick<PickerProps, "options" | "selectedOptions" | "loading" | "failed" | "onRetry" | "retryReason" | "countText"> {
  /** What is chosen, empty without anything. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  several?: boolean;
  /** Instead of `any`, in a list that always has one chosen («Activos»): the usual one, which is not an applied filter. */
  usual?: string;
  /** It says what the screen shows («Míos») and not what it leaves out: it is not counted and «Limpiar todo» keeps it. */
  view?: boolean;
}

/** A filter that draws itself: `picker`, its own `Picker`, such as the options of a question, which the server searches; or `fields`, what
 * is not a list, such as two dates. */
export type OwnFilter = FilterBase & {
  /** What is chosen, for its chip and its row; empty while it is not applied. */
  names: readonly string[];
  onClear: () => void;
} & ({ picker: ReactNode; fields?: never } | { picker?: never; fields: ReactNode });

export type ListFilter = ChoiceFilter | OwnFilter;

interface FilterBarProps<TRow> {
  search?: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    maxLength?: number;
    /** What is wrong with what is written, under the box. */
    error?: string;
    /** The magnifying glass, on a computer; the phone always has it. */
    icon?: boolean;
  };
  filters?: readonly ListFilter[];
  /** Takes the filters and the search away; it keeps the order and the views. */
  onClear?: () => void;
  /** «Ordenar por», last: it takes no rows out (OT1-C). */
  sort?: { columns: readonly Column<TRow>[]; value?: string; onChange: (sort: string) => void };
  /** What adjusts the table without taking rows out, such as «Columnas», with its own `Picker`: next to the order, also on the phone. */
  view?: ReactNode;
  /** What stays in sight at the end of the bar and, on the phone, under it, sharing the width: such as the period of a dashboard. */
  trailing?: ReactNode;
  /** «Filtros» waits, such as for the questions of a form. */
  panelDisabled?: boolean;
  /** Where the focus goes when what had it left, such as the row of what was deleted. */
  ref?: Ref<HTMLDivElement>;
}

/** A filter with what the bar needs to know of it. */
interface ReadFilter { filter: ListFilter; names: readonly string[]; applied: boolean; view: boolean; clear: () => void }

function readFilter(filter: ListFilter): ReadFilter {
  if (!("options" in filter)) return { filter, names: filter.names, applied: filter.names.length > 0, view: false, clear: filter.onClear };
  const chosen = filter.value.filter(id => id !== filter.usual);
  // In the order of the list, as the closed `Picker` says them; one whose option has not arrived yet keeps its place.
  const others = (filter.selectedOptions ?? []).filter(option => !filter.options.some(item => item.id === option.id));
  const names = [...others, ...filter.options].filter(option => chosen.includes(option.id)).map(option => option.label);
  return { filter, names: names.length > 0 || chosen.length === 0 ? names : ["…"], applied: chosen.length > 0, view: !!filter.view, clear: () => filter.onChange([]) };
}

const badge = "inline-flex items-center justify-center rounded-[var(--radius-control)] bg-[var(--color-brand-600)] font-semibold text-white";

/** The list of a filter, with the only piece to choose (DS1-A): without counts and none off (FO1-A). */
function Choice({ filter, ...look }: { filter: ChoiceFilter } & Pick<PickerProps, "trigger" | "triggerLabel" | "titled" | "className">) {
  const { label, options, selectedOptions, loading, failed, onRetry, retryReason, countText, value, onChange, any, usual } = filter;
  const list = { label, options, selectedOptions, loading, failed, onRetry, retryReason, countText, ...look };
  // «Cualquier rol» is not one of the options of several: with nothing marked, the closed field says it.
  if (filter.several) return <Picker {...list} multiple placeholder={any} value={value} onChange={onChange}/>;
  const current = value[0] ?? usual ?? "";
  return <Picker {...list} first={any === undefined ? undefined : { id: "", label: any }} value={current}
    // Choosing the one it has changes nothing: it would go back to page 1.
    onChange={id => { if (id !== current) onChange(id === "" || id === usual ? [] : [id]); }}/>;
}

/** What is applied, each with its ×, and «Limpiar todo». On the phone, in one row that slides: choosing more does not push the list down. */
function AppliedFilters({ items, phone, onClear, focusBar }: { items: readonly ReadFilter[]; phone: boolean; onClear?: () => void; focusBar: () => void }) {
  const { t } = useTranslation();
  const row = useRef<HTMLDivElement>(null), removed = useRef<number | null>(null);
  // The one that leaves had the focus: it goes on to the next one, to «Limpiar todo» after the last or, without any, to the bar.
  const keys = items.map(item => item.filter.key).join("\n");
  useLayoutEffect(() => {
    const index = removed.current;
    if (index === null) return;
    removed.current = null;
    const next = row.current?.querySelectorAll("button")[index];
    if (next) next.focus(); else focusBar();
  }, [keys, focusBar]);
  if (items.length === 0) return null;
  return <div ref={row} className={phone ? "-mx-5 flex items-center gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none]" : "flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-3"}>
    {items.map(({ filter, names, clear }, index) => <FilterChip key={filter.key} size={phone ? "touch" : "default"}
      removeLabel={t("filterBar.remove", { name: filter.label })} onRemove={() => { removed.current = index; clear(); }}>
      {/* On the phone what the bar would have in sight says only what is chosen («Activos»); the rest, also its name. */}
      <FilterChipText label={phone && filter.pinned ? undefined : filter.label} names={names} aside={filter.aside} narrow={phone}/>
    </FilterChip>)}
    {onClear && items.some(item => !item.view) ? <Button type="button" variant="muted-link" size="inline" aria-label={t("filterBar.clearAll")}
      className={phone ? "min-h-9 shrink-0 px-1 text-sm" : undefined} onClick={() => { removed.current = 0; onClear(); }}>{t(phone ? "filterBar.clear" : "filterBar.clearAll")}</Button> : null}
  </div>;
}

/** «Filtros y orden» of the phone (FV2-A): one button with how many are applied, and a row per filter over the whole screen. */
function PhoneFilters({ items, named, sort, view, onClear }: { items: readonly ReadFilter[]; named: boolean; sort: ReactNode; view: ReactNode; onClear?: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const restore = useRestoreFocusOnClose(open);
  const leave = useCallback(() => setOpen(false), []);
  const applied = items.filter(item => item.applied && !item.view).length;
  const title = t(sort || view ? "filterBar.title" : "filterBar.filters");
  const adjust = useMemo(() => ({ leave, applied: false }), [leave]);
  return <>
    <Button type="button" variant="outline" size={named ? "touch" : "icon-touch"} aria-label={applied ? t("filterBar.open", { title, count: applied }) : title}
      className={cn("relative", named && "w-full")} onClick={() => setOpen(true)}>
      <SlidersIcon className="size-5"/>{named ? title : null}
      {applied ? <span className={cn(badge, "h-5 min-w-5 px-1 text-xs", !named && "absolute -top-1.5 -right-1.5")}>{applied}</span> : null}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent placement="right" showCloseButton={false} aria-describedby={undefined} onCloseAutoFocus={restore} className={filterSheetFrame}>
        <FilterSheetHeader title={title} onClose={leave}/>
        <div className="min-h-0 flex-1 overflow-y-auto pb-4">
          {items.map(({ filter, names, applied: isApplied, clear }, index) => <Fragment key={filter.key}>
            {filter.group && filter.group !== items[index - 1]?.filter.group ? <FilterSheetHeading>{filter.group}</FilterSheetHeading>
              : filter.separated && index > 0 ? <div className="h-2 bg-[var(--color-surface-muted)]"/> : null}
            <FilterSheetContext.Provider value={{ leave, applied: isApplied, note: filter.note }}>
              {"options" in filter ? <Choice filter={filter}/>
                : filter.picker ?? <FilterSheetFields label={filter.label} names={names} empty={filter.any} onClear={clear}>{filter.fields}</FilterSheetFields>}
            </FilterSheetContext.Provider>
          </Fragment>)}
          {sort || view ? <FilterSheetContext.Provider value={adjust}>
            <FilterSheetHeading>{t(view ? "filterBar.view" : "sort.order")}</FilterSheetHeading>
            {sort}
            {view}
          </FilterSheetContext.Provider> : null}
        </div>
        <FilterSheetFooter clearLabel={t("filterBar.clearAll")} onClear={applied ? onClear : undefined} onDone={leave}/>
      </DialogContent>
    </Dialog>
  </>;
}

/**
 * The only bar of a listing (AB-447): the search, the filters in sight, the rest in «Filtros», what is applied with its × and «Limpiar todo»,
 * and «Ordenar por», last. The screen says which filters it has and applies each change at once; the bar draws them.
 *
 * On the phone nothing piles up (FV2-A, 2026-12-22): one button next to the search opens «Filtros y orden» over the whole screen, and what is
 * applied stays in one row that slides, so the listing starts at the same height with one filter as with five.
 */
export function FilterBar<TRow = never>({ search, filters = [], onClear, sort, view, trailing, panelDisabled = false, ref }: FilterBarProps<TRow>) {
  const { t } = useTranslation();
  const phone = useMediaQuery("(width < 640px)");
  const bar = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => bar.current!, []);
  const frame = { ref: bar, "data-slot": "filter-bar", tabIndex: ref ? -1 : undefined };
  const focusBar = useCallback(() => bar.current?.querySelector<HTMLElement>(phone ? "button" : "input, button")?.focus(), [phone]);
  const items = filters.map(readFilter);
  // On a computer a view is in sight on the bar; on the phone it would only show inside the sheet.
  const applied = items.filter(item => item.applied && (phone || !item.view));
  const box = search ? <div className={cn("flex min-w-0 flex-col gap-1", phone ? "flex-1" : "w-80 max-w-full")}>
    <SearchInput value={search.value} onChange={search.onChange} label={search.label} maxLength={search.maxLength} withIcon={phone || search.icon} size={phone ? "touch" : "default"}/>
    {search.error ? <p role="alert" className="text-xs text-[var(--color-danger)]">{search.error}</p> : null}
  </div> : null;
  const chips = <AppliedFilters items={applied} phone={phone} onClear={onClear} focusBar={focusBar}/>;

  if (phone) {
    const sheet = items.length > 0 || view;
    const order = sort ? <SortMenu columns={sort.columns} sort={sort.value} onSortChange={sort.onChange} icon={!!search}/> : null;
    return <div {...frame} className="mb-4 flex flex-col gap-3 in-data-[slot=surface]:mb-0 in-data-[slot=surface]:p-4">
      <div className="flex items-start gap-2">
        {box}
        {sheet ? <PhoneFilters items={items} named={!search} sort={order} view={view} onClear={onClear}/> : order}
      </div>
      {chips}
      {trailing ? <div className="flex flex-wrap items-center gap-2 *:flex-1 [&_button]:min-h-11 [&_button]:w-full">{trailing}</div> : null}
    </div>;
  }

  const inSight = items.filter(item => item.filter.pinned), rest = items.filter(item => !item.filter.pinned);
  // A single list more does not need a panel to choose it from: «Más filtros» opens it.
  const [first] = rest, only = rest.length === 1 && "options" in first.filter ? { ...first, filter: first.filter } : null;
  const order = sort ? <SortMenu columns={sort.columns} sort={sort.value} onSortChange={sort.onChange}/> : null;
  return <div {...frame} className="mb-4 flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--color-panel-border)] bg-[var(--color-filter-surface)] px-4 py-3.5">
    <div className="flex flex-wrap items-start gap-2">
      {box}
      {inSight.map(({ filter }) => <Fragment key={filter.key}>{"options" in filter ? <Choice filter={filter} trigger="button" className="max-w-72"/> : filter.picker ?? filter.fields}</Fragment>)}
      {only ? <Choice filter={only.filter} trigger="button" titled triggerLabel={<>
        <SlidersIcon aria-hidden="true" className="size-4"/>
        {t("filterBar.more")}
        {only.applied ? <>{" "}<span className={cn(badge, "size-4 text-[length:var(--text-caption)]")}>1</span></> : null}
      </>}/> : rest.length > 0 ? <FilterPanel label={t("filterBar.filters")} disabled={panelDisabled} sections={rest.map(({ filter, applied: isApplied, clear }) => ({
        key: filter.key, label: filter.label, separated: filter.separated, group: filter.group, note: filter.note, applied: isApplied, onClear: clear,
        content: "options" in filter ? <Choice filter={filter}/> : filter.picker ?? filter.fields,
      }))}/> : null}
      {trailing || view || order ? <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{trailing}{view}{order}</div> : null}
    </div>
    {chips}
  </div>;
}
