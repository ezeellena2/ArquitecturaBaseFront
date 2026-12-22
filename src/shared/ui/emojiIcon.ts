import { createElement, type ComponentType } from "react";
import { Emoji } from "./Emoji";

const icons = new Map<string, ComponentType<{ className?: string }>>();

/// The same emoji is always the same component, so what takes an icon (the side menu) does not mount it again.
export function emojiIcon(emoji: string): ComponentType<{ className?: string }> {
  let icon = icons.get(emoji);
  if (!icon) {
    icon = ({ className }) => createElement(Emoji, { emoji, className });
    icons.set(emoji, icon);
  }
  return icon;
}
