import type { AiModelPrice, AiModelUsage } from "@/shared/api/aiUsage";
import { formatNumber } from "./numberFormat";

// The monthly estimate is rounded to cents. Reprice the reported quantities before dividing, so sub-cent requests stay visible.
export function averageRequestUsd(usage: AiModelUsage, price: AiModelPrice | null = usage.price): number | null {
  const { requests, unknownUsageRequests, inputTokens, outputTokens, audioSeconds } = usage;
  if (!price || !requests || unknownUsageRequests || (inputTokens === null && outputTokens === null && audioSeconds === null)) return null;
  const { inputUsdPerMillion, outputUsdPerMillion, audioUsdPerMinute } = price;
  if ((inputTokens && inputUsdPerMillion === null) || (outputTokens && outputUsdPerMillion === null)
    || (audioSeconds && audioUsdPerMinute === null)) return null;
  const tokens = (inputTokens ?? 0) * (inputUsdPerMillion ?? 0) + (outputTokens ?? 0) * (outputUsdPerMillion ?? 0);
  return (tokens / 1_000_000 + (audioSeconds ?? 0) * (audioUsdPerMinute ?? 0) / 60) / requests;
}

export function formatRequestCost(value: number, language: string): string {
  const minimum = 0.000001;
  const amount = formatNumber(value > 0 && value < minimum ? minimum : value, language, { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  return value > 0 && value < minimum ? `< ${amount}` : amount;
}
