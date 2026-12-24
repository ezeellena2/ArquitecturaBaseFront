import { useContext, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { parseSort, sortValue, startsDescending, type SortKind } from "@/shared/lib/sort";
import { Button } from "./button";
import type { Column } from "./DataTable";
import { Dialog, DialogContent } from "./dialog";
import { filterSheetFrame, FilterSheetFooter, FilterSheetHeader, FilterSheetRow, FilterSheetStep } from "./FilterSheet";
import { FilterSheetContext } from "./filterSheetContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { CheckIcon, ChevronDownIcon, SortIcon } from "./icons";

interface SortOption {
  id: string;
  label: string;
  kind: SortKind;
  texts?: Column<never>["sortTexts"];
}

interface PhoneOption {
  key: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
}

/// Un grupo de la lista a pantalla completa del celular: su título y un renglón de 56 px por opción, como los de `Picker`, con
/// la tilde a la izquierda en la elegida.
function PhoneGroup({ id, title, options }: { id: string; title: string; options: readonly PhoneOption[] }) {
  return (
    <div role="radiogroup" aria-labelledby={id}>
      <p id={id} className="px-4 pt-4 pb-1 text-[length:var(--text-caption)] font-semibold tracking-[0.06em] uppercase text-[var(--color-content-muted)]">{title}</p>
      {options.map(option => (
        <button key={option.key} type="button" role="radio" aria-checked={option.checked} onClick={option.onSelect}
          className="flex min-h-14 w-full items-center gap-3 border-b border-[var(--color-border)]/50 px-4 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-brand-600)]">
          <span className="flex size-6 shrink-0 items-center justify-center">{option.checked ? <CheckIcon className="size-5" /> : null}</span>
          <span className="min-w-0 flex-1">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

/// «Ordenar por» (OT1-C, 2026-11-22): va último en la barra de filtros, separado de ellos porque no saca filas. Dice el
/// orden con palabras («Recibida, más reciente primero») y abre una lista con la columna (las que ordenan, en el orden de
/// la tabla) y los dos sentidos, nombrados según el dato. Cada elección se aplica enseguida y la lista queda abierta hasta
/// tocar afuera o Escape; elegir otra columna la ordena en su sentido útil. Mueve el mismo `sort` que el encabezado.
/// Sin orden elegido y con un orden de siempre compuesto, dice «Ordenar por».
///
/// En el celular su lista se abre a pantalla completa. Adentro de «Filtros y orden» (`FilterSheetContext`) es un renglón más; en
/// una barra sin filtros, un botón con su ícono al lado del buscador (`icon`) o, sin buscador, uno a todo el ancho.
///
/// Arma la lista con las piezas de menú de «Columnas»; cuando llegue la pieza única para elegir (DS1-A), pasa a ella.
export function SortMenu<TRow>({ columns, sort, onSortChange, icon = false }: {
  /// Las columnas visibles de la tabla: la lista ofrece las que ordenan.
  columns: readonly Column<TRow>[];
  /// El orden que se ve: el de la dirección o, sin uno elegido, el de siempre si es una columna.
  sort?: string;
  /// Recibe el orden elegido, "campo" o "-campo" (`usePagination.setSort`).
  onSortChange: (sort: string) => void;
  /// On the phone, only its icon: the search next to it takes the rest of the row.
  icon?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const phone = useMediaQuery("(width < 640px)");
  const sheet = useContext(FilterSheetContext);
  const [open, setOpen] = useState(false);
  // En el celular el botón sólo abre la lista: al cerrarla, el foco vuelve al botón.
  const restore = useRestoreFocusOnClose(open && phone);
  const columnTitle = useId();
  const orderTitle = useId();
  const options: SortOption[] = columns.flatMap(column => column.sortable ? [{ id: column.id, label: column.header, kind: column.sortKind, texts: column.sortTexts }] : []);
  const parsed = parseSort(sort);
  const current = parsed ? options.find(option => option.id === parsed.field) : undefined;
  const descending = !!parsed?.descending;
  const direction = (desc: boolean) => desc ? "desc" : "asc";
  const label = current ? t("sort.button", { column: current.label, order: current.texts?.[direction(descending)] ?? t(`sort.${current.kind}.${direction(descending)}Short`) }) : t("sort.label");
  // Alone in its row, a direction starts with a capital.
  const named = ({ kind, texts }: SortOption, desc: boolean) => texts ? texts[direction(desc)].charAt(0).toLocaleUpperCase(i18n.language) + texts[direction(desc)].slice(1) : t(`sort.${kind}.${direction(desc)}`);
  // Los dos sentidos, primero el útil.
  const directions = current ? [startsDescending(current.kind), !startsDescending(current.kind)] : [];
  const pickColumn = (option: SortOption) => {
    if (option.id !== current?.id) onSortChange(sortValue(option.id, startsDescending(option.kind)));
  };
  const pickDirection = (desc: boolean) => {
    if (current && desc !== descending) onSortChange(sortValue(current.id, desc));
  };
  const name = current ? t("sort.current", { order: label }) : undefined;

  if (phone) {
    const groups = (
      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        <PhoneGroup id={columnTitle} title={t("sort.column")} options={options.map(option => ({
          key: option.id, label: option.label, checked: option.id === current?.id, onSelect: () => pickColumn(option) }))} />
        {current ? <PhoneGroup id={orderTitle} title={t("sort.order")} options={directions.map(desc => ({
          key: direction(desc), label: named(current, desc), checked: desc === descending, onSelect: () => pickDirection(desc) }))} /> : null}
      </div>
    );
    if (sheet) {
      return (
        <>
          <FilterSheetRow label={t("sort.label")} names={current ? [label] : []} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} />
          <Dialog open={open} onOpenChange={setOpen}>
            <FilterSheetStep title={t("sort.label")} onBack={() => setOpen(false)} onCloseAutoFocus={restore}>{groups}</FilterSheetStep>
          </Dialog>
        </>
      );
    }
    return (
      <>
        {icon ? (
          <Button type="button" variant="outline" size="icon-touch" aria-label={name ?? t("sort.label")} onClick={() => setOpen(true)}><SortIcon className="size-5" /></Button>
        ) : (
          <Button type="button" variant="outline" size="touch" aria-label={name} onClick={() => setOpen(true)} className="w-full">
            <SortIcon className="size-4" />
            <span className="min-w-0 flex-1 truncate text-left">{label}</span>
            <ChevronDownIcon className="size-3.5" />
          </Button>
        )}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent placement="right" showCloseButton={false} aria-describedby={undefined} onCloseAutoFocus={restore} className={filterSheetFrame}>
            <FilterSheetHeader title={t("sort.label")} onClose={() => setOpen(false)} />
            {groups}
            <FilterSheetFooter clearLabel="" onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" aria-label={name} className="ml-auto">
          <SortIcon className="size-4" />
          <span className="min-w-0 truncate">{label}</span>
          <ChevronDownIcon className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel id={columnTitle}>{t("sort.column")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current?.id ?? ""} aria-labelledby={columnTitle}>
          {options.map(option => (
            <DropdownMenuRadioItem key={option.id} value={option.id} onSelect={event => { event.preventDefault(); pickColumn(option); }}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {current ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel id={orderTitle}>{t("sort.order")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={direction(descending)} aria-labelledby={orderTitle}>
              {directions.map(desc => (
                <DropdownMenuRadioItem key={direction(desc)} value={direction(desc)} onSelect={event => { event.preventDefault(); pickDirection(desc); }}>
                  {named(current, desc)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
