import { describe, expect, it } from "vitest";
import type { AiModelTariff, AiWorkloadSummary } from "./api/aiConnection";
import { buildModelComparison, estimateConsultationCostUsd, formatConsultationUsd, formatPeriodUsd, resolveModelPricing } from "./modelCostComparison";

const baseWorkload: AiWorkloadSummary = {
  hasSufficientData: true,
  limitedSample: false,
  sampleMonth: "2026-11",
  sampleDays: 30,
  totalConsultations: 120,
  averageDailyConsultations: 4,
  projectedMonthlyConsultations: 120,
  averageInputTokensPerConsultation: 10_000,
  averageOutputTokensPerConsultation: 200,
  averageCachedInputTokensPerConsultation: null,
  averageCacheWriteTokensPerConsultation: null,
  averageProviderCallsPerConsultation: 2,
};

const tariffs: AiModelTariff[] = [
  { id: "openai/gpt-4.1", pricing: { inputUsdPerMillion: 2, outputUsdPerMillion: 8, cachedInputUsdPerMillion: 0.5 } },
  { id: "openai/gpt-4.1-mini", pricing: { inputUsdPerMillion: 0.4, outputUsdPerMillion: 1.6, cachedInputUsdPerMillion: 0.1 } },
  { id: "anthropic/claude-3.5-sonnet", pricing: { inputUsdPerMillion: 3, outputUsdPerMillion: 15, cachedInputUsdPerMillion: 0.3, cacheWriteUsdPerMillion: 3.75 } },
  { id: "deepseek/deepseek-r1", pricing: { inputUsdPerMillion: 0.55, outputUsdPerMillion: 2.19 } },
  { id: "google/gemini-2.5-flash", pricing: { inputUsdPerMillion: 0.15, outputUsdPerMillion: 0.6, requestUsd: 0.0005 } },
];

