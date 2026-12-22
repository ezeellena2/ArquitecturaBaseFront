import { itemIconSchema } from "./folders";
import type { FormCatalogPresentation } from "../model";
import { catalogValueTypes } from "../catalogValues";
import { z } from "zod";
import type { PagedResult } from "@/shared/api/pagedResult";

const guid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).refine(value => !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value));
const revision = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const cultureKey = z.string().refine((key): boolean => key === "es" || key === "en");
const nullableText = (limit: number) => z.record(cultureKey, z.string().max(limit).nullable());
// A text written in at least one language: the catalog's original is required and the other one is an optional translation.
const anyText = (value: Readonly<Record<string, string | null | undefined>>) => Object.values(value).some(text => !!text?.trim());
export const catalogFieldTypes = ["text", "integer", "decimal", "date", "boolean", "catalog"] as const;
// A form use (Draft or Active) names the form, the question and their identities, or none of them for a reader without
// formtemplates.read; the catalog's own presentation use names only the catalog.
export const catalogFieldUsageSchema = z.strictObject({ definitionId: guid.nullable(), formName: z.string().nullable(), question: z.string().nullable(), questionId: guid.nullable(), stage: z.enum(["Draft", "Active", "Catalog"]) })
  .refine(value => {
    const identity = [value.definitionId, value.question, value.questionId];
    if (value.stage === "Catalog") return value.formName !== null && identity.every(part => part === null);
    const parts = [value.formName, ...identity];
    return parts.every(part => part !== null) || parts.every(part => part === null);
  });
export type CatalogFieldUsage = z.infer<typeof catalogFieldUsageSchema>;
const catalogField = z.strictObject({ id: guid, key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), name: textMapForField(), type: z.enum(catalogFieldTypes), sourceCatalogId: guid.nullable(), required: z.boolean(), unique: z.boolean(), min: z.string().nullable(), max: z.string().nullable(), maxLength: z.number().int().min(1).max(300).nullable(), role: z.enum(["filter", "data"]), position: z.number().int().min(0).max(2147483647), isActive: z.boolean(), valuesCount: z.number().int().nonnegative(), usedBy: z.array(catalogFieldUsageSchema) })
  .refine(value => value.type === "catalog" ? value.sourceCatalogId !== null : value.sourceCatalogId === null);
function textMapForField() { return z.strictObject({ es: z.string().min(1).max(120).optional(), en: z.string().min(1).max(120).optional() }).refine(anyText); }
const presentation = z.strictObject({ title: z.array(z.string().min(1)).min(1).max(24), description: z.array(z.string().min(1)).max(24) });
// One entry per catalog language (es, en): titles over 30 and descriptions over 300 among every active option, with
// up to three examples each.
const presentationExample = z.strictObject({ itemId: guid, title: z.string() });
const presentationCultureCheck = z.strictObject({ culture: z.enum(["es", "en"]), titleTooLongCount: count, titleExamples: z.array(presentationExample).max(3), descriptionTooLongCount: count, descriptionExamples: z.array(presentationExample).max(3) })
  .refine(value => value.titleExamples.length === Math.min(value.titleTooLongCount, 3) && value.descriptionExamples.length === Math.min(value.descriptionTooLongCount, 3));
export const catalogPresentationCheckSchema = z.strictObject({ cultures: z.array(presentationCultureCheck).min(1).max(2) })
  .refine(value => new Set(value.cultures.map(entry => entry.culture)).size === value.cultures.length);
