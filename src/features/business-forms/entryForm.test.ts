import { describe, expect, it } from "vitest";
import type { FormEntry, FormEntryQuestion } from "./api/entries";
import { carryEntryDraft, chooseEntryGroup, clearDependentChoices, correctionDraft, entryAnswered, entryColumns, entryDependencyAnswers, entryFileProblem, entryQuestionSpan, entryRows, entrySignature, entrySignatureKey, entryTextRows, entryZones, initialEntryDraft, keepForNextEntry, toEntrySend, validateEntry } from "./entryForm";

const ids = { branch: "00000000-0000-4000-8000-000000000001", service: "00000000-0000-4000-8000-000000000002", consumption: "00000000-0000-4000-8000-000000000003",
  date: "00000000-0000-4000-8000-000000000004", notes: "00000000-0000-4000-8000-000000000005", photos: "00000000-0000-4000-8000-000000000006",
  extra: "00000000-0000-4000-8000-000000000007", only: "00000000-0000-4000-8000-0000000000aa", install: "00000000-0000-4000-8000-0000000000bb" };
function question(fieldId: string, type: FormEntryQuestion["type"], extra: Partial<FormEntryQuestion> = {}): FormEntryQuestion {
  return { fieldId, type, label: type, help: null, required: true, maxLength: null, options: null, selection: null, files: null, catalog: null, ...extra };
}
const entry: FormEntry = {
  definitionId: "00000000-0000-4000-8000-0000000000f1", versionId: "00000000-0000-4000-8000-0000000000f2", versionNumber: 2, prefix: "VIS", name: "Visita",
  culture: "es", submitLabel: "Enviar", maxFileSizeMiB: 25,
  questions: [
    question(ids.branch, "choice", { catalog: { onlyOption: { id: ids.only, title: "Sucursal 7 · Planta baja", description: "Zona Norte" }, issue: null, missingData: null } }),
    question(ids.service, "choice", { options: [{ id: ids.install, label: "Instalación" }] }),
    question(ids.consumption, "decimal"),
    question(ids.date, "date"),
    question(ids.notes, "longText", { required: false, maxLength: 10 }),
    question(ids.photos, "photo", { required: false, files: { minFiles: 0, maxFiles: 2, photoSource: "cameraOrGallery" } }),
  ],
};
const photo = (name = "equipo.jpg", size = 1024, type = "image/jpeg") => new File([new Uint8Array(size)], name, { type, lastModified: 1 });

