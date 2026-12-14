import { localizedValue } from "./editorModel";
import type { ChannelMode, ConversationProblem, DraftEditorValue, FormCulture } from "./model";

type Draft = DraftEditorValue["draft"];
const modes: readonly ChannelMode[] = ["channelForm", "conversation"];

/** The channel modes of a draft (CC1-A). Completed only in the app it has none; without the key, the channel form. */
export function channelModesOf(draft: Draft): readonly ChannelMode[] {
  return draft.appOnly ? [] : draft.channelModes ?? ["channelForm"];
}

export type Completion = "app" | "channels" | "conversation" | "both" | "none";
export function completionOf(draft: Draft): Completion {
  if (draft.appOnly) return "app";
  const chosen = channelModesOf(draft);
  return chosen.length === 0 ? "none" : chosen.length === 2 ? "both" : chosen[0] === "conversation" ? "conversation" : "channels";
}

// «Dónde se completa» as a person reads it; «none» only lives in the editor, until it has one checked.
export const completionKey = { app: "completedIn.app", channels: "completedIn.channels", conversation: "completedIn.conversation", both: "completedIn.both", none: "completedIn.channels" } as const;

/** Checks or unchecks a mode, in their order; the channel form alone has no key, so a draft that never chose keeps its bytes. */
export function withChannelMode(draft: Draft, mode: ChannelMode, checked: boolean): Draft {
  const current = channelModesOf(draft);
  const next = modes.filter(item => item === mode ? checked : current.includes(item));
  const { channelModes: _chosen, ...rest } = draft;
  return next.length === 1 && next[0] === "channelForm" ? rest : { ...rest, channelModes: next };
}

/** The saved questions that are not loaded conversing, by reason, with the names the editor shows now. */
export function conversationNotices(problems: readonly ConversationProblem[], value: DraftEditorValue, culture: FormCulture) {
  const reasons = new Map<ConversationProblem["code"], string[]>();
  let count = 0;
  for (const problem of problems) {
    const question = value.draft.fields.find(item => item.fieldId?.toLowerCase() === problem.fieldId.toLowerCase());
    if (!question) continue;
    count++;
    reasons.set(problem.code, [...reasons.get(problem.code) ?? [], localizedValue(question.label, culture, value.draft.culture)]);
  }
  return { count, reasons: [...reasons].map(([code, names]) => ({ code, names })) };
}
