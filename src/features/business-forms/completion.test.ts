import { describe, expect, it } from "vitest";
import { channelModesOf, completionOf, conversationNotices, withChannelMode } from "./completion";
import type { DraftEditorValue } from "./model";

const draft = (extra: Partial<DraftEditorValue["draft"]> = {}): DraftEditorValue["draft"] => ({ format: 1, culture: "es", submitLabel: { es: "Enviar" }, fields: [], ...extra });
const question = (fieldId: string, label: string) => ({ localId: fieldId, fieldId, replacesFieldId: null, type: "shortText", label: { es: label }, help: null, required: false, maxLength: 80 }) as never;

describe("form completion", () => {
  it("reads a draft without modes as the channel form only", () => {
    expect(channelModesOf(draft())).toEqual(["channelForm"]);
    expect(completionOf(draft())).toBe("channels");
    expect(completionOf(draft({ appOnly: true }))).toBe("app");
    expect(channelModesOf(draft({ appOnly: true }))).toEqual([]);
  });
  it("names the conversation and both modes", () => {
    expect(completionOf(draft({ channelModes: ["conversation"] }))).toBe("conversation");
    expect(completionOf(draft({ channelModes: ["channelForm", "conversation"] }))).toBe("both");
    expect(completionOf(draft({ channelModes: [] }))).toBe("none");
  });
  it("keeps the modes canonical and omits the channel form alone", () => {
    const both = withChannelMode(draft(), "conversation", true);
    expect(both.channelModes).toEqual(["channelForm", "conversation"]);
    expect(withChannelMode(both, "channelForm", false).channelModes).toEqual(["conversation"]);
    expect(withChannelMode(both, "conversation", false)).not.toHaveProperty("channelModes");
    expect(withChannelMode(withChannelMode(draft(), "channelForm", false), "conversation", false).channelModes).toEqual([]);
  });
  it("groups the questions that are not loaded conversing by their reason, with their names", () => {
    const value: DraftEditorValue = { offerWhen: null, name: { es: "F" }, prefix: "F", draft: draft({ fields: [question("a", "Productos"), question("b", "Foto"), question("c", "Otro")] }) };
    const notices = conversationNotices([{ fieldId: "A", code: "Forms.Conversation.Rows" }, { fieldId: "b", code: "Forms.Conversation.CameraOnly" },
      { fieldId: "c", code: "Forms.Conversation.Rows" }, { fieldId: "gone", code: "Forms.Conversation.Rows" }], value, "es");
    expect(notices).toEqual({ count: 3, reasons: [{ code: "Forms.Conversation.Rows", names: ["Productos", "Otro"] }, { code: "Forms.Conversation.CameraOnly", names: ["Foto"] }] });
  });
});