describe("entry form", () => {
  it("starts empty except the only catalog option the filters leave", () => {
    const draft = initialEntryDraft(entry);
    expect(draft.choices[ids.branch]).toEqual([{ id: ids.only, title: "Sucursal 7 · Planta baja", description: "Zona Norte" }]);
    expect(draft.values).toEqual({});
    expect(draft.files).toEqual({});
  });

  it("marks what is missing or does not fit on its own question", () => {
    const draft = { ...initialEntryDraft(entry), values: { [ids.consumption]: "72,5x", [ids.notes]: "demasiado largo" } };
    expect(validateEntry(entry, draft, "es")).toEqual({ [ids.service]: "choose", [ids.consumption]: "number", [ids.date]: "required", [ids.notes]: "maxLength" });
    expect(validateEntry(entry, { ...draft, values: { [ids.consumption]: "72,5", [ids.date]: "2026-10-28" }, choices: { ...draft.choices, [ids.service]: [{ id: ids.install, title: "Instalación", description: null }] } }, "es")).toEqual({});
  });

  it.each([
    ["es", "1500", "1500"], ["es", "72,5", "72.5"], ["es", "1.500,5", "1500.5"], ["es", "1.234.567", "1234567"], ["es", "1.5", "1.5"], ["es", "1,500", "1.5"],
    ["en", "1500", "1500"], ["en", "72.5", "72.5"], ["en", "1,500.5", "1500.5"], ["en", "1,500", "1500"], ["en", "1.500", "1.5"],
  ])("reads the decimal %s «%s» with the region of the language and sends %s", (culture, typed, sent) => {
    const draft = { ...initialEntryDraft(entry), values: { [ids.consumption]: typed } };
    expect(validateEntry(entry, draft, culture)[ids.consumption]).toBeUndefined();
    expect(toEntrySend(entry, draft, "00000000-0000-4000-8000-0000000000c1", culture).answers).toContainEqual({ fieldId: ids.consumption, value: sent });
  });

  it.each(["1.500", "1.234", "-2.000"])("marks the decimal «%s» as ambiguous in Spanish on its question", typed => {
    const draft = { ...initialEntryDraft(entry), values: { [ids.consumption]: typed } };
    expect(validateEntry(entry, draft, "es")[ids.consumption]).toBe("numberAmbiguous");
  });

  it("has no ambiguous decimal in English and rejects what is not a number", () => {
    // «1,500» is 1500 and «1.500» is 1.5 there: only a text that reads one way as is and another with the grouping is ambiguous.
    const draft = (typed: string) => ({ ...initialEntryDraft(entry), values: { [ids.consumption]: typed } });
    expect(validateEntry(entry, draft("1,500"), "en")[ids.consumption]).toBeUndefined();
    expect(validateEntry(entry, draft("1.500"), "en")[ids.consumption]).toBeUndefined();
    expect(validateEntry(entry, draft("1,500"), "es")[ids.consumption]).toBeUndefined();
    expect(validateEntry(entry, draft("1,5,0"), "es")[ids.consumption]).toBe("number");
    expect(validateEntry(entry, draft("72,5"), "en")[ids.consumption]).toBe("number");
  });

  it("sends canonical values, the chosen ids and each file with its question", () => {
    const draft = {
      values: { [ids.consumption]: "72,5", [ids.date]: "2026-10-28", [ids.notes]: "" },
      choices: { [ids.branch]: [{ id: ids.only, title: "Sucursal 7", description: null }], [ids.service]: [{ id: ids.install, title: "Instalación", description: null }] },
      files: { [ids.photos]: [photo("a.jpg"), photo("b.jpg")] },
    };
    const send = toEntrySend(entry, draft, "00000000-0000-4000-8000-0000000000c1", "es");
    expect(send.versionId).toBe(entry.versionId);
    expect(send.answers).toEqual([
      { fieldId: ids.branch, value: ids.only }, { fieldId: ids.service, value: ids.install },
      { fieldId: ids.consumption, value: "72.5" }, { fieldId: ids.date, value: "2026-10-28" },
    ]);
    expect(send.files.map(file => [file.fieldId, file.file.name])).toEqual([[ids.photos, "a.jpg"], [ids.photos, "b.jpg"]]);
  });

  it("sends a multiple choice as its chosen ids, an empty list when none was chosen", () => {
    const multiple: FormEntry = { ...entry, questions: [question(ids.extra, "multiChoice", { required: false, selection: { minSelected: 0, maxSelected: 3 }, options: [{ id: ids.install, label: "Instalación" }] })] };
    expect(toEntrySend(multiple, { values: {}, choices: {}, files: {} }, "00000000-0000-4000-8000-0000000000c1", "es").answers).toEqual([{ fieldId: ids.extra, choiceIds: [] }]);
    expect(validateEntry({ ...multiple, questions: [{ ...multiple.questions[0], required: true, selection: { minSelected: 2, maxSelected: 3 } }] },
      { values: {}, choices: { [ids.extra]: [{ id: ids.install, title: "Instalación", description: null }] }, files: {} }, "es")).toEqual({ [ids.extra]: "chooseAtLeast" });
  });

  it("keeps the answers of the questions that stay in a new version and drops the rest", () => {
    const draft = { values: { [ids.consumption]: "72,5", [ids.notes]: "nota" }, choices: { [ids.service]: [{ id: ids.install, title: "Instalación", description: null }] }, files: { [ids.photos]: [photo()] } };
    const next: FormEntry = { ...entry, versionId: "00000000-0000-4000-8000-0000000000f3", questions: [
      question(ids.consumption, "decimal"), question(ids.notes, "shortText"), question(ids.service, "choice", { options: [{ id: ids.install, label: "Instalación" }] }), question(ids.photos, "photo", { files: { minFiles: 1, maxFiles: 1, photoSource: "camera" } }),
    ] };
    expect(carryEntryDraft(entry, draft, next)).toEqual({ values: { [ids.consumption]: "72,5" }, choices: { [ids.service]: draft.choices[ids.service] }, files: { [ids.photos]: draft.files[ids.photos] } });
  });

  it("keeps everything but the files for the next response", () => {
    const draft = { values: { [ids.consumption]: "9" }, choices: { [ids.service]: [{ id: ids.install, title: "Instalación", description: null }] }, files: { [ids.photos]: [photo()] } };
    expect(keepForNextEntry(draft)).toEqual({ values: draft.values, choices: draft.choices, files: {} });
  });

  it("checks type, size and count before sending", () => {
    const photos = entry.questions[5];
    expect(entryFileProblem(photos, [], photo("video.mp4", 10, "video/mp4"), 25)).toBe("photoType");
    expect(entryFileProblem(photos, [], photo("grande.jpg", 26 * 1024 * 1024), 25)).toBe("size");
    expect(entryFileProblem(photos, [photo(), photo()], photo(), 25)).toBe("count");
    expect(entryFileProblem(photos, [], photo("captura.png", 10, "image/png"), 25)).toBeNull();
    const document = question(ids.extra, "document", { files: { minFiles: 1, maxFiles: 1, photoSource: null } });
    expect(entryFileProblem(document, [], photo("remito.pdf", 10, "application/pdf"), 25)).toBeNull();
    expect(entryFileProblem(document, [], photo("remito.txt", 10, "text/plain"), 25)).toBe("documentType");
  });

  it("identifies a send by what it carries, so repeating it after a failure keeps its request", () => {
    const draft = { values: { [ids.consumption]: "9" }, choices: {}, files: { [ids.photos]: [photo()] } };
    expect(entrySignature(entry, draft, "es")).toBe(entrySignature(entry, { ...draft, values: { ...draft.values } }, "es"));
    expect(entrySignature(entry, draft, "es")).not.toBe(entrySignature(entry, { ...draft, values: { [ids.consumption]: "10" } }, "es"));
    // The query keys on a short key of the signature, never on the answers (4.6).
    const key = entrySignatureKey(entrySignature(entry, draft, "es"));
    expect(key).toBe(entrySignatureKey(entrySignature(entry, { ...draft, values: { ...draft.values } }, "es")));
    expect(key).not.toBe(entrySignatureKey(entrySignature(entry, { ...draft, values: { [ids.consumption]: "10" } }, "es")));
    expect(key).toMatch(/^[0-9a-f]{1,14}$/);
  });

  // Board AR1-A: what has a single value takes one column; what needs room, the whole row. No more two columns.
  it("gives each type one column or the whole row, never chosen by the author", () => {
    const options = (count: number, label = "Instalación") => Array.from({ length: count }, (_, index) => ({ id: "00000000-0000-4000-8000-0000000001" + String(index).padStart(2, "0"), label: label + " " + index }));
    expect([question(ids.consumption, "decimal"), question(ids.date, "date"), question(ids.extra, "boolean")].map(entryQuestionSpan)).toEqual([1, 1, 1]);
    expect([30, 31, 80, 81, null].map(maxLength => entryQuestionSpan(question(ids.extra, "shortText", { maxLength })))).toEqual([1, 1, 1, 3, 3]);
    expect(entryQuestionSpan(question(ids.notes, "longText", { maxLength: 20 }))).toBe(3);
    expect(entryQuestionSpan(entry.questions[0])).toBe(1);
    expect([options(5), options(6), options(2, "Una opción demasiado larga")].map(items => entryQuestionSpan(question(ids.service, "choice", { options: items })))).toEqual([1, 1, 1]);
    // Several own options are one field of the piece to choose since 2026-11-22, like a catalog of several.
    expect(entryQuestionSpan(question(ids.service, "multiChoice", { options: options(3), selection: { minSelected: 0, maxSelected: 3 } }))).toBe(1);
    expect(entryQuestionSpan(question(ids.branch, "multiChoice", { catalog: { onlyOption: null, issue: null, missingData: null }, selection: { minSelected: 0, maxSelected: 3 } }))).toBe(1);
    expect(entryQuestionSpan(entry.questions[5])).toBe(3);
  });

  it("puts the questions in rows of three in their order, and one that does not fit starts the next row", () => {
    const [branch, service, consumption, date, notes] = entry.questions;
    expect(entryRows([branch, consumption, date, service, notes]).map(row => row.map(item => item.fieldId))).toEqual([[ids.branch, ids.consumption, ids.date], [ids.service], [ids.notes]]);
    expect(entryRows([consumption, date, consumption, branch]).map(row => row.length)).toEqual([3, 1]);
  });

  it("counts what was answered and grows a long text box with its maximum length", () => {
    const draft = { ...initialEntryDraft(entry), values: { [ids.consumption]: "72,5", [ids.date]: "" }, files: { [ids.photos]: [photo()] } };
    expect(entry.questions.map(item => entryAnswered(item, draft))).toEqual([true, false, true, false, false, true]);
    expect([null, 100, 250, 500, 5000].map(maxLength => entryTextRows(question(ids.notes, "longText", { maxLength })))).toEqual([6, 2, 3, 5, 6]);
  });

  it("groups the questions in zones: the data in the editor's order and the files at the end", () => {
    const [branch, service, consumption, date, notes, photos] = entry.questions;
    const mixed = { ...entry, questions: [branch, photos, service, consumption, date, notes] };
    expect(entryZones(mixed).map(zone => [zone.key, zone.questions.map(item => item.fieldId)])).toEqual([
      ["data", [ids.branch, ids.service, ids.consumption, ids.date, ids.notes]], ["files", [ids.photos]]]);
    expect(entryZones({ ...entry, questions: [photos] }).map(zone => zone.key)).toEqual(["files"]);
    expect(entryZones({ ...entry, questions: [] })).toEqual([]);
  });

  it("builds the rows with the columns in use, so every visible row has its line (CW16)", () => {
    const [branch, service, consumption, date, notes] = entry.questions;
    const order = [branch, consumption, date, service, notes];
    const rows = (columns: 1 | 2 | 3) => entryRows(order, columns).map(row => row.map(item => item.fieldId));
    expect(rows(3)).toEqual([[ids.branch, ids.consumption, ids.date], [ids.service], [ids.notes]]);
    expect(rows(2)).toEqual([[ids.branch, ids.consumption], [ids.date, ids.service], [ids.notes]]);
    expect(rows(1)).toEqual([[ids.branch], [ids.consumption], [ids.date], [ids.service], [ids.notes]]);
  });

  it("fits three columns on the computer, two on a tablet and one on the phone by the zone's width in rem", () => {
    expect([19, 29.9, 30, 45.9, 46, 90].map(entryColumns)).toEqual([1, 1, 2, 2, 3, 3]);
  });
});

