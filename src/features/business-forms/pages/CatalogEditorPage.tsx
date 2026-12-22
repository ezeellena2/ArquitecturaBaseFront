import { catalogItemProblems, duplicateCatalogTexts, generateMissingCatalogCodes } from "../catalogEditing";
import { indexedValidationIssues } from "../validationPaths";
import { readCatalogFieldFeedback, readCatalogItemUses, type CatalogInvalidFieldRow } from "../api/catalogFieldFeedback";
import { CatalogFieldConversionDialog } from "../components/CatalogFieldConversionDialog";
import { CatalogFieldsDialog } from "../components/CatalogFieldsDialog";
import { CatalogFieldsButton, CatalogFieldsNotice } from "../components/CatalogFieldsNotice";
import { CatalogPresentationSection } from "../components/CatalogPresentationSection";
import { CatalogImportDialog } from "../components/CatalogImportDialog";
import { readAssistantImportQuery, readAssistantImportState, withoutAssistantImport, type AssistantImportSource } from "../assistantImport";
import { useAssistantCatalogImport } from "../hooks/useAssistantCatalogImport";
import { CatalogPreview } from "../components/CatalogPreview";
import { CatalogOptionsActions } from "../components/CatalogOptionsActions";
import { CatalogSortDialog } from "../components/CatalogSortDialog";
import { catalogSortColumnName, catalogSortKind } from "../catalogSort";
import { useCatalogExport } from "../hooks/useCatalogExport";
import { isCatalogValueType, parseCatalogValue, type CatalogValueType } from "../catalogValues";
import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CatalogDeletionDialog } from "../components/CatalogDeletionDialog";
import { ItemFoldersDialog } from "../components/ItemFoldersDialog";
import { ItemIconDialog } from "../components/ItemIconDialog";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { usePagination } from "@/shared/hooks/usePagination";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { useQueryUpdate } from "@/shared/hooks/useQueryUpdate";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Badge } from "@/shared/ui/badge";
import { Banner } from "@/shared/ui/Banner";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { formatDateInZone, formatDateTimeInZone, formatRelativeTime } from "@/shared/lib/dateTime";
import { EmptyState } from "@/shared/ui/EmptyState";
import { InfoTip } from "@/shared/ui/InfoTip";
import { FilterChip } from "@/shared/ui/FilterChip";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { Page } from "@/shared/ui/Page";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Spinner } from "@/shared/ui/Spinner";
import { KeepHeight } from "@/shared/ui/KeepHeight";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import type { CatalogDetail } from "../api/catalogResponse";
import { catalogItemFieldIssues, catalogItemValue, editedFieldIds, pendingFieldTexts } from "../catalogDraft";
import { catalogFieldProblemText, catalogFieldRowReason, catalogStoredValueText, type CatalogFieldDraft, type CatalogFieldType } from "../catalogFields";
import { administrativeName } from "../editorModel";
import { catalogItemChanges, currentCatalogItem, isBlankCatalogItem, sameCatalogItemValue, type CatalogManualItemValue } from "../catalogItemEdits";
import { CatalogItemsDialog } from "../components/CatalogItemsDialog";
import { CatalogReviewDialog } from "../components/CatalogReviewDialog";
import { CatalogManualItemsEditor } from "../components/CatalogManualItemsEditor";
import { CatalogActionsMenu } from "../components/CatalogActionsMenu";
import { catalogDeletionDisabledReason } from "../catalogDeletion";
import { CatalogMetadataFields } from "../components/CatalogMetadataFields";
import { useCatalogDraftEditor, type CatalogReadScope } from "../hooks/useCatalogDraftEditor";
import { catalogActorKey, useCatalogDetail, useCatalogItems, useCatalogLookup, useCatalogOpeningItems } from "../hooks/useCatalogQueries";
import type { CatalogItemsQuery } from "../api/catalogs";
import { folderActorKey } from "../hooks/useFormFolders";
import { catalogFeedFailure, catalogFeedUpdate } from "../catalogOrigin";

import { CatalogFiltersEditorPage } from "./CatalogFiltersEditorPage";

// The rows the server rejected for one field: a type or source change that does not convert (`type`, which opens «Cambiar el
// tipo»), or a narrowed rule, «único» switched on or a restore (`Forms.Catalog.FieldValuesIncompatible`, on that control).
// They stay marked until edited, until the next Save, or until the field they were judged against (`field`) changes again:
// its type, source or state for a conversion, and also its rules for the rest. `showRows` filters the options table to
// them; `totalCount` keeps the unfiltered list's count, so the last option still cannot move down. A field removed in the
// same save has no column in the table: its rows are not offered there, and its message stays in the field's row.
interface FieldErrorRows {
  readonly control: string; readonly field: CatalogFieldDraft; readonly from: CatalogFieldType;
  readonly convertedCount: number; readonly invalidCount: number; readonly rows: readonly CatalogInvalidFieldRow[];
  readonly open: boolean; readonly showRows: boolean; readonly totalCount?: number;
}
// The options modal (B, 2026-10-31): «Agregar opción» opens it on the options added in it, and the pencil or a failed Save on
// the page's options. It edits the draft as it is typed: `added` and the options and deletions as they were when it opened
// (`before`, `deleted`) let «Cancelar» put everything back, and «Listo» drop a new option left empty.
interface ItemsDialogState {
  readonly mode: "new" | "edit"; readonly selectedId: string | null; readonly added: readonly string[];
  readonly before: ReadonlyMap<string, CatalogManualItemValue>; readonly deleted: readonly string[];
}
const conversionKeys = ["isActive", "type", "sourceCatalogId"] as const;
const ruleKeys = [...conversionKeys, "maxLength", "min", "max", "unique"] as const;
const incompatibleControls = ["isActive", "maxLength", "min", "max", "unique"];
// An option has one text control, in the menu language: leaving it touches the option's text in either language, so a
// missing original shows under it too.
const touchedKey = (localId: string, path: string) => localId + "\u0000" + (path.startsWith("text.") ? "text" : path);