describe("modelCostComparison", () => {
  it("resolves tariffs from the provider catalog first and maps official vendors to OpenRouter slugs without guessing custom endpoints", () => {
    expect(resolveModelPricing(
      { provider: "OpenRouter", model: "vendor/custom" },
      [{ id: "vendor/custom", displayName: "Custom", pricing: { inputUsdPerMillion: 1, outputUsdPerMillion: 4 } }],
      [],
    )).toEqual({ inputUsdPerMillion: 1, outputUsdPerMillion: 4 });

    expect(resolveModelPricing({ provider: "OpenAI", model: "gpt-4.1-mini" }, undefined, tariffs)?.inputUsdPerMillion).toBe(0.4);
    expect(resolveModelPricing({ provider: "Anthropic", model: "claude-3-5-sonnet-20241022" }, undefined, tariffs)?.inputUsdPerMillion).toBe(3);
    expect(resolveModelPricing({ provider: "DeepSeek", model: "deepseek-reasoner" }, undefined, tariffs)?.inputUsdPerMillion).toBe(0.55);
    expect(resolveModelPricing({ provider: "Gemini", model: "models/gemini-2.5-flash" }, undefined, tariffs)?.inputUsdPerMillion).toBe(0.15);

    // Arbitrary custom OpenAI-compatible servers never guess public tariffs unless their own /models catalog reports pricing.
    expect(resolveModelPricing({ provider: "OpenAICompatible", model: "gpt-4.1", endpoint: "https://llm.example.com/v1" }, undefined, tariffs)).toBeNull();
    expect(resolveModelPricing({ provider: "OpenAICompatible", model: "openai/gpt-4.1", endpoint: "https://openrouter.ai/api/v1" }, undefined, tariffs)?.inputUsdPerMillion).toBe(2);
  });

  it("applies differentiated input, output, cache-read, cache-write and per-API-call tariffs without confusing consultations with API calls", () => {
    const workloadWithCache: AiWorkloadSummary = {
      ...baseWorkload,
      averageInputTokensPerConsultation: 10_000,
      averageCachedInputTokensPerConsultation: 6_000,
      averageCacheWriteTokensPerConsultation: 1_000,
      averageOutputTokensPerConsultation: 1_000,
      averageProviderCallsPerConsultation: 3,
    };

    // Anthropic: 3,000 uncached @ $3/M ($0.009) + 6,000 cache read @ $0.30/M ($0.0018) + 1,000 cache write @ $3.75/M ($0.00375) + 1,000 output @ $15/M ($0.015) = $0.02955
    const anthropicCost = estimateConsultationCostUsd(workloadWithCache, tariffs[2]!.pricing);
    expect(anthropicCost).toBeCloseTo(0.02955, 8);

    // Gemini with per-call request fee: 3 API calls per consultation * $0.0005 = $0.0015 + (10,000 * 0.15 + 1,000 * 0.6) / 1M ($0.0021) = $0.0036
    const geminiCost = estimateConsultationCostUsd(workloadWithCache, tariffs[4]!.pricing);
    expect(geminiCost).toBeCloseTo(0.0036, 8);
  });

  it("compares a never-used candidate model against the currently configured model on the exact same historical workload", () => {
    const result = buildModelComparison({
      selected: { provider: "OpenAI", model: "gpt-4.1-mini" },
      saved: { provider: "OpenAI", model: "gpt-4.1" },
      workload: baseWorkload,
      publicTariffs: tariffs,
    });

    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    expect(result.rows).toHaveLength(2);
    // Current: (10,000 * 2 + 200 * 8) / 1M = 0.0216 per consultation; * 4/day = 0.0864; * 120/month = 2.592
    expect(result.rows[0]?.role).toBe("current");
    expect(result.rows[0]?.costs?.perConsultationUsd).toBeCloseTo(0.0216, 8);
    expect(result.rows[0]?.costs?.dailyUsd).toBeCloseTo(0.0864, 8);
    expect(result.rows[0]?.costs?.monthlyUsd).toBeCloseTo(2.592, 8);
    expect(result.rows[0]?.change).toEqual({ kind: "baseline" });

    // Selected: (10,000 * 0.4 + 200 * 1.6) / 1M = 0.00432 per consultation -> 80% saving!
    expect(result.rows[1]?.role).toBe("selected");
    expect(result.rows[1]?.costs?.perConsultationUsd).toBeCloseTo(0.00432, 8);
    expect(result.rows[1]?.change.kind).toBe("saving");
    if (result.rows[1]?.change.kind === "saving") {
      expect(result.rows[1].change.share).toBeCloseTo(0.8, 8);
    }
  });

  it("reports percentage increases when the selected model is more expensive and insufficient data when tariffs or history are missing", () => {
    const moreExpensive = buildModelComparison({
      selected: { provider: "OpenAI", model: "gpt-4.1" },
      saved: { provider: "OpenAI", model: "gpt-4.1-mini" },
      workload: baseWorkload,
      publicTariffs: tariffs,
    });
    expect(moreExpensive.status).toBe("ready");
    if (moreExpensive.status === "ready") {
      expect(moreExpensive.rows[1]?.change.kind).toBe("increase");
      if (moreExpensive.rows[1]?.change.kind === "increase") {
        expect(moreExpensive.rows[1].change.share).toBeCloseTo(4, 6); // +400%
      }
    }

    expect(buildModelComparison({
      selected: { provider: "OpenAI", model: "unknown-future-model" },
      saved: { provider: "OpenAI", model: "gpt-4.1" },
      workload: baseWorkload,
      publicTariffs: tariffs,
    })).toEqual({ status: "insufficient" });

    expect(buildModelComparison({
      selected: { provider: "OpenAI", model: "gpt-4.1" },
      saved: { provider: "OpenAI", model: "gpt-4.1" },
      workload: { ...baseWorkload, hasSufficientData: false, averageDailyConsultations: null },
      publicTariffs: tariffs,
    })).toEqual({ status: "insufficient" });
  });

  it("formats sub-cent consultation and daily amounts without rounding them to zero", () => {
    expect(formatConsultationUsd(0.0011, "es")).toBe("0,0011");
    expect(formatConsultationUsd(0.0000004, "en")).toBe("< 0.000001");
    expect(formatPeriodUsd(0.0044, "es")).toBe("0,0044");
    expect(formatPeriodUsd(2.592, "en")).toBe("2.59");
  });
});
