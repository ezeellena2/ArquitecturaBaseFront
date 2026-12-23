import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { shortMost, summarizeChoices } from "@/shared/lib/summarizeChoices";
import { cn } from "@/shared/lib/utils";

/**
 * DS2-A: the chosen names that fit and «y N más» for the rest, which is never cut; what holds it never grows. It measures on its own width,
 * again when that width changes. In the bar of a listing (`short`) it says at most three, or the first two of more; and a button, which is
 * as wide as its text, gives the pixels it can take (`room`) instead of its width.
 */
export function ChoiceSummary({ labels, short = false, room, className }: { labels: readonly string[]; short?: boolean; room?: number; className?: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLSpanElement>(null), probe = useRef<HTMLSpanElement>(null);
  const key = labels.join("\n");
  const [summary, setSummary] = useState<{ key: string; names: string; more: string | null } | null>(null);
  useLayoutEffect(() => {
    const container = box.current, measure = probe.current, list = key.split("\n");
    if (!container || !measure) return;
    const update = () => {
      const width = room ?? container.clientWidth;
      const next = summarizeChoices(list, text => { measure.textContent = text; return measure.getBoundingClientRect().width <= width; },
        count => t("picker.andMore", { count }), short ? shortMost(list.length) : undefined);
      // What was measured does not stay written in the page.
      measure.textContent = "";
      setSummary(previous => previous?.key === key && previous.names === next.names && previous.more === next.more ? previous : { key, ...next });
    };
    update();
    if (room !== undefined) return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    return () => observer.disconnect();
  }, [key, room, short, t]);
  const shown = summary?.key === key ? summary : { names: labels.join(", "), more: null };
  return <span ref={box} aria-hidden="true" className={cn("relative flex min-w-0 flex-1 overflow-hidden", className)} style={room === undefined ? undefined : { maxWidth: room }}>
    <span className="truncate">{shown.names}</span>
    {shown.more ? <span className="shrink-0 whitespace-pre">{` ${shown.more}`}</span> : null}
    <span ref={probe} className="invisible absolute top-0 left-0 whitespace-pre"/>
  </span>;
}
