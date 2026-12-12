import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useLiveNotice } from "@/shared/api/liveNotices";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { chatKey } from "../api/chat";
import { discardAssistantSuggestion, getAssistantSuggestion, requestAssistantSuggestion, sendAssistantSuggestion, type AssistantSuggestion, type AssistantSuggestionPointer } from "../api/assistant";
import { freezeAssistantSend, type AssistantSendAttempt } from "../lib/assistantSendSession";

export interface AssistantComposerContext {
  sourceMessageId: string;
  pointer: AssistantSuggestionPointer | null;
  owner: string;
  available: boolean;
}

// Only the private preview resets with its owner; the ordinary editor keeps its DOM and caret.
// Preview values and frozen selections belong only to this active editor, never a mutation cache.
export function useAssistantSuggestion(contactId: string, modeRevision: number, context: AssistantComposerContext | undefined, enabled: boolean, canRequest: boolean, canSubmit: boolean) {
  const { t } = useTranslation("whatsapp");
  const client = useQueryClient();
  const owner = context?.owner ?? contactId;
  const [stateOwner, setStateOwner] = useState(owner);
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const [suggestion, setSuggestion] = useState<AssistantSuggestion>();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [attempt, setAttempt] = useState<AssistantSendAttempt>();
  const attemptRef = useRef(attempt);
  const suggestionRef = useRef(suggestion);
  const [recovery, setRecovery] = useState<"none" | "consult" | "repeat">("none");
  const recoveryRef = useRef(recovery);
  // The operation in flight, so each control shows its own progress: one operation at a time. «draft» discards a text after
  // putting it in the composer (AS4).
  const [busyAction, setBusyAction] = useState<"request" | "consult" | "discard" | "draft" | "send">();
  const busy = busyAction !== undefined;
  const [denied, setDenied] = useState(false);
  const deniedRef = useRef(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const deadline = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const active = useRef(false);
  const requestAllowed = useRef(canRequest);
  requestAllowed.current = canRequest;
  const writeAllowed = useRef(canSubmit);
  writeAllowed.current = canSubmit;
  const operation = useRef<AbortController | null>(null);
  const currentRequest = useRef({ requestId: crypto.randomUUID(), sourceMessageId: context?.sourceMessageId ?? "", expectedModeRevision: modeRevision });
  const pointer = useRef(context?.pointer);
  const initialRetry = useRef(false);
  const initialStarted = useRef(false);
  const pollPaused = useRef(false);
  const noticeId = "whatsapp:assistant:" + owner;
  if (stateOwner !== owner) {
    setStateOwner(owner);
    suggestionRef.current = undefined; setSuggestion(undefined);
    setOpen(false); setSelected([]);
    attemptRef.current = undefined; setAttempt(undefined);
    recoveryRef.current = "none"; setRecovery("none");
    setBusyAction(undefined); deniedRef.current = false; setDenied(false);
    deadline.current = 0; setWaitUntil(0); setNow(Date.now());
    currentRequest.current = { requestId: crypto.randomUUID(), sourceMessageId: context?.sourceMessageId ?? "", expectedModeRevision: modeRevision };
    pointer.current = context?.pointer;
    initialRetry.current = false; initialStarted.current = false; pollPaused.current = false;
  }
  const owns = (signal: AbortSignal) => active.current && !signal.aborted && currentOwner.current === owner;
  const setRecoveryState = (value: typeof recovery) => { recoveryRef.current = value; setRecovery(value); };
  const setAttemptState = (value: AssistantSendAttempt | undefined) => { attemptRef.current = value; setAttempt(value); };

  function accept(result: AssistantSuggestion) {
    if (result.sourceMessageId !== context?.sourceMessageId) throw new Error("Unsupported assistant response.");
    pollPaused.current = false;
    suggestionRef.current = result;
    setSuggestion(result);
    dismissNotification(noticeId);
    if (result.state === "Ready" && result.proposal) {
      if (!attemptRef.current) setSelected(result.proposal.fields.map(field => field.fieldId));
      setRecoveryState(attemptRef.current ? "repeat" : "none");
    } else if (result.state !== "Pending") {
      setAttemptState(undefined);
      setRecoveryState("none");
      setOpen(false);
      if (result.state === "Sent") void client.invalidateQueries({ queryKey: chatKey });
    }
  }
  function fail(error: unknown, action: "request" | "consult" | "discard" | "draft" | "send") {
    const feedback = errorFeedback(error, { writing: action !== "consult" });
    if (action === "consult") pollPaused.current = true;
    if (feedback.kind === "cancelled" || feedback.kind === "session") return;
    if (feedback.kind === "forbidden") {
      deniedRef.current = true; setDenied(true);
      suggestionRef.current = undefined; setSuggestion(undefined);
      setAttemptState(undefined); setOpen(false); setSelected([]); setRecoveryState("none");
      notify({ id: noticeId, kind: "error", message: t("send.forbidden") });
      return;
    }
    if (feedback.kind === "wait") {
      const until = Date.now() + Math.max(1, Math.min(86400, feedback.retryAfterSeconds ?? 30)) * 1000;
      deadline.current = until; setWaitUntil(until);
    }
    if (action === "send") {
      if (feedback.kind === "uncertain" || error instanceof ApiError && error.status === 409) {
        setRecoveryState("consult");
        notify({ id: noticeId, kind: "warning", message: t("forms.uncertain"), action: { label: t("send.check"), onClick: () => void consult() } });
        return;
      }
      setAttemptState(undefined);
    }
    if (action === "request" || action === "discard" || action === "draft") setRecoveryState("consult");
    notify({ id: noticeId, kind: "error", message: feedback.kind === "wait" ? t("forms.waitingHint", { count: feedback.retryAfterSeconds ?? 30 }) : readErrorMessage(error, t), action: { label: t("send.check"), onClick: () => void consult() } });
  }
  async function run(action: "request" | "consult" | "discard" | "draft" | "send", work: (signal: AbortSignal) => Promise<void>) {
    if (!enabledRef.current || !active.current || currentOwner.current !== owner || deniedRef.current || operation.current || Date.now() < deadline.current) return;
    const controller = new AbortController();
    operation.current = controller; setBusyAction(action);
    try { await work(controller.signal); }
    catch (error) { if (owns(controller.signal)) fail(error, action); }
    finally { if (operation.current === controller) operation.current = null; if (owns(controller.signal)) setBusyAction(undefined); }
  }
  async function request() {
    if (!requestAllowed.current) return;
    await run("request", async signal => {
      initialStarted.current = true;
      const result = await requestAssistantSuggestion(contactId, currentRequest.current, signal);
      if (owns(signal)) { initialRetry.current = false; accept(result); }
    });
  }
  async function consult() {
    await run("consult", async signal => {
      const requestId = suggestionRef.current?.requestId ?? pointer.current?.requestId ?? currentRequest.current.requestId;
      try {
        const result = await getAssistantSuggestion(contactId, requestId, signal);
        if (owns(signal)) accept(result);
      } catch (error) {
        if (!owns(signal)) return;
        if (!suggestionRef.current && !pointer.current && error instanceof ApiError && error.status === 404) {
          initialRetry.current = true;
          notify({ id: noticeId, kind: "info", message: t("send.notStored"), action: { label: t("send.retry"), onClick: () => { if (initialRetry.current) void request(); } } });
          return;
        }
        throw error;
      }
    });
  }
  async function discard() {
    const value = suggestionRef.current;
    if (!value || attemptRef.current) return;
    await run("discard", async signal => {
      const result = await discardAssistantSuggestion(contactId, value.requestId, signal);
      if (owns(signal)) accept(result);
    });
  }
  // «Usar como borrador» (AS4): the text goes to the composer, where the operator reviews it and sends it, and the suggestion is
  // discarded by its route, like «No, gracias». Nothing goes out on its own; if the discard fails, the text stays in the composer.
  async function toDraft(put: (text: string) => void) {
    const value = suggestionRef.current;
    if (value?.state !== "Ready" || !value.textProposal) return;
    const { text } = value.textProposal;
    await run("draft", async signal => {
      put(text);
      const result = await discardAssistantSuggestion(contactId, value.requestId, signal);
      if (owns(signal)) accept(result);
    });
  }
  async function send() {
    const value = suggestionRef.current;
    if (!writeAllowed.current || value?.state !== "Ready" || !value.proposal || attemptRef.current && recoveryRef.current !== "repeat") return;
    const frozen = attemptRef.current ?? freezeAssistantSend(value.proposal, selected, crypto.randomUUID());
    await run("send", async signal => {
      setAttemptState(frozen); setRecoveryState("consult");
      const outgoing = await sendAssistantSuggestion(contactId, value.requestId, frozen, signal);
      if (owns(signal)) accept({ ...value, state: "Sent", proposal: null, outgoing });
    });
  }
  const initialize = useEffectEvent(() => { if (pointer.current) void consult(); else if (context?.sourceMessageId) void request(); });
  useEffect(() => {
    active.current = true; initialize();
    return () => { active.current = false; operation.current?.abort(); operation.current = null; dismissNotification(noticeId); };
  }, [noticeId]);
  useEffect(() => { if (canRequest && !initialStarted.current && !pointer.current) initialize(); }, [canRequest]);
  const refreshPending = () => {
    if (!pollPaused.current && suggestionRef.current?.state === "Pending") void consult();
  };
  // Closing the assistant's operation is the conversation's content (`whatsapp.thread`), not its row in the inbox.
  useLiveNotice(["whatsapp.chat", "whatsapp.thread"], refreshPending, {
    id: contactId,
    enabled: enabled && !denied && suggestion?.state === "Pending",
    onResync: refreshPending,
  });
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waitUntil]);
  const shown = stateOwner === owner && !denied && enabled;
  return { proposal: shown ? suggestion?.proposal ?? null : null, textProposal: shown ? suggestion?.textProposal ?? null : null, open: shown && open, setOpen, selected, setSelected, attempt, recovery, busy, busyAction: shown ? busyAction : undefined, denied,
    // Asking for a suggestion, or reading it while the assistant has it pending or after a notice: the composer says it is
    // working, in the place of the card. The dialog shows its own progress in its footer.
    searching: shown && !open && (busyAction === "request" || busyAction === "consult" || suggestion?.state === "Pending"),
    waiting: now < waitUntil, waitSeconds: Math.max(0, Math.ceil((waitUntil - now) / 1000)), discard, toDraft, send, consult };
}
export type AssistantComposerState = ReturnType<typeof useAssistantSuggestion>;
