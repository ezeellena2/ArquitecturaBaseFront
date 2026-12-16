import { describe, expect, it } from "vitest";
import type { AiModelUsage } from "@/shared/api/aiUsage";
import { averageRequestUsd, formatRequestCost } from "./aiRequestCost";

const row: AiModelUsage = { provider: "OpenAI", model: "sample", requests: 2, inputTokens: 36530, outputTokens: 484,
  audioSeconds: null, unknownUsageRequests: 0, estimatedCostUsd: 0,
  price: { inputUsdPerMillion: 0.1, outputUsdPerMillion: 0.5, audioUsdPerMinute: null, revision: 1 } };

describe("average cost per request", () => {
  it("uses unrounded quantities and shows small amounts in the user's region", () => {
    expect(averageRequestUsd(row)).toBeCloseTo(0.0019475, 10);
    expect(formatRequestCost(averageRequestUsd(row)!, "es")).toBe("0,001948");
    expect(formatRequestCost(0.0000001, "en")).toBe("< 0.000001");
  });

  it("does not treat unknown usage, missing tariffs or an empty sample as free", () => {
    for (const change of [{ unknownUsageRequests: 1 }, { requests: 0 }, { price: null }, { audioSeconds: 30 },
      { inputTokens: null, outputTokens: null }, { price: { ...row.price!, inputUsdPerMillion: null } }]) {
      expect(averageRequestUsd({ ...row, ...change })).toBeNull();
    }
    expect(averageRequestUsd({ ...row, inputTokens: 0, outputTokens: 0 })).toBe(0);
  });

  it("uses seconds for audio billed per minute", () => {
    expect(averageRequestUsd({ ...row, inputTokens: null, outputTokens: null, audioSeconds: 30 },
      { inputUsdPerMillion: null, outputUsdPerMillion: null, audioUsdPerMinute: 0.006, revision: 1 })).toBe(0.0015);
  });
});
