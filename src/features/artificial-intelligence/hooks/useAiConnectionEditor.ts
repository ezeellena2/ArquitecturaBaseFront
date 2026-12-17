import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { aiConnectionQueryKey, fetchAiChange, fetchAiConnection, saveAiConnection, type AiConnection, type AiSaveRequest } from "../api/aiConnection";
import { dirty, draftFrom, mergeReview, quotaValid, retentionValid, saveRequest, type AiDraft } from "../model";
import { formatNumber } from "@/shared/lib/numberFormat";

type Recovery = "none" | "uncertain" | "missing" | "conflict";
// Qué está esperando la red: cada uno muestra la espera en su botón, y consultar no es guardar.
type Work = "save" | "retry" | "recover";
const noticeId = "ai:save";
const fields = ["provider", "model", "endpoint", "apiKey", "enabled", "homeDailyQuota", "conversationRetentionDays"] as const;

// Las operaciones con secretos pertenecen al editor, no a MutationCache. Sólo
// los metadatos confirmados entran en QueryCache. No hay reintentos automáticos.
export function useAiConnectionEditor(initial: AiConnection) {
  const { t, i18n } = useTranslation("artificialIntelligence");
  const client = useQueryClient();
  const reread = useRereadAfterForbidden();
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState(() => draftFrom(initial));
  const [draftVersion, setDraftVersion] = useState(0);
  const [credentialRevision, setCredentialRevision] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<Work>();
  const busy = working !== undefined;
  const [recovery, setRecovery] = useState<Recovery>("none");
  const [review, setReview] = useState<AiConnection>();
  const active = useRef(true);
  const inFlight = useRef<AbortController | null>(null);
  const pending = useRef<AiSaveRequest | null>(null);
  const changed = dirty(draft, baseline);
  const guard = useUnsavedChangesGuard(changed || recovery !== "none" || busy);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; inFlight.current?.abort(); pending.current = null; dismissNotification(noticeId); };
  }, []);

  function change(next: Partial<AiDraft>) {
    setDraft(previous => ({ ...previous, ...next }));
    setDraftVersion(previous => previous + 1);
    setErrors(previous => Object.fromEntries(Object.entries(previous).filter(([field]) => !(field in next))));
  }
  function reset(current: AiConnection, keepCredential = false) {
    pending.current = null;
    if (!keepCredential && current.revision !== baseline.revision) setCredentialRevision(version => version + 1);
    setBaseline(current); setDraft(draftFrom(current)); setErrors({}); setRecovery("none"); setReview(undefined);
    setDraftVersion(previous => previous + 1);
    client.setQueryData(aiConnectionQueryKey, current);
    dismissNotification(noticeId);
  }
  function discard() { reset(baseline); }
  function denied(error: unknown) {
    const feedback = errorFeedback(error);
    if (feedback.kind === "forbidden") { pending.current = null; reread(); return true; }
    return feedback.kind === "session";
  }
  function begin(work: Work) {
    if (inFlight.current) return null;
    const controller = new AbortController(); inFlight.current = controller; setWorking(work);
    return controller;
  }
  function finish(controller: AbortController) {
    if (inFlight.current === controller) inFlight.current = null;
    if (active.current) setWorking(undefined);
  }
  async function confirmSaved(connection: AiConnection, request: AiSaveRequest) {
    // An older in-flight GET cannot replace a committed receipt in the query cache.
    await client.cancelQueries({ queryKey: aiConnectionQueryKey }, { revert: false });
    if (!active.current) return;
    const observed = client.getQueryData<AiConnection>(aiConnectionQueryKey);
    if (observed && observed.revision > connection.revision) {
      reset(observed);
      notify({ id: noticeId, kind: "success", message: t("savedThenChanged") });
      return;
    }
    const keepCredential = request.credentialChange === "Keep" && connection.provider === baseline.provider
      && connection.hasCredential === baseline.hasCredential && !connection.unsupportedProvider;
    reset(connection, keepCredential);
    notify({ id: noticeId, kind: "success", message: t("saved") });
  }
  async function save(retry = false) {
    if (!retry && !quotaValid(draft, baseline)) {
      setErrors({ homeDailyQuota: t("quotaRange", { max: formatNumber(baseline.installationDailyQuota, i18n.language) }) });
      return;
    }
    // RC1-A: days out of range are marked in their box without sending anything; the server checks the same.
    if (!retry && !retentionValid(draft, baseline)) {
      setErrors({ conversationRetentionDays: t("retentionRange", { min: formatNumber(1, i18n.language), max: formatNumber(baseline.conversationRetentionCeilingDays, i18n.language) }) });
      return;
    }
    const controller = begin(retry ? "retry" : "save"); if (!controller) return;
    setErrors({});
    if (!retry) pending.current = saveRequest(draft, baseline.revision, crypto.randomUUID());
    const request = pending.current;
    if (!request) { finish(controller); return; }
    try {
      const receipt = await saveAiConnection(request, controller.signal);
      if (active.current) await confirmSaved(receipt.connection, request);
    } catch (error) {
      if (!active.current || denied(error)) return;
      const feedback = errorFeedback(error, { writing: true, fields, conflictCodes: ["Ai.Connection.RevisionConflict", "Ai.Connection.RequestConflict"] });
      setErrors(Object.fromEntries(Object.entries(feedback.fields).map(([key, value]) => [key, value.join(" ")])));
      if (feedback.kind === "uncertain") {
        setRecovery("uncertain");
        notify({ id: noticeId, kind: "warning", message: t("uncertain"), description: feedback.traceId ? t("common:errors.traceId", { traceId: feedback.traceId }) : undefined });
      } else {
        pending.current = null;
        if (feedback.kind === "conflict") {
          setRecovery("conflict");
          notify({ id: noticeId, kind: "warning", message: t("conflict") });
        } else if (feedback.kind !== "fields") {
          notify({ id: noticeId, kind: "error", message: feedback.detail ?? t("saveFailed") });
        }
      }
    } finally { finish(controller); }
  }
  async function recover() {
    const controller = begin("recover"); if (!controller) return;
    try {
      if (pending.current) {
        const request = pending.current;
        const receipt = await fetchAiChange(request.requestId, controller.signal);
        if (active.current) await confirmSaved(receipt.connection, request);
      } else {
        const current = await fetchAiConnection(controller.signal);
        if (active.current) { setReview(current); dismissNotification(noticeId); }
      }
    } catch (error) {
      if (!active.current || denied(error)) return;
      if (pending.current && error instanceof ApiError && error.code === "Ai.Connection.ChangeNotFound") {
        setRecovery("missing"); dismissNotification(noticeId);
      } else {
        const feedback = errorFeedback(error);
        notify({ id: noticeId, kind: "error", message: t("readFailed"), description: feedback.traceId ? t("common:errors.traceId", { traceId: feedback.traceId }) : undefined });
      }
    } finally { finish(controller); }
  }
  function acceptReview(keep: boolean) {
    if (!review) return;
    const next = keep ? mergeReview(draft, baseline, review) : draftFrom(review);
    reset(review); setDraft(next);
  }
  function requireReview() { setRecovery("conflict"); }
  return { baseline, draft, draftVersion, credentialRevision, errors, changed, busy, working, recovery, review, guard, change, discard, save, recover, acceptReview, requireReview };
}
