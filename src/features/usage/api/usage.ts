import { z } from "zod";
import { api } from "@/shared/api/httpClient";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amount = z.number().min(0);
const count = z.number().int().min(0);

const aiModelUsage = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  requests: count,
  inputTokens: count.nullable(),
  outputTokens: count.nullable(),
  audioSeconds: amount.nullable(),
});

const aiUsage = z.object({
  month,
  models: z.array(aiModelUsage),
});

/** What each billing provider reports for the month: null when the integration is off, empty when the report did not arrive, and a
 * null amount for a provider that did not answer. */
const aiCosts = z.object({
  month,
  providerCosts: z.array(z.object({
    provider: z.enum(["OpenAI", "OpenRouter"]),
    amountUsd: z.number().nullable(),
    checkedAtUtc: z.iso.datetime({ offset: true }).nullable(),
  })).nullable(),
});

const whatsAppUsage = z.object({
  month,
  configured: z.boolean(),
  displayPhoneNumber: z.string().min(1).nullable(),
  currency: z.string().min(1).nullable(),
  categories: z.array(z.object({ category: z.string().min(1), delivered: count, cost: amount })),
  totalDelivered: count,
  totalCost: amount,
});

export type AiModelUsage = z.infer<typeof aiModelUsage>;
export type AiUsage = z.infer<typeof aiUsage>;
export type AiCosts = z.infer<typeof aiCosts>;
export type WhatsAppUsage = z.infer<typeof whatsAppUsage>;

export const whatsAppUnavailableCode = "WhatsApp.Usage.Unavailable";

export const aiUsageKey = (value: string) => ["usage", "ai", value] as const;
export const aiCostsKey = (value: string) => ["usage", "ai-costs", value] as const;
export const whatsAppUsageKey = (value: string) => ["usage", "whatsapp", value] as const;

function parse<T>(schema: z.ZodType<T>, value: unknown, what: string): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`Unsupported ${what} response.`);
  return result.data;
}

export async function fetchAiUsage(value: string, signal?: AbortSignal): Promise<AiUsage> {
  return parse(aiUsage, await api.get<unknown>(`/api/ai/usage?month=${encodeURIComponent(value)}`, { signal, cache: "no-store" }), "AI usage");
}

/** Read apart from the table (AB-441): the billing service wakes from zero replicas, and the table comes from the base alone. */
export async function fetchAiCosts(value: string, signal?: AbortSignal): Promise<AiCosts> {
  return parse(aiCosts, await api.get<unknown>(`/api/ai/usage/costs?month=${encodeURIComponent(value)}`, { signal, cache: "no-store" }), "AI costs");
}

/** Read from Meta when the screen opens: a 500 with `WhatsApp.Usage.Unavailable` when Meta does not answer, and a
 * 400 with `errors.month` for a month out of range. */
export async function fetchWhatsAppUsage(value: string, signal?: AbortSignal): Promise<WhatsAppUsage> {
  return parse(whatsAppUsage, await api.get<unknown>(`/api/whatsapp/usage?month=${encodeURIComponent(value)}`, { signal, cache: "no-store" }), "WhatsApp usage");
}
