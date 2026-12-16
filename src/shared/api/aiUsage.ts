import { z } from "zod";
import { api } from "@/shared/api/httpClient";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const amount = z.number().min(0);
const count = z.number().int().min(0);

export const modelPrice = z.object({
  inputUsdPerMillion: amount.nullable(),
  outputUsdPerMillion: amount.nullable(),
  audioUsdPerMinute: amount.nullable(),
  revision: z.number().int().min(1),
});

const aiModelUsage = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  requests: count,
  inputTokens: count.nullable(),
  outputTokens: count.nullable(),
  audioSeconds: amount.nullable(),
  unknownUsageRequests: count,
  price: modelPrice.nullable(),
  estimatedCostUsd: amount.nullable(),
});

const projectCost = z.object({
  amountUsd: z.number().nullable(),
  checkedAtUtc: z.iso.datetime({ offset: true }).nullable(),
});

const aiUsage = z.object({
  month,
  models: z.array(aiModelUsage),
  totalEstimatedCostUsd: amount,
  openAiProjectCost: projectCost.nullish(),
  providerCosts: z.array(projectCost.extend({ provider: z.enum(["OpenAI", "OpenRouter"]) })).nullish(),
  unpricedModels: count,
  unknownUsageRequests: count,
});

export type AiModelPrice = z.infer<typeof modelPrice>;
export type AiModelUsage = z.infer<typeof aiModelUsage>;
export type AiUsage = z.infer<typeof aiUsage>;

export const aiUsageKeyRoot = ["usage", "ai"] as const;
export const aiUsageKey = (value: string) => [...aiUsageKeyRoot, value] as const;

export async function fetchAiUsage(value: string, signal?: AbortSignal): Promise<AiUsage> {
  const response = await api.get<unknown>(`/api/ai/usage?month=${encodeURIComponent(value)}`, { signal, cache: "no-store" });
  const result = aiUsage.safeParse(response);
  if (!result.success) throw new Error("Unsupported AI usage response.");
  return result.data;
}
