import { z } from "zod";
import { itemIconSchema } from "./folders";
import type { PagedResult } from "@/shared/api/pagedResult";
import { conversationProblemCodes, type DraftQuestion, type CanonicalQuestion, type FormDefinitionSnapshot, type FormDraftSaveResult } from "../model";

/** An identity of the server: a guid, never the empty one. */
export const guid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).refine(value => !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value));
const revision = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const utc = z.iso.datetime();
const text = z.record(z.string().refine(value => value === "es" || value === "en"), z.string());
const nameText = text.refine(map => Object.values(map).every(value => value.length <= 120 && value === value.trim()));
const helpText = text.refine(map => Object.keys(map).length > 0 && Object.values(map).every(value => !!value.trim()));
const choice = z.strictObject({ choiceId: guid, label: text });
const presentationPart = z.union([z.enum(["text", "code", "detail", "value"]), guid]);
const catalogPresentation = z.strictObject({ title: z.array(presentationPart).min(1).max(24), description: z.array(presentationPart).max(24) });
const catalogMatch = z.union([z.strictObject({ fieldId: guid, value: z.string().min(1).max(300) }), z.strictObject({ fieldId: guid, personAttributeId: guid }),
  z.strictObject({ fieldId: guid, questionId: guid })]);
// IV1-A: `default` is the option a new answer starts with, which a library standard declares for a bound question.
export const canonicalCatalogSourceSchema = z.strictObject({ catalog: guid, match: z.array(catalogMatch).min(1).max(20).optional(), presentation: catalogPresentation.optional(), groupBy: guid.optional(), default: guid.optional() })
  .refine(source => !source.match || new Set(source.match.map(item => item.fieldId.toLowerCase())).size === source.match.length);