describe("lists that depend on another answer (CW7)", () => {
  const field = question(ids.branch, "choice", { catalog: { onlyOption: null, issue: null, missingData: null } });
  const branch = question(ids.service, "choice", { catalog: { onlyOption: null, issue: null, missingData: null, dependsOn: [ids.branch] } });
  const product = question(ids.extra, "multiChoice", { selection: { minSelected: 0, maxSelected: 3 }, catalog: { onlyOption: null, issue: null, missingData: null, dependsOn: [ids.service] } });
  const dependent: FormEntry = { ...entry, questions: [field, branch, product, question(ids.notes, "shortText", { required: false, maxLength: 80 })] };
  const option = (id: string, title: string) => ({ id, title, description: null });

  it("waits for the option chosen in each question it depends on", () => {
    const empty = { values: {}, choices: {}, files: {} };
    expect(entryDependencyAnswers(field, empty)).toEqual({});
    expect(entryDependencyAnswers(branch, empty)).toBeNull();
    expect(entryDependencyAnswers(branch, { ...empty, choices: { [ids.branch]: [option(ids.only, "Almacén La Esquina")] } })).toEqual({ [ids.branch]: ids.only });
  });

  it("clears what depends on a changed answer, and what depends on that in turn, keeping the rest", () => {
    const draft = { values: { [ids.notes]: "ok" }, files: {}, choices: { [ids.branch]: [option(ids.only, "Almacén La Esquina")], [ids.service]: [option(ids.install, "Sucursal 3")],
      [ids.extra]: [option(ids.consumption, "Lavandina")] } };
    expect(clearDependentChoices(dependent, draft, ids.branch)).toEqual({ values: { [ids.notes]: "ok" }, files: {}, choices: { [ids.branch]: [option(ids.only, "Almacén La Esquina")] } });
    expect(clearDependentChoices(dependent, draft, ids.extra)).toBe(draft);
  });
});

