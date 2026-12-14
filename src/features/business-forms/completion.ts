import { localizedValue } from "./editorModel";
import type { ChannelMode, ConversationProblem, DraftEditorValue, DraftQuestion, FormCulture } from "./model";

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

// Why a question of the draft being edited is not loaded conversing, by its type and origin (the server's rule, so it shows before
// saving). Only the size of the reading needs the server.
function exclusion(question: DraftQuestion): ConversationProblem["code"] | null {
  if (question.type === "group") return "Forms.Conversation.Rows";
  if (question.type === "multiChoice") return "Forms.Conversation.MultipleChoice";
  if (question.type === "location") return "Forms.Conversation.Location";
  if (question.type === "photo" && question.files.photoSource === "camera") return "Forms.Conversation.CameraOnly";
  const source = question.type === "choice" ? question.source : null;
  if (source?.groupBy) return "Forms.Conversation.ChooseFirst";
  if (source?.match?.some(match => "questionId" in match && !!match.questionId)) return "Forms.Conversation.DependentList";
  return null;
}

/** The questions that are not loaded conversing, with their names now; `serverProblems` are those of the saved draft. */
export function conversationNotices(value: DraftEditorValue, serverProblems: readonly ConversationProblem[], culture: FormCulture) {
  const name = (question: DraftQuestion) => localizedValue(question.label, culture, value.draft.culture);
  const excluded: { code: ConversationProblem["code"]; name: string; key: string }[] = [];
  const tooLarge: string[] = [];
  const saved = new Set(serverProblems.filter(problem => problem.code === "Forms.Conversation.ReadingTooLarge").map(problem => problem.fieldId.toLowerCase()));
  for (const question of value.draft.fields) {
    if ("repeated" in question && question.repeated) continue;
    const code = exclusion(question);
    if (code) excluded.push({ code, name: name(question), key: question.localId });
    else if (question.fieldId && saved.has(question.fieldId.toLowerCase())) tooLarge.push(name(question));
  }
  return { count: excluded.length + tooLarge.length, excluded, tooLarge };
}