const rowQuestionTypes: readonly string[] = ["shortText", "longText", "decimal", "date", "boolean", "choice"];
// DOC1: the fixed validations of a question bound by a library standard: an account (CBU, CVU or alias) or a CUIT or CUIL.
export const questionValidationSchema = z.enum(["bankAccount", "taxId"]);
// W3 (UC1-A): what a text question receives of what the person shares in the chat: the location, the contact's name or its phone.
export const questionReceivesSchema = z.enum(["location", "contactName", "contactPhone"]);
export const canonicalFormFieldSchema = z.strictObject({ fieldId: guid, key: z.string(), type: z.enum(["shortText", "longText", "decimal", "date", "boolean", "choice", "multiChoice", "photo", "document", "group", "location"]),
  label: text, help: helpText.nullable(), required: z.boolean(), maxLength: z.number().int().min(1).max(10000).nullable(), options: z.array(choice).min(1).max(50).nullable(), source: canonicalCatalogSourceSchema.optional(),
  files: z.strictObject({ minFiles: z.number().int().min(0).max(10), maxFiles: z.number().int().min(1).max(10), photoSource: z.enum(["cameraOrGallery", "camera"]).nullable() }).optional(),
  selection: z.strictObject({ minSelected: z.number().int().min(0).max(20), maxSelected: z.number().int().min(1).max(20) }).optional(),
  rows: z.strictObject({ minRows: z.number().int().min(0).max(100), maxRows: z.number().int().min(1).max(100) }).optional(),
  repeated: z.literal(true).optional(),
  // CA1-A: a read-only decimal the server computes; its operands are earlier questions, by their field identity once sealed.
  calculation: z.strictObject({ operation: z.enum(["multiply", "sum", "percent"]), operands: z.array(guid).min(1).max(20) }).optional(),
  // CO1-A: the earlier question and the answers that show this one (option identities, or "true"/"false").
  showWhen: z.strictObject({ questionId: guid, values: z.array(z.string().min(1).max(64)).min(1).max(50) }).optional(),
  // IV2-A: the yes-or-no settings the library standard declares on a bound question, each with its text and (i) and the value chosen;
  // whenOn and whenOff (IV1-A) are what the (i) of the question says in the entry with that value.
  toggles: z.array(z.strictObject({ key: z.string().min(1), label: text, help: text, value: z.boolean(), whenOn: text.optional(), whenOff: text.optional() })).min(1).max(10)
    .refine(toggles => new Set(toggles.map(toggle => toggle.key)).size === toggles.length).optional(),
  // DOC1: omitted without one; only a short text has it (the account, the alias, the CUIT or the CUIL).
  validation: questionValidationSchema.optional(),
  // W3 (UC1-A): omitted without one; only a short or a long text outside the block, without a condition (WhatsApp does not prefill a
  // question that shows by a condition) and without a fixed validation (an account or a CUIT of a library standard) has it.
  receives: questionReceivesSchema.optional(),
}).superRefine((value, context) => {
  if (value.type === "group" ? !value.rows || value.rows.minRows > value.rows.maxRows || value.required !== (value.rows.minRows > 0) : value.rows !== undefined)
    context.addIssue({ code: "custom", message: "Invalid rows configuration." });
  if (value.validation && value.type !== "shortText") context.addIssue({ code: "custom", message: "Invalid validation." });
  if (value.receives && (value.type !== "shortText" && value.type !== "longText" || value.repeated || value.showWhen || value.validation))
    context.addIssue({ code: "custom", message: "Invalid receives." });
  // A calculation is an optional decimal with two operands to multiply or take a percentage; neither the block nor its questions show by a condition.
  if (value.calculation && (value.type !== "decimal" || value.required || value.calculation.operation !== "sum" && value.calculation.operands.length !== 2)
    || value.showWhen && (value.type === "group" || value.repeated)) context.addIssue({ code: "custom", message: "Invalid calculation or condition." });
  if (value.repeated && !rowQuestionTypes.includes(value.type)) context.addIssue({ code: "custom", message: "Invalid row question." });
  const fileType = value.type === "photo" || value.type === "document";
  if (fileType ? !value.files || value.files.minFiles > value.files.maxFiles || value.required !== (value.files.minFiles > 0) || (value.type === "photo" ? !value.files.photoSource : value.files.photoSource != null) : value.files !== undefined) context.addIssue({ code: "custom", message: "Invalid file configuration." });
  if (value.type === "multiChoice") {
    const range = value.selection;
    if (!range || range.minSelected > range.maxSelected || value.required !== (range.minSelected > 0)
      || !value.source && (value.options == null || value.options.length > 20 || range.minSelected > value.options.length))
      context.addIssue({ code: "custom", message: "Invalid selection configuration." });
  } else if (value.selection !== undefined) context.addIssue({ code: "custom", message: "Invalid selection configuration." });
  const textType = value.type === "shortText" || value.type === "longText";
  if ((textType ? value.maxLength === null : value.maxLength !== null)
    || (value.type === "choice" || value.type === "multiChoice" ? value.source ? value.options != null : value.options == null : value.options !== null || value.source != null)
    || value.key !== `field_${value.fieldId.replaceAll("-", "").toLowerCase()}`) context.addIssue({ code: "custom", message: "Invalid configuration." });
});
// DOC1: the reading of documents: whether it is on, «Cómo reconocerlo» (required while on) and up to five lookups in catalogs, each with
// the catalog question it fills, the question read whose value is searched and what of the catalog is compared: the option's code,
// its text or a catalog field by its id.
const documentReading = z.strictObject({ enabled: z.boolean(), recognition: z.string().max(1000).refine(value => value === value.trim()),
  lookups: z.array(z.strictObject({ questionId: guid, sourceQuestionId: guid, field: z.union([z.enum(["code", "text"]), guid]) })).max(5) })
  .refine(reading => !reading.enabled || reading.recognition.length > 0);
