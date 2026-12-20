import { z } from "zod";
import { api } from "@/shared/api/httpClient";

const nullableText = z.string().nullable();
const template = z.strictObject({
  kind: z.enum(["loginCode", "invitation"]),
  name: z.string(),
  status: z.enum(["approved", "pending", "rejected", "missing", "unknown"]),
});

const accountIssue = z.literal("WhatsApp.Connection.AccountMismatch");
const accessTokenIssue = z.enum([
  "WhatsApp.Connection.TokenExpired", "WhatsApp.Connection.TokenRejected", "WhatsApp.Connection.PermissionDenied",
]);
const metaAppIssue = z.literal("WhatsApp.Connection.AppUnverified");
const numberIssue = z.enum([
  "WhatsApp.Connection.PhoneUnavailable", "WhatsApp.Connection.PhoneMessagingLimited", "WhatsApp.Connection.PhoneDisplayNamePending",
]);
const webhookIssue = z.literal("WhatsApp.Connection.WebhookMissing");
const issueCode = z.union([accountIssue, accessTokenIssue, metaAppIssue, numberIssue, webhookIssue]).nullable();
const issues = z.strictObject({
  businessAccount: accountIssue.nullable(),
  accessToken: accessTokenIssue.nullable(),
  metaApp: metaAppIssue.nullable(),
  number: numberIssue.nullable(),
  webhook: webhookIssue.nullable(),
});

const connection = z.strictObject({
  state: z.enum(["connected", "not_configured", "degraded"]),
  displayPhoneNumber: nullableText,
  verifiedBusinessName: nullableText,
  phoneNumberId: nullableText,
  wabaId: nullableText,
  graphApiVersion: z.string(),
  metaAppId: nullableText,
  metaAppName: nullableText,
  webhookCallbackUrl: nullableText,
  secrets: z.strictObject({ hasAccessToken: z.boolean(), hasAppSecret: z.boolean(), hasWebhookVerifyToken: z.boolean() }),
  templates: z.array(template).length(2).refine(items => new Set(items.map(item => item.kind)).size === 2),
  checkedAtUtc: z.iso.datetime({ offset: true }),
  issueCode,
  issues: issues.optional(),
  tokenExpiresAtUtc: z.iso.datetime({ offset: true }).nullable(),
}).transform(data => ({
  ...data,
  // An older API can ignore includeIssues during rollout and return only the published issue code.
  issues: data.issues ?? {
    businessAccount: accountIssue.safeParse(data.issueCode).data ?? null,
    accessToken: accessTokenIssue.safeParse(data.issueCode).data ?? null,
    metaApp: metaAppIssue.safeParse(data.issueCode).data ?? null,
    number: numberIssue.safeParse(data.issueCode).data ?? null,
    webhook: webhookIssue.safeParse(data.issueCode).data ?? null,
  },
}));

export type WhatsAppConnection = z.infer<typeof connection>;
export type WhatsAppConnectionTemplate = z.infer<typeof template>;
export const whatsAppConnectionKey = ["whatsapp-settings-connection"] as const;

// The server answers with what Meta said last, shared for a few minutes; refresh («Volver a comprobar») asks Meta again (AB-361).
export async function fetchWhatsAppConnection(signal: AbortSignal, refresh = false): Promise<WhatsAppConnection> {
  const query = refresh ? "?includeIssues=true&refresh=true" : "?includeIssues=true";
  const result = connection.safeParse(await api.get<unknown>(`/api/whatsapp/settings/connection${query}`, { signal, cache: "no-store" }));
  if (!result.success) throw new Error("Unsupported WhatsApp connection response.");
  return result.data;
}
