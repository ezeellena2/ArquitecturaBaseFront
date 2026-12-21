import type { AiCosts } from "@/features/usage/api/usage";
import aiUsage from "../fixtures/usage-http/ai-usage.json" with { type: "json" };
import emptyAiUsage from "../fixtures/usage-http/ai-usage-empty.json" with { type: "json" };
import whatsAppUsage from "../fixtures/usage-http/whatsapp-usage.json" with { type: "json" };
import emptyWhatsAppUsage from "../fixtures/usage-http/whatsapp-usage-empty.json" with { type: "json" };
import unavailable from "../fixtures/usage-http/whatsapp-usage-unavailable.json" with { type: "json" };
import unconfigured from "../fixtures/usage-http/whatsapp-usage-unconfigured.json" with { type: "json" };

/**
 * Consumo (CO1-B) without a server, with the bodies of `fixtures/usage-http`: November 2026 with both zones and provider-reported
 * spend (OpenRouter and OpenAI), and October without requests nor messages. `usage-loading` never answers, `usage-unavailable` is Meta
 * that did not answer (500 with its code) and `usage-unconfigured` is an installation without a WhatsApp number. The scenes fix the
 * clock on 2026-11-27, so the current month is November.
 */
export function createUsageVisualFixtures(language: "es" | "en", scenario: string) {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const providerCosts = [
    { provider: "OpenRouter" as const, amountUsd: 0.0182, checkedAtUtc: "2026-11-27T15:00:00Z" },
    { provider: "OpenAI" as const, amountUsd: 3.9876, checkedAtUtc: "2026-11-27T15:00:00Z" },
  ];
  const zeroProviderCosts = [
    { provider: "OpenRouter" as const, amountUsd: 0, checkedAtUtc: "2026-11-27T15:00:00Z" },
    { provider: "OpenAI" as const, amountUsd: 0, checkedAtUtc: "2026-11-27T15:00:00Z" },
  ];
  const costs = (month: string | null): AiCosts => ({ month: month ?? "2026-11", providerCosts: month === "2026-11" ? providerCosts : zeroProviderCosts });
  return {
    permissions: ["ai.read", "ai.manage", "settings.manage"],
    async handle(request: Request): Promise<Response | undefined> {
      const url = new URL(request.url);
      const month = url.searchParams.get("month");
      if (scenario === "usage-loading" && ["/api/ai/usage", "/api/ai/usage/costs", "/api/whatsapp/usage"].includes(url.pathname)) return new Promise<Response>(() => {});
      if (url.pathname === "/api/ai/usage") return json(month === "2026-11" ? aiUsage : emptyAiUsage);
      if (url.pathname === "/api/ai/usage/costs") return json(costs(month));
      if (url.pathname === "/api/whatsapp/usage") {
        // The server writes its detail in the language of the request.
        if (scenario === "usage-unavailable") return json(language === "en" ? { ...unavailable, detail: "Meta did not answer. Try again in a few minutes." } : unavailable, 500);
        if (scenario === "usage-unconfigured") return json(unconfigured);
        return json(month === "2026-11" ? whatsAppUsage : emptyWhatsAppUsage);
      }
      return undefined;
    },
  };
}
