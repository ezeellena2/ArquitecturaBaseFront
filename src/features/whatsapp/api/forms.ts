import { emojiMaxLength } from "@/shared/ui/emojis/emojis";
import { z } from "zod";
import { api } from "@/shared/api/httpClient";
import { findOutgoing, type Outgoing } from "./chat";
import { formMetadataSchema, formTextSchema } from "./formMetadata";
export { readFormMetadata, type ChatFormMetadata } from "./formMetadata";
import type { FormMessageRequest } from "../lib/formSendSession";

export type RecipientCulture = "es" | "en";
export interface LinkedAccount { userId: string; displayName: string; email: string | null; isActive: boolean }
export interface FormEligibility { status: "Eligible" | "NoLinkedAccount" | "InactiveAccount" | "NoEligibleForms"; recipientCulture: RecipientCulture | null; recipientContextRevision: string | null }
const culture = z.enum(["es", "en"]);
const guid = z.string().uuid();
// Assert actual end of input, matching the backend prefix validator without accepting a trailing newline.
const prefix = z.string().regex(/^[A-Z][A-Z0-9]{0,11}(?![\s\S])/);
const optionSchema = z.object({ definitionId: guid, versionId: guid, versionNumber: z.number().int().positive(), prefix, name: formTextSchema, questionCount: z.number().int().nonnegative(), submitLabel: formTextSchema, hasCatalogQuestions: z.boolean().optional(),
  // A form with a list that depends on another answer is loaded only in the app: this is that question's label.
  dependentQuestion: formTextSchema.optional(),
  // The emoji of the form (IW1-B), which goes before its name in the message.
  icon: z.string().min(1).max(emojiMaxLength).optional() }).strict();
export type ChatFormOption = z.infer<typeof optionSchema>;
const formsSchema = z.object({ page: z.object({ items: z.array(optionSchema), page: z.number().int().positive(), pageSize: z.number().int().positive(), totalCount: z.number().int().nonnegative(), totalPages: z.number().int().nonnegative(), hasPrevious: z.boolean(), hasNext: z.boolean() }).strict(), recipientCulture: culture.nullable(), recipientContextRevision: z.string().min(1).nullable() }).strict().refine(value => value.page.items.length === 0 || value.recipientCulture !== null && value.recipientContextRevision !== null);
export type ChatForms = z.infer<typeof formsSchema>;
const outgoingSchema = z.object({ id: guid, requestId: guid, operatorUserId: z.string().min(1), body: z.string().nullable(), requestedAtUtc: z.string().datetime({offset:true}), state: z.enum(["Pending", "Sending", "Accepted", "Failed", "Uncertain", "Reviewed"]), waMessageId: z.string().nullable(), kind: z.enum(["Flow", "LocationRequest"]), quickReplies: z.null(), form: formMetadataSchema, recoveryPath: z.string().nullable(), origin: z.literal("Conversation"), assistant: z.null(),
  // H2: a send that someone reviewed says who and when; absent otherwise, never null.
  reviewedByUserId: guid.optional(), reviewedAtUtc: z.string().datetime({offset:true}).optional(),
  // H9: a send that failed may say why, by its stable code.
  failureCode: z.string().min(1).optional() }).strict();

// The options the person receives. With «elegir primero» the 200 limit is per value and for the list of values, not for the total
// (LD2-A), so the total has no cap here: a catalog too large comes as an issue, not as an offer.
const catalogOfferSchema = z.strictObject({fieldId:guid,label:z.string().min(1),count:z.number().int().min(0)});
// missingData names the person's datum that is missing, and only for that block.
const preparationIssueSchema = z.strictObject({fieldId:guid,label:z.string(),code:z.string().min(1),catalogName:z.string().nullable(),invalidOptionCount:z.number().int().nonnegative().nullable(),missingData:z.string().min(1).nullable()})
  .refine(issue=>(issue.code==="Forms.Record.RecipientDataMissing")===(issue.missingData!==null));
const preparationSchema = z.strictObject({culture,recipientContextRevision:z.string().min(1),preparation:z.strictObject({
  catalogs:z.array(catalogOfferSchema).max(40),issues:z.array(preparationIssueSchema).max(40),canSend:z.boolean(),
})}).refine(value=>value.preparation.canSend===(value.preparation.issues.length===0)
  && new Set(value.preparation.catalogs.map(offer=>offer.fieldId)).size===value.preparation.catalogs.length);
export type ChatFormPreparation = z.infer<typeof preparationSchema>;
export function parseChatFormPreparation(value: unknown): ChatFormPreparation { return read(preparationSchema,value); }
export async function prepareChatForm(id:string,definitionId:string,versionId:string,signal?:AbortSignal) {
  return parseChatFormPreparation(await api.get<unknown>(`${base}/${id}/forms/${definitionId}/versions/${versionId}/preparation`,{signal}));
}

export class UnsupportedChatFormResponse extends Error { constructor() { super("Unsupported chat form response."); this.name = "UnsupportedChatFormResponse"; } }
function read<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success) throw new UnsupportedChatFormResponse(); return result.data; }
export function parseChatForms(value: unknown): ChatForms { return read(formsSchema,value); }
export function parseFormOutgoing(value: unknown, request: FormMessageRequest, actor: string, contactId: string): Outgoing {
  const receipt = read(outgoingSchema,value);
  const messageMatches = request.message === null ? typeof receipt.body === "string" && receipt.body.trim().length > 0 : receipt.body === request.message.trim();
  if (receipt.requestId !== request.requestId || receipt.operatorUserId !== actor || receipt.form.definitionId !== request.definitionId || receipt.form.versionId !== request.versionId || !messageMatches) throw new UnsupportedChatFormResponse();
  if (receipt.recoveryPath !== null && receipt.recoveryPath !== `${base}/${contactId}/outgoing/${request.requestId}`) throw new UnsupportedChatFormResponse();
  return receipt;
}
const base = "/api/whatsapp/chats";
export async function listChatForms(id: string, page: number, search: string, signal?: AbortSignal) {
  const query = new URLSearchParams({page:String(page),pageSize:"20",search});
  return parseChatForms(await api.get<unknown>(`${base}/${id}/forms?${query}`,{signal}));
}
export async function sendFormMessage(id: string, request: FormMessageRequest, actor: string) {
  const receipt = parseFormOutgoing(await api.post<unknown>(`${base}/${id}/form-messages`, request), request, actor, id);
  if (receipt.recoveryPath === null) throw new UnsupportedChatFormResponse();
  return receipt;
}
export async function recoverFormMessage(id: string, request: FormMessageRequest, actor: string) {
  return parseFormOutgoing(await findOutgoing(id, request.requestId), request, actor, id);
}
