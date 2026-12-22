import { canonicalCatalogSourceSchema } from "@/features/business-forms/api/response";
import { normalizeCatalogQuestionSource } from "@/features/business-forms/catalogQuestionSource";
import { readSuggestionOptions, type FormSuggestionSet } from "@/features/business-forms/api/suggestions";
import { createRuleVisualFixtures } from "./formRuleFixtures";
import { createFolderVisualFixtures } from "./folderFixtures";
import { readingCatalog, readingDefinition, readingStats } from "./documentReadingFixtures";
import { visualCatalogId } from "./catalogFixtures";
import { deliveryDefinition } from "./locationContactFixtures";
import budgetEsCheck from "../fixtures/forms-http/budget-http/es.json" with { type: "json" };
import budgetEnCheck from "../fixtures/forms-http/budget-http/en.json" with { type: "json" };
import publishedEsList from "../fixtures/forms-http/published/list-es.json" with { type: "json" };
import publishedEnList from "../fixtures/forms-http/published/list-en.json" with { type: "json" };
import publishedEsDetail from "../fixtures/forms-http/published/detail-es.json" with { type: "json" };
import publishedEnDetail from "../fixtures/forms-http/published/detail-en.json" with { type: "json" };
import failedEsDetail from "../fixtures/forms-http/failed/detail-es.json" with { type: "json" };
import failedEnDetail from "../fixtures/forms-http/failed/detail-en.json" with { type: "json" };
import failedEsStatus from "../fixtures/forms-http/failed/status-es.json" with { type: "json" };
import failedEnStatus from "../fixtures/forms-http/failed/status-en.json" with { type: "json" };
import rowsCheck from "../fixtures/forms-http/rows/publication-check.json" with { type: "json" };
import rowsMovedCheck from "../fixtures/forms-http/rows/publication-check-moved.json" with { type: "json" };
import { validFileCounts } from "@/features/business-forms/fileQuestions";
import { validSelectionCounts } from "@/features/business-forms/selectionQuestions";
import type { FormLifecycle, FormPublicationCheck } from "@/features/business-forms/api/response";
import { administrativeName } from "@/features/business-forms/editorModel";
import type { DraftWriteBody, FormCulture, FormDefinitionSnapshot, CanonicalQuestion, FormDraftSaveResult } from "@/features/business-forms/model";

