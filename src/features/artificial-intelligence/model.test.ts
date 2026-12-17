import { describe, expect, it } from "vitest";
import { draftFrom, changeProvider, destinationReady, dirty, hasCredential, mergeReview, saveRequest } from "./model";
import type { AiConnection } from "./api/aiConnection";

const current: AiConnection = { provider: "OpenAI", model: "fictional-model", hasCredential: true, enabled: true, revision: 3, providers: ["OpenAI", "Anthropic"], conversationRetentionDays: 30, conversationRetentionCeilingDays: 30,
    homeDailyQuota: 17, defaultHomeDailyQuota: 17, installationDailyQuota: 53, usesDefaultHomeDailyQuota: true };
describe("AI connection draft", () => {
  it("clears the candidate key and pauses when changing providers", () => {
    const next = changeProvider({ ...draftFrom(current), apiKey: "fictional-key", credentialChange: "Replace" }, "Anthropic");
    expect(next.apiKey).toBe("");
    expect(next.model).toBe("");
    expect(next.credentialChange).toBe("Remove");
    expect(next.enabled).toBe(false);
  });
  it("never echoes an existing key and uses an explicit replacement operation", () => {
    const draft = draftFrom(current);
    expect(dirty(draft, current)).toBe(false);
    const request = saveRequest(draft, current.revision, "request-id");
    expect(request.apiKey).toBeNull();
    expect(request.credentialChange).toBe("Keep");
  });
  it("preserves the provider associated with a candidate key when reviewing a conflict", () => {
    const draft = { ...draftFrom(current), credentialChange: "Replace" as const, apiKey: "fictional-openai-key" };
    const next = mergeReview(draft, current, { ...current, provider: "Anthropic", revision: 4 });
    expect(next.provider).toBe("OpenAI");
    expect(next.apiKey).toBe("fictional-openai-key");
  });
  it("merges a concurrent quota unless the draft explicitly sets or restores it", () => {
    const saved = { ...current, homeDailyQuota: 9, usesDefaultHomeDailyQuota: false };
    const remote = { ...saved, homeDailyQuota: 12, revision: 4 };
    const draft = draftFrom(saved);
    expect(mergeReview(draft, saved, remote).homeDailyQuota).toBe("12");
    expect(mergeReview({ ...draft, homeDailyQuota: "17" }, saved, remote).homeDailyQuota).toBe("17");
    expect(mergeReview({ ...draft, homeDailyQuota: null }, saved, remote).homeDailyQuota).toBeNull();
    expect(saveRequest(draftFrom(current), 3, "id").homeDailyQuota).toBeNull();
  });
  it("adopts other changes while preserving explicitly edited fields", () => {
    const draft = { ...draftFrom(current), model: "my-model" };
    const next = mergeReview(draft, current, { ...current, enabled: false, model: "other-model", revision: 4 });
    expect(next.model).toBe("my-model");
    expect(next.enabled).toBe(false);
  });
  // ADR 0046: the destination travels only for the providers that take one, and a saved key serves only its destination.
  it("sends the trimmed destination only for Model Studio and a compatible service", () => {
    const compatible = { ...draftFrom(current), provider: "OpenAICompatible" as const, endpoint: " https://llm.example.com/v1 " };
    expect(saveRequest(compatible, 3, "id").endpoint).toBe("https://llm.example.com/v1");
    expect(saveRequest({ ...compatible, provider: "Gemini" }, 3, "id").endpoint).toBeNull();
    expect(destinationReady({ ...compatible, endpoint: "  " })).toBe(false);
    expect(destinationReady({ ...compatible, provider: "DeepSeek", endpoint: "" })).toBe(true);
  });
  it("does not count the saved key once the destination changes", () => {
    const saved: AiConnection = { ...current, provider: "OpenAICompatible", endpoint: "https://llm.example.com/v1" };
    const draft = draftFrom(saved);
    expect(hasCredential(draft, saved)).toBe(true);
    expect(dirty(draft, saved)).toBe(false);
    const moved = { ...draft, endpoint: "https://other.example.com/v1" };
    expect(hasCredential(moved, saved)).toBe(false);
    expect(dirty(moved, saved)).toBe(true);
    expect(changeProvider(moved, "AlibabaModelStudio").endpoint).toBe("");
  });
});
