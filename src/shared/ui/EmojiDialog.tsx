import { useDeferredValue, useEffect, useRef, useState, type RefObject } from "react";
import { RadioGroup } from "radix-ui";
import { useTranslation } from "react-i18next";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { foldSearchText } from "@/shared/lib/searchText";
import { cn } from "@/shared/lib/utils";
import { Button } from "./button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { Emoji } from "./Emoji";
import { emojiGroups, loadEmojis, type EmojiEntry, type EmojiGroup, type EmojiGroupKey } from "./emojis/emojis";
import { SearchIcon } from "./icons";
import { Input } from "./input";
import { Skeleton } from "./skeleton";

/// How well an emoji answers a search, without accents: its name begins with that word, or with those letters, a word of
/// its name does, and last a word that finds it. -1 does not answer it.
function rank([, name, words]: EmojiEntry, needle: string): number {
  const label = foldSearchText(name);
  if (`${label} `.startsWith(`${needle} `)) return 0;
  if (label.startsWith(needle)) return 1;
  if (` ${label}`.includes(` ${needle}`)) return 2;
  return ` ${foldSearchText(words)}`.includes(` ${needle}`) ? 3 : -1;
}

type Loaded = { readonly language: string; readonly attempt: number; readonly groups: readonly EmojiGroup[] | null };

/// «Elegir ícono» (IC1-C with the emojis of IW1-B, 2026-12-22): the search over all of them, the groups, and the emojis of one group
/// with their names. It is the written exception to «Picker is the only way to choose from a list»: the drawings are what is chosen,
/// so they are seen whole. Choosing marks one; «Elegir» or a double click takes it. With `onRemove`, «Quitar ícono» leaves none.
export function EmojiDialog({ value, title, onChoose, onRemove, onClose, pending = false, focusFallback }: {
  value: string | null;
  title?: string;
  onChoose: (value: string) => void;
  onRemove?: () => void;
  onClose: () => void;
  /** What was chosen is being saved: the dialog waits open. */
  pending?: boolean;
  focusFallback?: RefObject<HTMLElement | null>;
}) {
  const { t, i18n } = useTranslation();
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const language = i18n.language.startsWith("en") ? "en" : "es";
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<EmojiGroupKey | null>(null);
  const [marked, setMarked] = useState(value);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let current = true;
    const finish = (groups: readonly EmojiGroup[] | null) => { if (current) setLoaded({ language, attempt, groups }); };
    void loadEmojis(language).then(finish, () => finish(null));
    return () => { current = false; };
  }, [language, attempt]);
  const ready = loaded?.language === language && loaded.attempt === attempt ? loaded : null;
  const groups = ready?.groups ?? null;
  const typed = search.trim();
  const needle = foldSearchText(useDeferredValue(typed));
  const group = picked ?? groups?.find(entry => entry.emojis.some(([emoji]) => emoji === value))?.key ?? "objects";
  const shown = !groups ? [] : needle
    ? groups.flatMap(entry => entry.emojis).map(entry => ({ entry, order: rank(entry, needle) })).filter(found => found.order >= 0)
      .sort((a, b) => a.order - b.order).map(found => found.entry)
    : groups.find(entry => entry.key === group)?.emojis ?? [];
  // The chosen one can be below the fold of its group.
  useEffect(() => { if (groups) list.current?.querySelector("[data-state=checked]")?.scrollIntoView?.({ block: "nearest" }); }, [groups]);

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent mobileFullscreen aria-describedby={undefined} onCloseAutoFocus={restoreFocus} closeDisabledReason={pending ? t("emojiPicker.saving") : undefined} className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{title ?? t("emojiPicker.title")}</DialogTitle></DialogHeader>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-3.5 text-[var(--color-content-muted)]" />
          <Input type="search" autoFocus value={search} onChange={event => setSearch(event.target.value)} className="pl-8"
            aria-label={t("emojiPicker.search")} placeholder={t("emojiPicker.search")} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
          <div role="group" aria-label={t("emojiPicker.groups")} className="-mx-1 flex shrink-0 gap-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:w-44 sm:flex-col sm:overflow-visible sm:p-0">
            {emojiGroups.map(key => {
              const pressed = !typed && key === group;
              return (
                // A search looks in every group; choosing one leaves the search.
                <button key={key} type="button" aria-pressed={pressed} onClick={() => { setSearch(""); setPicked(key); }}
                  className={cn(
                    "shrink-0 rounded-[var(--radius-control)] px-2 py-1 text-left text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)]",
                    pressed
                      ? "bg-[var(--color-brand-600)] font-semibold text-[var(--color-brand-ink)]"
                      : "text-[var(--color-content)] hover:bg-[var(--color-surface-muted)]",
                  )}>
                  {t(`emojiGroups.${key}`)}
                </button>
              );
            })}
          </div>
          <div ref={list} className="min-h-0 flex-1 overflow-y-auto sm:h-90">
            {!ready ? (
              <div role="status" aria-label={t("emojiPicker.loading")} className="grid grid-cols-4 gap-1 p-0.5 sm:grid-cols-6">
                {Array.from({ length: 24 }, (_, index) => <Skeleton key={index} className="h-16" />)}
              </div>
            ) : !groups ? (
              <div className="flex flex-col items-start gap-2 p-2">
                <p role="status" className="text-sm text-[var(--color-content-muted)]">{t("emojiPicker.loadFailed")}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setAttempt(previous => previous + 1)}>{t("actions.retry")}</Button>
              </div>
            ) : shown.length > 0 ? (
              <RadioGroup.Root aria-label={t("emojiPicker.icons")} value={marked} loop onValueChange={setMarked} disabled={pending}
                className="grid grid-cols-4 gap-1 p-0.5 sm:grid-cols-6">
                {shown.map(([emoji, name]) => (
                  <RadioGroup.Item key={emoji} value={emoji} onDoubleClick={() => onChoose(emoji)}
                    className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] px-1 py-1.5 text-xs text-[var(--color-content)] transition-colors hover:bg-[var(--color-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)] data-[state=checked]:bg-[var(--color-brand-600)] data-[state=checked]:font-semibold data-[state=checked]:text-[var(--color-brand-ink)]">
                    <Emoji emoji={emoji} className="size-7" />
                    <span className="line-clamp-2 text-center leading-tight first-letter:uppercase">{name}</span>
                  </RadioGroup.Item>
                ))}
              </RadioGroup.Root>
            ) : (
              <p role="status" className="px-2 py-10 text-center text-sm text-[var(--color-content-muted)]">{t("emojiPicker.noMatches", { search: typed })}</p>
            )}
          </div>
        </div>
        <DialogFooter>
          {onRemove && value !== null ? <Button type="button" variant="outline" disabled={pending} onClick={onRemove} className="sm:mr-auto">{t("emojiPicker.remove")}</Button> : null}
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t("actions.cancel")}</Button>
          <Button type="button" disabled={marked === null} pending={pending} onClick={() => { if (marked !== null) onChoose(marked); }}>
            {t(pending ? "emojiPicker.saving" : "emojiPicker.choose")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
