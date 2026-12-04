import { useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { cn } from "@/shared/lib/utils";
import { ActionTooltip } from "@/shared/ui/ActionTooltip";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { ArrowDownIcon, ArrowUpIcon, CloseIcon } from "@/shared/ui/icons";
import { Spinner } from "@/shared/ui/Spinner";

/** Where the open item stands in its list and what moving does; the owner keeps the list (`useSidePanelNavigation`). */
export interface SidePanelNavigation {
  previous: boolean; next: boolean; busy?: boolean; position?: number; count?: number; selectionId?: string; focusRequest?: number;
  onMove: (direction: number) => void; onClose: () => void;
  error?: unknown; onRetry?: () => unknown; retrying?: boolean;
  /** The position in the words of its list («1 de 2 por aprobar»); without it, «1 de 2». */
  positionLabel?: string;
  /** When the open item does not belong to the list behind the panel (a colleague's request, SO41): hides ↑ ↓ and the position. */
  unlisted?: boolean;
}

/**
 * The panel next to a list (board D2): ↑ ↓ go through the list, × and Escape close it, the foot says where it is and on a phone it
 * takes the screen as a dialog. Its owner names it (`label`, the accessible name) and says what failed when moving could not read
 * the list (`failedLabel`, above «Reintentar»).
 */
export function SidePanelFrame({ title, label, failedLabel, status, subtitle, navigation, children, actions, navigationActions, loading, footer, flush = false }: {
  title: string; label: string; failedLabel: string; loading?: boolean; status?: ReactNode; subtitle?: ReactNode; navigation: SidePanelNavigation;
  children: ReactNode; actions?: ReactNode;
  /** Icon actions placed right before ↑ ↓ × in the top-right bar, separated by a vertical line (the trash icon of SO35). */
  navigationActions?: ReactNode;
  /** Actions fixed at the foot, out of the scroll (a received document, DOC5-A); on a computer the position goes on their left. */
  footer?: ReactNode;
  /**
   * The body without its margin or its own scroll: a column that its content fills edge to edge and that scrolls by itself, as
   * the conversation of a request (`MessageHistory`, SO6-A).
   */
  flush?: boolean;
}) {
  const { t } = useTranslation();
  const mobile = useMediaQuery("(width < 640px)");
  // On a phone ↑ ↓ × are touched in 44 px, like the other touch controls (SO8): side by side, without the gap between them so
  // that the drawing stays as compact, and the title row is as tall so that a title of one line stays centered with them.
  const touch = mobile ? "size-11" : undefined;
  const panel = useRef<HTMLElement | null>(null);
  const previous = useRef<HTMLButtonElement | null>(null);
  const next = useRef<HTMLButtonElement | null>(null);
  const navigationFocus = useRef<"previous" | "next" | null>(null);
  // While it reads another item (an arrow, another row), the previous one stays in sight, dimmed and out of reach, with the
  // spinner next to the title (decision of 2026-10-31).
  const switching = !!navigation.busy;
  useLayoutEffect(() => { if (!panel.current?.contains(document.activeElement)) panel.current?.focus(); }, [navigation.selectionId, navigation.focusRequest, mobile]);
  // The dimmed body lets go of the focus it held: when the other item arrives, the focus comes back to the panel.
  useLayoutEffect(() => { if (!switching && document.activeElement === document.body) panel.current?.focus(); }, [switching]);
  useLayoutEffect(() => {
    if (loading) return;
    const active = document.activeElement;
    if ((!navigation.previous && navigationFocus.current === "previous" && (active === previous.current || active === document.body)) || (!navigation.next && navigationFocus.current === "next" && (active === next.current || active === document.body))) panel.current?.focus();
  }, [loading, navigation.previous, navigation.next]);
  const position = !navigation.unlisted && navigation.position !== undefined && navigation.count !== undefined
    ? navigation.positionLabel ?? t("sidePanel.position", { position: navigation.position, count: navigation.count }) : null;
  const interaction = {
    ref: (node: HTMLElement | null) => { panel.current = node; },
    "aria-busy": loading,
    "aria-label": label,
    tabIndex: -1,
    onFocusCapture: (event: FocusEvent<HTMLElement>) => { navigationFocus.current = event.target === previous.current ? "previous" : event.target === next.current ? "next" : null; },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input,textarea,select,[contenteditable="true"],[role="combobox"],[role="listbox"],[role="menu"]')) return;
      const dialog = target?.closest('[role="dialog"]');
      if (dialog && dialog !== panel.current) return;
      if (event.key === "Escape") { event.preventDefault(); navigation.onClose(); }
      if (navigation.unlisted) return;
      // A region that scrolls with the keyboard (the photo of a document, brought closer) keeps the arrows for itself.
      if ((event.key === "ArrowUp" || event.key === "ArrowDown") && target?.closest('[role="tablist"],[role="region"][tabindex="0"]')) return;
      if (event.key === "ArrowUp" && navigation.previous && !navigation.busy) { event.preventDefault(); navigation.onMove(-1); }
      if (event.key === "ArrowDown" && navigation.next && !navigation.busy) { event.preventDefault(); navigation.onMove(1); }
    },
  };
  const heading = <h2 className="min-w-0 max-w-full truncate text-lg font-semibold max-sm:basis-full max-sm:whitespace-normal max-sm:break-words">{title}</h2>;
  // The panel actions go at the right edge of the header, in the title row before ↑ ↓ ×: if they do not fit next to the
  // title they go down a row and stay at the right edge, as in a Surface. ↑ ↓ × keep their place at the top right.
  const content = <>
    <header className="shrink-0 border-b border-[var(--color-border)] px-4 py-3">
      <div className="flex items-start gap-2">
        <div className={cn("flex min-h-7.5 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1", mobile && "min-h-11")}>
          {mobile ? <DialogTitle asChild>{heading}</DialogTitle> : heading}{switching ? <Spinner/> : null}{status}
          {mobile && position !== null ? <span className="text-xs text-[var(--color-content-muted)]">{position}</span> : null}
          {actions ? <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">{actions}</div> : null}
        </div>
        <div className={cn("flex shrink-0 items-center gap-2", mobile && "gap-0")}>
          {navigationActions ? (
            <>
              <div className="flex items-center">{navigationActions}</div>
              <span aria-hidden="true" className={cn("h-4 w-px bg-[var(--color-border)]", mobile && "mx-1")} />
            </>
          ) : null}
          {/* The keyboard shortcuts go in the tooltips, not at the foot (decision of 2026-10-31); the phone has no keyboard. */}
          {!navigation.unlisted ? <>
            <ActionTooltip label={t(mobile ? "sidePanel.previous" : "sidePanel.previousShortcut")}><span className="inline-flex"><Button ref={previous} type="button" variant="ghost" size="icon" className={touch} aria-label={t("sidePanel.previous")} aria-keyshortcuts={mobile ? undefined : "ArrowUp"} disabled={!navigation.previous || navigation.busy} onClick={() => navigation.onMove(-1)}><ArrowUpIcon className="size-4"/></Button></span></ActionTooltip>
            <ActionTooltip label={t(mobile ? "sidePanel.next" : "sidePanel.nextShortcut")}><span className="inline-flex"><Button ref={next} type="button" variant="ghost" size="icon" className={touch} aria-label={t("sidePanel.next")} aria-keyshortcuts={mobile ? undefined : "ArrowDown"} disabled={!navigation.next || navigation.busy} onClick={() => navigation.onMove(1)}><ArrowDownIcon className="size-4"/></Button></span></ActionTooltip>
          </> : null}
          <ActionTooltip label={t(mobile ? "actions.close" : "sidePanel.closeShortcut")}><Button type="button" variant="ghost" size="icon" className={touch} aria-label={t("actions.close")} aria-keyshortcuts={mobile ? undefined : "Escape"} onClick={navigation.onClose}><CloseIcon className="size-4"/></Button></ActionTooltip>
        </div>
      </div>
      {subtitle ? <p className="mt-1 text-sm text-[var(--color-content-muted)]">{subtitle}</p> : null}
    </header>
    <div className={cn("min-h-0 flex-1", flush ? "flex flex-col" : "overflow-y-auto p-4", switching && "opacity-45")} inert={switching || undefined}>{navigation.error && navigation.onRetry ? <div className={cn("space-y-2", flush ? "shrink-0 p-4" : "mb-3")}><p className="text-sm">{failedLabel}</p><Button variant="outline" pending={navigation.retrying} onClick={() => { navigation.onRetry?.(); }}>{t(navigation.retrying ? "sidePanel.retrying" : "actions.retry")}</Button></div> : null}{children}</div>
    {/* The actions of the foot stay out of the scroll; on a computer the position goes on their left. */}
    {footer ? <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--color-border)] px-4 py-2">
      {!mobile && position !== null ? <p className="text-xs text-[var(--color-content-muted)]">{position}</p> : null}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:*:flex-1">{footer}</div>
    </div> : !mobile && position !== null ? <p className="shrink-0 border-t border-[var(--color-border)] px-4 py-2 text-xs text-[var(--color-content-muted)]">{position}</p> : null}
  </>;
  // On a phone it takes the screen, so its left edge is the edge of the screen and goes without the line it has next to a list.
  return mobile ? <Dialog open onOpenChange={open => { if (!open) navigation.onClose(); }}><DialogContent {...interaction} placement="right" showCloseButton={false} aria-modal="true" aria-labelledby={undefined} aria-describedby={undefined} className="top-12 bottom-0 h-[calc(100svh-3rem)] max-w-none gap-0 overflow-hidden border-l-0 p-0" onOpenAutoFocus={event => { event.preventDefault(); panel.current?.focus(); }} onCloseAutoFocus={event => event.preventDefault()} onEscapeKeyDown={event => { event.preventDefault(); navigation.onClose(); }}>{content}</DialogContent></Dialog> : <section {...interaction} className="absolute top-12 right-0 bottom-0 z-20 flex w-[min(32.5rem,100%)] flex-col border-l border-[var(--color-border)] bg-[var(--color-surface)] shadow-xl outline-none">{content}</section>;
}