const filters = z.strictObject({
  textColumn: z.string(), detailColumn: z.string().nullable(),
  conditions: z.array(z.strictObject({ column: z.string(), operator: z.string(), value: z.string() })),
  excludeRecipient: z.boolean(), sortColumn: z.string(), sortDescending: z.boolean(),
});
const textMap = (limit: number) => z.strictObject({ es: z.string().min(1).max(limit).refine(value => !!value.trim()).optional(), en: z.string().min(1).max(limit).refine(value => !!value.trim()).optional() });
const author = z.strictObject({ userId: guid, displayName: z.string().nullable() });
const instant = z.string().datetime({ offset: true });
const proposal = z.strictObject({
  state: z.enum(["Pending", "Approved", "Discarded"]), originalCulture: z.enum(["es", "en"]),
  requestedBy: author, requestedAtUtc: instant, decidedBy: author.nullable(), decidedAtUtc: instant.nullable(),
  provenance: z.strictObject({ modelProfileId: z.string().min(1), modelProfileVersion: revision, instructionsId: z.string().min(1), instructionsVersion: revision, occurredAtUtc: instant, channelId: z.string().min(1) }),
  // A people catalog (H4) keeps its filters proposal; a Manual one, what the assistant proposed for it (IA2).
  originalProposal: z.strictObject({ metadataReadOrdinal: revision, name: z.string().min(1).max(120), description: z.string().min(1).max(1000), filters, limitations: z.array(z.strictObject({ code: z.literal("UnsupportedColumn"), criterion: z.string().min(1).max(80) })).max(5) }).optional(),
  manual: z.strictObject({ culture: z.enum(["es", "en"]), name: z.string().min(1).max(120), description: z.string().max(1000), valueType: z.enum(["text", "integer", "decimal", "date"]), code: z.string().min(1).max(80), option: z.string().min(1).max(80),
    fields: z.array(z.strictObject({ name: z.string().min(1).max(120), type: z.enum(["text", "integer", "decimal", "date", "boolean"]) })).max(20) }).optional(),
  // "app" when the person asked in the Home chat; absent, in a channel.
  requestedIn: z.literal("app").optional(),
}).refine(value => value.state === "Pending" ? value.decidedBy === null && value.decidedAtUtc === null : value.decidedBy !== null && value.decidedAtUtc !== null)
  .refine(value => (value.originalProposal === undefined) !== (value.manual === undefined));
const filterColumn = z.strictObject({ key: z.string(), dataType: z.string(), canDisplay: z.boolean(), canFilter: z.boolean(), canSort: z.boolean(), operators: z.array(z.string()), choices: z.array(z.strictObject({ key: z.string(), label: z.string() })).nullable() });
const sampleUsers = z.strictObject({ items: z.array(z.strictObject({ id: guid, name: z.string() })), page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), totalCount: count, totalPages: count, hasPrevious: z.boolean(), hasNext: z.boolean() });
// The columns of a Filters catalog; its sample people have their own page (`catalog-filter-samples`, R5).
const filterOptions = z.strictObject({ source: z.literal("users"), columns: z.array(filterColumn) });
const filterPreview = z.strictObject({ items: z.array(z.strictObject({ id: guid, text: z.string(), detail: z.string().nullable(), canSend: z.boolean() })), totalCount: count, exceedsLimit: z.boolean() });
// An External catalog (one an installed module keeps, read-only) says when its source last answered and its last failure, with
// its stable code; a successful read clears the failure. The others do not bring it.
const catalogFeed = z.strictObject({ refreshedAtUtc: instant.nullable(), failedAtUtc: instant.nullable(), failureCode: z.string().min(1).nullable() })
  .refine(value => (value.failedAtUtc === null) === (value.failureCode === null));
export const catalogDeletionUseKinds = ["forms", "records", "rules", "suggestions", "catalogs", "people"] as const;
export const catalogDeletionUseSchema = z.strictObject({
  kind: z.enum(catalogDeletionUseKinds),
  name: z.string().min(1).max(200).nullable(),
  count: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  versionCount: count.optional(),
  responseCount: count.optional(),
}).refine(value => value.kind === "forms"
  ? (value.versionCount === undefined || value.name !== null) && (value.responseCount === undefined || value.versionCount !== undefined)
  : value.versionCount === undefined && value.responseCount === undefined);
