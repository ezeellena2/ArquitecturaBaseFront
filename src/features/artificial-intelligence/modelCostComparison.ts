import { formatNumber } from "@/shared/lib/numberFormat";
import type { AiModel, AiModelPricing, AiModelTariff, AiProvider, AiWorkloadSummary } from "./api/aiConnection";

export interface AiModelTarget {
  provider: AiProvider;
  model: string;
  endpoint?: string | null;
  unsupportedProvider?: boolean;
}

export interface EstimatedCosts {
  perConsultationUsd: number;
  dailyUsd: number;
  monthlyUsd: number;
}

export type CostChange =
  | { kind: "baseline" }
  | { kind: "insufficient" }
  | { kind: "equal" }
  | { kind: "saving"; share: number }
  | { kind: "increase"; share: number };

export interface ModelComparisonRow {
  key: "current" | "selected";
  role: "current" | "selected";
  model: string;
  costs: EstimatedCosts | null;
  change: CostChange;
}

export type ModelComparisonResult =
  | { status: "insufficient" }
  | {
      status: "ready";
      averageDailyConsultations: number;
      projectedMonthlyConsultations: number;
      averageInputTokensPerConsultation: number;
      averageOutputTokensPerConsultation: number;
      averageCachedInputTokensPerConsultation: number | null;
      averageCacheWriteTokensPerConsultation: number | null;
      averageProviderCallsPerConsultation: number;
      limitedSample: boolean;
      sampleMonth: string | null;
      sampleDays: number;
      rows: ModelComparisonRow[];
    };

const VENDOR_PREFIX: Partial<Record<AiProvider, string>> = {
  OpenAI: "openai/",
  Anthropic: "anthropic/",
  Gemini: "google/",
  DeepSeek: "deepseek/",
  AlibabaModelStudio: "qwen/",
};

function isOpenRouterEndpoint(endpoint?: string | null): boolean {
  if (!endpoint?.trim()) return false;
  try {
    const host = new URL(endpoint.trim()).hostname.toLowerCase();
    return host === "openrouter.ai" || host.endsWith(".openrouter.ai");
  } catch {
    return false;
  }
}

function candidateSlugs(target: AiModelTarget): string[] {
  const raw = target.model.trim().toLowerCase();
  if (!raw) return [];
  if (target.provider === "OpenRouter") return [raw];
  if (target.provider === "OpenAICompatible") return isOpenRouterEndpoint(target.endpoint) ? [raw] : [];

  const prefix = VENDOR_PREFIX[target.provider];
  if (!prefix) return [];

  const stripped = target.provider === "Gemini" && raw.startsWith("models/") ? raw.slice("models/".length) : raw;
  const bare = stripped.startsWith(prefix) ? stripped.slice(prefix.length) : stripped;
  const slugs = new Set<string>([`${prefix}${bare}`]);

  if (target.provider === "DeepSeek" && bare === "deepseek-reasoner") {
    slugs.add("deepseek/deepseek-r1");
  }

  const withoutLatest = bare.endsWith("-latest") ? bare.slice(0, -"-latest".length) : bare;
  slugs.add(`${prefix}${withoutLatest}`);

  // Anthropic's API uses hyphens for minor versions and snapshot dates (claude-3-5-sonnet-20241022, claude-sonnet-4-5-20250929)
  // whereas OpenRouter's public catalog uses dots (anthropic/claude-3.5-sonnet, anthropic/claude-sonnet-4.5).
  if (target.provider === "Anthropic") {
    const undated = withoutLatest.replace(/-20\d{6}$/, "");
    slugs.add(`${prefix}${undated}`);
    for (const candidate of [withoutLatest, undated]) {
      const dotted = candidate.replace(/-(\d+)-(\d+)(?=-|$)/, "-$1.$2");
      slugs.add(`${prefix}${dotted}`);
    }
  }

  return [...slugs];
}

function validPricing(pricing?: AiModelPricing | null): AiModelPricing | null {
  if (!pricing) return null;
  if (!Number.isFinite(pricing.inputUsdPerMillion) || pricing.inputUsdPerMillion < 0) return null;
  if (!Number.isFinite(pricing.outputUsdPerMillion) || pricing.outputUsdPerMillion < 0) return null;
  return pricing;
}