const channelMode = z.enum(["channelForm", "conversation"]);
const definition = z.strictObject({ id: guid, name: nameText, prefix: z.string().regex(/^[A-Z][A-Z0-9]{0,11}$/), prefixLocked: z.boolean(), revision, offerWhen: z.string().min(1).max(1000).refine(value => value === value.trim()).nullable(),
  draft: z.strictObject({ format: z.literal(1), culture: z.enum(["es", "en"]), submitLabel: text, fields: z.array(canonicalFormFieldSchema).max(41),
    // Section titles (CW15-B): omitted without them; each says how many questions go before it.
    sections: z.array(z.strictObject({ start: z.number().int().min(0).max(41), title: text })).min(1).max(40).optional(),
    // «Dónde se completa» (SA1-A): true is «Sólo en la app»; completed also by a channel, it is omitted.
    appOnly: z.literal(true).optional(),
    // The reading of documents (DOC1): omitted without it.
    documentReading: documentReading.optional(),
    // CC1-A: how a channel completes it; omitted for the channel form alone and only in the app.
    channelModes: z.array(channelMode).min(1).max(2).optional() }),
  // The saved questions that are not loaded conversing, only while a channel carries the conversation.
  conversationProblems: z.array(z.strictObject({ fieldId: guid, code: z.enum(conversationProblemCodes) })).min(1).optional(),
  // BI1-A: a form added from the library says its standard, its version and which question holds each datum it needs.
  standard: z.strictObject({ key: z.string().min(1).max(64), version: z.number().int().positive(), bound: z.record(z.string().min(1), guid) }).optional(),
}).superRefine((value, context) => {
  const { culture, fields, submitLabel } = value.draft;
  const sections = value.draft.sections ?? [];
  const labels = [value.name, submitLabel, ...fields.flatMap(item => [item.label, ...(item.options ?? []).map(option => option.label)]), ...sections.map(section => section.title)];
  const choices = fields.flatMap(item => (item.options ?? []).map(option => option.choiceId));
  // One block at most, not counted among the forty questions, with the questions of its rows right after it.
  const block = fields.findIndex(item => item.type === "group");
  let end = block + 1;
  while (block >= 0 && fields[end]?.repeated) end++;
  if (labels.some(label => !label[culture]?.trim() || Object.values(label).some(item => item !== "" && !item.trim()))
    || new Set(fields.map(item => item.fieldId)).size !== fields.length || new Set(choices).size !== choices.length
    || fields.filter(item => item.type !== "group").length > 40 || fields.filter(item => item.type === "group").length > 1
    || fields.some((item, index) => item.repeated && (block < 0 || index <= block || index >= end))
    || sections.some((section, index) => section.start > fields.length || section.start < (sections[index - 1]?.start ?? 0)
      || block >= 0 && section.start > block && section.start < end)) {
    context.addIssue({ code: "custom", message: "Invalid draft." });
  }
  // Each lookup fills a different catalog question of the draft with what another question of it read.
  const lookups = value.draft.documentReading?.lookups ?? [];
  const question = (id: string) => fields.find(item => item.fieldId.toLowerCase() === id.toLowerCase());
  if (lookups.some(lookup => !question(lookup.questionId)?.source || !question(lookup.sourceQuestionId) || lookup.sourceQuestionId.toLowerCase() === lookup.questionId.toLowerCase())
    || new Set(lookups.map(lookup => lookup.questionId.toLowerCase())).size !== lookups.length) context.addIssue({ code: "custom", message: "Invalid document reading." });
  // W3: each datum goes to one question, and the location to none while the form asks for it with a question «Ubicación» (W1-A).
  const receives = fields.flatMap(item => item.receives ? [item.receives] : []);
  if (new Set(receives).size !== receives.length || receives.includes("location") && fields.some(item => item.type === "location"))
    context.addIssue({ code: "custom", message: "Invalid receives." });
});
const author = z.strictObject({ userId: guid, displayName: z.string().nullable() });
const audit = z.strictObject({ createdAtUtc: utc, modifiedAtUtc: utc.nullable(), lastChangedAtUtc: utc, lastChangedBy: author.nullable() });
const publicationState = z.enum(["Accepted", "Preparing", "Publishing", "Uncertain", "ActivationPending", "Published", "Failed"]);
const displayState = z.enum(["Draft", "Accepted", "Preparing", "Publishing", "Uncertain", "ActivationPending", "Published", "Failed"]);
// A version published only in the app says so (SA3-A); one published by a channel omits it. So does one published with the reading
// of documents (DOC1).
const activeVersion = z.strictObject({ versionId: guid, versionNumber: revision, draftRevision: revision, cultures: z.array(z.enum(["es", "en"])).min(1), appOnly: z.literal(true).optional(),
  documentReading: z.literal(true).optional(),
  // CC1-A: omitted for the channel form alone and only in the app.
  channelModes: z.array(channelMode).min(1).max(2).optional() });
const currentOperation = z.strictObject({ versionId: guid, versionNumber: revision, draftRevision: revision, state: publicationState, stage: z.string().min(1), requiresReview: z.boolean(), canRetry: z.literal(false), requestId: guid.nullable(), recoveryPath: z.string().nullable() });
const publicationProjection = z.strictObject({ activeVersion: activeVersion.nullable(), currentOperation: currentOperation.nullable(), displayState });
const lifecycle = z.strictObject({ deprecationState: z.enum(["Pending", "Uncertain", "Deprecated", "NeedsAttention"]).nullable(), deprecatedAtUtc: utc.nullable(), lastOpenSessionExpiresAtUtc: utc.nullable(), canDelete: z.boolean(), deletionUnavailableReason: z.enum(["PublicationInProgress", "HasResponses", "OpenSends"]).nullable(), revision, deactivatedAtUtc: utc.nullable(), deactivatedBy: author.nullable(),
  responseCount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(), pendingApprovalCount: z.number().int().min(0).nullable(),
  nextRecordNumber: z.string().min(1).nullable(), nextVersionNumber: revision, canDeactivate: z.boolean(), canReactivate: z.boolean(),
  unavailableReason: z.enum(["PublicationInProgress", "NotPublished"]).nullable(),
  // Every version was published only in the app: nothing of it is in WhatsApp (SA2-A).
  publishedOnlyInApp: z.literal(true).optional() });
