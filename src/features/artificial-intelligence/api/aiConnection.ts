import { api } from "@/shared/api/httpClient";
// ADR 0046: the services a connection can use; AlibabaModelStudio serves the Qwen models and OpenAICompatible is a URL of the administrator.
export type AiProvider = "OpenAI" | "Anthropic" | "Gemini" | "DeepSeek" | "AlibabaModelStudio" | "OpenAICompatible" | "OpenRouter";
export type CredentialChange = "Keep" | "Replace" | "Remove";
export type AiModelCapability = "Unknown" | "Supported" | "Unsupported";
export type AiCheckState = "Pending" | "Passed" | "Failed" | "Uncertain";
export type AiCheckStep = "NotRun" | "Passed" | "Failed";
/// The voluntary check of the saved connection, with fictional data (ADR 0046): what was observed, never a permission.
export interface AiConnectionCheck { requestId: string; provider: AiProvider; model: string; endpoint: string | null; revision: number; state: AiCheckState;
  connection: AiCheckStep; toolCall: AiCheckStep; toolResult: AiCheckStep; failureCode: string | null; inputTokens: number | null; outputTokens: number | null;
  startedAtUtc: string; finishedAtUtc: string | null }
// I4: the saved provider is one this version does not know (a newer one saved it): the connection reads empty and paused.
// RC1-A: how many days Home conversations are kept, at most the installation's ceiling, saved with the connection.
// ADR 0046: the destination (Model Studio's region or the compatible service's URL) and the last check of this revision.
export interface AiConnection { provider: AiProvider; model: string; hasCredential: boolean; enabled: boolean; revision: number; providers: AiProvider[]; unsupportedProvider?: boolean;
  homeDailyQuota: number; defaultHomeDailyQuota: number; installationDailyQuota: number; usesDefaultHomeDailyQuota: boolean;
  conversationRetentionDays: number; conversationRetentionCeilingDays: number; endpoint?: string | null; modelStudioRegions?: string[]; lastCheck?: AiConnectionCheck | null }
export interface AiSaveRequest { provider: AiProvider; model: string; credentialChange: CredentialChange; apiKey: string | null; enabled: boolean; expectedRevision: number; requestId: string;
  homeDailyQuota: number | null; conversationRetentionDays: number; endpoint: string | null }
export interface AiModelsRequest { provider: AiProvider; credentialChange: CredentialChange; apiKey: string | null; expectedRevision: number; endpoint: string | null }
export interface AiModelPricing {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion?: number | null;
  cacheWriteUsdPerMillion?: number | null;
  requestUsd?: number | null;
}
export interface AiModel {
  id: string;
  displayName: string;
  textGeneration?: AiModelCapability;
  tools?: AiModelCapability;
  canonicalSlug?: string | null;
  pricing?: AiModelPricing | null;
}
export interface AiModels { provider: AiProvider; revision: number; models: AiModel[]; catalogAvailable?: boolean }
export interface AiChange { requestId: string; connection: AiConnection }
export interface AiWorkloadSummary {
  hasSufficientData: boolean;
  limitedSample: boolean;
  sampleMonth: string | null;
  sampleDays: number;
  totalConsultations: number;
  averageDailyConsultations: number | null;
  projectedMonthlyConsultations: number | null;
  averageInputTokensPerConsultation: number | null;
  averageOutputTokensPerConsultation: number | null;
  averageCachedInputTokensPerConsultation: number | null;
  averageCacheWriteTokensPerConsultation: number | null;
  averageProviderCallsPerConsultation: number | null;
}
export interface AiModelTariff {
  id: string;
  canonicalSlug?: string | null;
  pricing: AiModelPricing;
}
export interface AiWorkloadEstimate {
  workload: AiWorkloadSummary;
  tariffs: AiModelTariff[];
}
export const aiConnectionQueryKey = ["ai-connection"] as const;
export const aiWorkloadQueryKey = ["ai-connection-workload"] as const;
export const fetchAiConnection = (signal?: AbortSignal) => api.get<AiConnection>("/api/ai/connection", { signal });
export const fetchAiWorkload = (signal?: AbortSignal) => api.get<AiWorkloadEstimate>("/api/ai/connection/workload", { signal });
export const saveAiConnection = (request: AiSaveRequest, signal: AbortSignal) => api.put<AiChange>("/api/ai/connection", request, { signal });
export const listAiModels = (request: AiModelsRequest, signal: AbortSignal) => api.post<AiModels>("/api/ai/connection/models", request, { signal });
export const fetchAiChange = (requestId: string, signal?: AbortSignal) => api.get<AiChange>(`/api/ai/connection/changes/${encodeURIComponent(requestId)}`, { signal });
export const checkAiConnection = (request: { requestId: string; expectedRevision: number }, signal: AbortSignal) =>
  api.post<AiConnectionCheck>("/api/ai/connection/checks", request, { signal });
export const fetchAiConnectionCheck = (requestId: string, signal?: AbortSignal) =>
  api.get<AiConnectionCheck>(`/api/ai/connection/checks/${encodeURIComponent(requestId)}`, { signal });
