import { useState } from "react";
import { RadioGroup } from "radix-ui";
import { useTranslation } from "react-i18next";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { foldSearchText } from "@/shared/lib/searchText";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { SearchIcon } from "./icons";
import { Input } from "./input";
import { isMenuIconName, menuIconGroups, menuIcons, menuIconsOf, type MenuIconGroup, type MenuIconName } from "./menuIcons";

type Filter = MenuIconGroup | "all";

/// The icon of a menu, chosen from about two hundred (IC1-C and IC2-A, 2026-12-21): the chosen one drawn large with its name and
/// «Cambiar ícono», which opens «Elegir ícono». It is the written exception to «Picker is the only way to choose from a list»: the
/// drawings are what is chosen, so they are seen whole and with their names. Inside a `FormField`, the button takes its id and
/// description; its name says what is chosen.
export function MenuIconField({ id, value, onChange, disabled = false, "aria-describedby": describedBy }: {
  id?: string;
  value: MenuIconName;
  onChange: (value: MenuIconName) => void;
  disabled?: boolean;
  "aria-describedby"?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const Icon = menuIcons[value];
  const name = t(`menuIcons.${value}`);
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-brand-600)]">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      <Button id={id} type="button" variant="outline" disabled={disabled} aria-label={t("menuIconPicker.changeNamed", { name })}
        aria-describedby={describedBy} onClick={() => setOpen(true)}>
        {t("menuIconPicker.change")}
      </Button>
      {open ? <MenuIconDialog value={value} onChoose={chosen => { setOpen(false); if (chosen !== value) onChange(chosen); }} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/// How well an icon answers a search, without accents: its name from the start, a word of its name, anywhere in its name, and
/// last the words that find it (the other language among them). -1 does not answer it.
function rank(name: string, words: string, needle: string): number {
  const label = foldSearchText(name);
  if (label.startsWith(needle)) return 0;
  if (label.split(/[\s-]+/).some(word => word.startsWith(needle))) return 1;
  if (label.includes(needle)) return 2;
  return foldSearchText(words).includes(needle) ? 3 : -1;
}

/// «Elegir ícono»: the search, the trades with how many answer it, and the icons with their names, by trade. Choosing marks one;
/// «Elegir» or a double click takes it.
function MenuIconDialog({ value, onChoose, onClose }: { value: MenuIconName; onChoose: (value: MenuIconName) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const restoreFocus = useRestoreFocusOnClose();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [marked, setMarked] = useState<MenuIconName>(value);
  const needle = foldSearchText(search.trim());
  const found = menuIconGroups.flatMap(group => menuIconsOf(group).map((name, index) => {
    const order = needle ? rank(t(`menuIcons.${name}`), `${name} ${t(`menuIconWords.${name}`)}`, needle) : 0;
    return { name, group, index, order };
  })).filter(icon => icon.order >= 0);
  const shown = found.filter(icon => filter === "all" || icon.group === filter)
    // A search puts first what answers it best; without one, the trades in their order.
    .sort((a, b) => needle ? a.order - b.order : 0);
  const filters: { readonly key: Filter; readonly count: number }[] = [
    { key: "all", count: found.length },
    ...menuIconGroups.map(group => ({ key: group, count: found.filter(icon => icon.group === group).length })),
  ];
  const groupName = (key: Filter) => t(`menuIconGroups.${key}`);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent mobileFullscreen aria-describedby={undefined} onCloseAutoFocus={restoreFocus} className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{t("menuIconPicker.title")}</DialogTitle></DialogHeader>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-3.5 text-[var(--color-content-muted)]" />
          <Input type="search" autoFocus value={search} onChange={event => setSearch(event.target.value)} className="pl-8"
            aria-label={t("menuIconPicker.search")} placeholder={t("menuIconPicker.search")} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
          <div role="group" aria-label={t("menuIconPicker.groups")} className="-mx-1 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:w-40 sm:flex-col sm:overflow-visible sm:p-0">
            {filters.map(item => (
              <button key={item.key} type="button" aria-pressed={item.key === filter} onClick={() => setFilter(item.key)}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-2 rounded-[var(--radius-control)] px-2 py-1 text-left text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
                  item.key === filter
                    ? "bg-[var(--color-brand-600)] font-semibold text-[var(--color-brand-ink)]"
                    : "text-[var(--color-content)] hover:bg-[var(--color-surface-muted)]",
                )}>
                <span>{groupName(item.key)}</span>{" "}
                <span className={item.key === filter ? undefined : "text-[var(--color-content-muted)]"}>{t("menuIconPicker.count", { count: item.count })}</span>
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto sm:h-90">
            {shown.length > 0 ? (
              <RadioGroup.Root aria-label={t("menuIconPicker.icons")} value={marked} loop
                onValueChange={next => { if (isMenuIconName(next)) setMarked(next); }}
                className="grid grid-cols-4 gap-1 p-0.5 sm:grid-cols-6">
                {shown.map(({ name }) => {
                  const Icon = menuIcons[name];
                  return (
                    <RadioGroup.Item key={name} value={name} onDoubleClick={() => onChoose(name)}
                      className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] px-1 py-1.5 text-xs text-[var(--color-content)] transition-colors hover:bg-[var(--color-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)] data-[state=checked]:bg-[var(--color-brand-600)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--color-brand-ink)]">
                      <Icon className="size-5" />
                      <span className="line-clamp-2 text-center leading-tight">{t(`menuIcons.${name}`)}</span>
                    </RadioGroup.Item>
                  );
                })}
              </RadioGroup.Root>
            ) : (
              <p role="status" className="px-2 py-10 text-center text-sm text-[var(--color-content-muted)]">
                {filter === "all"
                  ? t("menuIconPicker.noMatches", { search: search.trim() })
                  : t("menuIconPicker.noMatchesIn", { search: search.trim(), group: groupName(filter) })}
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>{t("actions.cancel")}</Button>
          <Button type="button" onClick={() => onChoose(marked)}>{t("menuIconPicker.choose")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
