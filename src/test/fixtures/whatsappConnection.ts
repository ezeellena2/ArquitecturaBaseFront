import type { WhatsAppConnection } from "@/features/whatsapp/api/whatsappConnection";

export const connectedWhatsApp: WhatsAppConnection = {
  state: "connected",
  displayPhoneNumber: "+54 9 351 555-0100",
  verifiedBusinessName: "Empresa de ejemplo",
  phoneNumberId: "109876543210987",
  wabaId: "102345678901234",
  graphApiVersion: "v25.0",
  metaAppId: "1234567890123456",
  metaAppName: "Mensajería de ejemplo",
  webhookCallbackUrl: "https://app.example.com/api/whatsapp/webhook",
  secrets: { hasAccessToken: true, hasAppSecret: true, hasWebhookVerifyToken: true },
  templates: [
    { kind: "loginCode", name: "codigo_de_ingreso", status: "approved" },
    { kind: "invitation", name: "invitacion", status: "approved" },
  ],
  checkedAtUtc: "2026-12-07T18:00:00Z",
  issueCode: null,
  issues: { businessAccount: null, accessToken: null, metaApp: null, number: null, webhook: null },
  tokenExpiresAtUtc: null,
};

export const unconfiguredWhatsApp: WhatsAppConnection = {
  ...connectedWhatsApp,
  state: "not_configured",
  displayPhoneNumber: null,
  verifiedBusinessName: null,
  phoneNumberId: null,
  wabaId: null,
  metaAppId: null,
  metaAppName: null,
  webhookCallbackUrl: null,
  secrets: { hasAccessToken: false, hasAppSecret: false, hasWebhookVerifyToken: false },
  templates: connectedWhatsApp.templates.map(template => ({ ...template, status: "unknown" })),
};

export const degradedWhatsApp: WhatsAppConnection = {
  ...connectedWhatsApp,
  state: "degraded",
  verifiedBusinessName: null,
  webhookCallbackUrl: null,
  issueCode: "WhatsApp.Connection.TokenExpired",
  issues: { ...connectedWhatsApp.issues, accessToken: "WhatsApp.Connection.TokenExpired" },
  tokenExpiresAtUtc: "2026-12-05T18:00:00Z",
  templates: [
    { kind: "loginCode", name: "codigo_de_ingreso", status: "approved" },
    { kind: "invitation", name: "invitacion", status: "missing" },
  ],
};

export const whatsappWithPhoneAndWebhookIssues: WhatsAppConnection = {
  ...connectedWhatsApp,
  state: "degraded",
  webhookCallbackUrl: null,
  issueCode: "WhatsApp.Connection.PhoneUnavailable",
  issues: {
    ...connectedWhatsApp.issues,
    number: "WhatsApp.Connection.PhoneUnavailable",
    webhook: "WhatsApp.Connection.WebhookMissing",
  },
};
