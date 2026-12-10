import { z } from "zod";
import { api } from "@/shared/api/httpClient";

const nullableText = z.string().nullable();
const template = z.strictObject({
  kind: z.enum(["loginCode", "invitation"]),
  name: z.string(),
  status: z.enum(["approved", "pending", "rejected", "missing", "unknown"]),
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
  issueCode: z.enum([
    "WhatsApp.Connection.TokenExpired", "WhatsApp.Connection.TokenRejected", "WhatsApp.Connection.PermissionDenied",
    "WhatsApp.Connection.AppUnverified", "WhatsApp.Connection.PhoneUnavailable", "WhatsApp.Connection.PhoneMessagingLimited",
    "WhatsApp.Connection.PhoneDisplayNamePending", "WhatsApp.Connection.WebhookMissing",
    "WhatsApp.Connection.AccountMismatch",
  ]).nullable(),
  tokenExpiresAtUtc: z.iso.datetime({ offset: true }).nullable(),
});

export type WhatsAppConnection = z.infer<typeof connection>;
export type WhatsAppConnectionTemplate = z.infer<typeof template>;
export const whatsAppConnectionKey = ["whatsapp-settings-connection"] as const;

export async function fetchWhatsAppConnection(signal: AbortSignal): Promise<WhatsAppConnection> {
  const result = connection.safeParse(await api.get<unknown>("/api/whatsapp/settings/connection", { signal, cache: "no-store" }));
  if (!result.success) throw new Error("Unsupported WhatsApp connection response.");
  return result.data;
}