export const catalogDeletionSchema = z.strictObject({
  canDelete: z.boolean(),
  revision,
  itemsCount: count.nullable(),
  uses: z.array(catalogDeletionUseSchema).max(6),
}).refine(value => value.canDelete === (value.uses.length === 0));
// The key is the id without hyphens, or the stable key a standard or a feed gave it («arca.customers»), as the server checks it.
const standardKey = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
const catalog = z.strictObject({ id: guid, icon: itemIconSchema.optional(), key: z.string(), name: textMap(120), description: textMap(1000), originalCulture: z.enum(["es", "en"]), kind: z.enum(["Manual", "Filters", "External"]), valueType: z.enum(catalogValueTypes), revision, isActive: z.boolean(), itemsCount: count.nullable(), usageCount: count.nullable(), unavailableReasonCode: z.string().nullable(), filters: filters.nullable(), proposal: proposal.nullable(), fields: z.array(catalogField).max(20).nullable(), presentation: presentation.nullable(), presentationCheck: catalogPresentationCheckSchema.nullable(), feed: catalogFeed.optional(), deletion: catalogDeletionSchema.optional() })
  .refine(value => value.proposal ? (value.kind === "Filters" ? value.filters !== null && !!value.proposal.originalProposal : !!value.proposal.manual)
    && !!value.name[value.proposal.originalCulture]?.trim() && (value.proposal.state === "Approved" || !value.isActive) : anyText(value.name))
  .refine(value => value.key === value.id.replaceAll("-", "").toLowerCase() || value.key.length <= 32 && standardKey.test(value.key))
  .refine(value => (value.feed !== undefined) === (value.kind === "External"))
  .refine(value => !value.deletion || value.kind !== "External" && value.proposal?.state !== "Pending" && value.proposal?.state !== "Discarded"
    && value.deletion.revision === value.revision && (value.kind === "Manual" ? value.deletion.itemsCount === value.itemsCount : value.deletion.itemsCount === null))
  .refine(value => value.kind !== "Filters" || value.valueType === "Text")
  .refine(value => value.kind !== "Manual" || value.fields !== null && value.presentationCheck !== null)
  .refine(value => !value.fields || new Set(value.fields.map(field => field.id.toLowerCase())).size === value.fields.length && new Set(value.fields.map(field => field.key)).size === value.fields.length);
const item = z.strictObject({ id: guid, code: z.string().min(1).max(80), text: z.record(cultureKey, z.string().min(1).max(200).nullable()).refine(anyText), detail: nullableText(500), value: z.string().max(64).nullable(), position: z.number().int().min(1).max(10000), isActive: z.boolean(), fields: z.record(guid, z.string().max(300)), fieldTexts: z.record(guid, textMap(200).refine(anyText)) });
const itemPage = z.strictObject({ items: z.array(item), page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), totalCount: count, totalPages: count, hasPrevious: z.boolean(), hasNext: z.boolean(), catalogRevision: revision.optional() })
  .refine(value => new Set(value.items.map(row => row.id.toLowerCase())).size === value.items.length);
const listItem = z.strictObject({ id: guid, icon: itemIconSchema.optional(), name: z.string().min(1), description: z.string().nullable(), origin: z.enum(["Manual", "Filters", "External"]), valueType: z.enum(catalogValueTypes), optionsCount: count.nullable(), usageCount: count.nullable(), state: z.enum(["Active", "Inactive", "Unavailable"]), stateReason: z.string().nullable(), canEdit: z.boolean(), deletion: catalogDeletionSchema.optional() })
  .refine(value => value.origin !== "Filters" || value.valueType === "Text")
  .refine(value => !value.deletion || value.origin !== "External" && (value.origin === "Manual" ? value.deletion.itemsCount !== null : value.deletion.itemsCount === null));
// `external` comes only when some catalog is External.
const catalogPage = z.strictObject({ filterCounts: z.strictObject({ byKind: z.strictObject({ all: count, manual: count, filters: count, external: count.optional() }) }), items: z.array(listItem), page: z.number().int().min(1), pageSize: z.number().int().min(1).max(100), totalCount: count, totalPages: count, hasPrevious: z.boolean(), hasNext: z.boolean() })
  .refine(value => new Set(value.items.map(row => row.id.toLowerCase())).size === value.items.length);
const saved = z.strictObject({ catalog, itemIdentityMap: z.record(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), guid), fieldIdentityMap: z.record(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), guid).nullable() });
// «Completar con …» (CA1): the registry that completes the catalog, named by language, and the field that holds the tax id.
const lookup = z.strictObject({ name: textMap(120).refine(anyText), fieldId: guid });
// What the registry knows of a tax id (its text and the value of each field it knows; a catalog field, with the id of the option),
// or why it could not, with its stable code and its message in the menu language. Nothing is saved.
const lookupResult = z.strictObject({ text: z.string().min(1).nullable(), fields: z.array(z.strictObject({ fieldId: guid, value: z.string() })), failureCode: z.string().min(1).nullable(), failureMessage: z.string().min(1).nullable() })
  .refine(value => (value.failureCode === null) === (value.failureMessage === null))
  .refine(value => value.failureCode === null || value.text === null && value.fields.length === 0)
  .refine(value => new Set(value.fields.map(field => field.fieldId.toLowerCase())).size === value.fields.length);

