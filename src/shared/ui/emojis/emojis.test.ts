import { describe, expect, it } from "vitest";
import enCommon from "@/locales/en/common.json";
import esCommon from "@/locales/es/common.json";
import { emojiGroups, emojiMaxLength, folderEmoji, loadEmojis } from "./emojis";

// IW1-B (2026-12-22): the lists that `generate.mjs` writes.
describe("the emojis of «Elegir ícono»", () => {
  it.each(["es", "en"] as const)("come by group and once each, with a name, in %s", async language => {
    const groups = await loadEmojis(language);
    expect(groups.map(group => group.key)).toEqual(emojiGroups);
    const all = groups.flatMap(group => group.emojis);
    expect(new Set(all.map(([emoji]) => emoji)).size).toBe(all.length);
    expect(all.every(([emoji, name]) => emoji.length <= emojiMaxLength && name.trim().length > 0)).toBe(true);
    expect(all.map(([emoji]) => emoji)).toContain(folderEmoji);
  });

  it("are the same in both languages, and so are the names of their groups", async () => {
    const [es, en] = await Promise.all([loadEmojis("es"), loadEmojis("en")]);
    expect(es.map(group => group.emojis.map(([emoji]) => emoji))).toEqual(en.map(group => group.emojis.map(([emoji]) => emoji)));
    for (const common of [esCommon, enCommon]) expect(Object.keys(common.emojiGroups)).toEqual(emojiGroups);
  });

  it("bring no skin tones, gendered people nor flags of countries", async () => {
    const all = (await loadEmojis("es")).flatMap(group => group.emojis.map(([emoji]) => emoji));
    expect(all.filter(emoji => /[\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}]/u.test(emoji))).toEqual([]);
    expect(all).toContain("🧑‍🌾");
    expect(all).not.toContain("👨‍🌾");
  });
});