const deactivation = z.strictObject({ definitionId: guid, revision, lifecycle });
const deactivationPreview = deactivation.extend({ affectedSuggestions: z.array(z.strictObject({ definitionId: guid, name: nameText })) });
const detail = z.strictObject({ definition, lifecycle, capabilities: z.strictObject({ canSave: z.boolean(), canPublish: z.boolean(), canPreview: z.boolean() }),
  audit, publication: publicationProjection, catalogNames: z.record(guid, nameText).optional(), icon: itemIconSchema.optional() });
const commit = z.strictObject({ requestId: guid, definition,
  identityMap: z.strictObject({ fields: z.array(z.strictObject({ localId: z.string(), fieldId: guid, key: z.string(), replacesFieldId: guid.nullable() })),
    choices: z.array(z.strictObject({ fieldLocalId: z.string(), localId: z.string(), fieldId: guid, choiceId: guid })) }),
  recovery: z.strictObject({ path: z.string(), resultExpiresAtUtc: utc }),
}).refine(value => value.recovery.path === recoveryPath(value.requestId));
const recovered = z.strictObject({ requestId: guid, kind: z.enum(["Create", "Update"]), status: z.literal("Committed"), committedAtUtc: utc, currentRevision: revision, result: commit })
  .refine(value => value.requestId === value.result.requestId && value.currentRevision >= value.result.definition.revision);
// `appOnly`: the active version, or a form never published, its draft, is completed only in the app (SA3-A).
const row = z.strictObject({ id: guid, name: nameText, prefix: z.string(), questionCount: z.number().int().min(0), activeVersionNumber: revision.nullable(),
  displayState, lastChangedAtUtc: utc, lastChangedBy: author.nullable(), canEdit: z.boolean(), lifecycle, appOnly: z.literal(true).optional(), icon: itemIconSchema.optional(),
  // FU2-A: what awaits the decision of whoever asks, only for whoever decides approvals; without the permission it does not come.
  pendingDecisionCount: z.number().int().min(0).optional() });
const checkedRow = row.refine(value => Object.values(value.name).some(name => !!name.trim()));
const page = z.strictObject({ items: z.array(checkedRow), page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), totalCount: z.number().int().min(0),
  totalPages: z.number().int().min(0), hasPrevious: z.boolean(), hasNext: z.boolean(), deactivatedPendingCount: z.number().int().nonnegative().optional() });
const facets = z.strictObject({ active: z.number().int().min(0), published: z.number().int().min(0), drafts: z.number().int().min(0), deactivated: z.number().int().min(0) });

export class UnsupportedFormResponse extends Error {
  constructor() { super("Unsupported form response."); this.name = "UnsupportedFormResponse"; }
}
function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  // Never retain Zod issues: their input can contain private draft content.
  if (!result.success) throw new UnsupportedFormResponse();
  return result.data;
}
export function formId(value: string): string { return read(guid, value); }
export function recoveryPath(requestId: string): string { return `/api/forms/draft-changes/${formId(requestId)}`; }

