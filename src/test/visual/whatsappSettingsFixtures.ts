import type { WhatsAppSettings, WhatsAppSettingsSaveRequest } from "@/features/whatsapp/api/whatsappSettings";
import { connectedWhatsApp, degradedWhatsApp, unconfiguredWhatsApp, whatsappWithPhoneAndWebhookIssues } from "../fixtures/whatsappConnection";

// Configuración › WhatsApp (RC3-A) without a server: the values of today (24 hours, Argentina and Uruguay, 90 days) and, in
// `whatsapp-settings-conflict`, a save that another administrator got ahead of, with 60 days.
export function createWhatsAppSettingsVisualFixtures(scenario: string) {
  let settings: WhatsAppSettings = { revision: 1, flowSessionLifetimeHours: 24, allowedCountries: ["AR", "UY"], messageRetentionDays: 90 };
  let checks = 0;
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  return {
    async handle(request: Request): Promise<Response | undefined> {
      if (new URL(request.url).pathname === "/api/whatsapp/settings/connection") {
        checks++;
        if (scenario === "whatsapp-settings-connection-unconfigured") return json(unconfiguredWhatsApp);
        if (scenario === "whatsapp-settings-connection-degraded") return json(degradedWhatsApp);
        if (scenario === "whatsapp-settings-connection-phone-and-webhook") {
          await releaseCheck();
          return json(whatsappWithPhoneAndWebhookIssues);
        }
        if (scenario === "whatsapp-settings-connection-loading" && checks === 1) await releaseCheck();
        if (scenario === "whatsapp-settings-connection-initial-error" && checks === 1) return json({ code: "WhatsApp.Connection.MetaUnavailable" }, 503);
        if (scenario === "whatsapp-settings-connection-refresh" && checks === 2) {
          await releaseCheck();
          return json({ code: "WhatsApp.Connection.MetaUnavailable" }, 503);
        }
        if (scenario === "whatsapp-settings-connection-wait" && checks === 2) {
          return new Response(JSON.stringify({ retryAfter: 30 }), { status: 429, headers: { "Content-Type": "application/problem+json", "Retry-After": "30" } });
        }
        return json(connectedWhatsApp);
      }
      if (new URL(request.url).pathname !== "/api/whatsapp/settings") return undefined;
      if (request.method === "GET") return json(settings);
      const { expectedRevision, ...values } = await request.json() as WhatsAppSettingsSaveRequest;
      if (scenario === "whatsapp-settings-conflict" && expectedRevision === 1) {
        settings = { ...settings, messageRetentionDays: 60, revision: 2 };
        return json({ status: 409, code: "WhatsApp.Settings.RevisionConflict" }, 409);
      }
      settings = { ...values, revision: settings.revision + 1 };
      return json(settings);
    },
  };
}

function releaseCheck() {
  return new Promise<void>(resolve => window.addEventListener("test:whatsapp-connection:release", () => resolve(), { once: true }));
}