export class UnsupportedCatalogResponse extends Error {
  constructor() { super("Unsupported catalog response."); this.name = "UnsupportedCatalogResponse"; }
}
function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  // Zod issues can retain private option content; only expose a generic error.
  if (!result.success) throw new UnsupportedCatalogResponse();
  return result.data;
}
export const catalogId = (value: string) => read(guid, value);
export function readCatalog(value: unknown, id?: string) {
  const result = read(catalog, value);
  if (id && result.id.toLowerCase() !== id.toLowerCase()) throw new UnsupportedCatalogResponse();
  return result;
}
export const readCatalogItems = (value: unknown): PagedResult<z.infer<typeof item>> & { catalogRevision?: number } => read(itemPage, value);
export const readCatalogPresentationCheck = (value: unknown) => read(catalogPresentationCheckSchema, value);
export function readCatalogSave(value: unknown, newLocalIds: readonly string[], id?: string, expectedRevision?: number, newFieldLocalIds: readonly string[] = []) {
  const result = read(saved, value);
  const map = result.itemIdentityMap;
  if (result.catalog.kind !== "Manual" || id && result.catalog.id.toLowerCase() !== id.toLowerCase()
    || expectedRevision !== undefined && result.catalog.revision <= expectedRevision
    || new Set(newLocalIds).size !== newLocalIds.length || Object.keys(map).length !== newLocalIds.length
    || newLocalIds.some(key => !map[key]) || new Set(Object.values(map).map(value => value.toLowerCase())).size !== newLocalIds.length) throw new UnsupportedCatalogResponse();
  const fields = result.fieldIdentityMap;
  if (fields === null || new Set(newFieldLocalIds).size !== newFieldLocalIds.length || Object.keys(fields).length !== newFieldLocalIds.length
    || newFieldLocalIds.some(key => !fields[key]) || new Set(Object.values(fields).map(value => value.toLowerCase())).size !== newFieldLocalIds.length
    || Object.values(fields).some(id => !result.catalog.fields?.some(field => field.id.toLowerCase() === id.toLowerCase()))) throw new UnsupportedCatalogResponse();
  return result;
}
export const readCatalogPage = (value: unknown) => read(catalogPage, value);
export const readCatalogLookup = (value: unknown) => read(lookup, value);
export const readCatalogLookupResult = (value: unknown) => read(lookupResult, value);
export type CatalogLookup = z.infer<typeof lookup>;
export type CatalogLookupResult = z.infer<typeof lookupResult>;
export type CatalogKind = z.infer<typeof catalog>["kind"];
export type CatalogFeed = z.infer<typeof catalogFeed>;
export type CatalogDeletionUse = z.infer<typeof catalogDeletionUseSchema>;
export type CatalogDeletion = z.infer<typeof catalogDeletionSchema>;
export type CatalogListItem = z.infer<typeof listItem>;
export type CatalogDetail = z.infer<typeof catalog>;
export type CatalogItem = z.infer<typeof item>;
export type CatalogSave = z.infer<typeof saved>;
export type CatalogField = z.infer<typeof catalogField>;
export type CatalogPresentation = FormCatalogPresentation;
export type CatalogPresentationCheck = z.infer<typeof catalogPresentationCheckSchema>;

export const readCatalogFilterOptions = (value: unknown) => read(filterOptions, value);
export const readCatalogFilterSamples = (value: unknown) => read(sampleUsers, value);
export const readCatalogFilterPreview = (value: unknown) => read(filterPreview, value);
export type CatalogFilterOptions = z.infer<typeof filterOptions>;
export type CatalogFilterPreview = z.infer<typeof filterPreview>;

export function readCatalogFiltersSave(value: unknown, id?: string, expectedRevision?: number) {
  const result = read(saved, value);
  if (result.catalog.kind !== "Filters" || result.catalog.filters === null || Object.keys(result.itemIdentityMap).length !== 0
    || id && result.catalog.id.toLowerCase() !== id.toLowerCase()
    || expectedRevision !== undefined && result.catalog.revision <= expectedRevision) throw new UnsupportedCatalogResponse();
  return result;
}

export type CatalogPage = z.infer<typeof catalogPage>;