function adaptDefinition(value: z.infer<typeof definition>): FormDefinitionSnapshot {
  return { ...value, draft: { ...value.draft, fields: value.draft.fields.map((item): CanonicalQuestion => {
    const { maxLength, options, source, files, selection, rows, ...common } = item;
    switch (common.type) {
      case "group": return { ...common, type: common.type, rows: rows! };
      case "photo": case "document": return { ...common, type: common.type, files: files! };
      case "shortText": case "longText": return { ...common, type: common.type, maxLength: maxLength! };
      case "choice": return source ? { ...common, type: common.type, source } : { ...common, type: common.type, options: options! };
      case "multiChoice": return source ? { ...common, type: common.type, source, selection: selection! } : { ...common, type: common.type, options: options!, selection: selection! };
      default: return { ...common, type: common.type };
    }
  }) } };
}
function adaptCommit(value: z.infer<typeof commit>): FormDraftSaveResult { return { ...value, definition: adaptDefinition(value.definition) }; }
export function readFormDetail(value: unknown) {
  const data = read(detail, value);
  const operation = data.publication.currentOperation;
  if (operation && (operation.requestId === null ? operation.recoveryPath !== null : !data.capabilities.canPublish || operation.recoveryPath !== publicationPath(data.definition.id, operation.requestId))) throw new UnsupportedFormResponse();
  if (data.capabilities.canPreview && !data.publication.activeVersion) throw new UnsupportedFormResponse();
  return { ...data, definition: adaptDefinition(data.definition) };
}
export function readFormCommit(value: unknown): FormDraftSaveResult { return adaptCommit(read(commit, value)); }
export function readFormRecovery(value: unknown) { const data = read(recovered, value); return { ...data, result: adaptCommit(data.result) }; }
export const readFormPage = (value: unknown): PagedResult<z.infer<typeof row>> & { readonly deactivatedPendingCount?: number } => read(page, value);
export const readFormFacets = (value: unknown) => read(facets, value);
export type FormDetail = ReturnType<typeof readFormDetail>;
export type FormPublicationProjection = FormDetail["publication"];
export type FormRecovery = ReturnType<typeof readFormRecovery>;

const publicationCompatibility = z.enum(["Blocked", "LocallyValidated", "Unavailable"]);
const publicationIssue = z.strictObject({ channelId: z.string().nullable(), fieldId: guid.nullable(), choiceId: guid.nullable(),
  path: z.string(), code: z.string(), message: z.string(), limit: z.number().int().nullable(), culture: z.enum(["es", "en"]).nullable() });
const warningCount = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const warningTarget = { fieldId: guid, path: z.string(), message: z.string() };
const publicationWarning = z.discriminatedUnion("code", [
  z.strictObject({ ...warningTarget, code: z.literal("Forms.Publication.OptionsPerRecipientHigh"), limit: z.union([z.literal(20), z.literal(200)]), maximum: warningCount, maximumLabel: z.string().min(1).optional() }),
  z.strictObject({ ...warningTarget, code: z.literal("Forms.Publication.RecipientsWithoutData"), count: warningCount.min(1), people: z.array(z.string().min(1)).max(5) }),
  z.strictObject({ ...warningTarget, code: z.literal("Forms.Publication.DependsOnAnswer") }),
  z.strictObject({ ...warningTarget, code: z.literal("Forms.Publication.RowsOverChannelLimit"), limit: z.number().int().min(1), maximum: z.number().int().min(1).max(100) }),
  ...conversationProblemCodes.map(code => z.strictObject({ ...warningTarget, code: z.literal(code) })),
]);
const publicationCheck = z.strictObject({ definitionId: guid, draftRevision: revision, nextVersionNumber: revision, compatibility: publicationCompatibility,
  canAccept: z.boolean(), acceptanceAvailability: z.enum(["Available", "Unavailable", "InProgress"]),
  checkToken: z.string().min(1).nullable(), checkExpiresAtUtc: utc.nullable(),
  channels: z.array(z.strictObject({ channelId: z.string().min(1), profileRevision: z.string().min(1),
    compatibility: publicationCompatibility, externalEvidence: z.literal("Pending"), cultures: z.array(z.enum(["es", "en"])) })),
  cultures: z.array(z.strictObject({ culture: z.enum(["es", "en"]), isOriginal: z.boolean(), isComplete: z.boolean(), missing: z.array(publicationIssue) })),
  issues: z.array(publicationIssue), warnings: z.array(publicationWarning),
  diff: z.strictObject({ baseVersionId: guid.nullable(), added: z.array(guid), changed: z.array(guid), removed: z.array(guid),
    addedCultures: z.array(z.enum(["es", "en"])), removedCultures: z.array(z.enum(["es", "en"])), movedToRows: z.array(guid).min(1).optional() }),
});
export function readFormPublicationCheck(value: unknown, definitionId: string, expectedRevision: number, fields: readonly DraftQuestion[]) {
  const checked = read(publicationCheck, value);
  if ([...checked.issues, ...checked.cultures.flatMap(culture => culture.missing)].some(issue => {
    if (!issue.fieldId) return issue.choiceId !== null;
    const field = fields.find(item => item.fieldId?.toLowerCase() === issue.fieldId?.toLowerCase());
    return !field || issue.choiceId !== null && (field.type !== "choice" && field.type !== "multiChoice" || !field.options?.some(option => option.choiceId?.toLowerCase() === issue.choiceId?.toLowerCase()));
  })) throw new UnsupportedFormResponse();
  if (checked.warnings.some(warning => !fields.some(field => field.fieldId?.toLowerCase() === warning.fieldId.toLowerCase()))) throw new UnsupportedFormResponse();
  // «Pasan al bloque» names questions of the block that took the place of published ones.
  if (checked.diff.movedToRows?.some(id => !fields.some(field => field.fieldId?.toLowerCase() === id.toLowerCase() && "repeated" in field && field.repeated))) throw new UnsupportedFormResponse();
  const hasTicket = checked.checkToken !== null && checked.checkExpiresAtUtc !== null;
  if (checked.canAccept ? !hasTicket || checked.compatibility !== "LocallyValidated" || checked.acceptanceAvailability !== "Available" || checked.issues.length !== 0 : checked.checkToken !== null || checked.checkExpiresAtUtc !== null) throw new UnsupportedFormResponse();
  if (checked.definitionId.toLowerCase() !== definitionId.toLowerCase() || checked.draftRevision !== expectedRevision) throw new UnsupportedFormResponse();
  return checked;
}
export type FormPublicationCheck = ReturnType<typeof readFormPublicationCheck>;