export function CatalogEditorPage() {
  const { t, i18n } = useTranslation("forms");
  const { catalogId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const { data: user } = useCurrentUser();
  const scope: CatalogReadScope = { actorId: user?.id ?? null, culture: i18n.language.startsWith("en") ? "en" : "es", permissions: user?.permissions ?? [] };
  const detail = useCatalogDetail(scope, catalogId);
  // The menu language is not part of the owner: changing it keeps the editor and its draft while the detail is read again.
  const detailOwner = JSON.stringify([scope.actorId, catalogId]);
  const canRead = scope.actorId !== null && scope.permissions.includes("formcatalogs.read");
  const [mountedDetail, setMountedDetail] = useState<{ owner: string; detail: CatalogDetail } | null>(null);
  // A permitted metadata refetch never replaces or unmounts the current draft. Losing Read drops the baseline.
  if (!canRead && mountedDetail) setMountedDetail(null);
  else if (canRead && detail.data && mountedDetail?.owner !== detailOwner) setMountedDetail({ owner: detailOwner, detail: detail.data });
  else if (mountedDetail && mountedDetail.owner !== detailOwner) setMountedDetail(null);
  const initial = canRead && mountedDetail?.owner === detailOwner ? mountedDetail.detail : detail.data;
  const defaultPageSize = useSystemPresentation().data?.defaultPageSize;
  const requestedPage = optionPage(Number(searchParams.get("page") ?? 1),
    Number(searchParams.get("pageSize") ?? defaultPageSize ?? 20), searchParams.get("search") ?? undefined);
  const [openingPage, setOpeningPage] = useState({ owner: detailOwner, query: requestedPage });
  if (openingPage.owner !== detailOwner) setOpeningPage({ owner: detailOwner, query: requestedPage });
  const itemQuery = openingPage.owner === detailOwner ? openingPage.query : requestedPage;
  const openingItems = useCatalogOpeningItems(scope,
    (initial?.kind ?? searchParams.get("kind")) === "Filters" ? "" : catalogId, itemQuery);
  const feedbackId = "catalogs:detail:" + useId();
  useEffect(() => () => { dismissNotification(feedbackId); }, [feedbackId]);
  useEffect(() => {
    if (!detail.error) { dismissNotification(feedbackId); return; }
    if (["cancelled", "session", "forbidden"].includes(errorFeedback(detail.error).kind) || detail.error instanceof ApiError && detail.error.status === 404) return;
    notify({ id: feedbackId, kind: "error", message: readErrorMessage(detail.error, t) });
  }, [detail.error, feedbackId, t]);
  if (!user) return <Page title={t("catalogs.title")}><Spinner /></Page>;
  if (!scope.permissions.includes("formcatalogs.read") || detail.error instanceof ApiError && detail.error.status === 403) return <ForbiddenPage title={t("catalogs.title")} />;
  if (catalogId && detail.isPending && !initial) return <Page title={t("catalogs.title")}><Spinner /></Page>;
  if (catalogId && !initial) return <Page title={t("catalogs.title")} backTo={{ to: "/catalogos", label: t("catalogs.title") }}><EmptyState title={t(detail.error instanceof ApiError && detail.error.status === 404 ? "catalogs.notFound" : "catalogs.detailFailed")} action={<Button variant="outline" onClick={() => void detail.refetch()}>{t("common:actions.retry")}</Button>} /></Page>;
  if (!catalogId && !scope.permissions.includes("formcatalogs.manage")) return <ForbiddenPage title={t("catalogs.title")} />;
  if ((initial?.kind ?? searchParams.get("kind")) === "Filters") return <CatalogFiltersEditorPage key={detailOwner} scope={scope} initial={initial} latestDetail={detail.data} onRefreshDetail={() => { void detail.refetch(); }} timeZoneId={user.timeZoneId} />;
  const requestedType = searchParams.get("valueType");
  const valueType = isCatalogValueType(requestedType) ? requestedType : "Text";
  return <ManualCatalogEditor key={JSON.stringify([scope.actorId, catalogId, initial?.valueType ?? valueType])} scope={scope} initial={initial} latestDetail={detail.data} onRefreshDetail={() => { void detail.refetch(); }} valueType={valueType} timeZoneId={user.timeZoneId} defaultPageSize={defaultPageSize} opening={{ query: itemQuery, items: openingItems }} />;
}

function optionPage(page: number, pageSize: number, search?: string): CatalogItemsQuery {
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 100 ? pageSize : 20,
    sort: "position", search,
  };
}