// LD1-A: the value chosen first is a step of the question that is never sent; another value clears the option chosen for the first.
describe("choosing first by a field (LD1-A)", () => {
  const groupBy = { fieldId: ids.date, name: "Rubro" };
  const article = question(ids.branch, "choice", { required: false, catalog: { onlyOption: null, issue: null, missingData: null, groupBy } });
  const amount = question(ids.service, "choice", { required: false, catalog: { onlyOption: null, issue: null, missingData: null, dependsOn: [ids.branch] } });
  const grouped: FormEntry = { ...entry, questions: [article, amount] };
  const option = (id: string, title: string) => ({ id, title, description: null });
  const cleaning = { id: "Limpieza", text: "Limpieza" }, none = { id: null, text: "Sin rubro" };

  it("takes two columns, the field's and the question's", () => {
    expect(entryQuestionSpan(article)).toBe(2);
    expect(entryRows([article, amount], 3).map(row => row.length)).toEqual([2]);
    expect(entryRows([article, amount], 2).map(row => row.length)).toEqual([1, 1]);
  });

  it("clears the option and what depends on it when another value is chosen, and keeps them with the same one", () => {
    const draft = { values: {}, files: {}, groups: { [ids.branch]: cleaning }, choices: { [ids.branch]: [option(ids.only, "Detergente")], [ids.service]: [option(ids.install, "1 unidad")] } };
    expect(chooseEntryGroup(grouped, draft, ids.branch, cleaning)).toBe(draft);
    expect(chooseEntryGroup(grouped, draft, ids.branch, none)).toEqual({ values: {}, files: {}, groups: { [ids.branch]: none }, choices: {} });
  });

  it("is not sent, stays for the next response and does not carry to a question that chooses first by another field", () => {
    const draft = { values: {}, files: {}, groups: { [ids.branch]: cleaning }, choices: { [ids.branch]: [option(ids.only, "Detergente")] } };
    expect(toEntrySend(grouped, draft, "00000000-0000-4000-8000-0000000000c1", "es").answers).toEqual([{ fieldId: ids.branch, value: ids.only }]);
    expect(keepForNextEntry(draft).groups).toEqual({ [ids.branch]: cleaning });
    expect(carryEntryDraft(grouped, draft, grouped)).toMatchObject({ groups: { [ids.branch]: cleaning }, choices: { [ids.branch]: [option(ids.only, "Detergente")] } });
    const other: FormEntry = { ...grouped, questions: [{ ...article, catalog: { ...article.catalog!, groupBy: { fieldId: ids.notes, name: "Tipo" } } }, amount] };
    expect(carryEntryDraft(grouped, draft, other)).toEqual({ values: {}, choices: {}, files: {} });
  });

  it("clears the value of a list that depends on a changed answer, with its option", () => {
    const zone = question(ids.extra, "choice", { catalog: { onlyOption: null, issue: null, missingData: null } });
    const byZone = question(ids.branch, "choice", { catalog: { onlyOption: null, issue: null, missingData: null, dependsOn: [ids.extra], groupBy } });
    const draft = { values: {}, files: {}, groups: { [ids.branch]: cleaning }, choices: { [ids.extra]: [option(ids.only, "Norte")], [ids.branch]: [option(ids.install, "Detergente")] } };
    expect(clearDependentChoices({ ...entry, questions: [zone, byZone] }, draft, ids.extra))
      .toEqual({ values: {}, files: {}, groups: {}, choices: { [ids.extra]: [option(ids.only, "Norte")] } });
  });

  it("starts a correction with the value of the saved option", () => {
    const answers = [{ fieldId: ids.branch, value: ids.only, choiceIds: null, options: [option(ids.only, "Detergente")], group: cleaning }];
    expect(correctionDraft({ entry: grouped, recordId: ids.photos, number: "VIS-000001", answers, files: [] }, "es"))
      .toMatchObject({ groups: { [ids.branch]: cleaning }, choices: { [ids.branch]: [option(ids.only, "Detergente")] } });
  });
});
