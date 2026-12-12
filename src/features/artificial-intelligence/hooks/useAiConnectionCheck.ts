import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { checkAiConnection, fetchAiConnectionCheck, type AiConnection, type AiConnectionCheck } from "../api/aiConnection";
import { aiErrorMessage, isCredentialUnavailable } from "../errors";

const noticeId = "ai:check";

/// ADR 0046 (PM1-B): the voluntary check of the saved connection. One request identifier per attempt: an answer that did not arrive is
/// read again by that identifier, never sent again on its own, because the provider may have billed it. The shown result belongs to the
/// saved revision: a newer save leaves it behind, and a late answer for an older revision is ignored.
export function useAiConnectionCheck(current: AiConnection, observedRevision: number, onForbidden: () => void, onConflict: () => void) {
  const { t } = useTranslation("artificialIntelligence");
  const [result, setResult] = useState<AiConnectionCheck>();
  const [busy, setBusy] = useState<"check" | "recover">();
  // The unanswered check belongs to the revision it was asked for: a later save leaves it behind.
  const [lostCheck, setLost] = useState<{ requestId: string; revision: number }>();
  const lost = lostCheck?.revision === current.revision ? lostCheck.requestId : undefined;
  const [cooldown, setCooldown] = useState(0);
  const active = useRef(true);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => { active.current = true; return () => { active.current = false; controller.current?.abort(); dismissNotification(noticeId); }; }, []);
  useEffect(() => { if (!cooldown) return; const timer = setTimeout(() => setCooldown(previous => Math.max(0, previous - 1)), 1000); return () => clearTimeout(timer); }, [cooldown]);

  async function run(requestId: string, recover: boolean) {
    if (controller.current) return;
    const abort = new AbortController(); controller.current = abort; setBusy(recover ? "recover" : "check");
    const revision = current.revision;
    try {
      const check = recover ? await fetchAiConnectionCheck(requestId, abort.signal) : await checkAiConnection({ requestId, expectedRevision: revision }, abort.signal);
      if (!active.current) return;
      setLost(undefined);
      if (check.revision === revision) setResult(check);
      dismissNotification(noticeId);
    } catch (error) {
      if (!active.current || abort.signal.aborted) return;
      // A check is billable: an answer that did not arrive is uncertain, as a write is.
      const feedback = errorFeedback(error, { writing: true });
      if (feedback.kind === "forbidden") { onForbidden(); return; }
      if (feedback.kind === "session") return;
      if (error instanceof ApiError && error.code === "Ai.Connection.RevisionConflict") onConflict();
      if (error instanceof ApiError && error.status === 429) setCooldown(Math.min(86400, Math.max(1, Math.ceil(error.retryAfterSeconds ?? 60))));
      // Without an answer the check may have run: keep its identifier to read it, instead of a second billable attempt.
      if (feedback.kind === "uncertain") setLost({ requestId, revision });
      else if (recover && error instanceof ApiError && error.status === 404) setLost(undefined);
      // I7: an unreadable saved key is told beside the key (the catalog says it there), not in the Toaster.
      if (isCredentialUnavailable(error)) return;
      notify({ id: noticeId, kind: feedback.kind === "uncertain" ? "warning" : "error",
        message: feedback.kind === "uncertain" ? t("checkUncertain") : aiErrorMessage(error, t) });
    } finally {
      if (controller.current === abort) controller.current = null;
      if (active.current) setBusy(undefined);
    }
  }

  const shown = [result, current.lastCheck ?? undefined]
    .filter((check): check is AiConnectionCheck => !!check && check.revision === current.revision && current.revision === observedRevision)
    .sort((a, b) => b.startedAtUtc.localeCompare(a.startedAtUtc))[0];
  return {
    check: shown, busy, cooldown, lost: !!lost,
    start: () => void run(crypto.randomUUID(), false),
    recover: () => { if (lost) void run(lost, true); },
  };
}