/**
 * Resolves the official tariffs of a model: first from the provider's own `/models` catalog when it includes pricing, and otherwise from
 * the cached OpenRouter public catalog mapped to the provider's official vendor namespace. Never invents tariffs for unknown models.
 */
export function resolveModelPricing(
  target: AiModelTarget,
  catalogModels: readonly AiModel[] | undefined,
  publicTariffs: readonly AiModelTariff[],
): AiModelPricing | null {
  const wanted = target.model.trim().toLowerCase();
  if (!wanted || target.unsupportedProvider) return null;

  if (catalogModels?.length) {
    const direct = catalogModels.find(item => item.id.trim().toLowerCase() === wanted
      || item.canonicalSlug?.trim().toLowerCase() === wanted);
    const pricing = validPricing(direct?.pricing);
    if (pricing) return pricing;
  }

  const candidates = candidateSlugs(target);
  for (const slug of candidates) {
    const match = publicTariffs.find(item => item.id.trim().toLowerCase() === slug
      || item.canonicalSlug?.trim().toLowerCase() === slug);
    const pricing = validPricing(match?.pricing);
    if (pricing) return pricing;
  }

  return null;
}

/**
 * Applies a model's differentiated input, output, cache-read, cache-write and per-call tariffs to the installation's historical
 * per-consultation workload. A single user consultation can trigger multiple provider API calls (`averageProviderCallsPerConsultation`).
 */
export function estimateConsultationCostUsd(workload: AiWorkloadSummary, pricing: AiModelPricing): number | null {
  if (!workload.hasSufficientData) return null;
  const {
    averageInputTokensPerConsultation: inputTokens,
    averageOutputTokensPerConsultation: outputTokens,
    averageCachedInputTokensPerConsultation: cachedTokens,
    averageCacheWriteTokensPerConsultation: cacheWriteTokens,
    averageProviderCallsPerConsultation: providerCalls,
  } = workload;
  if (inputTokens === null || outputTokens === null || providerCalls === null || inputTokens < 0 || outputTokens < 0 || providerCalls <= 0) {
    return null;
  }

  const valid = validPricing(pricing);
  if (!valid) return null;

  const cachedReadRate = valid.cachedInputUsdPerMillion != null && valid.cachedInputUsdPerMillion >= 0 ? valid.cachedInputUsdPerMillion : null;
  const cacheWriteRate = valid.cacheWriteUsdPerMillion != null && valid.cacheWriteUsdPerMillion >= 0 ? valid.cacheWriteUsdPerMillion : null;
  const requestRate = valid.requestUsd != null && valid.requestUsd > 0 ? valid.requestUsd : 0;

  const appliedCachedRead = cachedReadRate !== null && cachedTokens !== null && cachedTokens > 0
    ? Math.min(inputTokens, cachedTokens)
    : 0;
  const appliedCacheWrite = cacheWriteRate !== null && cacheWriteTokens !== null && cacheWriteTokens > 0
    ? Math.min(Math.max(0, inputTokens - appliedCachedRead), cacheWriteTokens)
    : 0;
  const uncachedInput = Math.max(0, inputTokens - appliedCachedRead - appliedCacheWrite);

  const tokenUsd = (
    uncachedInput * valid.inputUsdPerMillion
    + appliedCachedRead * (cachedReadRate ?? 0)
    + appliedCacheWrite * (cacheWriteRate ?? 0)
    + outputTokens * valid.outputUsdPerMillion
  ) / 1_000_000;

  return tokenUsd + providerCalls * requestRate;
}

function sameTarget(left: AiModelTarget, right: AiModelTarget): boolean {
  if (left.provider !== right.provider) return false;
  if (left.model.trim() !== right.model.trim()) return false;
  if (left.provider === "OpenAICompatible" || left.provider === "AlibabaModelStudio") {
    return (left.endpoint ?? "").trim() === (right.endpoint ?? "").trim();
  }
  return true;
}

function projectCosts(perConsultationUsd: number, dailyConsultations: number, monthlyConsultations: number): EstimatedCosts {
  return {
    perConsultationUsd,
    dailyUsd: perConsultationUsd * dailyConsultations,
    monthlyUsd: perConsultationUsd * monthlyConsultations,
  };
}

