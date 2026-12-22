/// The emojis «Elegir ícono» offers (IW1-B, 2026-12-22): what a phone of a few years ago draws, by group, with their names in the
/// menu language. `generate.mjs` writes the two lists; each one is downloaded only when the dialog opens.
export const emojiGroups = ["objects", "places", "nature", "food", "activities", "people", "faces", "symbols", "flags"] as const;
export type EmojiGroupKey = (typeof emojiGroups)[number];
/// The emoji, its name and the other words that find it.
export type EmojiEntry = readonly [emoji: string, name: string, words: string];
export interface EmojiGroup { readonly key: EmojiGroupKey; readonly emojis: readonly EmojiEntry[] }

export async function loadEmojis(language: "es" | "en"): Promise<readonly EmojiGroup[]> {
  const list = language === "en" ? await import("./en.json") : await import("./es.json");
  return list.default as unknown as readonly EmojiGroup[];
}

/// The emoji of a folder that has not chosen one, as the server gives it.
export const folderEmoji = "📁";
/// The longest one the server keeps.
export const emojiMaxLength = 32;
