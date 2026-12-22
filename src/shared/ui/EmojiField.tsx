import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./button";
import { Emoji } from "./Emoji";
import { EmojiDialog } from "./EmojiDialog";

/// The emoji of a folder (IW1-B, 2026-12-22): the chosen one drawn large and «Cambiar ícono», which opens «Elegir ícono». Inside a
/// `FormField`, the button takes its id and description; its name says what is chosen.
export function EmojiField({ id, value, onChange, disabled = false, "aria-describedby": describedBy }: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  "aria-describedby"?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]">
        <Emoji emoji={value} className="size-7" />
      </span>
      <Button id={id} type="button" variant="outline" disabled={disabled} aria-label={t("emojiPicker.changeNamed", { emoji: value })}
        aria-describedby={describedBy} onClick={() => setOpen(true)}>
        {t("emojiPicker.change")}
      </Button>
      {open ? <EmojiDialog value={value} onChoose={chosen => { setOpen(false); if (chosen !== value) onChange(chosen); }} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
