import { describe, expect, it } from "vitest";
import { channelModesOf, completionOf, conversationNotices, withChannelMode } from "./completion";
import type { DraftEditorValue, DraftQuestion } from "./model";

const draft = (extra: Partial<DraftEditorValue["draft"]> = {}): DraftEditorValue["draft"] => ({ format: 1, culture: "es", submitLabel: { es: "Enviar" }, fields: [], ...extra });
const question = (fieldId: string, label: string) => ({ localId: fieldId, fieldId, replacesFieldId: null, type: "shortText", label: { es: label }, help: null, required: false, maxLength: 80 }) as DraftQuestion;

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
  it("says why each question being edited is not loaded conversing, before saving, and the size from the saved draft", () => {
    const block = { ...question("a", "Productos"), type: "group", rows: { minRows: 0, maxRows: 5 } } as DraftQuestion;
    const inBlock = { ...question("x", "Cantidad"), repeated: true } as DraftQuestion;
    const camera = { ...question("b", "Foto"), type: "photo", files: { minFiles: 0, maxFiles: 1, photoSource: "camera" } } as DraftQuestion;
    const many = { ...question("m", "Varias"), type: "multiChoice" } as DraftQuestion;
    const where = { ...question("l", "Lugar"), type: "location" } as DraftQuestion;
    const first = { ...question("g", "Grupo"), type: "choice", source: { catalog: "c", groupBy: "f" } } as DraftQuestion;
    const depends = { ...question("d", "Sublista"), type: "choice", source: { catalog: "c", match: [{ fieldId: "f", questionId: "a" }] } } as DraftQuestion;
    const value: DraftEditorValue = { offerWhen: null, name: { es: "F" }, prefix: "F",
      draft: draft({ fields: [block, inBlock, camera, many, where, first, depends, question("c", "Detalle")] }) };

    const notices = conversationNotices(value, [{ fieldId: "C", code: "Forms.Conversation.ReadingTooLarge" },
      { fieldId: "a", code: "Forms.Conversation.ReadingTooLarge" }, { fieldId: "gone", code: "Forms.Conversation.Rows" }], "es");

    expect(notices.excluded.map(item => [item.name, item.code])).toEqual([["Productos", "Forms.Conversation.Rows"], ["Foto", "Forms.Conversation.CameraOnly"],
      ["Varias", "Forms.Conversation.MultipleChoice"], ["Lugar", "Forms.Conversation.Location"], ["Grupo", "Forms.Conversation.ChooseFirst"],
      ["Sublista", "Forms.Conversation.DependentList"]]);
    expect(notices.tooLarge).toEqual(["Detalle"]);
    expect(notices.count).toBe(7);
  });
});