export const fixtureFormId = "01990000-0000-7000-8000-000000000001";
const guid = (n: number) => "01990000-0000-7000-8000-" + String(n).padStart(12, "0");
const key = (id: string) => "field_" + id.replaceAll("-", "");
const audit = { createdAtUtc: "2026-10-10T12:00:00Z", modifiedAtUtc: null, lastChangedAtUtc: "2026-10-10T12:00:00Z", lastChangedBy: { userId: guid(2), displayName: "Ana Pérez" } };
export function fixtureLifecycle(revision = 1, changes: Partial<FormLifecycle> = {}): FormLifecycle {
  return { deprecationState: null, deprecatedAtUtc: null, lastOpenSessionExpiresAtUtc: null, canDelete: false, deletionUnavailableReason: null, revision, deactivatedAtUtc: null, deactivatedBy: null, responseCount: null, pendingApprovalCount: null, nextRecordNumber: null,
    nextVersionNumber: 1, canDeactivate: false, canReactivate: false, unavailableReason: "NotPublished", ...changes };
}
export function fixtureDefinition(culture: FormCulture = "es", prefixLocked = false): FormDefinitionSnapshot {
  const common = (n: number, es: string, en: string) => ({ fieldId: guid(n), key: key(guid(n)), label: { es, en }, help: null, required: true });
  return { offerWhen: null, id: fixtureFormId, name: { es: "Registrar visita", en: "Register visit" }, prefix: "VIS", prefixLocked, revision: 1,
    draft: { format: 1, culture, submitLabel: { es: "Confirmar visita", en: "Confirm visit" }, fields: [
      { ...common(10, "Cliente", "Customer"), type: "choice", options: [{ choiceId: guid(20), label: { es: "Pérez Hnos.", en: "Pérez Hnos." } }, { choiceId: guid(21), label: { es: "Distribuidora Norte", en: "North distributor" } }] },
      { ...common(11, "Contacto", "Contact"), type: "shortText", maxLength: 80 },
      { ...common(12, "Importe cobrado", "Amount collected"), type: "decimal" },
      { ...common(13, "Fecha de visita", "Visit date"), type: "date" },
      { ...common(14, "Visita completada", "Visit completed"), type: "boolean" },
      { ...common(15, "Observaciones", "Notes"), type: "longText", maxLength: 2000, required: false, help: { [culture]: culture === "es" ? "Contá lo que pasó." : "Describe what happened." } },
    ] } };
}
const responseBudgetChecks = { es: budgetEsCheck, en: budgetEnCheck };
// Only the check is raw controller output; the editor snapshot is a matching test double.
export function responseBudgetDefinition(culture: FormCulture): FormDefinitionSnapshot {
 const checked = responseBudgetChecks[culture];
 return { ...fixtureDefinition(), id: checked.definitionId, revision: checked.draftRevision,
  draft: { format: 1, culture: "es", submitLabel: { es: "Enviar", en: "Submit" }, fields: [...new Set(checked.issues.map(issue => issue.fieldId))].map((fieldId,index) => ({
   fieldId, key: key(fieldId), type: "longText", required: true, maxLength: 10000, help: null, label: { es: "Respuesta "+index, en: "Response "+index },
  })) } };
}
// RG3-A and RG6-A: the two checks of FormGroupPublicationHttpTests, answered with their bytes (`fixtures.ts` brings them raw). The
// editor snapshot is a matching test double: the draft of that test, with the ids each check names (the empty block, or the block
// and the question that moved).
const rowsChecks = { "forms-publication-rows-http": rowsCheck, "forms-publication-rows-moved-http": rowsMovedCheck };
export type RowsCheckScenario = keyof typeof rowsChecks;
const isRowsCheck = (scenario: string): scenario is RowsCheckScenario => Object.hasOwn(rowsChecks, scenario);
export function rowsCheckDefinition(scenario: RowsCheckScenario): FormDefinitionSnapshot {
  const checked: { definitionId: string; draftRevision: number; issues: readonly { fieldId: string | null }[]; diff: { added: readonly string[]; movedToRows?: readonly string[] } } = rowsChecks[scenario];
  const question = (fieldId: string, rest: object) => ({ fieldId, key: key(fieldId), help: null, ...rest }) as CanonicalQuestion;
  const moved = scenario === "forms-publication-rows-moved-http";
  const block = moved ? checked.diff.added[0]! : checked.issues[0]!.fieldId!;
  const name = question(moved ? guid(187) : checked.diff.added.find(id => id !== block)!, { type: "shortText", label: { es: "Nombre", en: "Name" }, help: { es: "Tu nombre", en: "Your name" }, required: false, maxLength: 80 });
  const items = question(block, { type: "group", label: { es: "Artículos", en: "Items" }, required: true, rows: { minRows: 1, maxRows: moved ? 10 : 20 } });
  return { ...fixtureDefinition(), id: checked.definitionId, revision: checked.draftRevision, prefixLocked: moved,
    draft: { format: 1, culture: "es", submitLabel: { es: "Enviar", en: "Submit" }, fields: moved
      ? [name, items, question(checked.diff.movedToRows![0]!, { type: "decimal", label: { es: "Cantidad", en: "Quantity" }, required: false, repeated: true })]
      : [name, items] } };
}
// CA1-A, CO1-A and BI1-A: an invoice copied from the library standard «arca.invoice». The period shows only for services; each
// item multiplies its quantity by its price and the total adds the amounts of every item. The standard needs the client, the
// concept, the block and the total, which keep everything but their text, help and place. Synthetic, for the editor's scenes.
function engineDefinition(culture: FormCulture): FormDefinitionSnapshot {
  const ids = { client: guid(901), concept: guid(902), period: guid(903), items: guid(904), detail: guid(905), quantity: guid(906), price: guid(907),
    amount: guid(908), total: guid(909), notes: guid(910), goods: guid(911), services: guid(912), both: guid(913) };
  const common = (fieldId: string, es: string, en: string, required = false) => ({ fieldId, key: key(fieldId), label: { es, en }, help: null, required });
  return { ...fixtureDefinition(culture), name: { es: "Factura", en: "Invoice" }, prefix: "FAC",
    standard: { key: "arca.invoice", version: 1, bound: { client: ids.client, concept: ids.concept, items: ids.items, total: ids.total } },
    draft: { format: 1, culture, submitLabel: { es: "Enviar", en: "Submit" }, fields: [
      { ...common(ids.client, "Cliente", "Customer", true), type: "shortText", maxLength: 80 },
      { ...common(ids.concept, "Concepto", "Concept", true), type: "choice", options: [{ choiceId: ids.goods, label: { es: "Productos", en: "Goods" } },
        { choiceId: ids.services, label: { es: "Servicios", en: "Services" } }, { choiceId: ids.both, label: { es: "Productos y servicios", en: "Goods and services" } }] },
      { ...common(ids.period, "Período desde", "Period from", true), type: "date", showWhen: { questionId: ids.concept, values: [ids.services, ids.both] } },
      { ...common(ids.items, "Artículos", "Items", true), type: "group", rows: { minRows: 1, maxRows: 20 } },
      { ...common(ids.detail, "Descripción", "Description", true), type: "shortText", maxLength: 80, repeated: true },
      { ...common(ids.quantity, "Cantidad", "Quantity", true), type: "decimal", repeated: true },
      { ...common(ids.price, "Precio unitario", "Unit price", true), type: "decimal", repeated: true },
      { ...common(ids.amount, "Importe", "Amount"), type: "decimal", repeated: true, calculation: { operation: "multiply", operands: [ids.quantity, ids.price] } },
      { ...common(ids.total, "Total", "Total"), type: "decimal", calculation: { operation: "sum", operands: [ids.amount] } },
      { ...common(ids.notes, "Observaciones", "Notes"), type: "longText", maxLength: 600 },
    ] } };
}
export function wireDefinition(definition: FormDefinitionSnapshot) {
  return { ...definition, draft: { ...definition.draft, fields: definition.draft.fields.map(q => ({ ...q,
    maxLength: "maxLength" in q ? q.maxLength : null, options: (q.type === "choice" || q.type === "multiChoice") && !q.source ? q.options : null,
  })) } };
}
// Synthetic language reports exercise the consumer; real HTTP bodies remain unchanged.
function fixturePublicationCultures(definition: FormDefinitionSnapshot): FormPublicationCheck["cultures"] {
  return (["es", "en"] as const).map(culture => {
    const missing: FormPublicationCheck["issues"] = [];
    const visit = (path: string, text: Readonly<Record<string, string | null>>, fieldId: string | null = null, choiceId: string | null = null) => {
      if (!text[culture]?.trim()) missing.push({ channelId: null, fieldId, choiceId, path: path + "." + culture, code: "Forms.Publication.MissingTranslation", message: "Synthetic untranslated text.", limit: null, culture });
    };
    visit("name", definition.name); visit("draft.submitLabel", definition.draft.submitLabel);
    definition.draft.fields.forEach((field, index) => {
      const path = "draft.fields[" + index + "]";
      visit(path + ".label", field.label, field.fieldId);
      if (field.help && Object.values(field.help).some(value => !!value?.trim())) visit(path + ".help", field.help, field.fieldId);
      if ((field.type === "choice" || field.type === "multiChoice") && !field.source) field.options.forEach((option, position) => visit(path + ".options[" + position + "].label", option.label, field.fieldId, option.choiceId));
    });
    return { culture, isOriginal: culture === definition.draft.culture, isComplete: missing.length === 0, missing };
  });
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
export function createFormFixtureStore(culture: FormCulture = "es", scenario = "", responseBudgetRaw?: string, rowsCheckRaw?: string) {
  const definitions = new Map<string, FormDefinitionSnapshot>();
  if (scenario !== "forms-empty") definitions.set(fixtureFormId, fixtureDefinition(culture, scenario === "forms-prefix"));
  if (scenario === "forms-files") {
    const original = definitions.get(fixtureFormId)!;
    definitions.set(fixtureFormId,{...original,draft:{...original.draft,fields:[
      {fieldId:guid(51),key:key(guid(51)),type:"photo",label:{es:"Fotos de la obra",en:"Site photos"},help:null,required:true,files:{minFiles:1,maxFiles:6,photoSource:"cameraOrGallery"}},
      {fieldId:guid(52),key:key(guid(52)),type:"shortText",label:{es:"Observaciones",en:"Notes"},help:null,required:false,maxLength:80},
      {fieldId:guid(53),key:key(guid(53)),type:"document",label:{es:"Remito firmado",en:"Signed delivery note"},help:null,required:false,files:{minFiles:0,maxFiles:1,photoSource:null}},
    ]}});
  }
  if (scenario.startsWith("forms-catalog")) {
    const definition = definitions.get(fixtureFormId)!;
    definitions.set(fixtureFormId, { ...definition, draft: { ...definition.draft, fields: definition.draft.fields.map((field, index) => {
      if (index !== 0 || field.type !== "choice" || field.source) return field;
      const { options: _options, ...common } = field;
      return { ...common, source: { catalog: "01990000-0000-7000-8000-000000000080" } };
    }) } });
  }
  // SA1-A: the visit completed only in the app, still a draft.
  if (scenario === "forms-publication-app-only") { const original = definitions.get(fixtureFormId)!; definitions.set(fixtureFormId, { ...original, draft: { ...original.draft, appOnly: true } }); }
  // CC1-A: the visit also completed by chatting. «forms-conversation» adds a block of items, which does not load by chatting;
  // «forms-conversation-only» leaves the conversation alone.
  if (scenario === "forms-conversation" || scenario === "forms-conversation-only") {
    const original = definitions.get(fixtureFormId)!;
    const block = scenario === "forms-conversation";
    definitions.set(fixtureFormId, { ...original, draft: { ...original.draft, channelModes: block ? ["channelForm", "conversation"] : ["conversation"],
      fields: block ? [...original.draft.fields,
        { fieldId: guid(181), key: key(guid(181)), type: "group", label: { es: "Artículos", en: "Items" }, help: null, required: false, rows: { minRows: 0, maxRows: 5 } },
        { fieldId: guid(183), key: key(guid(183)), type: "decimal", label: { es: "Cantidad", en: "Quantity" }, help: null, required: true, repeated: true }] : original.draft.fields } });
  }
  // CA1-A, CO1-A and BI1-A: an invoice copied from the library, with a condition, the amount of each item and the total.
  if (scenario === "forms-library-engine") definitions.set(fixtureFormId, engineDefinition(culture));
  // DOC1: «Pagos de clientes», a copy of «Comprobante de transferencia» that reads documents, with a lookup in «Clientes».
  if (scenario.startsWith("forms-library-reading")) definitions.set(fixtureFormId, readingDefinition(culture));
  // W3 (UC1-A): «Registrar entrega», whose questions receive what is shared in the chat; `-location` adds a question «Ubicación» and
  // `-read` is the editor read only.
  if (scenario.startsWith("forms-location-contact")) definitions.set(fixtureFormId, deliveryDefinition(culture, { location: scenario === "forms-location-contact-location" }));
  // CW15-B: three section titles between the questions of the visit.
  if (scenario === "forms-sections") {
    const original = definitions.get(fixtureFormId)!;
    definitions.set(fixtureFormId, { ...original, draft: { ...original.draft, sections: [{ start: 0, title: { es: "Visita", en: "Visit" } },
      { start: 2, title: { es: "Cobro", en: "Payment" } }, { start: 4, title: { es: "Cierre", en: "Closing" } }] } });
  }
  // RG1-A: the block of rows «Artículos», with three questions of each row between «Contacto» and «Fecha de visita». RG13-A: with a
  // minimum of 15 items, which WhatsApp does not load, publishing stops.
  if (scenario === "forms-rows" || scenario === "forms-publication-rows-minimum" || scenario === "forms-rules-rows") {
    const original = definitions.get(fixtureFormId)!;
    const [customer, contact, , date] = original.draft.fields;
    definitions.set(fixtureFormId, { ...original, draft: { ...original.draft, fields: [customer!, contact!,
      { fieldId: guid(181), key: key(guid(181)), type: "group", label: { es: "Artículos", en: "Items" }, help: null, required: true,
        rows: { minRows: scenario === "forms-publication-rows-minimum" ? 15 : 1, maxRows: 20 } },
      { fieldId: guid(182), key: key(guid(182)), type: "choice", label: { es: "Artículo", en: "Item" }, help: null, required: true, repeated: true,
        options: [{ choiceId: guid(185), label: { es: "Resma A4 75 g", en: "A4 paper ream 75 g" } }, { choiceId: guid(186), label: { es: "Lavandina 5 L", en: "Bleach 5 L" } }] },
      { fieldId: guid(183), key: key(guid(183)), type: "decimal", label: { es: "Cantidad", en: "Quantity" }, help: null, required: true, repeated: true },
      { fieldId: guid(184), key: key(guid(184)), type: "longText", label: { es: "Observaciones", en: "Notes" }, help: null, required: false, maxLength: 600, repeated: true },
      date!] } });
  }
  if (scenario === "forms-multiple-own" || scenario === "forms-catalog-multiple") {
    const definition = definitions.get(fixtureFormId)!;
    definitions.set(fixtureFormId, { ...definition, draft: { ...definition.draft, fields: definition.draft.fields.map((field, index) => {
      if (index === 0 && field.type === "choice") return field.source
        ? { ...field, label: { es: "Fallas", en: "Faults" } }
        : { ...field, label: { es: "Fallas", en: "Faults" }, options: [
          { choiceId: guid(20), label: { es: "Frío", en: "Cold" } },
          { choiceId: guid(21), label: { es: "Ruido", en: "Noise" } },
          { choiceId: guid(22), label: { es: "Puerta", en: "Door" } },
        ] };
      return field.type === "longText" ? { ...field, help: { es: "Contá lo que pasó.", en: "Describe what happened." } } : field;
    }) } });
  }
  if (scenario === "forms-translations" || scenario.startsWith("forms-languages-")) {
    const original = fixtureDefinition("es");
    const complete = scenario === "forms-languages-complete" || scenario === "forms-languages-add";
    definitions.set(fixtureFormId, { ...original, draft: { ...original.draft, fields: original.draft.fields.map(q => q.type === "longText" ? { ...q, help: complete ? { es: "Contá lo que pasó.", en: "Describe what happened." } : { es: "Contá lo que pasó." } }
      : !complete && q.type === "decimal" ? { ...q, label: { ...q.label, en: "" } } : !complete && q.type === "choice" && !q.source ? { ...q, options: q.options.map((o, index) => index === 0 ? { ...o, label: { ...o.label, en: "" } } : o) } : q) } });
  }
  if (scenario.startsWith("forms-publication")) { const d = definitions.get(fixtureFormId)!; definitions.set(d.id, { ...d, draft: { ...d.draft, fields: d.draft.fields.map(q => q.type === "longText" ? { ...q, help: { es: "Contá lo que pasó.", en: "Describe what happened." } } : q) } }); }
  // PU1-A: a number question whose original title is longer than the 20 characters WhatsApp shows.
  if (scenario === "forms-publication-blocked") { const d = definitions.get(fixtureFormId)!; definitions.set(d.id, { ...d, draft: { ...d.draft, fields: d.draft.fields.map(q => q.type === "decimal" ? { ...q, label: { ...q.label, [d.draft.culture]: d.draft.culture === "es" ? "Importe cobrado al cliente" : "Amount collected from the customer" } } : q) } }); }
  if(scenario === "forms-publication-budget-http"){ const budget=responseBudgetDefinition(culture);definitions.clear();definitions.set(budget.id,budget); }
  if (isRowsCheck(scenario)) { const rows = rowsCheckDefinition(scenario); definitions.clear(); definitions.set(rows.id, rows); }
  // No folders yet for the listings of this store (CP1-A); the folder scenes have their own fixture.
  const folderFixture = createFolderVisualFixtures(culture, null, []);
  const ruleFixture = createRuleVisualFixtures(culture, () => definitions.get(fixtureFormId), scenario === "forms-rules-reading" ? "reading" : scenario === "forms-rules-rows" ? "rows" : null);
  const publications = new Map<string, { definitionId: string; requestId: string; operationId: string; versionId: string; versionNumber: number; draftRevision: number; state: string; acceptedAtUtc: string; recoveryPath: string }>();
  const publicationStates = new Map<string,string>();
  const publicationCultures = new Map<string, FormCulture[]>();
  const reloadFailed = scenario === "forms-publication-failed-reload";
  const reloadReview = scenario === "forms-publication-uncertain-reload";
  const officialPreview = scenario === "forms-publication-preview";
  const languageChange = scenario === "forms-languages-add" || scenario === "forms-languages-remove";
  const nextVersionNumber = (id: string) => Math.max(0, ...[...publications.values()].filter(value => value.definitionId === id).map(value => value.versionNumber)) + 1;
  if (reloadFailed || reloadReview || officialPreview || languageChange || scenario.startsWith("forms-lifecycle")) {
   const d=definitions.get(fixtureFormId)!; definitions.set(d.id,{...d,prefixLocked:true,revision:languageChange?2:d.revision});
   const requestId=guid(92);publications.set(requestId,{definitionId:d.id,requestId,operationId:guid(90),versionId:guid(91),versionNumber:scenario==="forms-languages-remove"?2:1,draftRevision:1,state:"Accepted",acceptedAtUtc:audit.createdAtUtc,recoveryPath:"/api/forms/definitions/"+d.id+"/publications/"+requestId});
   publicationCultures.set(requestId, languageChange ? scenario === "forms-languages-add" ? ["es"] : ["es", "en"] : fixturePublicationCultures(d).filter(item => item.isComplete).map(item => item.culture));
   publicationStates.set(requestId,reloadFailed?"Failed":reloadReview?"Uncertain":"Published");
  }
  if (scenario === "forms-lifecycle-publishing") {
    publications.set(guid(93), { definitionId: fixtureFormId, requestId: guid(93), operationId: guid(94), versionId: guid(95), versionNumber: 2, draftRevision: 1, state: "Accepted", acceptedAtUtc: audit.createdAtUtc, recoveryPath: "/api/forms/definitions/" + fixtureFormId + "/publications/" + guid(93) });
    publicationStates.set(guid(93), "Accepted"); publicationCultures.set(guid(93), ["es", "en"]);
  }
  const icons = new Map<string, string | null>(scenario.endsWith("-folders") ? [...definitions.keys()].slice(0, 1).map(id => [id, "🔧"]) : []);
  function overview(id:string) {
   const operation=[...publications.values()].filter(p=>p.definitionId===id).at(-1);
   const state=operation?publicationStates.get(operation.requestId)??operation.state:"Draft";
   const active = [...publications.values()].filter(p => p.definitionId === id && publicationStates.get(p.requestId) === "Published").at(-1);
   const activeVersion=active?{versionId:active.versionId,versionNumber:active.versionNumber,draftRevision:active.draftRevision,cultures:publicationCultures.get(active.requestId)!}:null;
   return {activeVersion,currentOperation:operation?{versionId:operation.versionId,versionNumber:operation.versionNumber,draftRevision:operation.draftRevision,state,stage:state==="Published"?"Complete":state==="Failed"?"Upload":"Accepted",requiresReview:state==="Uncertain",canRetry:false,requestId:operation.requestId,recoveryPath:operation.recoveryPath}:null,displayState:state};
  }
  const lifecycles = new Map<string, FormLifecycle>();
  if (scenario.startsWith("forms-lifecycle")) lifecycles.set(fixtureFormId, fixtureLifecycle(1, { responseCount: 24, pendingApprovalCount: 2, nextRecordNumber: "VIS-000025", deletionUnavailableReason: "HasResponses", deprecationState: "Pending" }));
  if (scenario.includes("lifecycle-deactivated")) lifecycles.set(fixtureFormId, fixtureLifecycle(1, { deactivatedAtUtc: "2026-10-20T12:00:00Z", deactivatedBy: audit.lastChangedBy, responseCount: 24, pendingApprovalCount: 2, nextRecordNumber: "VIS-000025" }));
  if (scenario === "forms-lifecycle-deletable") lifecycles.set(fixtureFormId, fixtureLifecycle(1, { responseCount: 0, canDelete: true }));
  if (scenario === "forms-lifecycle-open") lifecycles.set(fixtureFormId, fixtureLifecycle(1, { responseCount: 24, pendingApprovalCount: 2, nextRecordNumber: "VIS-000025", lastOpenSessionExpiresAtUtc: "2026-10-22T18:00:00Z", deletionUnavailableReason: "OpenSends", deprecationState: "Pending" }));
  if (scenario === "forms-lifecycle-table") {
    const original = definitions.get(fixtureFormId)!;
    definitions.set(guid(70), { ...original, id: guid(70), prefix: "ENT", name: { es: "Registrar entrega", en: "Register delivery" }, prefixLocked: false });
    lifecycles.set(guid(70), fixtureLifecycle(1, { canDelete: true, responseCount: 0 }));
    definitions.set(guid(71), { ...original, id: guid(71), prefix: "CTL", name: { es: "Control anterior", en: "Previous inspection" } });
    publications.set(guid(72), { definitionId: guid(71), requestId: guid(72), operationId: guid(73), versionId: guid(74), versionNumber: 1, draftRevision: 1, state: "Accepted", acceptedAtUtc: audit.createdAtUtc, recoveryPath: "/api/forms/definitions/" + guid(71) + "/publications/" + guid(72) });
    publicationStates.set(guid(72), "Published"); publicationCultures.set(guid(72), ["es", "en"]);
    lifecycles.set(guid(71), fixtureLifecycle(1, { deactivatedAtUtc: "2026-10-20T12:00:00Z", deactivatedBy: audit.lastChangedBy, responseCount: 8, deprecationState: "Pending", lastOpenSessionExpiresAtUtc: "2026-10-22T18:00:00Z", deletionUnavailableReason: "HasResponses" }));
  }
  if (scenario.includes("lifecycle-deactivated")) {
    const state = scenario.endsWith("-uncertain") ? "Uncertain" : scenario.endsWith("-deprecated") ? "Deprecated" : scenario.endsWith("-needsattention") ? "NeedsAttention" : "Pending";
    lifecycles.set(fixtureFormId, { ...lifecycles.get(fixtureFormId)!, deprecationState: state,
      lastOpenSessionExpiresAtUtc: state === "Pending" ? "2026-10-22T18:00:00Z" : null,
      deprecatedAtUtc: state === "Deprecated" ? "2026-10-21T18:00:00Z" : null });
  }
  function lifecycleOf(definition: FormDefinitionSnapshot): FormLifecycle {
    const stored = lifecycles.get(definition.id);
    const projection = overview(definition.id);
    const pending = !["Draft", "Published", "Failed"].includes(projection.displayState);
    const deactivated = !!stored?.deactivatedAtUtc;
    return fixtureLifecycle(definition.revision, { ...stored, revision: definition.revision, nextVersionNumber: nextVersionNumber(definition.id),
      canDeactivate: !!projection.activeVersion && !deactivated && !pending, canReactivate: deactivated && !pending,
      unavailableReason: pending ? "PublicationInProgress" : projection.activeVersion ? null : "NotPublished" });
  }
  let publicationMissing = false; let publicationReads = 0;
  const sourceDefinition = definitions.get(fixtureFormId);
  const suggestionOptions = sourceDefinition && scenario === "forms-lifecycle-suggestions" ? readSuggestionOptions({
    source: { definitionId: fixtureFormId, versionId: guid(91), name: sourceDefinition.name, originalCulture: sourceDefinition.draft.culture, questions: wireDefinition(sourceDefinition).draft.fields },
    destinations: [{ definitionId: guid(70), versionId: guid(74), name: { es: "Registrar entrega", en: "Register delivery" }, originalCulture: "es", questions: [] }],
    unavailableDestinations: [{ definitionId: guid(71), name: { es: "Control anterior", en: "Previous inspection" }, state: "Deactivated" }],
    conditionChoices: {},
  }) : null;
  let suggestionSet: FormSuggestionSet = { id: guid(75), definitionId: fixtureFormId, sourceVersionId: guid(91), revision: 1, createdAtUtc: audit.createdAtUtc, author: audit.lastChangedBy, suggestions: [
    { id: guid(76), destinationDefinitionId: guid(70), destinationVersionId: guid(74), mode: "Assistant", when: culture === "es" ? "Cuando pide una entrega." : "When a delivery is requested.", isActive: true, conditions: [{ fieldId: guid(12), operator: "gte", values: ["500"] }], mappings: [{ source: { kind: "Field", fieldId: guid(10) }, destinationFieldId: guid(79) }, { source: { kind: "RecordNumber", fieldId: null }, destinationFieldId: guid(80) }] },
    { id: guid(77), destinationDefinitionId: guid(71), destinationVersionId: guid(78), mode: "Always", when: null, isActive: true, conditions: [], mappings: [] },
  ] };
  const receipts = new Map<string, { body: string; kind: "Create" | "Update"; result: FormDraftSaveResult }>();
  let conflict = false; let missing = false; let serial = 100;
  const writes: DraftWriteBody[] = [];
  const calls: { method: string; path: string }[] = [];
  const canSave = scenario !== "forms-read" && scenario !== "forms-catalog-read" && scenario !== "forms-location-contact-read";
  function wireCommit(result: FormDraftSaveResult) { return { ...result, definition: wireDefinition(result.definition) }; }
  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url); const path = url.pathname;
    calls.push({ method: request.method, path });
    if (scenario === "forms-lifecycle-suggestions" && path.includes("/suggestions")) {
      if (path.endsWith("/options")) return json(suggestionOptions);
      if (path.endsWith("/revisions")) return json({ items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false });
      if (request.method === "POST") {
        const body = await request.json() as { expectedRevision: number; suggestions: FormSuggestionSet["suggestions"] };
        if (body.expectedRevision !== suggestionSet.revision) return json({ code: "Forms.Suggestion.RevisionConflict" }, 409);
        suggestionSet = { ...suggestionSet, revision: suggestionSet.revision + 1, suggestions: body.suggestions };
      }
      return json(suggestionSet);
    }
    const ruleResponse = await ruleFixture.handle(request);
    if (ruleResponse) return ruleResponse;
    const folderResponse = await folderFixture.handle(request);
    if (folderResponse) return folderResponse;
    // DOC1: the catalog the lookup fills and «Cómo viene leyendo», with the latest corrections.
    if (scenario.startsWith("forms-library-reading") && request.method === "GET") {
      const catalog = path.startsWith("/api/forms/catalogs/") ? readingCatalog(path.split("/").at(-1)) : undefined;
      if (catalog) return json(catalog);
      if (path.endsWith("/document-reading")) return json(readingStats(culture));
    }
    if (scenario === "forms-publication-http-published" || scenario === "forms-publication-http-failed") {
      const failed = scenario.endsWith("failed");
      if (request.method !== "GET") return json({ code: "Forms.Draft.RevisionConflict" }, 409);
      if (path.endsWith("/facets")) return json({ active: 1, published: failed ? 0 : 1, drafts: failed ? 1 : 0, deactivated: 0 });
      if (path === "/api/forms/definitions") return json(culture === "es" ? publishedEsList : publishedEnList);
      if (path.includes("/publications/")) return json(culture === "es" ? failedEsStatus : failedEnStatus);
      return json(failed ? culture === "es" ? failedEsDetail : failedEnDetail : culture === "es" ? publishedEsDetail : publishedEnDetail);
    }
    if (scenario === "forms-denied") return json({ code: "General.Forbidden" }, 403);

    if (request.method === "POST" && path.endsWith("/publication-checks")) {
      if(scenario === "forms-publication-budget-http"){if(!responseBudgetRaw)throw new Error("Missing raw response budget capture.");return new Response(responseBudgetRaw,{status:200,headers:{"Content-Type":"application/json"}});}
      if (isRowsCheck(scenario)) {
        if (!rowsCheckRaw) throw new Error("Missing raw rows check capture.");
        return new Response(rowsCheckRaw, { status: 200, headers: { "Content-Type": "application/json" } });
      }
      const definition = definitions.get(path.split("/").at(-2)!);
      if (!definition) return json({ code: "Forms.Definition.NotFound" }, 404);
      const input = await request.json() as DraftWriteBody;
      if (input.expectedRevision !== definition.revision) return json({ code: "Forms.Draft.RevisionConflict" }, 409);
      // A blocked check brings the compiler's limit in the issue, and a warning that does not stop publishing. RG13-A: a minimum of
      // items over what WhatsApp loads stops it too, with the limit in the issue.
      const minimum = scenario === "forms-publication-rows-minimum";
      const blocked = scenario === "forms-publication-blocked" || minimum;
      const amount = definition.draft.fields.findIndex(q => q.type === "decimal");
      const group = definition.draft.fields.findIndex(q => q.type === "group");
      const issues = minimum ? [{ channelId: null, fieldId: definition.draft.fields[group]!.fieldId, choiceId: null, path: "draft.fields[" + group + "].rows",
        code: "Forms.Publication.MinRowsOverChannelLimit", message: culture === "es" ? "En WhatsApp se cargan menos ítems que el mínimo del bloque." : "WhatsApp loads fewer items than the block minimum.",
        limit: 10, culture: null }]
        : blocked ? [{ channelId: "phone", fieldId: definition.draft.fields[amount]!.fieldId, choiceId: null, path: "draft.fields[" + amount + "].label." + definition.draft.culture, code: "WhatsApp.Flow.TextTooLong",
        message: culture === "es" ? "El texto supera el límite del componente. Revisá el texto indicado." : "The text exceeds the component limit. Review the indicated text.", limit: 20, culture: definition.draft.culture }] : [];
      const warnings = blocked && !minimum ? [{ fieldId: definition.draft.fields[0]!.fieldId, path: "draft.fields[0].source.match", code: "Forms.Publication.OptionsPerRecipientHigh",
        message: culture === "es" ? "Revisá el máximo de opciones por persona frente al límite de WhatsApp." : "Review the maximum options per person against the WhatsApp limit.", limit: 200, maximum: 230 }] : [];
      const conversation = scenario.startsWith("forms-conversation");
      if (conversation && group >= 0) warnings.push({ fieldId: definition.draft.fields[group]!.fieldId, path: "draft.fields[" + group + "]", code: "Forms.Conversation.Rows" as never,
        message: culture === "es" ? "Los bloques de renglones todavía no se cargan conversando." : "Blocks of rows are not loaded by chatting yet.", limit: undefined as never, maximum: undefined as never });
      const available = !blocked && (conversation || scenario.startsWith("forms-publication") || scenario.startsWith("forms-languages-") || scenario.startsWith("forms-lifecycle"));
      const cultures = fixturePublicationCultures(definition);
      const complete = cultures.filter(item => item.isComplete).map(item => item.culture);
      const activeVersion = overview(definition.id).activeVersion;
      const previousCultures = activeVersion?.cultures ?? [];
      return json({ definitionId: definition.id, draftRevision: definition.revision, nextVersionNumber: nextVersionNumber(definition.id), compatibility: blocked ? "Blocked" : "LocallyValidated",
        canAccept: available, acceptanceAvailability: available || blocked ? "Available" : "Unavailable", cultures, channels: definition.draft.channelModes?.includes("channelForm") === false ? [] : [{ channelId: "phone", profileRevision: "fixture-v1", compatibility: blocked ? "Blocked" : "LocallyValidated", externalEvidence: "Pending", cultures: complete }], issues, warnings,
        checkToken: available ? "fixture-publication-ticket" : null, checkExpiresAtUtc: available ? "2099-10-10T16:00:00Z" : null,
        diff: { baseVersionId: activeVersion?.versionId ?? null, added: activeVersion ? [] : definition.draft.fields.map(q => q.fieldId), changed: [], removed: [], addedCultures: complete.filter(value => !previousCultures.includes(value)), removedCultures: previousCultures.filter(value => !complete.includes(value)) } });
    }
    if (request.method === "POST" && path.endsWith("/publications")) {
      const definition = definitions.get(path.split("/").at(-2)!);
      if (!definition) return json({ code: "Forms.Definition.NotFound" }, 404);
      const input = await request.json() as DraftWriteBody;
      const prior = publications.get(input.requestId);
      if (prior) return json(prior, 202);
      const result = { definitionId: definition.id, requestId: input.requestId, operationId: guid(90), versionId: guid(91),
        versionNumber: nextVersionNumber(definition.id), draftRevision: definition.revision, state: "Accepted", acceptedAtUtc: audit.createdAtUtc,
        recoveryPath: "/api/forms/definitions/" + definition.id + "/publications/" + input.requestId };
      publications.set(input.requestId, result);
      publicationCultures.set(input.requestId, fixturePublicationCultures(definition).filter(item => item.isComplete).map(item => item.culture));
      definitions.set(definition.id, { ...definition, prefixLocked: true });
      if (scenario === "forms-publication-uncertain") return json({ code: "General.Unexpected", traceId: "publication-fixture" }, 500);
      return json(result, 202);
    }
    if (request.method === "GET" && path.includes("/publications/")) {
      const publication = publications.get(path.split("/").at(-1)!);
      if (scenario === "forms-publication-uncertain" && !publicationMissing) { publicationMissing = true; return json({ code: "Forms.Publication.NotFound" }, 404); }
      if (!publication) return json({ code: "Forms.Publication.NotFound" }, 404);
      const { recoveryPath: _path, ...identity } = publication;
      publicationReads++;
      const state=scenario === "forms-publication-progress" ? publicationReads > 1 ? "Published" : "Publishing" : publicationStates.get(publication.requestId) ?? "Accepted";
      publicationStates.set(publication.requestId,state);
      if (state === "Published" && scenario.startsWith("forms-lifecycle") && publication.versionNumber > 1) lifecycles.delete(publication.definitionId);
      return json({ ...identity, state, cultures: publicationCultures.get(publication.requestId)!,
        stage: state === "Uncertain" ? "Validate" : scenario === "forms-publication-progress" ? publicationReads > 1 ? "Complete" : "Validate" : "Accepted",
        updatedAtUtc: audit.createdAtUtc, nextCheckAtUtc: null, canRetry: false, requiresReview: state === "Uncertain", issues: reloadFailed ? Array.from({length:6},()=>({channelId:"WhatsApp",fieldId:null,choiceId:null,path:"channel",code:"WhatsApp.Flow.ValidationFailed",message:culture==="es"?"WhatsApp rechazó la validación del formulario.":"WhatsApp rejected the form validation.",limit:null,culture:"en"})) : [] });
    }
    if (request.method === "GET" && path.endsWith("/preview")) {
     const selected=url.searchParams.get("culture");
     if(!officialPreview || selected!=="es"&&selected!=="en")return json({code:"WhatsApp.Flow.PreviewUnavailable"},409);
     return json({url:"https://www.facebook.com/whatsapp/flows/preview/fixture?culture="+selected+"&interactive=true&flow_action=navigate",expiresAtUtc:new Date(Date.now()+6000).toISOString()});
    }
    if (request.method === "GET" && path.startsWith("/api/forms/draft-changes/")) {
      if (scenario === "forms-expired") return json({ code: "Forms.Draft.ChangeExpired" }, 410);
      if (scenario === "forms-uncertain" && !missing) { missing = true; return json({ code: "Forms.Draft.ChangeNotFound" }, 404); }
      const receipt = receipts.get(path.split("/").at(-1)!);
      return receipt ? json({ requestId: receipt.result.requestId, kind: receipt.kind, status: "Committed", committedAtUtc: audit.createdAtUtc,
        currentRevision: definitions.get(receipt.result.definition.id)!.revision, result: wireCommit(receipt.result) }) : json({ code: "Forms.Draft.ChangeNotFound" }, 404);
    }
    if (request.method === "DELETE" && /^\/api\/forms\/definitions\/[^/]+$/.test(path)) {
      const id = path.split("/").at(-1)!;
      const definition = definitions.get(id);
      if (!definition) return json({ code: "Forms.Definition.NotFound" }, 404);
      const body = await request.json() as { expectedRevision: number };
      if (body.expectedRevision !== definition.revision) return json({ code: "Forms.Draft.RevisionConflict" }, 409);
      if (!lifecycleOf(definition).canDelete) return json({ code: "Forms.Definition.HasResponses" }, 409);
      definitions.delete(id); lifecycles.delete(id);
      return new Response(null, { status: 204 });
    }
    // IW1-B: the emoji of a form is saved apart from its draft.
    if (request.method === "PUT" && path.endsWith("/icon")) {
      const { icon } = await request.json() as { icon: string | null };
      icons.set(path.split("/").at(-2)!, icon);
      return json({ icon });
    }
    if (path.endsWith("/deactivation")) {
      const definition = definitions.get(path.split("/").at(-2)!);
      if (!definition) return json({ code: "Forms.Definition.NotFound" }, 404);
      if (request.method === "GET") return json({ definitionId: definition.id, revision: definition.revision, lifecycle: lifecycleOf(definition), affectedSuggestions: scenario.startsWith("forms-lifecycle") ? [{ definitionId: guid(70), name: { es: "Registrar entrega", en: "Register delivery" } }] : [] });
      const input = await request.json() as { expectedRevision: number };
      if (input.expectedRevision !== definition.revision) return json({ code: "Forms.Draft.RevisionConflict" }, 409);
      if (!lifecycleOf(definition).canDeactivate) return json({ code: "Forms.Definition.NotAvailable" }, 409);
      const updated = { ...definition, revision: definition.revision + 1 };
      definitions.set(definition.id, updated);
      lifecycles.set(definition.id, fixtureLifecycle(updated.revision, { deactivatedAtUtc: "2026-10-20T12:00:00Z", deactivatedBy: audit.lastChangedBy }));
      return json({ definitionId: definition.id, revision: updated.revision, lifecycle: lifecycleOf(updated) });
    }
    if (request.method === "GET" && path === "/api/forms/definitions/facets") {
      const matches = [...definitions.values()].filter(d => administrativeName(d.name, culture).toLowerCase().includes((url.searchParams.get("search") ?? "").toLowerCase()));
      const active = matches.filter(d => !lifecycleOf(d).deactivatedAtUtc);
      const published=active.filter(d=>overview(d.id).activeVersion).length;
      return json({ active: active.length, published, drafts: active.length-published, deactivated: matches.length-active.length });
    }
    if (request.method === "GET" && path === "/api/forms/definitions") {
      if (scenario === "forms-loading") return new Promise(() => {});
      if (scenario === "forms-error") return json({ code: "General.Unexpected", traceId: "forms-fixture" }, 500);
      const values = [...definitions.values()].filter(d => (url.searchParams.get("publicationFilter") === "Deactivated" ? !!lifecycleOf(d).deactivatedAtUtc : !lifecycleOf(d).deactivatedAtUtc) && (url.searchParams.get("publicationFilter") === "Published" ? !!overview(d.id).activeVersion : url.searchParams.get("publicationFilter") === "Drafts" ? !overview(d.id).activeVersion : true) && administrativeName(d.name, culture).toLowerCase().includes((url.searchParams.get("search") ?? "").toLowerCase()));
      const sort = url.searchParams.get("sort") ?? "name";
      values.sort((a, b) => (sort.includes("questionCount") ? a.draft.fields.length - b.draft.fields.length : administrativeName(a.name, culture).localeCompare(administrativeName(b.name, culture))) * (sort.startsWith("-") ? -1 : 1));
      const page = Number(url.searchParams.get("page") ?? 1); const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
      return json({ items: values.slice((page - 1) * pageSize, page * pageSize).map(d => ({ id: d.id, name: d.name, prefix: d.prefix, questionCount: d.draft.fields.length,
        activeVersionNumber: overview(d.id).activeVersion?.versionNumber ?? null, displayState: overview(d.id).displayState, lastChangedAtUtc: audit.lastChangedAtUtc, lastChangedBy: audit.lastChangedBy, canEdit: canSave, lifecycle: lifecycleOf(d), icon: icons.get(d.id) ?? undefined,
        // SA3-A: a form never published says where its draft will be; the store publishes only by WhatsApp, which omits it.
        ...!overview(d.id).activeVersion && d.draft.appOnly ? { appOnly: true as const } : {} })),
        page, pageSize, totalCount: values.length, totalPages: Math.ceil(values.length / pageSize), hasPrevious: page > 1, hasNext: page * pageSize < values.length });
    }
    if (request.method === "GET") {
      const definition = definitions.get(path.split("/").at(-1)!);
      if (!definition) return json({ code: "Forms.Definition.NotFound" }, 404);
      const catalogNames = Object.fromEntries(definition.draft.fields.flatMap(question => {
        const id = (question.type === "choice" || question.type === "multiChoice") ? question.source?.catalog : undefined;
        if (!id) return [];
        const name = id === visualCatalogId ? { es: "Clientes", en: "Customers" } : readingCatalog(id)?.name;
        return name ? [[id, name]] : [];
      }));
      return json({ definition: wireDefinition(definition), capabilities: { canSave, canPublish: true, canPreview: !!overview(definition.id).activeVersion },
        publication: overview(definition.id), audit, lifecycle: lifecycleOf(definition), ...(Object.keys(catalogNames).length ? { catalogNames } : {}) });
    }
    if (!canSave) return json({ code: "General.Forbidden" }, 403);
    const body = await request.json() as DraftWriteBody;
    writes.push(body);
    const previousReceipt = receipts.get(body.requestId);
    if (previousReceipt) return previousReceipt.body === JSON.stringify(body) ? json(wireCommit(previousReceipt.result)) : json({ code: "Forms.Draft.RequestConflict" }, 409);
    const previous = request.method === "PUT" ? definitions.get(path.split("/").at(-2)!) : undefined;
    if (scenario === "forms-conflict" && previous && !conflict) {
      conflict = true;
      // Another person changed the name, the data of two questions, an option and the order (LR2-A reads them side by side).
      const changed = previous.draft.fields.map(q => q.type === "longText" ? { ...q, maxLength: 300 } : q.type === "decimal" ? { ...q, required: false }
        : q.type === "choice" && !q.source ? { ...q, options: q.options.map((option, index) => index === 1 ? { ...option, label: { ...option.label, [culture]: culture === "es" ? "Distribuidora del Norte" : "Northern distributor" } } : option) } : q);
      definitions.set(previous.id, { ...previous, name: { ...previous.name, [culture]: culture === "es" ? "Visita guardada" : "Saved visit" }, revision: previous.revision + 1,
        draft: { ...previous.draft, fields: [changed[0]!, changed[2]!, changed[1]!, ...changed.slice(3)] } });
      return json({ code: "Forms.Draft.RevisionConflict" }, 409);
    }
    if (previous && body.expectedRevision !== previous.revision) return json({ code: "Forms.Draft.RevisionConflict" }, 409);
    if (previous?.prefixLocked && previous.prefix !== body.prefix) return json({ code: "Forms.Definition.PrefixLocked" }, 409);
    if (!body.name[body.draft.culture]?.trim()) return json({ code: "Validation.Failed", errors: { [`name.${body.draft.culture}`]: [culture === "es" ? "Ingresá un nombre." : "Enter a name."] } }, 400);
    if ([...definitions.values()].some(d => d.id !== previous?.id && d.prefix === body.prefix))
      return json({ code: "Forms.Definition.PrefixTaken", errors: { prefix: [culture === "es" ? "Ya hay un formulario con ese prefijo. Elegí otro." : "A form already uses this prefix. Choose another."] } }, 400);
    if (!/^[A-Z][A-Z0-9]{0,11}$/.test(body.prefix)) return json({ code: "Validation.Failed", errors: { prefix: ["Invalid prefix."] } }, 400);
    // DOC1, as the server: «Cómo reconocerlo» goes trimmed (the editor does not save it empty while the reading is on).
    const sentReading = body.draft.documentReading;
    const recognition = sentReading?.recognition.trim() ?? "";
    const fields: FormDraftSaveResult["identityMap"]["fields"][number][] = []; const choices: FormDraftSaveResult["identityMap"]["choices"][number][] = [];
    const canonical: CanonicalQuestion[] = body.draft.fields.map(q => {
      const fieldId = q.fieldId ?? guid(serial++); const common = { fieldId, key: key(fieldId), label: q.label, help: q.help && Object.values(q.help).some(text => !!text?.trim()) ? Object.fromEntries(Object.entries(q.help).filter((entry): entry is [string, string] => !!entry[1]?.trim())) : null, required: q.required };
      fields.push({ localId: q.localId, fieldId, key: common.key, replacesFieldId: q.replacesFieldId });
      if ((q.type === "choice" || q.type === "multiChoice") && q.source) {
        if (!q.source.catalog) throw new Error("The synthetic canonical response requires a selected catalog.");
        const source = canonicalCatalogSourceSchema.safeParse(normalizeCatalogQuestionSource(q.source));
        if (!source.success) throw new Error("The synthetic canonical response requires a complete catalog source.");
        if (q.type === "multiChoice") {
          if (!validSelectionCounts(q.selection)) throw new Error("Invalid selection counts.");
          return { ...common, type: q.type, source: source.data, selection: { ...q.selection } };
        }
        return { ...common, ...(q.repeated ? { repeated: true as const } : {}), type: q.type, source: source.data };
      }
      if ((q.type === "choice" || q.type === "multiChoice") && !q.source) {
        const options = q.options.map(o => {
        const choiceId = o.choiceId ?? guid(serial++); choices.push({ fieldLocalId: q.localId, localId: o.localId, fieldId, choiceId }); return { choiceId, label: o.label };
        });
        if (q.type === "multiChoice") {
          if (!validSelectionCounts(q.selection)) throw new Error("Invalid selection counts.");
          return { ...common, type: q.type, options, selection: { ...q.selection } };
        }
        return { ...common, ...(q.repeated ? { repeated: true as const } : {}), type: q.type, options };
      }
      if (q.type === "photo" || q.type === "document") {
        if (!validFileCounts(q.files)) throw new Error("Invalid file counts.");
        return { ...common, type: q.type, files: { ...q.files } };
      }
      if (q.type === "group") {
        const { minRows, maxRows } = q.rows;
        if (minRows === null || maxRows === null || minRows < 0 || minRows > maxRows || maxRows > 100 || q.required !== minRows > 0) throw new Error("Invalid row counts.");
        return { ...common, type: q.type, rows: { minRows, maxRows } };
      }
      const repeated = "repeated" in q && q.repeated ? { repeated: true as const } : {};
      // W3, as the server: what a text receives of the chat is kept as it was sent.
      return q.type === "shortText" || q.type === "longText" ? { ...common, ...repeated, type: q.type, maxLength: q.maxLength ?? (q.type === "shortText" ? 80 : 600), ...q.receives ? { receives: q.receives } : {} }
        : { ...common, ...repeated, type: q.type };
    });
    // DOC1: off without a text nor lookups there is no reading; a lookup names a new question by its local identity, sealed with its field.
    const assigned = new Map(fields.map(item => [item.localId, item.fieldId]));
    const { documentReading: _sentReading, ...sentDraft } = body.draft;
    const documentReading = sentReading && (sentReading.enabled || recognition || sentReading.lookups.length) ? { ...sentReading, recognition, lookups: sentReading.lookups.map(lookup =>
      ({ ...lookup, questionId: assigned.get(lookup.questionId) ?? lookup.questionId, sourceQuestionId: assigned.get(lookup.sourceQuestionId) ?? lookup.sourceQuestionId })) } : undefined;
    const definition: FormDefinitionSnapshot = { offerWhen: body.offerWhen?.trim() || null, id: previous?.id ?? guid(serial++), name: Object.fromEntries(Object.entries(body.name).map(([language, text]) => [language, text.trim()])), prefix: body.prefix, prefixLocked: previous?.prefixLocked ?? false,
      revision: (previous?.revision ?? 0) + 1, draft: { ...sentDraft, fields: canonical, ...documentReading ? { documentReading } : {} },
      // BI1-A: a copy keeps its standard; saving does not change it.
      ...previous?.standard ? { standard: previous.standard } : {} };
    definitions.set(definition.id, definition);
    const result: FormDraftSaveResult = { requestId: body.requestId, definition, identityMap: { fields, choices }, recovery: { path: "/api/forms/draft-changes/" + body.requestId, resultExpiresAtUtc: "2026-11-09T12:00:00Z" } };
    receipts.set(body.requestId, { body: JSON.stringify(body), kind: previous ? "Update" : "Create", result });
    if (scenario === "forms-uncertain" || scenario === "forms-expired") return json({ code: "General.Unexpected", traceId: "forms-fixture" }, 500);
    return json(wireCommit(result), previous ? 200 : 201);
  }
  const folderFormChoices = () => [...definitions.values()].filter(definition => !lifecycleOf(definition).deactivatedAtUtc)
    .map(definition => ({ id: definition.id, name: administrativeName(definition.name, culture), isDraft: !overview(definition.id).activeVersion }))
    .sort((left, right) => left.name.localeCompare(right.name, culture) || left.id.localeCompare(right.id));
  return { handle, definitions, lifecycles, lifecycleOf, calls, writes, ruleWrites: ruleFixture.writes, folderFormChoices };
}
