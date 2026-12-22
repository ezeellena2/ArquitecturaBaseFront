import type { ReactNode } from "react";
import { Emoji } from "@/shared/ui/Emoji";
import { FormIcon } from "@/shared/ui/icons";

/// The name of a form or a catalog in a listing, with its emoji before it or, without one, a neutral drawing (IW1-B, 2026-12-22).
export function ItemName({ icon, children }: { icon?: string; children: ReactNode }) {
  return <span className="flex items-center gap-2">
    {icon ? <Emoji emoji={icon} className="size-4 shrink-0" /> : <FormIcon className="size-4 shrink-0 text-[var(--color-content-muted)]" />}
    <span className="min-w-0">{children}</span>
  </span>;
}
