import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Banner } from "@/shared/ui/Banner";
import { Badge } from "@/shared/ui/badge";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { Spinner } from "@/shared/ui/Spinner";
import { ApiError } from "@/shared/api/ApiError";
import { useChatAudioTranscription } from "../hooks/useChatAudioTranscription";
import { useChatThread } from "../hooks/useChatThread";
import { useChatThreadActions } from "../hooks/useChatThreadActions";
import { chatReadScopeKey } from "../hooks/useChatReadScope";
import { ChatLoadBanner, ChatLoadDialog } from "./ChatLoad";
import { buildTimeline, withAssistantEvents } from "../lib/timeline";
import { ChatComposer, type ChatDraft } from "./ChatComposer";
import { NeedsPersonBadge, NeedsPersonBanner } from "./ChatNeedsPerson";
import { ChatTimeline } from "./ChatTimeline";

export function ChatThread({ id, actor, readPermissions, timeZone, canSend, canConfigureAssistant, draft, updateDraft, onBack }: {
  id: string; actor: string; readPermissions: readonly string[]; timeZone?: string; canSend: boolean; canConfigureAssistant: boolean; draft: ChatDraft;
  updateDraft: (update: (current: ChatDraft) => ChatDraft) => void; onBack: () => void;
}) {
  const { t, i18n } = useTranslation("whatsapp");
  const heading = useRef<HTMLHeadingElement>(null);
  const modeTrigger = useRef<HTMLButtonElement | null>(null);
  const [canOpenForm, setCanOpenForm] = useState(false);
  const [formOpenRequest, setFormOpenRequest] = useState(0);
  const [atBottom, setAtBottom] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const { latest, history, messages, assistantEvents, read, formValuesRevoked, denyRead } = useChatThread(id, { actor, culture: i18n.resolvedLanguage ?? "es", permissions: readPermissions }, atBottom);
  const readOwner = JSON.stringify([actor, id, i18n.resolvedLanguage, [...new Set(readPermissions)].sort()]);
  useChatAudioTranscription({ owner: readOwner, contactId: id, enabled: readPermissions.includes("whatsapp.read") && latest.data?.contact.mode === "Manual", messages, onForbidden: denyRead });
  const { mode, setMode, review, setReview, changing, reviewing, discard, setDiscard, discarding } = useChatThreadActions(id, latest.refetch);
  const [viewingLoad, setViewingLoad] = useState(false);
  const items = useMemo(() => withAssistantEvents(buildTimeline(messages, latest.data?.outgoing ?? []), assistantEvents), [messages, latest.data?.outgoing, assistantEvents]);
  // The history is memoized: its callbacks keep their identity while the reply is typed.
  const resendForm = useCallback(() => setFormOpenRequest(value => value + 1), []);
  const reuse = useCallback((body: string) => updateDraft(value => ({ ...value, body, attempt: undefined })), [updateDraft]);
  const contact = latest.data?.contact;
  const availability = latest.data?.assistantAvailability.state;
  const canEnableAssistant = canConfigureAssistant && availability === "available" && !latest.isError;
  // Why Assistant cannot be enabled (2026-11-01): in Manual it is the reason of the disabled switch; in Assistant, where
  // nobody answers while it lasts, it joins the notice above the composer. Only with ConfigureAssistant, never without the module.
  const availabilityReason = canConfigureAssistant && availability && availability !== "available" && availability !== "notInstalled" ? t(`mode.availability.${availability}`) : null;
  if (mode && !(mode.mode === "Manual" ? canSend : canEnableAssistant)) setMode(undefined);
  useEffect(() => {
    if (modeTrigger.current && !modeTrigger.current.isConnected && document.activeElement === document.body) heading.current?.focus();
  }, [contact?.mode]);
  // «Reintentar» has its own state: the 5-second polling keeps reading after a failure, and that is not the operator's action.
  async function retry() {
    setRetrying(true);
    try { await latest.refetch(); } finally { setRetrying(false); }
  }
  const retryAction = <Button variant="outline" size="sm" pending={retrying} onClick={() => void retry()}>{t(retrying ? "retrying" : "retry")}</Button>;
  const readForbidden = latest.error instanceof ApiError && latest.error.status === 403;
  // While the conversation loads or after it fails, the header keeps «Chats» on the phone: it is the way back to the inbox.
  // A retry of a load that never arrived turns the query back to pending: the failure stays with its working Retry meanwhile.
  if (!contact) return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b border-[var(--color-border)] p-3 xl:hidden"><Button variant="outline" size="sm" onClick={onBack}>{t("back")}</Button></header>
      {latest.isError || retrying ? <div className="flex flex-wrap items-center gap-2 p-5 text-sm text-[var(--color-content-muted)]"><span>{t(readForbidden ? "readForbidden" : "loadFailed")}</span>{readForbidden ? null : retryAction}</div>
        : <div role="status" className="flex items-center gap-2 p-5 text-sm text-[var(--color-content-muted)]"><Spinner decorative />{t("threadLoading")}</div>}
    </div>
  );
  const forbidden = latest.error instanceof ApiError && latest.error.status === 403;
  const linkedAccount = canSend ? contact.linkedAccount : undefined;
  const latestSource = [...messages].filter(message => message.direction === "Inbound" && ["Text", "Audio", "FlowReply"].includes(message.kind) && message.purpose !== "Access").sort((a, b) => b.inboundSequence - a.inboundSequence)[0];
  const source = latestSource?.kind === "Text" || latestSource?.kind === "Audio" && latestSource.audio?.state === "Completed" && latestSource.body || latestSource?.kind === "FlowReply" && latestSource.formReply?.state === "Completed" ? latestSource : undefined;
  const pointer = latest.data?.assistantSuggestion ?? null;
  const sourceMessageId = pointer?.sourceMessageId ?? source?.id;
  const assistantOwner = JSON.stringify([actor, id, i18n.resolvedLanguage, [...new Set(readPermissions)].sort(), contact.modeRevision, sourceMessageId, contact.formEligibility?.recipientContextRevision]);
  const assistantContext = sourceMessageId ? { owner: assistantOwner, sourceMessageId, pointer: pointer?.sourceMessageId === sourceMessageId ? pointer : null, available: availability === "available" } : undefined;
  const mayReadEmail = readPermissions.includes("users.read");
  // CC8-A: the values only with formrecords.read, like those of a response in the thread; a revocation closes the dialog.
  const load = latest.data?.load;
  const canViewLoad = latest.data?.canReadFormRecords === true && !latest.isError;
  const canDiscardLoad = canSend && load?.state === "Paused" && !latest.isError;
  if (viewingLoad && (!load || !canViewLoad)) setViewingLoad(false);
  const visibleEmail = mayReadEmail ? linkedAccount?.email : null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] p-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="xl:hidden"><Button variant="outline" size="sm" onClick={onBack}>{t("back")}</Button></div>
          <div className="min-w-0"><h2 ref={heading} tabIndex={-1} className="truncate text-base font-semibold">{contact.profileName ?? contact.phoneNumber ?? t("unnamed")}</h2><p className="text-xs text-[var(--color-content-muted)]">{contact.phoneNumber ?? t("noPhoneHeader")}</p>
            {linkedAccount === null ? <p className="text-xs text-[var(--color-content-muted)]">{t("forms.unlinkedHeader")}</p> : linkedAccount ? <p className="break-words text-xs text-[var(--color-content-muted)]">{t("forms.linkedHeader",{account:visibleEmail??linkedAccount.displayName})}{mayReadEmail&&!linkedAccount.email ? " · "+t("forms.noEmail") : ""}{!linkedAccount.isActive ? " · "+t("forms.inactive") : ""}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* AS4: the conversation that the assistant handed off, until a person answers it; why, in the strip below. */}
          {contact.needsPerson ? <NeedsPersonBadge /> : null}
          <Badge variant="outline">{t(`mode.${contact.mode}`)}</Badge>
          {contact.mode === "Manual" && canConfigureAssistant && availability !== "notInstalled" && !latest.isError ? <DisabledReason reason={availabilityReason}><Button variant="outline" size="sm" disabled={!canEnableAssistant || changing.isPending || forbidden} onClick={event => { modeTrigger.current = event.currentTarget; setMode({ mode: "Assistant", revision: contact.modeRevision }); }}>{t("mode.enable")}</Button></DisabledReason> : null}
        </div>
      </header>
      {contact.needsPerson ? <div className="p-3"><NeedsPersonBanner needsPerson={contact.needsPerson} /></div> : null}
      {load ? <div className="p-3"><ChatLoadBanner load={load} timeZone={timeZone} onView={canViewLoad ? () => setViewingLoad(true) : undefined}
        onDiscard={canDiscardLoad ? () => setDiscard({ loadId: load.loadId, revision: load.revision, form: load.form, uncertain: load.uncertain }) : undefined} /></div> : null}
      {latest.isError ? <div className="flex items-center justify-between gap-2 p-3 text-sm text-[var(--color-content-muted)]"><span>{t(forbidden ? "send.forbidden" : "stale")}</span>{retryAction}</div> : null}
      <ChatTimeline contactId={id} readOwner={readOwner} opensReceivedDocuments={readPermissions.includes("formdocuments.read")} onAudioForbidden={denyRead} onResendForm={canOpenForm&&canSend&&!latest.isError ? resendForm : undefined} items={items} formValuesRevoked={formValuesRevoked} actor={actor} timeZone={timeZone} canSend={canSend && !latest.isError}
        canReuse={!draft.attempt && !draft.form?.attempt && !draft.body} reviewing={reviewing.isPending ? reviewing.variables?.id : undefined} onReview={setReview}
        onReuse={reuse} atBottom={atBottom} onAtBottomChange={setAtBottom}
        hasOlder={Boolean(history.data ? history.hasNextPage : latest.data?.beforeId)} loadingOlder={history.isFetchingNextPage}
        historyError={history.isError} loadOlder={history.fetchNextPage} />
      {!atBottom ? <div className="p-2 text-center"><Button size="sm" variant="outline" onClick={() => setAtBottom(true)}>{t("latest")}</Button></div> : null}
      {read.isError ? <div className="p-2 text-sm text-[var(--color-content-muted)]">{t("readFailed")} <Button size="sm" variant="outline" onClick={() => read.reset()}>{t("retry")}</Button></div> : null}
      {contact.mode === "Assistant" ? <section aria-label={t("mode.Assistant")} className="border-t border-[var(--color-border)] p-3"><Banner tone={availabilityReason ? "warning" : "info"} action={canSend ? <Button disabled={changing.isPending || forbidden} onClick={event => { modeTrigger.current = event.currentTarget; setMode({ mode: "Manual", revision: contact.modeRevision }); }}>{t("mode.take")}</Button> : undefined}>{availabilityReason ? <><span>{availabilityReason}</span><br /></> : null}<span>{t("mode.assistantControlDescription")}</span></Banner>{!canSend ? <p className="mt-2 text-sm text-[var(--color-content-muted)]">{t("send.readOnly")}</p> : null}</section> : null}
      <div hidden={contact.mode === "Assistant"}><ChatComposer assistantContext={assistantContext} focusFallback={heading} onFormAvailabilityChange={setCanOpenForm} formOpenRequest={formOpenRequest} contact={contact} actor={actor} canSend={canSend && !latest.isError} outgoing={latest.data?.outgoing ?? []} draft={draft} updateDraft={updateDraft} timeZone={timeZone} /></div>
      {/* Both confirmations wait open with their progress until the answer (board LC1-A); the actions close them, also on a failure. */}
      <ConfirmDialog focusFallback={heading} open={Boolean(mode)} onOpenChange={open => { if (!open) setMode(undefined); }} title={t(mode?.mode === "Assistant" ? "mode.enable" : "mode.take")}
        description={t(mode?.mode === "Assistant" ? "mode.assistantDescription" : "mode.manualDescription", { name: contact.profileName ?? contact.phoneNumber ?? t("unnamed") })} confirmLabel={t(mode?.mode === "Assistant" ? "mode.enableConfirm" : "mode.take")}
        pending={changing.isPending} pendingLabel={t(mode?.mode === "Assistant" ? "mode.enabling" : "mode.taking")}
        onConfirm={() => { if (mode && !forbidden && (mode.mode === "Manual" ? canSend : canEnableAssistant)) changing.mutate(mode); else setMode(undefined); }} />
      {load && viewingLoad ? <ChatLoadDialog readRoot={[...chatReadScopeKey({ actor, culture: i18n.resolvedLanguage ?? "es", permissions: readPermissions }), "conversation", id]}
        contactId={id} load={load} timeZone={timeZone} open onOpenChange={setViewingLoad} focusFallback={heading}
        onDiscard={canSend ? next => { setViewingLoad(false); setDiscard(next); } : undefined} /> : null}
      <ConfirmDialog focusFallback={heading} open={Boolean(discard)} onOpenChange={open => { if (!open) setDiscard(undefined); }} title={t("load.discard")}
        description={discard?.uncertain ? t("load.uncertainNote") : t("load.discardDescription", { form: discard?.form ?? "" })} confirmLabel={t("load.discard")} destructive
        pending={discarding.isPending} pendingLabel={t("load.discarding")}
        onConfirm={() => { if (discard && canSend) discarding.mutate(discard); else setDiscard(undefined); }} />
      <ConfirmDialog open={Boolean(review)} onOpenChange={open => { if (!open) setReview(undefined); }} title={t("review.title")} description={t("review.confirmDescription")}
        confirmLabel={t("review.confirm")} pending={reviewing.isPending} pendingLabel={t("review.confirming")} onConfirm={() => { if (review) reviewing.mutate(review); }} />
    </div>
  );
}
