import { describe, expect, it } from "vitest";
import type { FormEntry, FormEntryCorrection, FormEntryQuestion } from "./api/entries";
import { correctionBefore, correctionDraft, correctionSignature, entryAnswered, entryDraftKey, keptFileIds, validateEntry } from "./entryForm";

const ids = { branch: "00000000-0000-4000-8000-000000000001", service: "00000000-0000-4000-8000-000000000002", consumption: "00000000-0000-4000-8000-000000000003",
  date: "00000000-0000-4000-8000-000000000004", photos: "00000000-0000-4000-8000-000000000006", seven: "00000000-0000-4000-8000-0000000000aa",
  install: "00000000-0000-4000-8000-0000000000bb", gone: "00000000-0000-4000-8000-0000000000cc", file: "00000000-0000-4000-8000-0000000000dd" };
function question(fieldId: string, type: FormEntryQuestion["type"], extra: Partial<FormEntryQuestion> = {}): FormEntryQuestion {
  return { fieldId, type, label: type, help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null, ...extra };
}
const entry: FormEntry = {
  definitionId: "00000000-0000-4000-8000-0000000000f1", versionId: "00000000-0000-4000-8000-0000000000f2", versionNumber: 4, prefix: "VIS", name: "Visita",
  culture: "es", submitLabel: "Enviar", maxFileSizeMiB: 25,
  questions: [
    question(ids.branch, "choice", { catalog: { onlyOption: null, issue: null, missingData: null } }),
    question(ids.service, "choice", { options: [{ id: ids.install, label: "Instalación" }] }),
    question(ids.consumption, "decimal"),
    question(ids.date, "date", { required: false }),
    question(ids.photos, "photo", { files: { minFiles: 1, maxFiles: 2, photoSource: "cameraOrGallery" } }),
  ],
};
const correction: FormEntryCorrection = {
  entry, recordId: "00000000-0000-4000-8000-0000000000e1", number: "VIS-000124",
  answers: [
    { fieldId: ids.branch, value: ids.seven, choiceIds: null, options: [{ id: ids.seven, title: "Sucursal 7 · Planta baja", description: null }] },
    { fieldId: ids.service, value: ids.install, choiceIds: null, options: null },
    { fieldId: ids.consumption, value: "1.2", choiceIds: null, options: null },
  ],
  files: [{ fileId: ids.file, fieldId: ids.photos, name: "equipo.jpg", contentType: "image/jpeg", size: 2048, hasThumbnail: true }],
};
const words = { yes: "Sí", no: "No", date: (iso: string) => iso.split("-").reverse().join("/") };

describe("correcting a response (CW10-A)", () => {
  it("starts from the response as it was, with the decimal as the menu writes it and its files kept", () => {
    const draft = correctionDraft(correction, "es");

    expect(draft.values).toEqual({ [ids.consumption]: "1,2" });
    expect(draft.choices[ids.branch]).toEqual([{ id: ids.seven, title: "Sucursal 7 · Planta baja", description: null }]);
    expect(draft.choices[ids.service]).toEqual([{ id: ids.install, title: "Instalación", description: null }]);
    expect(keptFileIds(entry, draft)).toEqual([ids.file]);
    expect(correctionDraft(correction, "en").values[ids.consumption]).toBe("1.2");
    expect(validateEntry(entry, draft, "es")).toEqual({});
    expect(entryAnswered(entry.questions[4], draft)).toBe(true);
  });

  it("drops an own option the active version no longer has", () => {
    const draft = correctionDraft({ ...correction, answers: [{ fieldId: ids.service, value: ids.gone, choiceIds: null, options: null }] }, "es");
    expect(draft.choices[ids.service]).toEqual([]);
  });

  it("says what each changed question had before, and nothing for the unchanged ones", () => {
    const initial = correctionDraft(correction, "es");
    const changed = { ...initial, values: { ...initial.values, [ids.consumption]: "1,5", [ids.date]: "2026-11-05" } };

    expect(correctionBefore(entry, initial, initial, words)).toEqual({});
    expect(correctionBefore(entry, initial, changed, words)).toEqual({ [ids.consumption]: "1,2", [ids.date]: "" });
  });

  it("counts the kept files for the limits of their question and a removed one leaves it without answer", () => {
    const initial = correctionDraft(correction, "es");
    const removed = { ...initial, kept: { [ids.photos]: [] } };

    expect(validateEntry(entry, removed, "es")).toEqual({ [ids.photos]: "filesAtLeast" });
    expect(keptFileIds(entry, removed)).toEqual([]);
    expect(correctionBefore(entry, initial, removed, words)).toEqual({ [ids.photos]: "equipo.jpg" });
  });

  it("leaves behind the kept files of a question the correction hides", () => {
    const other = "00000000-0000-4000-8000-0000000000ee";
    const conditional: FormEntry = { ...entry, questions: entry.questions.map(item => item.fieldId === ids.photos
      ? { ...item, showWhen: { questionId: ids.service, values: [ids.install] } } : item) };
    const shown = correctionDraft({ ...correction, entry: conditional }, "es");
    const hidden = { ...shown, choices: { ...shown.choices, [ids.service]: [{ id: other, title: "Otro", description: null }] } };

    expect(keptFileIds(conditional, shown)).toEqual([ids.file]);
    expect(keptFileIds(conditional, hidden)).toEqual([]);
  });

  it("is a new send when the reason or the kept files change, and the same while nothing changes", () => {
    const initial = correctionDraft(correction, "es");
    const signature = correctionSignature(entry, initial, "La dosis era 1,5.", "es");

    expect(correctionSignature(entry, initial, " La dosis era 1,5. ", "es")).toBe(signature);
    expect(correctionSignature(entry, initial, "Otro motivo", "es")).not.toBe(signature);
    expect(correctionSignature(entry, { ...initial, kept: {} }, "La dosis era 1,5.", "es")).not.toBe(signature);
    expect(entryDraftKey(initial)).toBe(entryDraftKey(correctionDraft(correction, "es")));
    expect(entryDraftKey({ ...initial, values: { ...initial.values, [ids.consumption]: "1,5" } })).not.toBe(entryDraftKey(initial));
  });
});