export function publicationPath(definitionId: string, requestId: string): string {
  return `/api/forms/definitions/${formId(definitionId)}/publications/${formId(requestId)}`;
}
const publicationIdentity = { requestId: guid, operationId: guid, definitionId: guid, versionId: guid,
  versionNumber: revision, draftRevision: revision, acceptedAtUtc: utc };
// Published only in the app, the version is active when accepted (SA3-A): its receipt already says Published.
const publicationReceipt = z.strictObject({ ...publicationIdentity, state: z.enum(["Accepted", "Published"]), recoveryPath: z.string() });
const publicationStatus = z.strictObject({ ...publicationIdentity,
  state: z.enum(["Accepted", "Preparing", "Publishing", "Uncertain", "ActivationPending", "Published", "Failed"]),
  stage: z.string().min(1), updatedAtUtc: utc, nextCheckAtUtc: utc.nullable(), canRetry: z.boolean(), requiresReview: z.boolean(), issues: z.array(publicationIssue), cultures: z.array(z.enum(["es", "en"])) });
function matchesPublication(value: { definitionId: string; requestId: string }, definitionId: string, requestId: string) {
  return value.definitionId.toLowerCase() === definitionId.toLowerCase() && value.requestId.toLowerCase() === requestId.toLowerCase();
}
export function readFormPublicationReceipt(value: unknown, definitionId: string, requestId: string, expectedRevision: number) {
  const checked = read(publicationReceipt, value);
  if (!matchesPublication(checked, definitionId, requestId) || checked.draftRevision !== expectedRevision
    || checked.recoveryPath !== publicationPath(definitionId, requestId)) throw new UnsupportedFormResponse();
  return checked;
}
export function readFormPublicationStatus(value: unknown, definitionId: string, requestId: string) {
  const checked = read(publicationStatus, value);
  if (!matchesPublication(checked, definitionId, requestId)) throw new UnsupportedFormResponse();
  return checked;
}
export type FormPublicationReceipt = ReturnType<typeof readFormPublicationReceipt>;
export type FormPublicationStatus = ReturnType<typeof readFormPublicationStatus>;

const officialPreview = z.strictObject({ url: z.string().url().refine(value => { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; }), expiresAtUtc: utc });
export class ExpiredFormPreview extends Error { constructor() { super("The form preview has expired."); this.name = "ExpiredFormPreview"; } }
export function readFormPreview(value: unknown, now = Date.now()) { const checked = read(officialPreview, value); if (Date.parse(checked.expiresAtUtc) <= now) throw new ExpiredFormPreview(); return checked; }

export type FormLifecycle = z.infer<typeof lifecycle>;
export type FormDeactivation = z.infer<typeof deactivation>;
export type FormDeactivationPreview = z.infer<typeof deactivationPreview>;
export function readFormDeactivation(value: unknown, id: string): FormDeactivation {
  const result = read(deactivation, value);
  if (result.definitionId.toLowerCase() !== id.toLowerCase() || result.revision !== result.lifecycle.revision) throw new UnsupportedFormResponse();
  return result;
}
export function readFormDeactivationPreview(value: unknown, id: string): FormDeactivationPreview {
  const result = read(deactivationPreview, value);
  if (result.definitionId.toLowerCase() !== id.toLowerCase() || result.revision !== result.lifecycle.revision) throw new UnsupportedFormResponse();
  return result;
}
