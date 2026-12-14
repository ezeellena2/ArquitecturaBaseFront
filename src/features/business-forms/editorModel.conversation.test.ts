import { describe, expect, it } from "vitest";
import { fixtureDefinition } from "@/test/visual/formFixtures";
import { openDraftSession } from "./draftSession";
import { draftReviewLines } from "./draftReviewLines";
import { createDraftReview, resolveDraftReview } from "./editorModel";
import type { ChannelMode } from "./model";

// CC1-A: «Dónde se completa» in a conflict carries its modes, compared and kept as a whole.
const open = (channelModes?: readonly ChannelMode[]) => {
  const definition = fixtureDefinition();
  return openDraftSession({ actorId: "actor", editorId: "editor" }, { ...definition, draft: { ...definition.draft, ...channelModes ? { channelModes } : {} } }).value;
};
describe("channel modes in a draft conflict", () => {
  it.each([[["conversation"] as const, "completedIn.conversation"], [["channelForm", "conversation"] as const, "completedIn.both"]])(
    "keeps mine %s with its words", (modes, words) => {
      const mine = open(modes);
      const saved = fixtureDefinition();
      const review = createDraftReview(mine, saved);
      const row = review.rows.find(item => item.kind === "appOnly")!;
      expect(draftReviewLines(review, row, { culture: "es", catalogs: false })).toEqual([{ key: "value",
        before: { kind: "key", key: "completedIn.channels" }, after: { kind: "key", key: words } }]);
      expect(resolveDraftReview(review, Object.fromEntries(review.rows.map(item => [item.id, "mine"])))?.draft.channelModes).toEqual(modes);
      expect(resolveDraftReview(review, Object.fromEntries(review.rows.map(item => [item.id, "current"])))?.draft).not.toHaveProperty("channelModes");
    });
});
