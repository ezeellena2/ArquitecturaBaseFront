import { ConversationCompletion } from "../components/ConversationCompletion";
import { channelModesOf, completionOf, conversationNotices } from "../completion";
import { useQueryClient } from "@tanstack/react-query";
import { Fragment, lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { ItemFoldersDialog } from "../components/ItemFoldersDialog";
import { ItemIconDialog } from "../components/ItemIconDialog";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { useSystemPresentation } from "@/shared/api/presentation";
import { maximumFiles, hasInvalidFileCounts } from "../fileQuestions";
import { hasInvalidSelectionCounts } from "../selectionQuestions";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { FormField } from "@/shared/ui/FormField";
import { IconButton } from "@/shared/ui/IconButton";
import { InfoTip } from "@/shared/ui/InfoTip";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";
import { Page } from "@/shared/ui/Page";
import { Picker } from "@/shared/ui/Picker";
import { LockIcon } from "@/shared/ui/icons";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Spinner } from "@/shared/ui/Spinner";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { QuestionEditor } from "../components/QuestionEditor";
import { FormPreview } from "../components/FormPreview";
import { FormAppPreview } from "../components/FormAppPreview";
import { OfficialFormPreview } from "../components/OfficialFormPreview";
import { PublicationActions, PublicationProblems } from "../components/PublicationProgress";
import { usePublicationProgress } from "../hooks/usePublicationProgress";
import { publicationLabelKey } from "../publicationPresentation";
import { useFormPublication } from "../hooks/useFormPublication";
import { useFormOverviewScope } from "../hooks/useFormOverview";
import { useResponseScope } from "../hooks/useResponseQueries";
import { FormDeletionDialog } from "../components/FormDeletionDialog";
import { FormDeactivationDialog } from "../components/FormDeactivationDialog";
import { FormLifecycleMenu } from "../components/FormLifecycleMenu";
import { FormLifecycleNotice } from "../components/FormLifecycleNotice";
import { PublicationCheckDialog } from "../components/PublicationCheckDialog";
import { DraftReview, DraftReviewChanges } from "../components/DraftReview";
import { localizedIssue, localizedIssueMessage, publicationFieldIssues } from "../validationPaths";
import { boundQuestionIds, isBoundQuestion, removesBoundQuestion } from "../boundQuestions";
import { calculationIncomplete } from "../calculations";
import { conditionIncomplete } from "../conditions";
import { documentReadingIncomplete, withoutIncompleteLookups } from "../documentReading";
import { FormDocumentReadingZone } from "../components/FormDocumentReadingZone";
import { FormLocationContactZone } from "../components/FormLocationContactZone";
import { useFormStandardName } from "../hooks/useFormStandardName";
import { folderActorKey } from "../hooks/useFormFolders";
import { localizedValue, missingFormTexts, newQuestion, suggestedPrefix } from "../editorModel";
import { addBlock, moveInRows, questionCount, questionNumbers, rowsBlock } from "../rowsQuestions";
import { addRowQuestionWithTitles, addSectionTitle, listEntries, listPosition, markRepeatedWithTitles, moveListEntry, removeQuestionWithTitles } from "../sectionTitles";
import { SectionTitleEditor } from "../components/SectionTitleEditor";
import { formActorKey, formDetailKey, useFormDefinition, type FormReadScope } from "../hooks/useFormQueries";
import { useFormDraftEditor } from "../hooks/useFormDraftEditor";
import type { FormDeactivation, FormDetail, FormPublicationCheck } from "../api/response";
import type { CatalogQuestionPreview, DraftEditorValue, DraftQuestion, DraftSection, FormDefinitionSnapshot } from "../model";

import { missingFormInitial } from "../missingFormSeed";

const FormSuggestionsSection = lazy(() => import("../components/FormSuggestionsSection").then(module => ({ default: module.FormSuggestionsSection })));
const FormRulesSection = lazy(() => import("../components/FormRulesSection").then(module => ({ default: module.FormRulesSection })));

// DOC1: a reading control is marked itself («Cómo reconocerlo») or around its Picker (a lookup), whose button takes the focus.
const invalidReadingControl = "[data-reading-control][aria-invalid='true'], [data-reading-control] [aria-invalid='true']";

// CA1-A and CO1-A: what to complete in a calculation or a condition: an empty list (the button of its Picker, marked around it), then
// «+ Agregar» of its chips, then its operation.
function engineControl(container: HTMLElement | undefined, zone: string): HTMLElement | null {
  const root = container?.querySelector<HTMLElement>(`[data-question-control="${zone}"]`);
  return root?.querySelector<HTMLElement>("[data-engine-unset] button[aria-haspopup]:not(:disabled)")
    ?? root?.querySelector<HTMLElement>('[data-chips-add]:not([aria-disabled="true"]):not(:disabled)')
    ?? root?.querySelector<HTMLElement>('button[aria-pressed]:not([aria-disabled="true"])') ?? null;
}

