// Writes the emojis «Elegir ícono» offers (IW1-B): es.json and en.json, next to this file, from the package emojibase-data, which is
// not a dependency: only its data, trimmed, is kept here (MIT License, Copyright (c) Miles Johnson; names from Unicode CLDR).
//   npm pack emojibase-data@18.0.0, unpack it and: node src/shared/ui/emojis/generate.mjs <folder of the package>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Usage: node src/shared/ui/emojis/generate.mjs <folder of emojibase-data>");
// The groups of Unicode, in the order they are offered. Components (2) are not icons, and of the flags (9) only the plain ones stay.
const groups = [[7, "objects"], [5, "places"], [3, "nature"], [4, "food"], [6, "activities"], [1, "people"], [0, "faces"], [8, "symbols"], [9, "flags"]];
// Phones that are a few years old draw up to this version.
const newest = 15;
// A person comes once, without gender: the farmer, not also the man and the woman.
const gendered = /[\u{1F468}\u{1F469}\u2640\u2642]/u;
const countryFlag = /[\u{1F1E6}-\u{1F1FF}\u{E0020}-\u{E007F}]/u;
for (const language of ["es", "en"]) {
  const all = JSON.parse(readFileSync(join(source, language, "data.json"), "utf8"));
  const kept = groups.map(([number, key]) => ({ key, emojis: all
    .filter(item => item.group === number && item.version <= newest && !countryFlag.test(item.emoji)
      && !(gendered.test(item.emoji) && item.emoji.includes("\u200D")))
    .sort((a, b) => a.order - b.order)
    .map(item => [item.emoji, item.label, (item.tags ?? []).filter(tag => !item.label.includes(tag)).join(" ")]) }));
  writeFileSync(join(import.meta.dirname, `${language}.json`),
    `[\n${kept.map(group => `{"key":"${group.key}","emojis":[\n${group.emojis.map(item => JSON.stringify(item)).join(",\n")}]}`).join(",\n")}\n]\n`);
  console.log(language, kept.map(group => `${group.key} ${group.emojis.length}`).join(", "));
}
