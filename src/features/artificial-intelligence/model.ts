import type { AiConnection, AiProvider, AiSaveRequest, CredentialChange } from "./api/aiConnection";
// RC1-A: the days to keep Home conversations are edited as text, so the box can be empty while typing; they are checked on save.
// ADR 0046: endpoint is Model Studio's region or the compatible service's URL, as typed; empty for the providers with a fixed destination.
export interface AiDraft { provider: AiProvider; model: string; endpoint: string; enabled: boolean; credentialChange: CredentialChange; apiKey: string; replacing: boolean; retentionDays: string; homeDailyQuota: string | null }
/// Which providers take a destination: Model Studio a region, the compatible service its URL.
export const endpointKind = (provider: AiProvider): "region" | "url" | null =>
    provider === "AlibabaModelStudio" ? "region" : provider === "OpenAICompatible" ? "url" : null;
export const draftEndpoint = (draft: Pick<AiDraft, "provider" | "endpoint">) => endpointKind(draft.provider) ? draft.endpoint.trim() || null : null;
export const draftFrom = (current: AiConnection): AiDraft => ({ provider: current.provider, model: current.model, endpoint: current.endpoint ?? "", enabled: current.enabled,
    homeDailyQuota: quotaOverride(current),
    credentialChange: "Keep", apiKey: "", replacing: false, retentionDays: String(current.conversationRetentionDays) });
// Null follows the environment, even if a later installation default differs from the value on screen.
const quotaOverride = (current: AiConnection) => current.usesDefaultHomeDailyQuota ? null : String(current.homeDailyQuota);
export function quotaValid(draft: AiDraft, current: AiConnection) {
    const value = draft.homeDailyQuota;
    return value === null || (/^[0-9]+$/.test(value) && Number(value) >= 1 && Number(value) <= current.installationDailyQuota);
}
/// RC1-A: whole days from one to the installation's ceiling, as the server checks them.
export const retentionValid = (draft: AiDraft, current: AiConnection) => {
    const days = Number(draft.retentionDays.trim());
    return draft.retentionDays.trim() !== "" && Number.isInteger(days) && days >= 1 && days <= current.conversationRetentionCeilingDays;
};
/// ADR 0046: the saved key serves only its provider and destination.
export const sameDestination = (draft: AiDraft, current: AiConnection) => draft.provider === current.provider && draftEndpoint(draft) === (current.endpoint ?? null);
export const hasCredential = (draft: AiDraft, current: AiConnection) => draft.credentialChange === "Replace" ? draft.apiKey.length > 0
    : draft.credentialChange === "Keep" && current.hasCredential && sameDestination(draft, current);
/// Whether the destination the provider needs is there; the server validates its form.
export const destinationReady = (draft: AiDraft) => !endpointKind(draft.provider) || draft.endpoint.trim() !== "";
export const dirty = (draft: AiDraft, current: AiConnection) => draft.provider !== current.provider || draft.model.trim() !== current.model || draft.enabled !== current.enabled
    || draftEndpoint(draft) !== (current.endpoint ?? null)
    || draft.homeDailyQuota !== quotaOverride(current)
    || draft.replacing || draft.apiKey !== "" || (draft.credentialChange === "Remove" && current.hasCredential) || draft.retentionDays.trim() !== String(current.conversationRetentionDays);
export const changeProvider = (draft: AiDraft, provider: AiProvider): AiDraft => ({ ...draft, provider, model: "", endpoint: "", enabled: false, credentialChange: "Remove", apiKey: "", replacing: false });
export const saveRequest = (draft: AiDraft, revision: number, requestId: string): AiSaveRequest => ({ provider: draft.provider, model: draft.model.trim(), enabled: draft.credentialChange === "Remove" ? false : draft.enabled,
    credentialChange: draft.credentialChange, apiKey: draft.credentialChange === "Replace" ? draft.apiKey : null, expectedRevision: revision, requestId,
    homeDailyQuota: draft.homeDailyQuota === null ? null : Number(draft.homeDailyQuota),
    conversationRetentionDays: Number(draft.retentionDays.trim()), endpoint: draftEndpoint(draft) });
export function mergeReview(draft: AiDraft, baseline: AiConnection, current: AiConnection): AiDraft {
    return { ...draftFrom(current),
        provider: draft.provider !== baseline.provider || draft.credentialChange === "Replace" ? draft.provider : current.provider,
        model: draft.model !== baseline.model || draft.credentialChange === "Replace" ? draft.model : current.model,
        endpoint: draft.endpoint !== (baseline.endpoint ?? "") || draft.credentialChange === "Replace" ? draft.endpoint : current.endpoint ?? "",
        enabled: draft.enabled !== baseline.enabled ? draft.enabled : current.enabled,
        credentialChange: draft.credentialChange, apiKey: draft.apiKey, replacing: draft.replacing,
        homeDailyQuota: draft.homeDailyQuota !== quotaOverride(baseline) ? draft.homeDailyQuota : quotaOverride(current),
        retentionDays: draft.retentionDays.trim() !== String(baseline.conversationRetentionDays) ? draft.retentionDays : String(current.conversationRetentionDays),
    };
}