export function FormEditorPage() {
  const { t, i18n } = useTranslation("forms");
  const { formId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationState = location.state;
  const reactivateOnOpen = navigationState !== null && typeof navigationState === "object" && "reactivateFormId" in navigationState && navigationState.reactivateFormId === formId;
  // «Ir a la pregunta» from a catalog field's uses names the question to open.
  const openQuestionFieldId = navigationState !== null && typeof navigationState === "object" && "questionFieldId" in navigationState && typeof navigationState.questionFieldId === "string" ? navigationState.questionFieldId : null;
  const { data: user } = useCurrentUser();
  const scope: FormReadScope = { actorId: user?.id ?? null, culture: i18n.language.startsWith("en") ? "en" : "es", permissions: user?.permissions ?? [] };
  const detail = useFormDefinition(scope, formId);
  const presentation = useSystemPresentation();
  // Changing the menu language reads the detail again under its own key. Meanwhile, or if that read fails, the editor keeps
  // the last one of the same actor, permissions and form read in the other language, and its draft: translating is editing
  // the same form. In the same language nothing is retained: a removed detail (a deleted form) leaves the editor as before.
  const detailOwner = JSON.stringify([scope.actorId, [...scope.permissions].sort(), formId]);
  const [mountedDetail, setMountedDetail] = useState<{ owner: string; culture: string; detail: FormDetail } | null>(null);
  if (detail.data && (mountedDetail?.owner !== detailOwner || mountedDetail.culture !== scope.culture || mountedDetail.detail !== detail.data)) setMountedDetail({ owner: detailOwner, culture: scope.culture, detail: detail.data });
  const loaded = detail.data ?? (mountedDetail?.owner === detailOwner && mountedDetail.culture !== scope.culture ? mountedDetail.detail : undefined);
  const detailFeedbackId = `forms:detail:${scope.actorId}:${scope.culture}:${formId}`;
  useEffect(() => () => { dismissNotification(detailFeedbackId); }, [detailFeedbackId]);
  useEffect(() => {
    if (!detail.error) { dismissNotification(detailFeedbackId); return; }
    const feedback = errorFeedback(detail.error);
    if (["cancelled", "session", "forbidden"].includes(feedback.kind) || detail.error instanceof ApiError && detail.error.status === 404) return;
    notify({ id: detailFeedbackId, kind: "error", message: readErrorMessage(detail.error, t) });
  }, [detail.error, detailFeedbackId, t]);
  useEffect(() => { if (reactivateOnOpen && detail.data && detail.isFetchedAfterMount && !detail.isError) void navigate(location.pathname + location.search, { replace: true, state: null }); }, [reactivateOnOpen, detail.data, detail.isFetchedAfterMount, detail.isError, navigate, location.pathname, location.search]);
  // The installed features decide what the form card shows: waiting for them keeps the checkboxes of WhatsApp from pushing it down.
  if (!user || presentation.isPending || formId && (detail.isPending && !loaded || reactivateOnOpen && !detail.isFetchedAfterMount)) return <Page title={t(formId ? "title" : "new")}><Spinner /></Page>;
  if (!scope.permissions.includes("formtemplates.read") || detail.error instanceof ApiError && detail.error.status === 403) return <ForbiddenPage title={t("title")} />;
  if (formId && (!loaded || reactivateOnOpen && detail.isError)) return <Page title={t("title")} backTo={{ to: "/formularios", label: t("title") }}><EmptyState title={t(detail.error instanceof ApiError && detail.error.status === 404 ? "notFound" : "detailFailed")} action={<Button type="button" variant="outline" onClick={() => void detail.refetch()}>{t("common:actions.retry")}</Button>} /></Page>;
  // The menu language is not part of the key: the editor shows the same draft in the new language.
  return <FormEditor key={`${scope.actorId}:${formId}`} scope={scope} reactivateOnOpen={reactivateOnOpen} openQuestionFieldId={openQuestionFieldId} timeZoneId={user.timeZoneId} initial={loaded ?? missingFormInitial(scope, formId, navigationState)} onPublicationChanged={() => { void detail.refetch(); }} />;
}

function FormEditor({ scope, initial, timeZoneId, onPublicationChanged, reactivateOnOpen, openQuestionFieldId }: { reactivateOnOpen: boolean; openQuestionFieldId: string | null; scope: FormReadScope; initial: FormDetail | DraftEditorValue; timeZoneId?: string; onPublicationChanged: () => void }) {
  const { t } = useTranslation("forms");
  // The preview falls back to the original's texts: they load with the editor, not while a translation is being typed. A new
  // block takes its name («Bloque», RG10-D) in the original too, since that is the text it fills.
  const { t: originalText } = useTranslation("forms", { lng: "definition" in initial ? initial.definition.draft.culture : initial.draft.culture });
  const [rulesDirty, setRulesDirty] = useState(false);
  const [suggestionsDirty, setSuggestionsDirty] = useState(false);
  // No content language selector: the form is edited in the menu language. Changing it keeps the draft and shows its other
  // translation, with the original as the reference.
  const contentCulture = scope.culture;
  const navigate = useNavigate();
  const editor = useFormDraftEditor(scope, initial);
  const presentation = useSystemPresentation();
  const publication = useFormPublication(scope);
  const queryClient = useQueryClient();
  const responseScope = useResponseScope();
  const overviewScope = useFormOverviewScope();
  const lifecycle = "definition" in initial ? initial.lifecycle : undefined;
  const catalogNames = "definition" in initial && scope.permissions.includes("formcatalogs.read") ? initial.catalogNames : undefined;
  const canPublish = scope.permissions.includes("formtemplates.publish") && (!("definition" in initial) || initial.capabilities.canPublish);
  const deactivated = !!lifecycle?.deactivatedAtUtc;
  const projection = "definition" in initial ? initial.publication : undefined;
  // EP1-A (2026-11-06): the header's label says the state of the publication; nothing under it repeats it.
  const progress = usePublicationProgress(publication, `forms:publication:${editor.session?.scope.editorId}`, projection);
  const { resume } = publication;
  useEffect(() => { if ("definition" in initial && initial.capabilities.canPublish) void resume(initial.definition.id, initial.publication); }, [initial, resume]);
  const refreshedState = useRef<string | null>(null);
  useEffect(() => { const state = publication.status; if (state && ["Published", "Failed"].includes(state.state) && refreshedState.current !== state.operationId + ":" + state.state) { refreshedState.current = state.operationId + ":" + state.state; onPublicationChanged(); void queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }); if (publication.startedHere) void queryClient.invalidateQueries({ queryKey: ["form-overview", overviewScope.owner] }); } }, [publication.status, publication.startedHere, onPublicationChanged, queryClient, overviewScope.owner, scope.actorId]);
  const prefixLock = useRef(editor.lockPrefix);
  const requireReview = useRef(editor.requireReview);
  useEffect(() => { prefixLock.current = editor.lockPrefix; requireReview.current = editor.requireReview; }, [editor.lockPrefix, editor.requireReview]);
  const publicationDefinitionId = publication.confirmed ? (publication.status ?? publication.receipt)?.definitionId : null;
  useEffect(() => { if (publicationDefinitionId) prefixLock.current(publicationDefinitionId); }, [publicationDefinitionId]);
  const { resetRejected } = publication;

  const cooldown = useCountdown(0);
  const { restart: restartCooldown } = cooldown;
  // The wait of a 429 is the reason of the actions it disables, never a text on the page.
  const waitReason = cooldown.isRunning ? t("wait", { count: cooldown.seconds }) : null;
  const previewOwner = JSON.stringify([scope.actorId, scope.culture, [...scope.permissions].sort(), editor.session?.scope.editorId]);
  const [catalogPreviews, setCatalogPreviews] = useState<{ owner: string; items: Readonly<Record<string, CatalogQuestionPreview | null>> }>({ owner: previewOwner, items: {} });
  const observeCatalogPreview = useCallback((questionId: string, preview: CatalogQuestionPreview | null) => setCatalogPreviews(previous => {
    const items = previous.owner === previewOwner ? previous.items : {};
    return JSON.stringify(items[questionId] ?? null) === JSON.stringify(preview) && previous.owner === previewOwner ? previous : { owner: previewOwner, items: { ...items, [questionId]: preview } };
  }), [previewOwner]);
  // Arriving from a catalog field's uses opens that question of the draft; a use left only in the active version opens none.
  const [expanded, setExpanded] = useState<string | null>(() => openQuestionFieldId ? editor.session?.value.draft.fields.find(q => q.fieldId === openQuestionFieldId)?.localId ?? null : null);
  const [prefixTouched, setPrefixTouched] = useState("definition" in initial);
  const [removeId, setRemoveId] = useState<string | null>(null);
  // Repeating the same attempt keeps the unconfirmed surface in sight, with its own sign, until the answer arrives.
  const [replaying, setReplaying] = useState(false);
  const prefixId = useId();
  const [discardOpen, setDiscardOpen] = useState(false);
  // Leaving with an unconfirmed publication offers to consult it: the confirmation waits for the answer, with its ring.
  const [leaveConsulting, setLeaveConsulting] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [retainedReview, setRetainedReview] = useState<{ value: DraftEditorValue; definition: FormDefinitionSnapshot } | null>(null);
  const lifecycleAction = useRef<HTMLButtonElement>(null);
  const deletionFallback = useRef<HTMLElement | null>(null);
  const publicationAction = useRef<HTMLButtonElement>(null);
  const publicationReturnFocus = useRef<HTMLElement | null>(null);
  const publicationLeadsToRange = useRef(false);
  const [publicationOpen, setPublicationOpen] = useState(() => reactivateOnOpen && !!lifecycle?.deactivatedAtUtc && lifecycle.canReactivate && canPublish);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deactivationOpen, setDeactivationOpen] = useState(false);
  const [deletionOpen, setDeletionOpen] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(false);
  // The icon saves at once, outside the draft: the editor keeps the one it saved over the one it opened with.
  const [iconOpen, setIconOpen] = useState(false);
  const [savedIcon, setSavedIcon] = useState<string | null>();
  // A blocking problem located from the check stays under its field, with its language, until the next change, save or check.
  const [locatedIssue, setLocatedIssue] = useState<FormPublicationCheck["issues"][number] | null>(null);
  // When consulting is no longer needed its button goes, and the focus it had moves to Publish (off with its reason, it keeps the
  // focus: MA1-A) or to the form's actions, never to the page.
  const consultWasShown = useRef(false);
  useEffect(() => {
    if (consultWasShown.current && !progress.canConsult && document.activeElement === document.body) {
      const publish = publicationAction.current;
      (publish && !publish.matches(":disabled") ? publish : lifecycleAction.current)?.focus();
    }
    consultWasShown.current = progress.canConsult;
  }, [progress.canConsult]);
  useEffect(() => {
    const error = publication.error;
    if (error instanceof ApiError && ["Forms.Draft.RevisionConflict", "Forms.Publication.DraftMustBeSaved"].includes(error.code ?? "")) {
      const frame = requestAnimationFrame(() => { setPublicationOpen(false); requireReview.current(error); resetRejected(); });
      return () => cancelAnimationFrame(frame);
    }
  }, [publication.error, resetRejected]);
  const host = useRef<HTMLDivElement>(null);
  const reviewReturnFocus = useRef<HTMLElement | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const addQuestionButton = useRef<HTMLButtonElement>(null);
  const addTitleButton = useRef<HTMLButtonElement>(null);
  const removalFocus = useRef<HTMLElement | null>(null);
  const active = useRef(true);
  const readCurrent = useRef(editor.readCurrent);
  useEffect(() => { readCurrent.current = editor.readCurrent; }, [editor.readCurrent]);
  const feedbackId = `forms:editor:${editor.session?.scope.editorId}`;
  const session = editor.session;
  const value = session?.value;
  // DOC1: «Lectura de documentos» shows where WhatsApp completes the form, as «Dónde se completa» says (SA2-A), and with the AI that
  // reads (the assistant's module); hidden, it keeps what was saved and an error of it goes to the common notice.
  const readingShown = !!value && channelModesOf(value.draft).includes("channelForm") && (presentation.data?.installedFeatures
    ? presentation.data.installedFeatures.includes("form-channels") && presentation.data.installedFeatures.includes("assistant") : true);
  // Off, the zone shows only its switch: a problem of what it hides goes to the common notice.
  const readingOn = readingShown && !!value?.draft.documentReading?.enabled;
  // «Por WhatsApp, se completa» shows while a channel carries the conversation; hidden, an error of it goes to the common notice.
  const conversationShown = !!value && value.draft.appOnly !== true && (presentation.data?.installedFeatures?.includes("form-conversation") ?? false);
  // Once a question is drawn, focuses the control `control` picks inside it.
  const focusQuestion = useCallback((localId: string, control: (container: HTMLElement | undefined) => HTMLElement | null | undefined) => requestAnimationFrame(() => {
    if (!active.current) return;
    control([...(host.current?.querySelectorAll<HTMLElement>("[data-question-local-id], [data-section-local-id]") ?? [])].find(element => (element.dataset.questionLocalId ?? element.dataset.sectionLocalId) === localId))?.focus();
  }), []);
  const revealQuestion = useCallback((localId: string, control: (container: HTMLElement | undefined) => HTMLElement | null | undefined) => { setExpanded(localId); focusQuestion(localId, control); }, [focusQuestion]);
  // The question opened on arrival takes the focus on its catalog control. While the catalog cannot be chosen (its list is still loading)
  // the label holds the focus, and the catalog takes it as soon as it is enabled, unless the focus already left the label.
  const arrivalQuestion = useRef(expanded);
  useEffect(() => {
    const localId = arrivalQuestion.current;
    if (!localId) return;
    let catalogWait: MutationObserver | undefined;
    const frame = focusQuestion(localId, container => {
      const label = container?.querySelector<HTMLElement>('[data-question-control="label"]');
      const catalog = container?.querySelector<HTMLInputElement>('[data-question-control="catalog"]');
      if (!catalog?.disabled) return catalog ?? label;
      catalogWait = new MutationObserver(() => {
        if (catalog.disabled) return;
        catalogWait?.disconnect();
        if (document.activeElement === label) catalog.focus();
      });
      catalogWait.observe(catalog, { attributes: true, attributeFilter: ["disabled"] });
      return label;
    });
    return () => { cancelAnimationFrame(frame); catalogWait?.disconnect(); };
  }, [focusQuestion]);
  const dirty = !!session && JSON.stringify(session.value) !== JSON.stringify(session.baseline);
  const frozen = !!session && session.phase !== "Editing";
  const publicationPending = ["Accepting", "Unconfirmed"].includes(publication.phase);
  // A publication still going on, or whose acceptance is unconfirmed, keeps Publish off until it is resolved.
  const publicationBlocks = publicationPending || publication.phase === "Accepted" && !["Published", "Failed"].includes(publication.status?.state ?? "");
  const guard = useUnsavedChangesGuard(dirty || rulesDirty || suggestionsDirty || frozen || publicationPending);
  const reviewRequired = session?.phase === "ReviewRequired";
  const readOnly = !editor.canSave;
  // The zones read only when the form cannot be edited at all; while it saves or waits for a review their controls stay, off.
  const viewOnly = !editor.canEdit;
  // An enabled Save says there are changes. A new form has nothing saved yet, so it can be saved as it is (validated on the attempt).
  const saveEnabled = editor.canSave && (dirty || !session?.confirmed);
  const knownDeleted = editor.issue?.kind === "read" && editor.issue.code === "Forms.Definition.NotFound";
  const originalName = value?.name[value.draft.culture] ?? "";
  // The title and the breadcrumb show the name in the menu language and, without a translation, the original.
  const displayName = value ? localizedValue(value.name, contentCulture, value.draft.culture) : "";
  // The lifecycle dialogs name the confirmed form like the title: in the menu language and, without a translation, the original.
  const confirmedName = session?.confirmed ? localizedValue(session.confirmed.name, contentCulture, session.confirmed.draft.culture) || originalName : originalName;
  useBreadcrumbLeaf(displayName || t("new"));
  useEffect(() => { active.current = true; return () => { active.current = false; dismissNotification(feedbackId); }; }, [feedbackId]);
  useEffect(() => {
    if (!editor.issue) { dismissNotification(feedbackId); return; }
    const issue = editor.issue;
    // A calculation or a condition (CA1-A, CO1-A) and the standard's refusal of a change to a question (BI1-A) go to that question.
    const visiblePaths = issue.fields?.filter(field => /^(name(?:\.(es|en))?|prefix|offerWhen|draft\.fields|draft\.submitLabel(?:\.(es|en))?)$/.test(field.path)
      || /\.(calculation|showWhen)(?:\.|$)/.test(field.path) || /^draft\.fields\[\d+\]$/.test(field.path)
      || /\.(label|help)(?:\.(es|en))?$/.test(field.path) || /\.(type|required|maxLength|options|selection(?:\.(?:minSelected|maxSelected))?)$/.test(field.path) || /\.source(?:\.|$)/.test(field.path)
      || conversationShown && field.path === "draft.channelModes" || !!field.sectionLocalId || readingShown && field.path === "draft.documentReading" || readingOn && field.path.startsWith("draft.documentReading.")).map(field => field.path) ?? [];
    const feedback = errorFeedback(issue.error, { writing: session?.phase === "Unconfirmed", fields: visiblePaths });
    if (issue.kind === "validation" && visiblePaths.length) {
      const first = issue.fields?.find(field => visiblePaths.includes(field.path));
      requestAnimationFrame(() => {
        if (!active.current) return;
        if (first?.fieldLocalId ?? first?.sectionLocalId) setExpanded(first.fieldLocalId ?? first.sectionLocalId!);
        requestAnimationFrame(() => host.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      });
    }
    if (issue.kind === "validation" && feedback.kind === "fields" || issue.kind === "forbidden" || feedback.kind === "session") return;
    if (feedback.kind === "wait") restartCooldown(Math.min(86400, Math.max(1, feedback.retryAfterSeconds ?? 60)));
    const conflict = issue.kind === "conflict" && issue.code !== "Forms.Draft.RequestConflict";
    const message = issue.code === "Forms.Definition.NotFound" ? t("lifecycle.deletedWhileEditing") : issue.code === "Forms.Draft.RequestConflict" ? t("requestConflict") : issue.kind === "validation" ? t("unmappedValidation")
      : feedback.kind === "wait" ? t("wait", { count: feedback.retryAfterSeconds ?? 60 }) : issue.kind === "uncertain" ? operationalErrorMessage(issue.error, t)
      : t(conflict ? "conflict" : issue.kind === "expired" ? "expired" : issue.kind === "missing" ? "notConfirmed" : issue.kind === "read" ? "reviewFailed" : "saveFailed");
    notify({ id: feedbackId, kind: feedback.kind === "wait" ? "warning" : "error", message,
      description: feedback.traceId && issue.kind !== "uncertain" ? t("common:errors.traceId", { traceId: feedback.traceId }) : undefined,
      action: conflict ? { label: t("review"), onClick: () => { if (active.current) { reviewReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; void readCurrent.current().then(success => { if (success && active.current) setReviewOpen(true); }); } } } : undefined });
  }, [editor.issue, feedbackId, t, session?.phase, restartCooldown, readingShown, readingOn, conversationShown]);
  // Save stays enabled with an invalid range: trying it opens the first question with one and focuses its first marked control, without sending.
  // A calculation or a condition still to complete stops it the same way, and says so from then on (CA1-A, CO1-A).
  const invalidRangeQuestion = () => value?.draft.fields.find(q => hasInvalidFileCounts([q]) || hasInvalidSelectionCounts([q]) || calculationIncomplete(q) || conditionIncomplete(q));
  const [incompleteShown, setIncompleteShown] = useState(false);
  const standard = session?.confirmed?.standard;
  const standardTitle = useFormStandardName(scope, standard);
  async function operate(action: () => Promise<FormDefinitionSnapshot | undefined>) {
    // CC1-A: with WhatsApp chosen, at least one of its two ways; the server requires it too.
    if (action === editor.save && value && completionOf(value.draft) === "none") {
      setIncompleteShown(true);
      requestAnimationFrame(() => host.current?.querySelector<HTMLElement>("[data-completion] [role='checkbox']")?.focus());
      return;
    }
    const invalidRange = action === editor.save ? invalidRangeQuestion() : undefined;
    if (invalidRange) {
      setIncompleteShown(true);
      const zone = calculationIncomplete(invalidRange) ? "calculation" : conditionIncomplete(invalidRange) ? "showWhen" : null;
      revealQuestion(invalidRange.localId, container => container?.querySelector<HTMLElement>("[aria-invalid='true']") ?? (zone ? engineControl(container, zone) : null));
      return;
    }
    // DOC1: the reading on without «Cómo reconocerlo» or with a lookup still to complete stops it the same way: the zone opens and the
    // first control it lacks takes the focus. Off, a lookup left half chosen already went.
    if (action === editor.save && readingShown && documentReadingIncomplete(value?.draft.documentReading)) {
      setIncompleteShown(true);
      requestAnimationFrame(() => requestAnimationFrame(() => { if (active.current) host.current?.querySelector<HTMLElement>(invalidReadingControl)?.focus(); }));
      return;
    }
    setLocatedIssue(null);
    const saved = await action();
    if (!saved || !active.current) return;
    setRetainedReview(null);
    notify({ id: `forms:saved:${scope.actorId}:${saved.id}`, kind: "success", message: t("saved", { name: localizedValue(saved.name, contentCulture, saved.draft.culture) }) });
    if (!("definition" in initial)) { guard.allowNextNavigation(); void navigate(`/formularios/${saved.id}`, { replace: true }); }
    return saved;
  }
  function showReview() {
    reviewReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    void editor.readCurrent().then(success => { if (success && active.current) setReviewOpen(true); });
  }
  if (!value || !session) return <ForbiddenPage title={t("title")} />;
  // SA1-A and SA5 (2026-11-09): «Dónde se completa» appears only with a form channel installed. Without one, or with «Sólo en
  // la app», the editor has the app's limits and nothing of WhatsApp (SA2-A); the setting rules from the next published version.
  const installedFeatures = presentation.data?.installedFeatures;
  const channels = installedFeatures ? installedFeatures.includes("form-channels") : true;
  const appOnly = !channels || value.draft.appOnly === true;
  // CC1-A: the checkboxes show only while a channel carries the conversation. The Flow's limits, preview and zones are of the form of
  // WhatsApp; with the conversation alone the version is published at once, like «Sólo en la app».
  const conversationOffered = installedFeatures?.includes("form-conversation") ?? false;
  const completion = appOnly ? "app" : completionOf(value.draft);
  const channelForm = !appOnly && channelModesOf(value.draft).includes("channelForm");
  // CC1-A: with the conversation alone, a question that does not load by chatting keeps «Publicar» off. With unsaved changes the
  // dialog asks to save first.
  const conversationBlocks = conversationOffered && !dirty && completion === "conversation"
    && conversationNotices(value, session.confirmed?.conversationProblems ?? [], contentCulture).count > 0;
  const visibleIssues = [...(editor.issue?.fields ?? []), ...publicationFieldIssues(value, [...publication.status?.issues ?? [], ...locatedIssue ? [locatedIssue] : []])];
  const errorFor = (path: string) => visibleIssues.find(issue => issue.path === path || path !== "draft.fields" && issue.path.startsWith(`${path}.`))?.messages[0];
  // The name and the final button show an error of either language under the visible field.
  const formTextIssues = Object.fromEntries(visibleIssues.filter(issue => !issue.fieldLocalId).reverse().map(issue => [issue.path, issue.messages]));
  const textError = (path: "name" | "draft.submitLabel") => localizedIssueMessage(localizedIssue(formTextIssues, path, contentCulture), contentCulture, t);
  const prefixLocked = (session.confirmed?.prefixLocked ?? false) || ["Accepting", "Unconfirmed"].includes(publication.phase);
  // Why the prefix cannot change goes in the lock's tooltip; while it can change, how the numbering works goes in its (i).
  const prefixNote = publicationPending ? t("publication.prefixPending") : prefixLocked ? t("prefixLocked") : contentCulture !== value.draft.culture ? t("prefixOriginal") : null;
  const prefixError = errorFor("prefix") ?? (editor.issue?.code === "Forms.Definition.PrefixTaken" ? t("prefixTaken") : undefined);
  // Each action shows its own sign while it works: saving, checking the save, repeating the attempt or reading the current draft.
  const saving = editor.busy && session.phase === "Saving" && !replaying;
  const recovering = editor.busy && session.phase === "Unconfirmed";
  const reviewing = editor.busy && reviewRequired;
  const publicationState = publication.status?.state ?? publication.receipt?.state ?? publication.aggregate?.state ?? projection?.currentOperation?.state ?? (projection?.activeVersion ? "Published" : undefined);
  const publicationVersion = publication.status?.versionNumber ?? publication.receipt?.versionNumber ?? publication.aggregate?.versionNumber ?? projection?.currentOperation?.versionNumber ?? projection?.activeVersion?.versionNumber;
  const publicationLabel = publication.phase === "Accepting" ? "publication.accepting" : publication.phase === "Unconfirmed" || publicationState === "Uncertain" ? "publication.unconfirmed" : publicationState ? publicationLabelKey(publicationState) : null;
  // A reactivation publishes a new version: while it goes on, or if it did not go through, the label says so instead of «Dado de baja»,
  // the only place that says it (EP1-A). Who deactivated it stays in its notice.
  const lifecycleLabel = deactivated && !publicationPending && (publicationVersion ?? 0) <= (projection?.activeVersion?.versionNumber ?? 0);
  const firstInvalid = editor.issue?.fields?.find(issue => issue.fieldLocalId ?? issue.sectionLocalId);
  const firstInvalidId = firstInvalid?.fieldLocalId ?? firstInvalid?.sectionLocalId;
  const change = (next: DraftEditorValue) => { dismissNotification(feedbackId); setLocatedIssue(null); editor.change(next); };
  const openPublication = (returnFocus: HTMLElement | null) => { publicationReturnFocus.current = returnFocus; setLocatedIssue(null); publication.resetRejected(); setPublicationOpen(true); };
  const leave = () => { if (guard.isBlocked) guard.leave(); else { guard.allowNextNavigation(); void navigate("/formularios"); } };
  const updateQuestion = (localId: string, question: typeof value.draft.fields[number]) => {
    change({ ...value, draft: { ...value.draft, fields: value.draft.fields.map(q => q.localId === localId ? question : q) } });
    if (question.localId !== localId) setExpanded(question.localId);
  };
  // Completing a translation only locates its control; a problem also stays under it.
  function goToPublicationIssue(issue: FormPublicationCheck["issues"][number]) {
    setLocatedIssue(issue);
    locatePublicationIssue(issue);
  }
  function locatePublicationIssue(issue: FormPublicationCheck["issues"][number]) {
    setPublicationOpen(false);
    // DOC1: a problem of the reading opens its zone and takes the focus to its control, a lookup's although it names its question.
    if (issue.path.startsWith("draft.documentReading")) {
      const control = issue.path.slice("draft.documentReading.".length);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!active.current) return;
        const marked = host.current?.querySelector<HTMLElement>(`[data-reading-control="${control.replaceAll('"', "")}"]`);
        (marked?.querySelector<HTMLElement>("button[aria-haspopup]") ?? marked ?? host.current?.querySelector<HTMLElement>(invalidReadingControl))?.focus();
      }));
      return;
    }
    const section = publicationFieldIssues(value!, [issue])[0]?.sectionLocalId;
    if (section) { revealQuestion(section, container => container?.querySelector<HTMLElement>('[data-section-control="title"]')); return; }
    const question = value!.draft.fields.find(q => q.fieldId === issue.fieldId);
    if (!question) {
      requestAnimationFrame(() => { if (active.current) host.current?.querySelector<HTMLInputElement>(issue.path.startsWith("name") ? '[data-form-text="name"]' : '[data-form-text="submitLabel"]')?.focus(); });
      return;
    }
    revealQuestion(question.localId, container => {
      const option = (question.type === "choice" || question.type === "multiChoice") && !question.source ? question.options.find(o => o.choiceId === issue.choiceId) : undefined;
      const optionInput = option ? [...(container?.querySelectorAll<HTMLInputElement>("[data-choice-local-id]") ?? [])].find(element => element.dataset.choiceLocalId === option.localId) : undefined;
      const selectionInput = issue.path.includes(".selection") ? container?.querySelectorAll<HTMLInputElement>('[data-question-control="selection"] input')[issue.path.endsWith(".maxSelected") ? 1 : 0] : undefined;
      // LD1-A: a field to choose first that no longer serves is fixed in its own control, not in the catalog.
      const groupByInput = issue.path.endsWith(".source.groupBy") ? container?.querySelector<HTMLElement>('[data-question-control="groupBy"] button[aria-haspopup]') : undefined;
      // CA1-A and CO1-A: a calculation or a condition to fix takes the focus to its first control.
      const engineZone = /\.(calculation|showWhen)$/.exec(issue.path)?.[1];
      const engineInput = engineZone ? engineControl(container, engineZone) : undefined;
      return optionInput ?? selectionInput ?? groupByInput ?? engineInput ?? container?.querySelector<HTMLElement>(issue.path.includes(".source") ? '[data-question-control="catalog"]' : issue.path.includes(".help") ? '[data-question-control="help"]' : '[data-question-control="label"]');
    });
  }
  async function confirmDeactivation(result: FormDeactivation, expectedRevision: number) {
    if (!active.current) return;
    const adopted = editor.confirmRevision(result.definitionId, expectedRevision, result.revision);
    if (adopted) queryClient.setQueryData<FormDetail>(formDetailKey(scope, result.definitionId), previous => previous && previous.definition.revision === expectedRevision
      ? { ...previous, definition: { ...previous.definition, revision: result.revision }, lifecycle: result.lifecycle } : previous);
    await Promise.all([queryClient.invalidateQueries({ queryKey: formActorKey(scope.actorId) }), queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }), queryClient.invalidateQueries({ queryKey: ["form-overview", overviewScope.owner] }), queryClient.invalidateQueries({ queryKey: ["form-responses", responseScope.owner] })]);
  }
  // RG10-D: a form has one block; with it, «Agregar bloque» is off and says why.
  const hasBlock = rowsBlock(value.draft.fields) !== null;
  // BI1-A: the questions the library standard needs keep everything but their text, help and place.
  const bound = boundQuestionIds(standard);
  const removingBlock = (() => {
    const block = value && removeId ? rowsBlock(value.draft.fields) : null;
    const group = block ? value!.draft.fields[block.index] : undefined;
    return group && group.localId === removeId ? { label: group.label, count: block!.end - block!.index - 1 } : null;
  })();
  function removeQuestion(localId: string) {
    if (readOnly) return;
    const fields = value!.draft.fields;
    const index = fields.findIndex(q => q.localId === localId);
    // The block's trash removes it with its questions; the focus goes to what follows them. Titles stay where they were.
    const block = fields[index]?.type === "group" ? rowsBlock(fields) : null;
    const neighbor = fields[block ? block.end : index + 1] ?? fields[index - 1];
    const row = [...(host.current?.querySelectorAll<HTMLElement>("[data-question-local-id]") ?? [])].find(element => element.dataset.questionLocalId === neighbor?.localId);
    removalFocus.current = row?.querySelector<HTMLButtonElement>('[data-question-action="edit"]') ?? addQuestionButton.current;
    change({ ...value!, draft: { ...value!.draft, ...removeQuestionWithTitles(fields, value!.draft.sections ?? [], localId) } });
    if (!removeId) requestAnimationFrame(() => removalFocus.current?.focus());
  }
  // A title goes without asking, like a file: nothing is lost that another «Agregar título» does not bring back.
  function removeTitle(localId: string) {
    if (readOnly) return;
    const sections = value!.draft.sections ?? [];
    const neighbor = [...(host.current?.querySelectorAll<HTMLElement>("[data-question-local-id], [data-section-local-id]") ?? [])];
    const at = neighbor.findIndex(element => element.dataset.sectionLocalId === localId);
    const next = neighbor[at + 1] ?? neighbor[at - 1];
    change({ ...value!, draft: { ...value!.draft, sections: sections.filter(section => section.localId !== localId) } });
    requestAnimationFrame(() => (next?.querySelector<HTMLButtonElement>('[data-question-action="edit"], [data-section-action="edit"]') ?? addTitleButton.current)?.focus());
  }
  return <div ref={host}><Page title={displayName || t("new")} backTo={{ to: "/formularios", label: t("title") }} status={<><span aria-live="polite"><Badge variant="outline" className={lifecycleLabel ? undefined : publicationState === "Published" ? "bg-[var(--color-success-50)] text-[var(--color-success-700)]" : publicationState === "Failed" ? "border-danger/30 bg-danger/5 text-[var(--color-danger)]" : publicationPending || publicationState === "Uncertain" ? "border-[var(--color-warning)]/45 bg-[var(--color-warning-50)] text-[var(--color-warning-700)]" : undefined}>{lifecycleLabel ? t(projection?.activeVersion ? "lifecycle.state" : "lifecycle.stateWithoutVersion", { version: projection?.activeVersion?.versionNumber }) : publicationLabel ? t(publicationLabel, { version: publicationVersion }) : t("draft")}</Badge></span>{standard && standardTitle
      ? <span className="text-sm text-[var(--color-content-muted)]">{"· " + t("standard.origin", { name: standardTitle, version: standard.version })}</span> : null}</>} actions={<>
    {!readOnly || dirty || rulesDirty || suggestionsDirty ? <Button type="button" variant="outline" disabled={frozen || publicationPending} onClick={() => { if (dirty || rulesDirty || suggestionsDirty) setDiscardOpen(true); else leave(); }}>{t("discard")}</Button> : null}
    {scope.permissions.includes("formtemplates.manage") ? <DisabledReason reason={saveEnabled ? waitReason : null}><Button ref={saveButton} type="button" variant={scope.permissions.includes("formtemplates.publish") && session.confirmed ? "outline" : "default"} disabled={!saveEnabled || cooldown.isRunning} pending={saving} onClick={() => void operate(editor.save)}>{t(saving ? "saving" : "save")}</Button></DisabledReason> : null}
    {canPublish && session.confirmed ? <PublicationActions publication={publication} progress={progress} onReplay={() => void publication.replay()} /> : null}
    {/* While a publication goes on, Publish says why it is off; its other reasons (saving, a review) stay silent. */}
    {canPublish && session.confirmed ? <DisabledReason reason={publicationBlocks ? progress.publishReason : conversationBlocks ? t("conversationNotice.publishReason") : null}><Button ref={publicationAction} type="button" disabled={knownDeleted || deactivated && !lifecycle?.canReactivate || frozen || editor.busy || publicationBlocks || conversationBlocks} onClick={() => openPublication(publicationAction.current)}>{t(deactivated ? "lifecycle.reactivate" : appOnly || completion === "conversation" ? "publication.publish" : "publication.title")}</Button></DisabledReason> : null}
    {"definition" in initial && initial.capabilities.canPreview && projection?.activeVersion && !appOnly ? <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>{t("publication.previewAction")}</Button> : null}
    {/* AC1-A: after the task and what leads elsewhere, the ⋮ with «Carpetas…» of a saved form (CP2-A) and its lifecycle. */}
    {lifecycle && (scope.permissions.includes("formtemplates.publish") || scope.permissions.includes("formtemplates.manage")) ? <FormLifecycleMenu canManage={scope.permissions.includes("formtemplates.manage")} canPublish={canPublish} onDelete={() => { deletionFallback.current = lifecycleAction.current; setDeletionOpen(true); }} onFolders={"definition" in initial && scope.permissions.includes("formtemplates.manage") && !knownDeleted ? () => setFoldersOpen(true) : undefined} onIcon={"definition" in initial && scope.permissions.includes("formtemplates.manage") && !knownDeleted ? () => setIconOpen(true) : undefined} triggerRef={lifecycleAction} lifecycle={lifecycle} blocked={knownDeleted || frozen || editor.busy || publicationPending} onDeactivate={() => setDeactivationOpen(true)} onReactivate={() => openPublication(lifecycleAction.current)} /> : null}
  </>}>
    <div className="flex flex-col gap-4">
    {lifecycle ? <FormLifecycleNotice lifecycle={lifecycle} timeZoneId={timeZoneId} /> : null}
    <PublicationProblems progress={progress} value={value} culture={contentCulture} onGoToIssue={goToPublicationIssue} canLocateIssue={issue => publicationFieldIssues(value, [issue]).length > 0} />
    {/* An unconfirmed save and a pending review are states of the flow: their own surface, titled, with the actions in its band. */}
    {session.phase === "Unconfirmed" || replaying ? <Surface title={t("uncertain")} padded actions={<>
      <DisabledReason reason={editor.busy || editor.issue?.kind === "expired" ? null : waitReason}><Button type="button" variant="outline" disabled={editor.busy || cooldown.isRunning || editor.issue?.kind === "expired"} pending={recovering} onClick={() => void operate(editor.recover)}>{t(recovering ? "recovering" : "recover")}</Button></DisabledReason>
      {(editor.issue?.kind === "missing" || replaying) && scope.permissions.includes("formtemplates.manage") ? <Button type="button" variant="outline" disabled={editor.busy} pending={replaying} onClick={() => { setReplaying(true); void operate(editor.retry).finally(() => setReplaying(false)); }}>{t(replaying ? "retryingSame" : "retrySame")}</Button> : null}
    </>}><p className="text-sm">{t(editor.issue?.kind === "forbidden" ? "noSave" : editor.issue?.code === "Forms.Draft.RequestConflict" ? "requestConflict" : editor.issue?.kind === "expired" ? "expired" : "uncertainHint")}</p></Surface> : null}
    {reviewRequired ? <Surface title={t("reviewTitle")} padded actions={<DisabledReason reason={editor.busy ? null : waitReason}><Button type="button" variant="outline" disabled={editor.busy || cooldown.isRunning} pending={reviewing} onClick={showReview}>{t(reviewing ? "reviewing" : "review")}</Button></DisabledReason>}><p className="text-sm">{t("reviewPending")}</p></Surface> : null}
    {retainedReview ? <Surface title={t("reviewChangesToInspect")} padded><DraftReviewChanges catalogScope={scope} value={retainedReview.value} definition={retainedReview.definition} culture={scope.culture} /></Surface> : null}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">

        <Surface title={t("form")} padded><div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("name")} hint={contentCulture !== value.draft.culture ? t("originalText", { language: t("cultures." + value.draft.culture), text: originalName }) : undefined} error={textError("name")}><Input readOnly={readOnly} maxLength={120} placeholder={contentCulture !== value.draft.culture ? t("missingText") : undefined} data-form-text="name" value={value.name[contentCulture] ?? ""} onChange={e => change({ ...value, name: { ...value.name, [contentCulture]: e.target.value }, prefix: prefixTouched || contentCulture !== value.draft.culture ? value.prefix : suggestedPrefix(e.target.value) })} /></FormField>
          <FormField label={t("submitLabel")} help={t("submitHint")} hint={contentCulture !== value.draft.culture ? t("originalText", { language: t("cultures." + value.draft.culture), text: value.draft.submitLabel[value.draft.culture] }) : undefined} error={textError("draft.submitLabel")}><Input readOnly={readOnly} placeholder={contentCulture !== value.draft.culture ? t("missingText") : undefined} data-form-text="submitLabel" value={value.draft.submitLabel[contentCulture] ?? ""} onChange={e => change({ ...value, draft: { ...value.draft, submitLabel: { ...value.draft.submitLabel, [contentCulture]: e.target.value } } })} /></FormField>
          {/* Not a FormField: its label carries the lock, a focusable element whose tooltip says why the prefix cannot change, and
              FormField does not admit a control in its label. The same shape: label, control and error, tied by their ids. */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              <Label htmlFor={prefixId}>{t("prefix")}</Label>
              <span className="-my-1 inline-flex">{prefixNote
                ? <><IconButton size="icon-xs" label={prefixNote}><LockIcon className="size-3.5 text-[var(--color-content-muted)]" /></IconButton><span id={prefixId + "-note"} hidden>{prefixNote}</span></>
                : <InfoTip id={prefixId + "-note"} text={t("prefixHint", { prefix: value.prefix || "…" })} label={t("common:actions.moreInfo", { label: t("prefix") })} />}</span>
            </div>
            <Input id={prefixId} aria-invalid={prefixError ? true : undefined} aria-describedby={prefixId + "-note" + (prefixError ? " " + prefixId + "-message" : "")} readOnly={readOnly || prefixLocked || contentCulture !== value.draft.culture} value={value.prefix} onChange={e => { setPrefixTouched(true); change({ ...value, prefix: e.target.value }); }} />
            {prefixError ? <p id={prefixId + "-message"} role="alert" className="text-sm text-[var(--color-danger)]">{prefixError}</p> : null}
          </div>
          {/* SA1-A: next to the prefix, saved with the draft, in the only piece to choose (DS1-A, 2026-11-22). «En la app y por
              WhatsApp» has no key in the draft. Choosing the one it has changes nothing. */}
          {channels ? <FormField label={t("completedIn.label")} help={t("completedIn.hint")}>
            <Picker label={t("completedIn.label")} disabled={readOnly} value={appOnly ? "app" : "channels"}
              options={(["channels", "app"] as const).map(key => ({ id: key, label: t("completedIn." + key) }))}
              onChange={key => {
                if ((key === "app") === appOnly) return;
                // DOC1: the reading does not show in the app, so a lookup left half chosen goes with it; what was saved stays.
                const { appOnly: _chosen, channelModes: _modes, ...draft } = value.draft;
                change(key === "app" ? withoutIncompleteLookups({ ...value, draft: { ...draft, appOnly: true } }) : { ...value, draft });
              }} />
          </FormField> : null}
          {!appOnly && conversationOffered ? <div className="sm:col-span-2" data-completion><ConversationCompletion value={value} culture={contentCulture} disabled={readOnly}
            problems={session.confirmed?.conversationProblems ?? []} error={incompleteShown && completion === "none" ? t("completedIn.chooseOne") : errorFor("draft.channelModes")}
            onChange={next => change(channelModesOf(next.draft).includes("channelForm") ? next : withoutIncompleteLookups(next))} /></div> : null}
          {/* SA2-A: completed only in the app, the assistant does not offer it; what was written stays saved. */}
          {!appOnly ? <div className="sm:col-span-2"><FormField label={t("offerWhen")} help={t("offerWhenHint")} error={errorFor("offerWhen")}><Textarea readOnly={readOnly} maxLength={1000} value={value.offerWhen ?? ""} onChange={event => change({ ...value, offerWhen: event.target.value || null })} /></FormField></div> : null}
        </div></Surface>
        <Surface title={t("questions")} actions={<>{maximumFiles(value.draft.fields) > 0 ? <span className="text-xs text-[var(--color-content-muted)]">{t("files.budget", { total: maximumFiles(value.draft.fields) })}</span> : null}<span className="text-xs text-[var(--color-content-muted)]">{t("publication.questions", { count: questionCount(value.draft.fields) })}</span>{!readOnly ? <DisabledReason reason={(value.draft.sections?.length ?? 0) >= 40 ? t("sections.limit", { count: 40 }) : null}><Button ref={addTitleButton} type="button" variant="outline" disabled={(value.draft.sections?.length ?? 0) >= 40} onClick={() => { const localId = crypto.randomUUID(); change({ ...value, draft: { ...value.draft, sections: addSectionTitle(value.draft.fields, value.draft.sections ?? [], value.draft.culture, localId) } }); setExpanded(localId); }}>{t("sections.add")}</Button></DisabledReason> : null}{!readOnly ? <DisabledReason reason={questionCount(value.draft.fields) >= 40 ? t("questionLimit", { count: 40 }) : null}><Button ref={addQuestionButton} type="button" variant="outline" disabled={questionCount(value.draft.fields) >= 40} onClick={() => { const q = newQuestion("shortText", value.draft.culture, crypto.randomUUID()); change({ ...value, draft: { ...value.draft, fields: [...value.draft.fields, q] } }); setExpanded(q.localId); }}>{t("addQuestion")}</Button></DisabledReason> : null}{!readOnly ? <DisabledReason reason={hasBlock ? t("rows.blockExists") : null}><Button type="button" variant="outline" disabled={hasBlock} onClick={() => { const localId = crypto.randomUUID(); change({ ...value, draft: { ...value.draft, fields: addBlock(value.draft.fields, value.draft.culture, originalText("rows.defaultName"), localId) } }); setExpanded(localId); }}>{t("rows.add")}</Button></DisabledReason> : null}</>}>
          {value.draft.fields.length === 0 && !value.draft.sections?.length ? <EmptyState embedded title={t("emptyQuestions")} /> : null}
          {(() => {
            // RG1-A: the block is one more item of the list, with its questions in a box under it, numbered 5.1, 5.2…
            // CW15-B: the section titles are rows of the same list, between the questions; ↑ ↓ move along the whole list.
            const fields = value.draft.fields;
            const sections = value.draft.sections ?? [];
            const numbers = questionNumbers(fields);
            const block = rowsBlock(fields);
            const inBlock = (index: number) => block !== null && index > block.index && index < block.end;
            const full = questionCount(fields) >= 40;
            const markQuestion = (q: DraftQuestion, repeated: boolean) => {
              const localId = crypto.randomUUID();
              change({ ...value, draft: { ...value.draft, ...markRepeatedWithTitles(fields, sections, q.localId, repeated, value.draft.culture, originalText("rows.defaultName"),
                { question: () => localId, choice: () => crypto.randomUUID(), block: () => crypto.randomUUID() }) } });
              setExpanded(q.fieldId ? localId : q.localId);
            };
            const editorFor = (q: DraftQuestion, index: number) => <QuestionEditor key={q.localId} questions={fields} catalogScope={scope} catalogName={(q.type === "choice" || q.type === "multiChoice") && q.source?.catalog ? catalogNames?.[q.source.catalog] : undefined} definitionId={session.confirmed?.id ?? null} previewCulture={contentCulture !== value.draft.culture && missingFormTexts(value, contentCulture) ? value.draft.culture : contentCulture} onPreviewChange={observeCatalogPreview} filesAvailable={presentation.data?.installedFeatures?.includes("form-files") ?? false} appOnly={!channelForm} question={q} number={numbers[index]} position={inBlock(index) ? index - block!.index : listPosition(fields, sections, q.localId).position} total={inBlock(index) ? block!.end - block!.index - 1 : listPosition(fields, sections, q.localId).total} rowCount={q.type === "group" && block ? block.end - block.index - 1 : 0} onRepeatedChange={readOnly ? undefined : repeated => markQuestion(q, repeated)} culture={contentCulture} original={value.draft.culture} expanded={expanded === q.localId || expanded === null && firstInvalidId === q.localId} readOnly={readOnly} issues={visibleIssues.filter(issue => issue.fieldLocalId === q.localId)} onChange={question => updateQuestion(q.localId, question)} onExpand={open => setExpanded(open ? q.localId : null)} onMove={delta => change({ ...value, draft: { ...value.draft, ...inBlock(index) ? { fields: moveInRows(fields, q.localId, delta) } : moveListEntry(fields, sections, q.localId, delta) } })} onRemove={() => { if (q.fieldId || Object.values(q.label).some(Boolean)) setRemoveId(q.localId); else removeQuestion(q.localId); }}
              bound={isBoundQuestion(q, bound)} showIncomplete={incompleteShown}
              removeReason={removesBoundQuestion(fields, q.localId, bound) ? t(isBoundQuestion(q, bound) ? "standard.lockedRemove" : "standard.lockedBlock") : null} />;
            const titleFor = (section: DraftSection) => <SectionTitleEditor key={section.localId} section={section} {...listPosition(fields, sections, section.localId)} culture={contentCulture} original={value.draft.culture}
              expanded={expanded === section.localId || expanded === null && firstInvalidId === section.localId} readOnly={readOnly} issues={visibleIssues.filter(issue => issue.sectionLocalId === section.localId)}
              onChange={next => change({ ...value, draft: { ...value.draft, sections: sections.map(item => item.localId === section.localId ? next : item) } })}
              onExpand={open => setExpanded(open ? section.localId : null)} onMove={delta => change({ ...value, draft: { ...value.draft, ...moveListEntry(fields, sections, section.localId, delta) } })} onRemove={() => removeTitle(section.localId)} />;
            return listEntries(fields, sections).map(entry => {
              if (entry.kind === "title") return titleFor(entry.section);
              const q = entry.questions[0]!;
              const index = fields.indexOf(q);
              return q.type === "group" && block ? <Fragment key={q.localId}>{editorFor(q, index)}
                <div className="mx-4 mb-3 overflow-hidden rounded-md border border-[var(--color-border)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--color-surface-muted)] px-3 py-2"><p className="text-sm font-medium">{t("rows.band")}</p>{!readOnly ? <DisabledReason reason={full ? t("questionLimit", { count: 40 }) : null}><Button type="button" variant="outline" size="sm" disabled={full} onClick={() => { const localId = crypto.randomUUID(); change({ ...value, draft: { ...value.draft, ...addRowQuestionWithTitles(fields, sections, value.draft.culture, localId) } }); setExpanded(localId); }}>{t("addQuestion")}</Button></DisabledReason> : null}</div>
                  {fields.slice(block.index + 1, block.end).map((child, offset) => editorFor(child, block.index + 1 + offset))}
                </div></Fragment> : editorFor(q, index);
            });
          })()}
          {errorFor("draft.fields") ? <p role="alert" className="p-4 text-sm text-[var(--color-danger)]">{errorFor("draft.fields")}</p> : null}

        </Surface>
        {/* DOC1: after «Preguntas», saved with the draft; only where WhatsApp completes the form. */}
        {readingShown ? <FormDocumentReadingZone value={value} onChange={change} readOnly={viewOnly} disabled={readOnly} scope={scope} standard={standard} definitionId={session.confirmed?.id ?? null}
          culture={contentCulture} timeZoneId={timeZoneId} issues={visibleIssues} showIncomplete={incompleteShown} /> : null}
        {/* W3 (UC1-A): after «Lectura de documentos», saved with the draft on each question; only where WhatsApp completes the form, and
            hidden it keeps what was saved. */}
        {channelForm ? <FormLocationContactZone value={value} onChange={change} readOnly={viewOnly} disabled={readOnly} culture={contentCulture} /> : null}
      </div>
      {/* SA2-A: the preview of where it is completed: the app's «Nueva respuesta», or the WhatsApp phone. */}
      {appOnly || completion === "conversation" ? <FormAppPreview key={session.scope.editorId} value={value} culture={contentCulture} />
        : <FormPreview key={session.scope.editorId} value={value} culture={contentCulture} openQuestion={expanded} catalogPreviews={catalogPreviews.owner === previewOwner ? catalogPreviews.items : {}} />}
    </div>
    {session.confirmed && scope.permissions.includes("formsuggestions.manage") && !appOnly ? <Suspense fallback={<Spinner />}><FormSuggestionsSection publishedVersionId={projection?.activeVersion?.versionId??null} timeZoneId={timeZoneId} definitionId={session.confirmed.id} definitionRevision={session.confirmed.revision} scope={scope} onDirtyChange={setSuggestionsDirty} /></Suspense> : null}
    {session.confirmed && scope.permissions.includes("formrules.manage") ? <Suspense fallback={<Spinner />}><FormRulesSection timeZoneId={timeZoneId} definitionId={session.confirmed.id} definitionRevision={session.confirmed.revision} prefix={session.confirmed.prefix} scope={scope} onDirtyChange={setRulesDirty} /></Suspense> : null}
    </div>
  </Page>

  {previewOpen && "definition" in initial && initial.capabilities.canPreview && projection?.activeVersion ? <OfficialFormPreview key={projection.activeVersion.versionId} definitionId={initial.definition.id} versionId={projection.activeVersion.versionId} versionNumber={projection.activeVersion.versionNumber} cultures={projection.activeVersion.cultures} culture={scope.culture} originalCulture={value.draft.culture} onClose={() => setPreviewOpen(false)} /> : null}
  {deactivationOpen && scope.permissions.includes("formtemplates.publish") && session.confirmed ? <FormDeactivationDialog id={session.confirmed.id} name={confirmedName} focusFallback={lifecycleAction} timeZoneId={timeZoneId} scope={scope} appOnly={projection?.activeVersion?.appOnly === true || projection?.activeVersion?.channelModes?.includes("channelForm") === false} expectedRevision={session.confirmed.revision} onRevisionMismatch={() => { setDeactivationOpen(false); editor.requireReview(new ApiError(409, { code: "Forms.Draft.RevisionConflict" })); }} onComplete={confirmDeactivation} onObserved={() => Promise.all([queryClient.invalidateQueries({ queryKey: formActorKey(scope.actorId) }), queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }), queryClient.invalidateQueries({ queryKey: ["form-overview", overviewScope.owner] }), queryClient.invalidateQueries({ queryKey: ["form-responses", responseScope.owner] })]).then(() => undefined)} onClose={() => setDeactivationOpen(false)} /> : null}
  {foldersOpen && "definition" in initial ? <ItemFoldersDialog kind="definitions" id={initial.definition.id} name={displayName} focusFallback={lifecycleAction} onClose={() => setFoldersOpen(false)} /> : null}
  {iconOpen && "definition" in initial ? <ItemIconDialog kind="definitions" id={initial.definition.id} name={displayName} icon={savedIcon === undefined ? initial.icon ?? null : savedIcon} onSaved={setSavedIcon} focusFallback={lifecycleAction} onClose={() => setIconOpen(false)} /> : null}
  {deletionOpen && session.confirmed && scope.permissions.includes("formtemplates.manage") ? <FormDeletionDialog id={session.confirmed.id} name={confirmedName} prefix={session.confirmed.prefix} hasPublishedVersion={!!projection?.activeVersion && !lifecycle?.publishedOnlyInApp} revision={session.confirmed.revision} scope={scope} focusFallback={deletionFallback} onChanged={() => { deletionFallback.current = host.current?.querySelector<HTMLElement>('[data-form-text="name"]') ?? null; void queryClient.invalidateQueries({ queryKey: formActorKey(scope.actorId) }); void queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }); }} onClose={() => { if (!deletionFallback.current?.isConnected) deletionFallback.current = lifecycleAction.current ?? host.current?.querySelector<HTMLElement>('[data-form-text="name"]') ?? null; setDeletionOpen(false); }} onDeleted={() => { guard.allowNextNavigation(); void queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }); void navigate("/formularios", { replace: true }); queryClient.removeQueries({ queryKey: formDetailKey(scope, session.confirmed!.id) }); void queryClient.invalidateQueries({ queryKey: formActorKey(scope.actorId) }); void queryClient.invalidateQueries({ queryKey: ["form-overview", overviewScope.owner] }); void queryClient.invalidateQueries({ queryKey: ["form-responses", responseScope.owner] }); }} /> : null}
  {publicationOpen && session.confirmed && scope.permissions.includes("formtemplates.publish") ? <PublicationCheckDialog onCloseAutoFocus={event => { if (publicationLeadsToRange.current) { publicationLeadsToRange.current = false; event.preventDefault(); return; } const target = [publicationReturnFocus.current, publicationAction.current, lifecycleAction.current].find(node => node?.isConnected && !node.matches(':disabled, [aria-disabled="true"]')); if (target) { event.preventDefault(); target.focus(); } }} key={session.confirmed.revision + ":" + [...scope.permissions].sort().join(",")} scope={scope} id={session.confirmed.id} revision={session.confirmed.revision} reactivation={deactivated && lifecycle ? { name: confirmedName, nextRecordNumber: lifecycle.nextRecordNumber } : undefined} savedAt={"definition" in initial ? formatDateTimeInZone(initial.audit.lastChangedAtUtc, scope.culture, timeZoneId) : undefined} prefixLocked={session.confirmed.prefixLocked} appOnly={appOnly} channels={channels} leavesChannels={appOnly && channels && !!projection?.activeVersion && !projection.activeVersion.appOnly} value={value} dirty={dirty} canSave={editor.canSave && !cooldown.isRunning} accepting={publication.busy} onAccept={(body, checked) => {
    const acceptance = publication.accept(session.confirmed!.id, body, checked);
    setPublicationOpen(false);
    // SA3-A: published only in the app there is nothing to wait for; the notice of the published version follows its status.
    void acceptance.then(receipt => { if (receipt?.state === "Accepted" && active.current) notify({ id: `forms:publication-accepted:${scope.actorId}:${receipt.operationId}`, kind: "success", message: t("publication.accepted", { version: receipt.versionNumber }) }); });
  }} onOpenChange={setPublicationOpen} onSave={() => {
    // With an invalid range the dialog closes without taking the focus back: Save leads it to the marked control.
    publicationLeadsToRange.current = !!invalidRangeQuestion() || readingShown && documentReadingIncomplete(value.draft.documentReading);
    setPublicationOpen(false);
    void operate(editor.save).then(saved => { if (saved && active.current) setPublicationOpen(true); });
  }} onConflict={error => { setPublicationOpen(false); editor.requireReview(error); }} onGoToIssue={goToPublicationIssue} onCompleteTranslation={locatePublicationIssue} /> : null}
  <ConfirmDialog open={(discardOpen || guard.isBlocked) && !frozen && !publicationPending} onOpenChange={open => { setDiscardOpen(open); if (!open) guard.stay(); }} title={t("discardTitle")} description={t("discardDescription")} cancelLabel={t("stay")} confirmLabel={t("discard")} destructive onConfirm={leave} />
  {(guard.isBlocked && publicationPending) || leaveConsulting ? <ConfirmDialog open onOpenChange={() => guard.stay()} title={t("publication.unconfirmed")} description={t("publication.unconfirmedHint")} cancelLabel={t("stay")} confirmLabel={t("publication.consult")} pending={leaveConsulting} pendingLabel={t("publication.consulting")} onConfirm={() => { guard.stay(); setLeaveConsulting(true); void publication.consult().finally(() => { if (active.current) setLeaveConsulting(false); }); }} /> : null}
  {/* Leaving while it saves: the dialog waits with the save, its state in a region with the spinner, not as a description. */}
  {guard.isBlocked && session.phase === "Saving" && !publicationPending ? <Dialog open onOpenChange={() => guard.stay()}><DialogContent aria-describedby={undefined}><DialogHeader><DialogTitle>{t("saving")}</DialogTitle></DialogHeader><div role="status" className="flex items-center gap-2 text-sm"><Spinner decorative /><p>{t("savingLeave")}</p></div><DialogFooter><Button type="button" variant="outline" onClick={() => guard.stay()}>{t("stay")}</Button></DialogFooter></DialogContent></Dialog> : null}
  {guard.isBlocked && frozen && session.phase !== "Saving" && !publicationPending ? <ConfirmDialog open onOpenChange={() => guard.stay()} title={t(reviewRequired ? "reviewTitle" : "uncertain")} description={t(reviewRequired ? "reviewPending" : "busyLeave")} cancelLabel={t("stay")} confirmLabel={t(session.phase === "Unconfirmed" ? "recover" : "review")} onConfirm={() => { guard.stay(); if (session.phase === "Unconfirmed") void operate(editor.recover); else if (reviewRequired) showReview(); }} /> : null}
  <ConfirmDialog focusFallback={removalFocus} open={removeId !== null} onOpenChange={open => { if (!open) setRemoveId(null); }} title={t(removingBlock ? "rows.removeTitle" : "removeTitle")} description={removingBlock ? t("rows.removeDescription", { name: localizedValue(removingBlock.label, contentCulture, value.draft.culture), count: removingBlock.count }) : t("removeDescription")} confirmLabel={t(removingBlock ? "rows.removeAction" : "removeQuestionAction")} destructive onConfirm={() => { if (removeId) removeQuestion(removeId); }} />
  {editor.review ? <DraftReview catalogScope={scope} key={editor.review.definition.revision} value={value} definition={editor.review.definition} culture={scope.culture} auditSummary={t("reviewAudit", { date: formatDateTimeInZone(editor.review.audit.lastChangedAtUtc, scope.culture, timeZoneId), author: editor.review.audit.lastChangedBy?.displayName ?? "—" })} open={reviewOpen} onCloseAutoFocus={event => { event.preventDefault(); [reviewReturnFocus.current, saveButton.current, host.current?.querySelector<HTMLElement>('[data-form-text="name"]')].find(node => node?.isConnected && !node.matches(":disabled"))?.focus(); }} onOpenChange={setReviewOpen} onUseCurrent={editor.useCurrent} onResolve={choices => { setRetainedReview({ value, definition: editor.review!.definition }); editor.resolveReview(choices); }} /> : null}
  </div>;
}
