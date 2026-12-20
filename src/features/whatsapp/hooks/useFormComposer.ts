import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useSettledValue } from "@/shared/hooks/useSettledValue";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { chatKey, type Chat, type Outgoing } from "../api/chat";
import { listChatForms, prepareChatForm, recoverFormMessage, sendFormMessage, type ChatFormOption } from "../api/forms";
import { isTemplateUnavailable, readFormTemplate } from "../api/templates";
import type { ChatDraft } from "../components/ChatComposer";
import { formOpening, formOptionKey, freezeFormMessage, recipientChanged, selectedVersionChanged, type FormSendDraft } from "../lib/formSendSession";
import { formMessageIssue } from "../lib/formMessage";
import { replyDisabledReason, replyWindowClosed } from "../lib/replyAvailability";

const conflictCodes = ["WhatsApp.Flow.RecipientContextChanged", "WhatsApp.Flow.FormUnavailable", "WhatsApp.Chat.WindowClosed", "WhatsApp.Chat.ManualRequired", "WhatsApp.Chat.RevisionConflict", "WhatsApp.Chat.SendPending", "WhatsApp.Chat.RequestConflict", "WhatsApp.Template.Changed", "WhatsApp.Template.Unavailable"];
export function useFormComposer(contact: Chat, actor: string, canSend: boolean, outgoing: Outgoing[], draft: ChatDraft, updateDraft: (update: (current: ChatDraft) => ChatDraft) => void) {
  const { t, i18n } = useTranslation("whatsapp");
  const { ready: englishReady } = useTranslation("whatsapp", { lng: "en", useSuspense: false });
  const { ready: spanishReady } = useTranslation("whatsapp", { lng: "es", useSuspense: false });
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [openedForTemplate, setOpenedForTemplate] = useState(false);
  const [consentRevision, setConsentRevision] = useState<string>();
  // The forms go in the only piece to choose, from the server (2026-11-22): what is typed waits 300 ms, «Mostrar N más» asks for
  // the next page and keeps the forms already in sight, and another search starts again from the first page. They are asked for
  // only while that list is open, not the dialog (R5).
  const [listOpen, setListOpen] = useState(false);
  const [search, setSearch] = useState("");
  const settled = useSettledValue(search.trim());
  const [more, setMore] = useState<{ search: string; page: number; earlier: readonly ChatFormOption[] }>({ search: "", page: 1, earlier: [] });
  const pages = more.search === settled ? more : { search: settled, page: 1, earlier: [] as readonly ChatFormOption[] };
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fieldError, setFieldError] = useState<string>();
  const [selectionError, setSelectionError] = useState<string>();
  const [forbidden, setForbidden] = useState(false);
  const { seconds: waitSeconds, isRunning: waiting, restart: restartWait } = useCountdown(0);
  const waitDeadline = useRef(0);
  const beginWait = useCallback((seconds = 30) => {
    const duration = Math.max(1, Math.min(86400, seconds));
    waitDeadline.current = Date.now() + duration * 1_000;
    restartWait(duration);
  }, [restartWait]);
  const [now, setNow] = useState(() => Date.now());
  const pending = useRef(false);
  const active = useRef(true);
  const current = useRef(draft);
  const permitted = useRef(canSend);
  const noticeId = "whatsapp:form:" + contact.id;
  const eligibility = contact.formEligibility;
  const form = draft.form;
  const templateMode = form?.attempt ? form.attempt.templateConsent === true : openedForTemplate;
  const windowClosed = replyWindowClosed(contact, now);
  const changed = Boolean(form && recipientChanged(form, eligibility?.recipientContextRevision, eligibility?.recipientCulture));
  const denied = forbidden || !canSend;
  // An open form keeps its chosen transport. If its ordinary window closes, reopening offers the approved template route.
  const commonReason = replyDisabledReason(contact, canSend, outgoing, now, open ? templateMode : windowClosed);
  const recipientReason = !eligibility ? "forms.unavailable" : eligibility.status === "NoLinkedAccount" ? "forms.noLinkedAccount" : eligibility.status === "InactiveAccount" ? "forms.inactiveAccount" : eligibility.status === "NoEligibleForms" ? "forms.noEligibleForms" : undefined;
  const disabledReason = commonReason ?? (!(eligibility?.recipientCulture === "en" ? englishReady : spanishReady) ? "forms.loading" : undefined) ?? (draft.attempt ? "send.pending" : recipientReason);
  const formsScope = [...chatKey, actor, "forms", contact.id, eligibility?.recipientContextRevision, eligibility?.recipientCulture];
  const formsStamp = JSON.stringify(formsScope);
  const forms = useQuery({ queryKey: [...formsScope, pages.page, settled],
    queryFn: async ({signal}) => { try { return await listChatForms(contact.id, pages.page, settled, signal); } catch(error) { const feedback = errorFeedback(error); if(feedback.kind === "wait") beginWait(feedback.retryAfterSeconds); throw error; } }, enabled: open && listOpen && !denied && !changed && eligibility?.status === "Eligible", retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, meta: {errorOwner:"local"},
    // Another page or search keeps the previous answer while it reads; another recipient context starts from zero.
    placeholderData: (previous, previousQuery) => previousQuery && JSON.stringify(previousQuery.queryKey.slice(0, formsScope.length)) === formsStamp ? previous : undefined });
  // What the list shows: the forms of this search, page after page, or that it waits or failed, how many there are and how to
  // ask for more. The answer kept while another arrives, or a failed one being retried, is not this page's.
  const formsFailed = forms.isError && !forms.isFetching;
  const formsFresh = forms.data !== undefined && !forms.isPlaceholderData && !forms.isError;
  const loadedForms = formsFresh ? [...pages.earlier, ...forms.data!.page.items.filter(item => !pages.earlier.some(earlier => formOptionKey(earlier) === formOptionKey(item)))] : pages.earlier;
  const formsLoading = !formsFailed && (search.trim() !== settled || (pages.page === 1 && !formsFresh));
  const formsLoadingMore = !formsFailed && !formsLoading && pages.page > 1 && !formsFresh;
  const formsHasNext = formsFresh && forms.data!.page.hasNext;
  const formList = {
    options: formsFailed || formsLoading ? [] : loadedForms,
    loading: formsLoading, failed: formsFailed, loadingMore: formsLoadingMore,
    total: forms.data?.page.totalCount,
    pageSize: formsFresh ? Math.min(forms.data!.page.pageSize, forms.data!.page.totalCount - loadedForms.length) : undefined,
    // While the next page arrives its button waits: asking again does not skip a page.
    onLoadMore: formsHasNext || formsLoadingMore ? () => { if (formsHasNext) setMore({ search: settled, page: pages.page + 1, earlier: loadedForms }); } : undefined,
  };
  const preparationKey = useMemo(()=>[...chatKey,actor,"forms",contact.id,"preparation",eligibility?.recipientContextRevision,
    eligibility?.recipientCulture,form?.selection?.definitionId,form?.selection?.versionId,i18n.resolvedLanguage],
    [actor,contact.id,eligibility?.recipientContextRevision,eligibility?.recipientCulture,form?.selection?.definitionId,form?.selection?.versionId,i18n.resolvedLanguage]);
  const preparation = useQuery({queryKey:preparationKey,
    queryFn:async({signal})=>{
      try { return await prepareChatForm(contact.id,form!.selection!.definitionId,form!.selection!.versionId,signal); }
      catch(error){const feedback=errorFeedback(error);if(feedback.kind==="wait")beginWait(feedback.retryAfterSeconds);throw error;}
    }, enabled:open&&!denied&&!changed&&!!form?.selection&&!form.attempt,
    retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false,meta:{errorOwner:"local"}});
  const template = useQuery({
    queryKey: [...preparationKey, "template"],
    enabled: open && templateMode && !denied && !changed && Boolean(form?.selection) && (!form?.attempt || form.notStored === true),
    queryFn: async ({ signal }) => {
      try { return await readFormTemplate(contact.id, form!.selection!.definitionId, form!.selection!.versionId, signal); }
      catch (error) {
        const feedback = errorFeedback(error);
        if (feedback.kind === "wait") beginWait(feedback.retryAfterSeconds);
        throw error;
      }
    },
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, meta: { errorOwner: "local" },
  });
  const preparationNoticeId = "whatsapp:form-preparation:" + contact.id;
  const preparationError = preparation.error;
  useEffect(() => {
    if (!preparationError) { dismissNotification(preparationNoticeId); return; }
    const feedback = errorFeedback(preparationError);
    if (["session","forbidden","cancelled"].includes(feedback.kind)
      || preparationError instanceof ApiError && preparationError.status === 409) return;
    notify({id:preparationNoticeId,kind:"error",message:readErrorMessage(preparationError,t)});
  },[preparationError,preparationNoticeId,t]);
  useEffect(() => () => dismissNotification(preparationNoticeId),[preparationNoticeId]);
  useEffect(()=>()=>{queueMicrotask(()=>{
    for (const query of client.getQueryCache().findAll({ queryKey: preparationKey })) {
      if (query.getObserversCount() === 0) {
        const owner = { queryKey: query.queryKey, exact: true };
        void client.cancelQueries(owner);
        client.removeQueries(owner);
      }
    }
  });},[client,preparationKey]);
  if([preparation.error, template.error].some(error => error instanceof ApiError && error.status === 403) && !forbidden)setForbidden(true);
  const preparationChanged = Boolean(preparation.data&&(preparation.data.recipientContextRevision!==form?.recipientContextRevision));
  const { error: formsError, refetch: refetchForms } = forms;
  if (formsError instanceof ApiError && formsError.status === 403 && !forbidden) setForbidden(true);
  const versionChanged = Boolean(form?.selection && forms.data && selectedVersionChanged(form.selection, forms.data.page.items));
  const queryContextChanged = Boolean(form && forms.data && recipientChanged(form, forms.data.recipientContextRevision, forms.data.recipientCulture));
  const contextChanged = changed || preparationChanged || queryContextChanged || form?.blocked === "recipientChanged";
  const mayReadOptions = !denied && !(forms.error instanceof ApiError && forms.error.status === 403) && !changed && !queryContextChanged;
  const blockedReason = denied || form?.blocked === "forbidden" ? "send.forbidden" : contextChanged ? "forms.recipientChanged" : commonReason ?? (draft.attempt ? "send.pending" : recipientReason);
  useEffect(() => { current.current = draft; permitted.current = canSend; }, [draft,canSend]);
  useEffect(() => { active.current = true; return () => { active.current = false; dismissNotification(noticeId); }; }, [noticeId]);
  useEffect(() => {
    const closesAt = Date.parse(contact.lastInboundAtUtc) + 24 * 60 * 60 * 1_000;
    const untilClose = closesAt - Date.now();
    if (!Number.isFinite(untilClose)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, untilClose));
    return () => window.clearTimeout(timer);
  }, [contact.lastInboundAtUtc]);
  useEffect(() => {
    if (!formsError) return;
    const feedback = errorFeedback(formsError);
    if (feedback.kind === "forbidden") { client.removeQueries({predicate:query=>query.queryKey[0]===chatKey[0]&&query.queryKey[1]===actor&&query.queryKey[2]==="forms"&&query.queryKey[3]===contact.id}); }
    if (feedback.kind !== "session" && feedback.kind !== "cancelled") notify({id:noticeId,kind:"error",message:feedback.detail ?? t("forms.loadFailed"),action:["forbidden","wait"].includes(feedback.kind)?undefined:{label:t("retry"),onClick:()=>{if(Date.now()>=waitDeadline.current)void refetchForms();}}});
  },[formsError,refetchForms,client,actor,contact.id,noticeId,t]);
  useEffect(() => { if (denied) client.removeQueries({predicate:query=>query.queryKey[0]===chatKey[0]&&query.queryKey[1]===actor&&query.queryKey[2]==="forms"&&query.queryKey[3]===contact.id}); }, [denied,client,actor,contact.id]);
  const updateForm = (update: (value: FormSendDraft) => FormSendDraft) => updateDraft(value => value.form ? {...value,form:update(value.form)} : value);
  const presentationCulture = !contextChanged && preparation.data ? preparation.data.culture : undefined;
  const presentationReady = Boolean(presentationCulture && (presentationCulture === "en" ? englishReady : spanishReady));
  const preparationBlocked = Boolean(form?.selection&&!form.attempt
    && (preparation.isPending||preparation.isFetching||preparation.isError||!preparation.data?.preparation.canSend||preparationChanged||!presentationReady));
  const approvedTemplate = template.isError ? undefined : template.data;
  const templateConfirmed = Boolean(approvedTemplate && (consentRevision === approvedTemplate.revision || form?.attempt?.expectedTemplateRevision === approvedTemplate.revision));
  // A verified 404 only permits repeating the exact earlier request, which already included consent and a revision.
  const repeating = form?.notStored === true && Boolean(form.attempt);
  const templateReason = !templateMode || !form?.selection || repeating ? undefined
    : isTemplateUnavailable(template.error) ? "templates.formUnavailable"
    : !approvedTemplate ? "templates.unavailable"
    : !templateConfirmed ? "templates.confirmConsent" : undefined;
  const templateBlocked = templateMode && !repeating && (template.isFetching || Boolean(templateReason));
  useEffect(() => {
    if (!open || !presentationCulture || !presentationReady || preparation.isFetching || preparation.isError || !form?.selection || form.attempt) return;
    const selectedKey = form.selection.definitionId + ":" + form.selection.versionId;
    const revision = form.recipientContextRevision;
    const text = formOpening(t, presentationCulture, form.selection);
    if (form.messageEdited || form.message === text) return;
    updateDraft(value => {
      const currentForm = value.form;
      if (!currentForm?.selection || currentForm.selection.definitionId + ":" + currentForm.selection.versionId !== selectedKey
        || currentForm.recipientContextRevision !== revision || currentForm.messageEdited || currentForm.attempt || currentForm.message === text) return value;
      return { ...value, form: { ...currentForm, message: text } };
    });
  }, [open,presentationCulture,presentationReady,preparation.isFetching,preparation.isError,form?.selection,form?.recipientContextRevision,form?.attempt,form?.message,form?.messageEdited,t,updateDraft]);
  const canOpen = !disabledReason && !denied && !form?.attempt && !sending && !checking && !waiting
    && !!eligibility?.recipientCulture && !!eligibility.recipientContextRevision;
  function show() {
    if (!canOpen || Date.now() < waitDeadline.current || !eligibility?.recipientCulture || !eligibility.recipientContextRevision) return;
    const culture = eligibility.recipientCulture;
    const revision = eligibility.recipientContextRevision;
    setOpenedForTemplate(replyWindowClosed(contact, Date.now()));
    setConsentRevision(undefined);
    updateDraft(value => ({...value, form:value.form ? {...value.form,recipientCulture:culture,recipientContextRevision:revision,modeRevision:contact.modeRevision,blocked:recipientChanged(value.form,revision,culture)?"recipientChanged":value.form.blocked} : {message:formOpening(t,culture),recipientCulture:culture,recipientContextRevision:revision,modeRevision:contact.modeRevision}}));
    setMore({ search: "", page: 1, earlier: [] }); setSearch(""); setListOpen(false); setOpen(true);
  }
  function choose(option: ChatFormOption) {
    if (!forms.data?.recipientCulture || !forms.data.recipientContextRevision || !mayReadOptions || form?.attempt) return;
    // An opening the operator did not edit names the new choice at once, in the account's language; its preparation may
    // still move it to the original.
    const culture = forms.data.recipientCulture;
    updateForm(value=>({...value,selection:option,recipientCulture:culture,recipientContextRevision:forms.data!.recipientContextRevision!,modeRevision:contact.modeRevision,blocked:undefined,
      message:value.messageEdited?value.message:formOpening(t,culture,option)}));
    setSelectionError(undefined);
    setConsentRevision(undefined);
  }
  function confirmed(result: Outgoing) {
    updateDraft(value=>({...value,form:undefined}));
    if (!active.current || !permitted.current || Date.now() < waitDeadline.current) return;
    setOpen(false); dismissNotification(noticeId);
    client.setQueryData([...chatKey,actor,"outgoing",contact.id,result.requestId],result);
    void client.invalidateQueries({queryKey:chatKey});
  }
  async function submit() {
    if (pending.current || !canSend || denied || disabledReason || contextChanged || versionChanged || preparationBlocked || templateBlocked || Date.now() < waitDeadline.current) return;
    const value = current.current.form;
    if (!value || (value.attempt && !value.notStored)) return;
    const issue = templateMode ? undefined : formMessageIssue(value.message);
    if (issue) { setFieldError(t("forms."+issue)); return; }
    if (!value.selection || value.blocked==="formUnavailable") {setSelectionError(t("forms.chooseRequired"));return;}
    const request = value.attempt ?? freezeFormMessage(value,crypto.randomUUID(),templateMode ? approvedTemplate?.revision : undefined);
    pending.current = true; setSending(true); setFieldError(undefined);
    updateForm(old=>({...old,attempt:request,notStored:false}));
    try { confirmed(await sendFormMessage(contact.id,request,actor)); } catch(error) {
      const feedback=errorFeedback(error,{writing:true,fields:["message"],conflictCodes});
      const code=error instanceof ApiError?error.code:undefined;
      if (feedback.kind === "uncertain" || code === "WhatsApp.Chat.RequestConflict") {
        if (active.current) notify({id:noticeId,kind:"warning",message:t("forms.uncertain"),action:{label:t("send.check"),onClick:()=>void checkOutcome()}});
      } else {
        updateForm(old=>({...old,attempt:undefined,notStored:false,blocked:feedback.kind==="forbidden"?"forbidden":code==="WhatsApp.Flow.RecipientContextChanged"?"recipientChanged":code==="WhatsApp.Flow.FormUnavailable"?"formUnavailable":old.blocked}));
        if (active.current) {
          setFieldError(feedback.fields.message?.join(" "));
          if (code==="WhatsApp.Flow.FormUnavailable") setSelectionError(t("forms.formUnavailable"));
          if (feedback.kind==="forbidden") {setForbidden(true);client.removeQueries({predicate:query=>query.queryKey[0]===chatKey[0]&&query.queryKey[1]===actor&&query.queryKey[2]==="forms"&&query.queryKey[3]===contact.id});}
          if (feedback.kind==="wait") beginWait(feedback.retryAfterSeconds);
          if (code==="WhatsApp.Template.Changed" || code==="WhatsApp.Template.Unavailable") setConsentRevision(undefined);
          if (feedback.kind!=="fields"&&feedback.kind!=="session") notify({id:noticeId,kind:feedback.kind==="conflict"?"warning":"error",message:code==="WhatsApp.Template.Changed"?t("templates.changed"):feedback.kind==="forbidden"?t("send.forbidden"):feedback.detail??t("forms.sendFailed")});
          void client.invalidateQueries({queryKey:chatKey});
        }
      }
    } finally {pending.current=false;if(active.current)setSending(false);}
  }
  async function checkOutcome() {
    const request = current.current.form?.attempt;
    if (!request || pending.current || !permitted.current) return;
    pending.current=true;setChecking(true);
    try {confirmed(await recoverFormMessage(contact.id,request,actor));} catch(error) {
      if (error instanceof ApiError&&error.status===404) {updateForm(value=>({...value,notStored:true}));if(active.current&&permitted.current){setOpen(true);notify({id:noticeId,kind:"info",message:t("send.notStored")});}}
      else {const feedback=errorFeedback(error);if(active.current&&feedback.kind==="wait")beginWait(feedback.retryAfterSeconds);if(active.current&&feedback.kind!=="session")notify({id:noticeId,kind:"error",message:feedback.kind==="forbidden"?t("send.forbidden"):t("send.checkFailed"),action:["forbidden","wait"].includes(feedback.kind)?undefined:{label:t("send.check"),onClick:()=>void checkOutcome()}});if(feedback.kind==="forbidden"){setForbidden(true);client.removeQueries({predicate:query=>query.queryKey[0]===chatKey[0]&&query.queryKey[1]===actor&&query.queryKey[2]==="forms"&&query.queryKey[3]===contact.id});}}
    } finally {pending.current=false;if(active.current)setChecking(false);}
  }
  return {presentationCulture,presentationReady,canOpen,open,setOpen,setListOpen,search,setSearch,forms,formList,preparation,preparationBlocked,form,show,choose,submit,checkOutcome,sending,checking,fieldError,setFieldError,selectionError,denied,mayReadOptions,contextChanged,versionChanged,disabledReason,blockedReason,waiting,waitSeconds,retryForms:()=>{if(Date.now()>=waitDeadline.current&&!denied)void refetchForms();}, updateForm,
    templateMode, approvedTemplate, templateConfirmed, templateReason, templateBlocked, template, windowClosed,
    confirmTemplate: (confirmed: boolean) => setConsentRevision(confirmed ? approvedTemplate?.revision : undefined),
    retryTemplate: () => { if (Date.now() >= waitDeadline.current && !denied) void template.refetch(); }};
}