function ManualCatalogEditor({ scope, initial, latestDetail, onRefreshDetail, valueType, timeZoneId, defaultPageSize, opening }: {
  scope: CatalogReadScope; initial?: CatalogDetail; latestDetail?: CatalogDetail; onRefreshDetail?: () => void;
  valueType: CatalogValueType; timeZoneId: string; defaultPageSize?: number;
  opening: { query: CatalogItemsQuery; items: ReturnType<typeof useCatalogOpeningItems> };
}) {
  const { t } = useTranslation("forms");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const editor = useCatalogDraftEditor(scope, initial, "Manual", valueType);
  // No language selector: the texts are edited in the menu language, which is the original of a new catalog. Changing the
  // menu language keeps the draft and shows its other translation.
  const culture = scope.culture;
  const original = initial?.originalCulture ?? scope.culture;
  const [itemsDialog, setItemsDialog] = useState<ItemsDialogState | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardProposalOpen, setDiscardProposalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // «Ordenar por…» (OR1-A) mounts its dialog while it is open.
  const [sortOpen, setSortOpen] = useState(false);
  // «Carpetas…» and «Borrar» of ⋮ (AC1-A, CP2-A, BC1-A) mount their dialogs while open; closing them gives the focus back to ⋮.
  const [foldersOpen, setFoldersOpen] = useState(false);
  // The icon saves at once, outside the draft.
  const [iconOpen, setIconOpen] = useState(false);
  const [savedIcon, setSavedIcon] = useState<string | null>();
  const [deleting, setDeleting] = useState<{ revision: number; itemsCount: number | null } | null>(null);
  const actionsTrigger = useRef<HTMLButtonElement>(null);
  // The fields modal, opened from «Campos» or, on a field with an error, from «Revisar».
  const [fieldsDialog, setFieldsDialog] = useState<{ fieldId: string | null } | null>(null);
  // The control of «Opciones» that opened «Importar» or «Ordenar por…»: closing the dialog gives it the focus back.
  const optionsDialogFocus = useRef<HTMLButtonElement>(null);
  const [handledValidation, setHandledValidation] = useState<unknown>(null);
  const [errorRows, setErrorRows] = useState<FieldErrorRows | null>(null);
  // The options that were in the draft when Save was tried, and the controls left (`touchedKey`): where an empty value shows.
  const [attempted, setAttempted] = useState<ReadonlySet<string>>(() => new Set());
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  // A new error of the server marks fields: the first one takes the focus, which also scrolls it into view under the sticky header.
  const [focusMarked, setFocusMarked] = useState<object | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const active = useRef(true);
  const feedbackId = "catalogs:editor:" + useId();
  // «Listo» of the fields warns that new fields take values once saved; saving or leaving the page takes it away.
  const fieldsNoticeId = "catalogs:fields:" + useId();
  const pagination = usePagination(defaultPageSize, true);
  const draft = editor.draft;
  const exported = useCatalogExport(scope, draft?.id ?? null);
  const pageQuery = optionPage(pagination.page, pagination.pageSize, pagination.search);
  const { page, pageSize } = pageQuery;
  const rowFilter = errorRows?.showRows ? errorRows.rows.map(row => row.itemId) : null;
  const matchesOpening = !rowFilter && !!draft?.id && draft.revision === initial?.revision
    && page === opening.query.page && pageSize === opening.query.pageSize && pageQuery.search === opening.query.search;
  const reuseOpening = matchesOpening && (opening.items.isFetching || opening.items.data?.catalogRevision === draft?.revision);
  const revisionItems = useCatalogItems(scope, reuseOpening ? "" : draft?.id ?? "", draft?.revision ?? null,
    rowFilter ? { page: 1, pageSize: 50, sort: "position", ids: rowFilter } : pageQuery);
  const items = reuseOpening ? opening.items : revisionItems;
  const loadItems = editor.loadItems;
  useEffect(() => { if (items.data) loadItems(items.data.items, draft?.revision ?? null); }, [items.data, loadItems, draft?.revision]);
  useEffect(() => { active.current = true; return () => { active.current = false; dismissNotification(feedbackId); dismissNotification(fieldsNoticeId); }; }, [feedbackId, fieldsNoticeId]);
  const guard = useUnsavedChangesGuard(editor.dirty || editor.busy, { queryKeys: ["kind", "valueType"] });
  const canManage = scope.permissions.includes("formcatalogs.manage") && (initial?.kind ?? "Manual") === "Manual";
  // IA2 and IA4: the import of a proposal's spreadsheet opens by itself once per load, only for whoever manages the catalog: from
  // the card's navigation state, from WhatsApp's link (whose parameters then leave the address, without a new entry) or from the
  // import still pending in a catalog created from a proposal. The state leaves too, so reloading does not open it again.
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const updateQuery = useQueryUpdate();
  const [assistantImport, setAssistantImport] = useState<AssistantImportSource | null>(null);
  const [assistantOpened, setAssistantOpened] = useState(false);
  const requested = readAssistantImportState(location.state) ?? readAssistantImportQuery(searchParams);
  const pendingImport = useAssistantCatalogImport(scope, draft?.id ?? null, canManage && !assistantOpened && !requested);
  const assistantSource = assistantOpened || !draft?.id ? null : requested ?? pendingImport.data ?? null;
  if (assistantSource) { setAssistantOpened(true); if (canManage) { setAssistantImport(assistantSource); setImportOpen(true); } }
  // Once taken, the import leaves the state and the address, again if another write of the query string brings it back.
  useEffect(() => {
    if (!assistantOpened) return;
    if (readAssistantImportState(location.state)) void navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: withoutAssistantImport(location.state) });
    else if (readAssistantImportQuery(searchParams)) updateQuery({ pedido: undefined, propuesta: undefined });
  }, [assistantOpened, location, searchParams, navigate, updateQuery]);
  // An External catalog (CA1) is kept by its module: it opens like a Manual one, read-only, without adding or importing options.
  const readOnly = !editor.canSave || !canManage;
  const feedUpdate = initial?.kind === "External" ? catalogFeedUpdate(initial.feed) : null;
  const feedFailure = initial?.kind === "External" ? catalogFeedFailure(initial.feed) : null;
  // «Completar con …» (CA1): offered in the options modal of a catalog a registry completes, for whoever manages it. A registry
  // names its catalog by the stable key a standard gave it, so a catalog whose key is its own id is never asked about.
  const stableKey = !!initial && initial.key !== initial.id.replaceAll("-", "").toLowerCase();
  const lookup = useCatalogLookup(scope, canManage && stableKey ? draft?.id ?? "" : "");
  const lookupOffer = lookup.data && draft?.id ? { catalogId: draft.id, name: administrativeName(lookup.data.name, culture), fieldId: lookup.data.fieldId } : undefined;
  const fields = editor.error instanceof ApiError ? editor.error.errors ?? {} : {};
  const fieldFeedback = editor.error instanceof ApiError ? readCatalogFieldFeedback(editor.error.problem) : null;
  const changedItems = draft ? catalogItemChanges(draft.items) : [];
  const yesNo = { yes: t("catalogs.presentation.yes"), no: t("catalogs.presentation.no") };
  const itemErrors: Record<string, Record<string, readonly string[]>> = {};
  const itemErrorPaths: string[] = [];
  for (const issue of indexedValidationIssues(changedItems, fields, "items")) {
    (itemErrors[issue.localId] ??= {})[issue.relativePath] = issue.messages;
    itemErrorPaths.push(issue.path);
  }
  // The server refuses to delete the first marked option something uses (`deleteItemIds[i]`) and says what uses it.
  const deleteErrors: Record<string, string> = {};
  draft?.deleteItems.forEach((itemId, index) => {
    const path = "deleteItemIds[" + index + "]", message = fields[path];
    itemErrorPaths.push(path);
    if (!message) return;
    const uses = readCatalogItemUses(editor.error instanceof ApiError ? editor.error.problem : null);
    deleteErrors[itemId] = uses ? t("catalogs.items.inUse", { uses: new Intl.ListFormat(culture, { type: "conjunction" }).format(uses.map(use => t("catalogs.items.uses." + use))) }) : message.join(" ");
  });
  const definitionErrors: Record<string, Record<string, readonly string[]>> = {};
  const definitionErrorPaths: string[] = [];
  for (const issue of indexedValidationIssues(draft?.fields ?? [], fields, "fields")) {
    (definitionErrors[issue.localId] ??= {})[issue.relativePath] = issue.messages;
    definitionErrorPaths.push(issue.path);
  }
  const knownItems = draft ? [...Object.values(draft.items.originals).map(item => currentCatalogItem(draft.items, item)), ...changedItems.filter(item => item.itemId === null)] : [];
  // Opening the options modal keeps the options as they are, for «Cancelar». A failed Save opens it while rendering.
  const openItems = (mode: ItemsDialogState["mode"], selectedId: string | null, added: readonly string[] = []) =>
    setItemsDialog({ mode, selectedId, added, before: new Map(knownItems.map(item => [item.localId, item])), deleted: draft?.deleteItems ?? [] });
  const itemWarnings: Record<string, string> = {};
  // What the editor finds wrong in the options before saving. An empty control (`required`) is marked only after Save was
  // tried with that option in the draft or after leaving that control; the rest show while typing.
  const itemProblems: { localId: string; path: string; required: boolean; message: string }[] = [];
  for (const issue of catalogItemProblems(knownItems, original)) {
    const key = issue.kind === "duplicateCode" ? issue.otherPosition ? "duplicateCode" : "duplicateCodeNew" : issue.kind;
    itemProblems.push({ localId: issue.localId, path: issue.field, required: issue.kind === "required", message: t("catalogs.items." + key, { row: issue.otherPosition }) });
  }
  for (const [localId, duplicate] of Object.entries(duplicateCatalogTexts(knownItems, culture))) itemWarnings[localId] = t("catalogs.items." + (duplicate ? "duplicateText" : "duplicateTextNew"), { row: duplicate });
  if (draft) for (const item of changedItems) {
    const parsed = parseCatalogValue(draft.valueType, item.value, draft.culture);
    if (!parsed.valid) itemProblems.push({ localId: item.localId, path: "value", required: parsed.reason === "required", message: t("catalogs.valueType." + parsed.reason) });
    for (const issue of catalogItemFieldIssues(draft, item)) {
      const field = draft.fields.find(field => field.id === issue.fieldId)!;
      itemProblems.push({ localId: item.localId, path: "fields." + issue.fieldId, required: issue.reason === "required", message: catalogFieldProblemText(t, field, item.fields?.[issue.fieldId] ?? null, issue.reason, draft.culture) });
    }
  }
  for (const problem of itemProblems) if (!problem.required || attempted.has(problem.localId) || touched.has(touchedKey(problem.localId, problem.path))) (itemErrors[problem.localId] ??= {})[problem.path] = [problem.message];
  const errorField = errorRows ? draft?.fields.find(field => field.localId === errorRows.field.localId) : undefined;
  if (errorRows && (!errorField || (errorRows.control === "type" ? conversionKeys : ruleKeys).some(key => errorField[key] !== errorRows.field[key]))) setErrorRows(null);
  if (draft && errorRows && errorField?.id) {
    const fieldId = errorField.id;
    // A row comes with the stored value; its line quotes what the cell shows: the option's text, or the value with the shared
    // format of the type it was stored in (the previous one in a type change).
    const storedType = errorRows.control === "type" ? errorRows.from : errorField.type;
    for (const row of errorRows.rows) {
      const original = draft.items.originals["item:" + row.itemId];
      if (original && editedFieldIds(draft, currentCatalogItem(draft.items, original)).includes(fieldId)) continue;
      const texts = (original ?? items.data?.items.find(item => item.id === row.itemId))?.fieldTexts?.[fieldId];
      const value = storedType === "catalog" && texts ? administrativeName(texts, culture) : catalogStoredValueText(storedType, row.value, draft.culture, yesNo);
      (itemErrors[row.itemId] ??= {})["fields." + fieldId] ??= [catalogFieldProblemText(t, errorField, value, catalogFieldRowReason(errorRows.control, errorField, row.reason), draft.culture)];
    }
  }
  const itemErrorPathsStamp = JSON.stringify([...itemErrorPaths, ...definitionErrorPaths]);
  const currentName = administrativeName(draft?.name, scope.culture) || t("catalogs.new");
  useBreadcrumbLeaf(currentName);
  // A Manual proposal (IA2) is edited like any Manual catalog and approved or discarded here, as H4 on its page.
  const proposal = draft?.proposal ?? null;
  const pendingProposal = proposal?.state === "Pending";
  const approveProposal = async () => {
    const approved = await editor.approveManualProposal();
    if (active.current && approved) notify({ id: feedbackId, kind: "success", message: t("catalogs.proposal.approved") });
  };
  const discardProposal = async () => {
    const discarded = await editor.discardProposal();
    if (!active.current) return;
    // The confirmation waits open while it works (LC1-A) and closes with the answer, also when it failed.
    setDiscardProposalOpen(false);
    if (discarded) notify({ id: feedbackId, kind: "success", message: t("catalogs.proposal.discarded") });
  };
  useEffect(() => {
    const error = editor.error ?? items.error;
    if (!error) { dismissNotification(feedbackId); return; }
    const feedback = errorFeedback(error, { writing: !!editor.error, fields: ["name.es", "name.en", "description.es", "description.en", "fields", "presentation", "presentation.title", "presentation.description", ...JSON.parse(itemErrorPathsStamp) as string[]], conflictCodes: ["Forms.Catalog.RevisionConflict"] });
    if (["cancelled", "session", "forbidden", "fields", "conflict"].includes(feedback.kind)) return;
    notify({ id: feedbackId, kind: "error", message: editor.error ? operationalErrorMessage(error, t, "save") : readErrorMessage(error, t) });
  }, [editor.error, items.error, feedbackId, t, itemErrorPathsStamp]);
  if (editor.error !== handledValidation) {
    setHandledValidation(editor.error);
    const code = editor.error instanceof ApiError ? editor.error.code : null;
    const controls = code === "Forms.Catalog.FieldTypeNotConvertible" ? ["type"] : code === "Forms.Catalog.FieldValuesIncompatible" ? incompatibleControls : [];
    const failed = draft?.fields.flatMap(field => controls.filter(control => definitionErrors[field.localId]?.[control]).map(control => ({ field, control })))[0];
    const savedType = draft?.savedFields.find(field => field.id === failed?.field.id)?.type;
    if (fieldFeedback?.invalidRows?.length && failed && savedType)
      setErrorRows({ control: failed.control, field: failed.field, from: savedType, convertedCount: fieldFeedback.convertedCount ?? 0, invalidCount: fieldFeedback.invalidCount ?? fieldFeedback.invalidRows.length, rows: fieldFeedback.invalidRows, open: failed.control === "type", showRows: false });
    // Only a new error opens its option. Any edit clears the error, and by then the server rows already mark options:
    // opening one of them would take the focus from where the person types.
    const invalidItem = editor.error ? changedItems.find(item => itemErrors[item.localId]) : undefined;
    // The option opens in the options modal, which puts the cursor in its first marked control.
    if (invalidItem) openItems("edit", invalidItem.localId);
    // «Cambiar el tipo» opens over the page and takes the focus itself.
    const opensDialog = !!fieldFeedback?.invalidRows?.length && !!failed && !!savedType && failed.control === "type";
    if (editor.error instanceof ApiError && Object.keys(editor.error.errors ?? {}).length && !opensDialog && !invalidItem) setFocusMarked({});
  }
  const save = async () => {
    if (!editor.canSave) return;
    if (itemProblems.length) {
      // Trying to save marks what is empty in every option of the draft, which then validates as it is corrected, and opens
      // the first option with a problem in the options modal, which puts the cursor in the first control it marks. Nothing is sent.
      setAttempted(new Set(knownItems.map(item => item.localId)));
      const failing = new Set(itemProblems.map(problem => problem.localId));
      openItems("edit", [...changedItems, ...knownItems].find(item => failing.has(item.localId))!.localId);
      return;
    }
    setErrorRows(null);
    const saved = await editor.save();
    if (!saved || !active.current) return;
    setAttempted(new Set()); setTouched(new Set());
    setItemsDialog(null);
    dismissNotification(fieldsNoticeId);
    notify({ id: feedbackId, kind: "success", message: t("catalogs.saved") });
    if (!initial) { guard.allowNextNavigation(); void navigate("/catalogos/" + saved.catalog.id, { replace: true }); }
  };
  const newItem = () => {
    const localId = crypto.randomUUID();
    editor.changeItem({ localId, itemId: null, label: { es: null, en: null }, detail: { es: null, en: null }, code: "", value: null, isActive: true, position: null });
    return localId;
  };
  const addItem = () => {
    if (!editor.canSave || !draft) return;
    const localId = newItem();
    openItems("new", localId, [localId]);
  };
  const addDialogItem = () => {
    if (!editor.canSave || !itemsDialog) return;
    const localId = newItem();
    setItemsDialog({ ...itemsDialog, selectedId: localId, added: [...itemsDialog.added, localId] });
  };
  // «Cancelar» puts back what changed while the modal was open: what was added leaves, and what was edited or removed returns.
  const cancelItems = () => {
    if (!itemsDialog) return;
    const current = new Map(knownItems.map(item => [item.localId, item]));
    for (const localId of itemsDialog.added) editor.discardItem(localId);
    for (const [localId, before] of itemsDialog.before) {
      const now = current.get(localId);
      if (now ? !sameCatalogItemValue(before, now) : before.itemId === null) editor.changeItem(before);
    }
    for (const itemId of draft?.deleteItems ?? []) if (!itemsDialog.deleted.includes(itemId)) editor.changeItemDeletion(itemId, false);
    for (const itemId of itemsDialog.deleted) if (!draft?.deleteItems.includes(itemId)) editor.changeItemDeletion(itemId, true);
    setItemsDialog(null);
  };
  // «Listo» keeps everything except a new option nobody wrote in, as «Campos» does with an untouched field.
  const finishItems = () => {
    if (!itemsDialog) return;
    for (const item of changedItems) if (itemsDialog.added.includes(item.localId) && isBlankCatalogItem(item)) editor.discardItem(item.localId);
    setItemsDialog(null);
  };
  const touch = (localId: string, path: string) => setTouched(current => current.has(touchedKey(localId, path)) ? current : new Set(current).add(touchedKey(localId, path)));
  const generateCodes = () => generateMissingCatalogCodes(knownItems, culture).forEach((item, index) => { if (knownItems[index]!.code !== item.code) editor.changeItem(item); });
  const generateCode = (localId: string) => generateMissingCatalogCodes(knownItems, culture).filter(item => item.localId === localId).forEach(editor.changeItem);
  const rowItems = draft ? [...(items.data?.items ?? []).map(item => currentCatalogItem(draft.items, catalogItemValue(item, draft.valueType, draft.culture, draft.savedFields))), ...catalogItemChanges(draft.items).filter(item => item.itemId === null)] : [];
  // The options of another revision (the one just saved, imported or adopted) are not shown as its baseline: until they arrive,
  // what shows them (the presentation, the preview and the options) waits empty or with a spinner. Those blocks keep the height
  // they had, so the screen does not shrink and the scroll stays where it was.
  const waitingForOptions = !!draft?.id && items.isPending;
  // While a type change is pending, an unedited option or yes/no keeps what it showed: in the table, its editor and the preview.
  const pendingTexts = draft ? Object.fromEntries([...rowItems, ...changedItems].map(item => [item.localId, pendingFieldTexts(draft, item, culture, yesNo)])) : {};
  // The options modal lists what was added in it or, for the pencil and a failed Save, the page's options, plus the option a
  // failed Save opened when it is on another page.
  const dialogItems = !itemsDialog ? [] : itemsDialog.mode === "new" ? itemsDialog.added.flatMap(localId => changedItems.filter(item => item.localId === localId))
    : [...rowItems, ...knownItems.filter(item => item.localId === itemsDialog.selectedId && !rowItems.some(row => row.localId === item.localId))];
  const pageRange = items.data?.totalCount ? t("common:pagination.range", { from: (items.data.page - 1) * items.data.pageSize + 1, to: Math.min(items.data.page * items.data.pageSize, items.data.totalCount), total: items.data.totalCount }) : undefined;
  // The catalog's languages, as the server counts them: the original and the other one once the name has it.
  const catalogCultures = (["es", "en"] as const).filter(language => language === original || !!draft?.name[language]?.trim());
  // After the option or the field with the error opens (and the option editor puts the cursor in Texto), as in the form editor.
  useEffect(() => {
    if (!focusMarked) return;
    const frame = requestAnimationFrame(() => { if (active.current) host.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(); });
    return () => cancelAnimationFrame(frame);
  }, [focusMarked]);
  // Each wait shows on the control that started it (LC1-A): the gerund on Save and on Reread, the spinner where the result goes.
  const saving = editor.working === "save", rereading = editor.working === "readCurrent";
  const hideErrorRows = () => setErrorRows(current => current && { ...current, showRows: false });
  const showErrorRows = () => { setErrorRows(current => current && { ...current, open: false, showRows: true, totalCount: items.data?.totalCount }); };
  // Removing the chip goes back to the list, also when reading only the rows with errors failed.
  const errorRowsChip = rowFilter ? <FilterChip removeLabel={t("catalogs.items.clearErrorRows")} onRemove={hideErrorRows}>{t("catalogs.items.errorRows", { count: rowFilter.length })}</FilterChip> : null;
  if (!draft || [editor.error, items.error, exported.error].some(error => error instanceof ApiError && error.status === 403)) return <ForbiddenPage title={t("catalogs.title")} />;
  // OR1-A: the pending order names its column as the table's header does and its direction in the words of the column's data.
  const sortNotice = draft.sort ? t("catalogs.actions.sortPending", { column: catalogSortColumnName(draft.sort, draft.fields, culture, { text: t("catalogs.items.text"), code: t("catalogs.items.code") }),
    order: t("common:sort." + catalogSortKind(draft.sort.column, draft.fields) + (draft.sort.descending ? ".descPhrase" : ".ascPhrase")) }) : null;
  const confirmed = editor.confirmed ?? initial;
  const deletion = latestDetail?.revision === confirmed?.revision ? latestDetail?.deletion ?? confirmed?.deletion : confirmed?.deletion;
  return <Page title={currentName} backTo={{ to: "/catalogos", label: t("catalogs.title") }} status={<span className="text-xs text-[var(--color-content-muted)]">{initial?.usageCount !== null && initial?.usageCount !== undefined ? <>{t("catalogs.usageHeader", { count: initial.usageCount })} · </> : null}{pendingProposal ? <Badge variant="outline" className="border-[var(--color-warning)] text-[var(--color-warning-700)]">{t("catalogs.proposal.title")}</Badge>
      : feedUpdate ? <>{t(feedUpdate.recent ? "catalogs.feed.updatedAgo" : "catalogs.feed.updatedOn", { when: feedUpdate.recent ? formatRelativeTime(feedUpdate.at, scope.culture) : formatDateInZone(feedUpdate.at, scope.culture, timeZoneId) })}<InfoTip label={t("catalogs.feed.help")} text={t("catalogs.feed.helpText")} /></>
      : t(draft.isActive ? "catalogs.state.Active" : "catalogs.state.Inactive")}</span>}
    actions={canManage ? <>{pendingProposal ? <Button variant="outline" disabled={!editor.canSave} onClick={() => setDiscardProposalOpen(true)}>{t("catalogs.proposal.discard")}</Button> : null}<Button variant="outline" disabled={editor.busy} onClick={() => setDiscardOpen(true)}>{t("discard")}</Button><Button variant={pendingProposal ? "outline" : "default"} pending={saving} disabled={readOnly || !editor.dirty} onClick={() => void save()}>{t(saving ? "saving" : "common:actions.save")}</Button>
      {pendingProposal ? <DisabledReason reason={editor.dirty ? t("catalogs.proposal.saveFirst") : null}><Button pending={editor.working === "approveProposal"} disabled={!editor.canSave || editor.dirty} onClick={() => void approveProposal()}>{t(editor.working === "approveProposal" ? "catalogs.proposal.approving" : "catalogs.proposal.approve")}</Button></DisabledReason> : null}
      {/* AC1-A, BC1-A: the folders, deactivating or reactivating, and deleting are in ⋮ after the task of the editor. */}
      <CatalogActionsMenu triggerRef={actionsTrigger} onFolders={draft.id && !pendingProposal ? () => setFoldersOpen(true) : undefined} onIcon={draft.id && !pendingProposal ? () => setIconOpen(true) : undefined}
        state={draft.id && (!proposal || proposal.state === "Approved") ? { isActive: draft.isActive, disabled: !editor.canSave, onChange: isActive => editor.changeMetadata({ isActive }) } : undefined}
        deletion={draft.id && (!proposal || proposal.state === "Approved") && deletion ? { disabled: !editor.canSave, disabledReason: catalogDeletionDisabledReason(t, deletion), onDelete: () => { if (deletion.canDelete) setDeleting({ revision: deletion.revision, itemsCount: deletion.itemsCount }); } } : undefined} /></> : undefined}>
    <div ref={host} className="flex flex-col gap-4">
      {/* CA1: the last update of an External catalog failed. It is a lasting condition, so a notice on the page and not a toast. */}
      {feedFailure ? <Banner tone="warning"><strong>{t("catalogs.feed.failedTitle")}.</strong>{" "}{feedFailure.unavailable ? <>{t("catalogs.feed.unavailable")}{" "}</> : null}{feedFailure.copyAt ? t("catalogs.feed.keepsCopy", { date: formatDateInZone(feedFailure.copyAt, scope.culture, timeZoneId) }) : t("catalogs.feed.retrying")}</Banner> : null}
      {proposal ? <Banner>{/* EP1-A (2026-11-06): a pending proposal is the label of the header; the notice says who asked for it and when. */}{!pendingProposal ? <><strong>{t("catalogs.proposal.states." + proposal.state)}.</strong>{" "}</> : null}{t(proposal.requestedIn === "app" ? "catalogs.proposal.requestedInApp" : "catalogs.proposal.requested", { name: proposal.requestedBy.displayName ?? t("responses.unknownPerson"), date: formatDateTimeInZone(proposal.requestedAtUtc, scope.culture, timeZoneId) })}{" "}{!pendingProposal && proposal.decidedBy && proposal.decidedAtUtc ? t("catalogs.proposal.decided", { name: proposal.decidedBy.displayName ?? t("responses.unknownPerson"), date: formatDateTimeInZone(proposal.decidedAtUtc, scope.culture, timeZoneId) }) : null}</Banner> : null}
      {editor.requiresReview ? <Surface title={t("catalogs.review.title")} padded actions={<Button variant="outline" disabled={editor.busy} onClick={() => setReviewOpen(true)}>{t("common:actions.review")}</Button>}><p className="text-sm">{t("catalogs.review.required")}</p></Surface> : null}
      <KeepHeight keep={waitingForOptions}><div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]"><div className="flex min-w-0 flex-col gap-4"><CatalogMetadataFields valueType={draft.valueType} name={draft.name} description={draft.description} culture={culture} original={original} origin={initial?.kind ?? "Manual"} canManage={canManage} busy={readOnly} errors={fields} onChange={editor.changeMetadata} /><CatalogPresentationSection value={draft.presentation} fields={draft.fields} items={rowItems} valueType={draft.valueType} culture={culture} cultures={catalogCultures} readOnly={readOnly} errors={fields} inputCulture={draft.culture} pendingTexts={pendingTexts} check={!editor.dirty ? (editor.confirmed ?? initial)?.presentationCheck : undefined} onChange={editor.changePresentation} /></div><div className="xl:self-stretch xl:contain-size"><CatalogPreview items={rowItems} fields={draft.fields} presentation={draft.presentation} valueType={draft.valueType} inputCulture={draft.culture} pendingTexts={pendingTexts} name={currentName} culture={culture} /></div></div></KeepHeight>
      {sortNotice ? <Surface padded><div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm">{sortNotice}</p><Button variant="outline" disabled={readOnly} onClick={() => editor.changeSort(null)}>{t("catalogs.actions.clearSort")}</Button></div></Surface> : null}
      {draft.moves.length ? <Surface padded><div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm">{t("catalogs.items.movesPending", { count: draft.moves.length })}</p><Button variant="outline" disabled={readOnly} onClick={editor.clearMoves}>{t("catalogs.items.clearMoves")}</Button></div></Surface> : null}
      <KeepHeight keep={waitingForOptions}>{waitingForOptions ? <Surface padded><Spinner /></Surface> : items.error && !items.data ? <>{errorRowsChip ? <div>{errorRowsChip}</div> : null}<EmptyState title={t("catalogs.items.loadFailed")} action={<Button variant="outline" onClick={() => void items.refetch()}>{t("common:actions.retry")}</Button>} /></> : <CatalogManualItemsEditor fields={draft.fields} scope={scope} sortPending={draft.sort !== null} warnings={itemWarnings} pendingTexts={pendingTexts} notice={<CatalogFieldsNotice fields={draft.fields} errors={definitionErrors} feedback={fieldFeedback} rootErrors={fields.fields} culture={culture} errorRows={errorRows && errorRows.control !== "type" && !errorRows.showRows && errorField?.isActive ? { count: errorRows.rows.length, onShow: showErrorRows } : undefined} onReview={fieldId => setFieldsDialog({ fieldId })} />}
        actions={<><CatalogFieldsButton fields={draft.fields} errors={definitionErrors} canManage={canManage} onOpen={() => setFieldsDialog({ fieldId: null })} /><CatalogOptionsActions canManage={canManage} busy={readOnly && canManage} saved={!!draft.id} importDisabledReason={!draft.id ? t("catalogs.actions.saveFirst") : editor.dirty ? t("catalogs.actions.saveChangesFirst") : null} hasPendingMoves={draft.moves.length > 0} dialogOpen={importOpen || sortOpen} focusRef={optionsDialogFocus} downloading={exported.working} onImport={() => setImportOpen(true)} onExport={template => void exported.download(template)} onSort={() => setSortOpen(true)} onGenerateCodes={generateCodes} /></>} valueType={draft.valueType} items={rowItems} errors={itemErrors} culture={culture} original={original} canManage={canManage} busy={readOnly} refreshing={items.isPlaceholderData} hasPendingMoves={draft.moves.length > 0} onEdit={item => openItems("edit", item.localId)} onChange={editor.changeItem} onFieldBlur={touch} onAdd={addItem} onRemove={item => editor.discardItem(item.localId)}
        deletedItemIds={draft.deleteItems} deleteErrors={deleteErrors} onDelete={item => { if (item.itemId) editor.changeItemDeletion(item.itemId, true); }} onRestore={item => { if (item.itemId) editor.changeItemDeletion(item.itemId, false); }} onMove={(item, direction) => { if (item.itemId) editor.changeMove(item.itemId, direction === -1 ? "up" : "down"); }}
        filters={draft.id ? <><div className="p-4"><SearchInput label={t("catalogs.items.search")} value={pagination.search ?? ""} onChange={search => { hideErrorRows(); pagination.setSearch(search); }} /></div>{errorRowsChip}</> : undefined}
        pagination={rowFilter ? undefined : items.data} totalCount={rowFilter ? errorRows?.totalCount : undefined} onPageChange={next => pagination.setPage(next)} onPageSizeChange={next => pagination.setPageSize(next)} />}</KeepHeight>
    </div>
    {fieldsDialog ? <CatalogFieldsDialog catalogName={currentName} fields={draft.fields} presentation={draft.presentation} culture={culture} original={original} scope={scope} readOnly={readOnly} confirmedRemovals={draft.confirmFieldRemovals} errors={definitionErrors} feedback={fieldFeedback} initialFieldId={fieldsDialog.fieldId} noticeId={fieldsNoticeId} onApply={editor.changeFields} onClose={() => setFieldsDialog(null)} /> : null}
    {itemsDialog ? <CatalogItemsDialog catalogName={currentName} mode={itemsDialog.mode} items={dialogItems} selectedId={itemsDialog.selectedId} totalCount={(editor.confirmed ?? initial)?.itemsCount ?? items.data?.totalCount ?? 0} range={pageRange}
      culture={culture} original={original} valueType={draft.valueType} fields={draft.fields} scope={scope} readOnly={readOnly} errors={itemErrors} warnings={itemWarnings} pendingTexts={pendingTexts} deletedItemIds={draft.deleteItems} deleteErrors={deleteErrors} lookup={lookupOffer}
      onSelect={selectedId => setItemsDialog({ ...itemsDialog, selectedId })} onChange={editor.changeItem} onFieldBlur={touch} onGenerateCode={canManage ? item => generateCode(item.localId) : undefined}
      onAdd={addDialogItem} onRemove={item => editor.discardItem(item.localId)} onDelete={item => { if (item.itemId) editor.changeItemDeletion(item.itemId, true); }} onRestore={item => { if (item.itemId) editor.changeItemDeletion(item.itemId, false); }}
      onDone={finishItems} onCancel={cancelItems} /> : null}
    {importOpen && draft.id && canManage ? <CatalogImportDialog scope={scope} catalog={editor.confirmed ?? initial!} timeZoneId={timeZoneId} focusFallback={optionsDialogFocus} assistant={assistantImport} onClose={() => { setImportOpen(false); setAssistantImport(null); }} onObserved={editor.observeCatalog} onApplied={catalog => { editor.observeCatalog(catalog); setItemsDialog(null); }} onTemplate={() => void exported.download(true)} downloadingTemplate={exported.working === "template"} /> : null}
    {sortOpen && draft.id && canManage ? <CatalogSortDialog fields={draft.fields} culture={culture} value={draft.sort} focusFallback={optionsDialogFocus} onApply={editor.changeSort} onClose={() => setSortOpen(false)} /> : null}
    {errorRows?.open && errorField ? <CatalogFieldConversionDialog name={administrativeName(errorField.name, culture) || t("catalogs.fields.new")} from={errorRows.from} field={errorField} culture={draft.culture} convertedCount={errorRows.convertedCount} invalidCount={errorRows.invalidCount} rows={errorRows.rows} onClose={() => setErrorRows(current => current && { ...current, open: false })} onShowRows={errorField.isActive ? showErrorRows : undefined} /> : null}
    <ConfirmDialog open={discardOpen || guard.isBlocked} onOpenChange={open => { if (!open) { setDiscardOpen(false); guard.stay(); } }} title={t("discardTitle")} description={t("discardDescription")} confirmLabel={t("discard")} cancelLabel={t("stay")} destructive onConfirm={() => { if (guard.isBlocked) guard.leave(); else { guard.allowNextNavigation(); void navigate("/catalogos"); } }} />
    <CatalogReviewDialog open={reviewOpen} onOpenChange={setReviewOpen} culture={culture} mine={{ name: draft.name, description: draft.description }} current={editor.current ? { name: editor.current.name, description: editor.current.description } : null}
      rereading={rereading} busy={editor.busy} canReread={!!draft.id} onReread={() => void editor.readCurrent()} onAdopt={() => { editor.adoptCurrent(); setErrorRows(null); setAttempted(new Set()); setTouched(new Set()); setItemsDialog(null); }} />
    <ConfirmDialog open={discardProposalOpen} onOpenChange={setDiscardProposalOpen} title={t("catalogs.proposal.discardTitle")} description={t("catalogs.proposal.discardHint")} confirmLabel={t("catalogs.proposal.discard")} pending={editor.working === "discardProposal"} pendingLabel={t("catalogs.proposal.discarding")} destructive onConfirm={() => void discardProposal()} />
    {foldersOpen && canManage && draft.id && !pendingProposal ? <ItemFoldersDialog kind="catalogs" id={draft.id} name={currentName} focusFallback={actionsTrigger} onClose={() => setFoldersOpen(false)} /> : null}
    {iconOpen && canManage && draft.id && !pendingProposal ? <ItemIconDialog kind="catalogs" id={draft.id} name={currentName} icon={savedIcon === undefined ? latestDetail?.icon ?? initial?.icon ?? null : savedIcon} onSaved={setSavedIcon} focusFallback={actionsTrigger} onClose={() => setIconOpen(false)} /> : null}
    {deleting && canManage && draft.id ? <CatalogDeletionDialog id={draft.id} name={currentName} revision={deleting.revision} itemsCount={deleting.itemsCount} scope={scope} focusFallback={actionsTrigger} onChanged={onRefreshDetail}
      onDeleted={() => { void queryClient.invalidateQueries({ queryKey: catalogActorKey(scope.actorId) }); void queryClient.invalidateQueries({ queryKey: folderActorKey(scope.actorId) }); guard.allowNextNavigation(); void navigate("/catalogos"); }}
      onClose={() => setDeleting(null)} /> : null}
  </Page>;
}