function compareAgainstCurrent(selectedUsd: number, currentUsd: number | null): CostChange {
  if (currentUsd === null) return { kind: "insufficient" };
  if (currentUsd === 0 && selectedUsd === 0) return { kind: "equal" };
  if (currentUsd === 0) return { kind: "baseline" };
  const delta = (selectedUsd - currentUsd) / currentUsd;
  if (Math.abs(delta) < 0.0005) return { kind: "equal" };
  return delta < 0 ? { kind: "saving", share: -delta } : { kind: "increase", share: delta };
}

export function buildModelComparison(options: {
  selected: AiModelTarget;
  saved: AiModelTarget;
  workload: AiWorkloadSummary;
  selectedCatalogModels?: readonly AiModel[];
  savedCatalogModels?: readonly AiModel[];
  publicTariffs: readonly AiModelTariff[];
}): ModelComparisonResult {
  const { selected, saved, workload, selectedCatalogModels, savedCatalogModels, publicTariffs } = options;
  if (
    !workload.hasSufficientData
    || workload.averageDailyConsultations === null
    || workload.averageInputTokensPerConsultation === null
    || workload.averageOutputTokensPerConsultation === null
    || workload.averageProviderCallsPerConsultation === null
  ) {
    return { status: "insufficient" };
  }

  const selectedPricing = resolveModelPricing(selected, selectedCatalogModels, publicTariffs);
  const selectedPerConsultation = selectedPricing ? estimateConsultationCostUsd(workload, selectedPricing) : null;
  if (selectedPerConsultation === null) return { status: "insufficient" };

  const daily = workload.averageDailyConsultations;
  const monthly = workload.projectedMonthlyConsultations ?? daily * 30;
  const hasSaved = Boolean(saved.model.trim()) && !saved.unsupportedProvider;
  const distinctSaved = hasSaved && !sameTarget(selected, saved);

  const rows: ModelComparisonRow[] = [];
  if (distinctSaved) {
    const savedPricing = resolveModelPricing(saved, savedCatalogModels, publicTariffs);
    const savedPerConsultation = savedPricing ? estimateConsultationCostUsd(workload, savedPricing) : null;
    rows.push({
      key: "current",
      role: "current",
      model: saved.model.trim(),
      costs: savedPerConsultation === null ? null : projectCosts(savedPerConsultation, daily, monthly),
      change: { kind: "baseline" },
    });
    rows.push({
      key: "selected",
      role: "selected",
      model: selected.model.trim(),
      costs: projectCosts(selectedPerConsultation, daily, monthly),
      change: compareAgainstCurrent(selectedPerConsultation, savedPerConsultation),
    });
  } else {
    rows.push({
      key: hasSaved ? "current" : "selected",
      role: hasSaved ? "current" : "selected",
      model: selected.model.trim(),
      costs: projectCosts(selectedPerConsultation, daily, monthly),
      change: { kind: "baseline" },
    });
  }

  return {
    status: "ready",
    averageDailyConsultations: daily,
    projectedMonthlyConsultations: monthly,
    averageInputTokensPerConsultation: workload.averageInputTokensPerConsultation,
    averageOutputTokensPerConsultation: workload.averageOutputTokensPerConsultation,
    averageCachedInputTokensPerConsultation: workload.averageCachedInputTokensPerConsultation,
    averageCacheWriteTokensPerConsultation: workload.averageCacheWriteTokensPerConsultation,
    averageProviderCallsPerConsultation: workload.averageProviderCallsPerConsultation,
    limitedSample: workload.limitedSample,
    sampleMonth: workload.sampleMonth,
    sampleDays: workload.sampleDays,
    rows,
  };
}

export function formatConsultationUsd(value: number, language: string): string {
  const minimum = 0.000001;
  const amount = formatNumber(value > 0 && value < minimum ? minimum : value, language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });
  return value > 0 && value < minimum ? `< ${amount}` : amount;
}

export function formatPeriodUsd(value: number, language: string): string {
  const maximumFractionDigits = value > 0 && value < 0.1 ? 4 : 2;
  const minimum = 10 ** -maximumFractionDigits;
  const amount = formatNumber(value > 0 && value < minimum ? minimum : value, language, {
    minimumFractionDigits: 2,
    maximumFractionDigits,
  });
  return value > 0 && value < minimum ? `< ${amount}` : amount;
}
