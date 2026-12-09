import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { Button } from "@/shared/ui/button";
import { CollapsibleSection } from "@/shared/ui/CollapsibleSection";
import { DataList } from "@/shared/ui/DataList";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FormField } from "@/shared/ui/FormField";
import { Picker } from "@/shared/ui/Picker";
import { Spinner } from "@/shared/ui/Spinner";
import { AlertTriangleIcon, CheckIcon } from "@/shared/ui/icons";
import { cn } from "@/shared/lib/utils";
import type { RecipientMaximum } from "../api/recipientPreview";
import { openCatalogField } from "../catalogFields";
import { catalogOptionPresentation, presentationPartNames } from "../catalogPresentation";
import { matchKind, normalizeCatalogQuestionSource } from "../catalogQuestionSource";
import { administrativeName } from "../editorModel";
import type { CatalogReadScope } from "../hooks/useCatalogDraftEditor";
import { useCatalogDetail, useCatalogItems, useCatalogPresentationCheck } from "../hooks/useCatalogQueries";
import { usePersonAttributes } from "../hooks/usePersonData";
import { usePickerPages } from "../hooks/usePickerPages";
import { useRecipientMaximum, useRecipientPreview, useRecipientSamples } from "../hooks/useRecipientPreview";
import type { CatalogQuestionPreview, DraftQuestionSource, FormCulture } from "../model";
import { CatalogGroupBySetting } from "./CatalogGroupBy";
import { CatalogPresentationSection } from "./CatalogPresentationSection";
import { CatalogQuestionFilterActions, CatalogQuestionFilterSummary, CatalogQuestionFilters, type AnswerQuestions } from "./CatalogQuestionFilters";
import { CatalogQuestionSelector } from "./CatalogQuestionSelector";

// The most options one person can get in the question type: a question of several shows 20, the dropdown 200.
const maximumLimit = (type: "choice" | "multiChoice") => type === "multiChoice" ? 20 : 200;
// LD1-A: choosing first by a field, the limit applies to each value and to the list of values, not to the total.
const fitsMaximum = ({ maximum, groups, largestGroup }: RecipientMaximum, limit: number) =>
  groups === undefined || largestGroup === undefined ? maximum <= limit : largestGroup <= limit && groups <= limit;

// CE4-A: the most options one person gets from the filters, against the limit of the question type (20 or 200); with only
// fixed filters everyone sees the same ones. With 0 no one sees any option, which is a warning, not a fit. A failed read
// offers Retry, disabled during the wait of a 429. Choosing first by a field (LD1-A), it counts by value: «Todos ven las mismas
// 125, en 3 valores de «Rubro». El más grande tiene 75: entra en el desplegable (200).» With one value, its list is the whole
// offer, which the plain line already tells.
function RecipientMaximumState({ maximum, type, byPerson, groupName, inApp = false }: { maximum: ReturnType<typeof useRecipientMaximum>; type: "choice" | "multiChoice"; byPerson: boolean; groupName: string | null; inApp?: boolean }) {
  const { t } = useTranslation("forms");
  if (maximum.failed) return <div role="alert"><p className="text-sm text-[var(--color-danger)]">{t("catalogQuestion.maximum.failed")}</p><DisabledReason reason={maximum.canRetry ? null : t("wait", { count: maximum.waitSeconds })}><Button type="button" variant="link" disabled={!maximum.canRetry} onClick={maximum.retry}>{t("common:actions.retry")}</Button></DisabledReason></div>;
  if (maximum.busy) return <p role="status" className="flex items-center gap-2 text-sm text-[var(--color-content-muted)]"><Spinner decorative/><span>{t("catalogQuestion.maximum.calculating")}</span></p>;
  if (!maximum.result) return null;
  // SA2-A: completed only in the app, a list of one choice has no limit; the 200 of the dropdown is WhatsApp's.
  const unlimited = inApp && type === "choice";
  const { maximum: count, maximumLabel: group, groups, largestGroup } = maximum.result, limit = maximumLimit(type), ok = count > 0 && (unlimited || fitsMaximum(maximum.result, limit));
  const fitOf = (size: number) => t("catalogQuestion.maximum." + (size <= limit ? "fits" : "exceeds") + (type === "multiChoice" ? "Multiple" : "Choice"), { limit });
  const fit = fitOf(count), byValue = groups !== undefined && largestGroup !== undefined && groups > 1;
  const values = byValue ? t("catalogQuestion.maximum." + (!byPerson ? "sharedByValue" : group ? "perPersonByValue" : "perPersonUngroupedByValue"),
    { count, group, groups, field: groupName ?? t("catalogQuestion.filter.unavailable") }) + (unlimited ? "" : " " + (groups > limit ? t("catalogQuestion.maximum.valuesExceed", { limit })
    : t("catalogQuestion.maximum.largestValue", { largest: largestGroup, fit: fitOf(largestGroup) }))) : null;
  const text = count === 0 ? t("catalogQuestion.maximum.none") : values ?? (unlimited ? t("catalogQuestion.maximum." + (!byPerson ? "sharedInApp" : group ? "perPersonInApp" : "perPersonUngroupedInApp"), { count, group })
    : !byPerson ? t("catalogQuestion.maximum.shared", { count, fit }) : group ? t("catalogQuestion.maximum.perPerson", { count, group, fit }) : t("catalogQuestion.maximum.perPersonUngrouped", { count, fit }));
  const Icon = ok ? CheckIcon : AlertTriangleIcon;
  return <p role="status" className={cn("flex items-start gap-2 text-sm", ok ? "text-[var(--color-success-700)]" : "text-[var(--color-warning-700)]")}><Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0"/><span>{text}</span></p>;
}

// ZP1-A (2026-11-02): a zone starts folded and opens by itself when a new error or warning shows in it (`problem` names
// them, empty without one), so the editor can focus the marked control; the person can fold it again until another shows.
function useZoneOpen(problem: string) {
  const [open, setOpen] = useState(problem !== "");
  const [shown, setShown] = useState(problem);
  // Opened while rendering, like the zones of the entry form, so the focus that follows finds the control.
  if (problem !== shown) {
    setShown(problem);
    if (problem) setOpen(true);
  }
  return [open, setOpen] as const;
}

export function CatalogQuestionSettings({ scope, source, type = "choice", questionId = "catalog", definitionId = null, contentCulture = scope.culture, readOnly: readOnlyProp, error, errors = {}, answers, onCatalogChange, onSourceChange, onPreviewChange, onCatalogNameRead, children, inApp = false, lockedReason = null }: {
  scope: CatalogReadScope; source: DraftQuestionSource; type?: "choice" | "multiChoice"; questionId?: string; definitionId?: string | null; contentCulture?: FormCulture; readOnly: boolean; error?: string; errors?: Readonly<Record<string, readonly string[]>>; children?: ReactNode;
  /** The questions of the form a list can depend on (CW7). */
  answers?: AnswerQuestions;
  /** SA2-A: completed only in the app, a list of one choice has no WhatsApp limit and «En WhatsApp» does not show. */
  inApp?: boolean;
  /** BI1-A: the library standard needs the question: the catalog says why it is off, and filters and presentation stay as they are. */
  lockedReason?: string | null;
  onCatalogChange: (catalogId: string) => void; onSourceChange?: (source: DraftQuestionSource) => void; onPreviewChange?: (questionId: string, preview: CatalogQuestionPreview | null) => void;
  onCatalogNameRead?: (value: { id: string; name: Readonly<Record<string, string>> } | null) => void;
}) {
  const { t } = useTranslation("forms"), { t: content } = useTranslation("forms", { lng: contentCulture });
  const readOnly = readOnlyProp || !!lockedReason;
  const canRead = !!scope.actorId && scope.permissions.includes("formcatalogs.read");
  const detail = useCatalogDetail(scope, onSourceChange ? source.catalog ?? "" : "");
  const deniesCatalog = detail.error instanceof ApiError && [401, 403].includes(detail.error.status);
  const catalog = canRead && !deniesCatalog ? detail.data : undefined;
  useEffect(() => {
    if (catalog) onCatalogNameRead?.({ id: catalog.id, name: catalog.name });
    if (deniesCatalog) onCatalogNameRead?.(null);
  }, [catalog, deniesCatalog, onCatalogNameRead]);
  const fields = useMemo(() => catalog?.fields ?? [], [catalog]);
  const attributes = usePersonAttributes(scope, !!onSourceChange && canRead && fields.some(field => field.isActive && field.role === "filter"));
  const items = useCatalogItems(scope, catalog?.kind === "Manual" ? catalog.id : "", catalog?.revision ?? null, { page: 1, pageSize: 20, isActive: true, sort: "text" });
  // Only a Manual catalog offers the per-person test: with any other one no person stays chosen and no samples are read.
  const preview = useRecipientPreview({ ...scope, culture: contentCulture }, catalog?.kind === "Manual" ? definitionId : null, questionId, type, source);
  // The people to try with are the only piece to choose (DS1-A): searched in the server, twenty at a time with «Mostrar N más».
  const samplePages = usePickerPages<{ id: string; name: string }>();
  const [samplesRequested, setSamplesRequested] = useState(false);
  const samples = useRecipientSamples(scope, { page: samplePages.page, pageSize: 20, search: samplePages.settled }, preview.available && samplesRequested);
  const people = samplePages.list(samples);
  // Retrying the people says so in the line that offered it, until the answer arrives.
  const [samplesRetrying, setSamplesRetrying] = useState(false);
  const retrySamples = () => { setSamplesRetrying(true); void samples.refetch().finally(() => setSamplesRetrying(false)); };
  // The maximum depends only on the filters of a Manual catalog: no person and no saved form; its label is in the menu language.
  const maximum = useRecipientMaximum(scope, catalog?.kind === "Manual" ? source : null, catalog?.revision ?? null);
  const groupField = source.groupBy ? fields.find(field => field.id === source.groupBy) : undefined;
  const draftFields = useMemo(() => fields.map(field => openCatalogField(field, "en")), [fields]);
  const draftItems = useMemo(() => (items.data?.items ?? []).map(item => ({ localId: item.id, itemId: item.id, label: item.text, detail: item.detail, code: item.code, value: item.value, isActive: item.isActive, position: item.position, fields: item.fields, fieldTexts: item.fieldTexts })), [items.data]);
  const sourceStamp = JSON.stringify(normalizeCatalogQuestionSource(source));
  const shown = useMemo<CatalogQuestionPreview | null>(() => {
    if (preview.result) return { source: JSON.parse(sourceStamp) as DraftQuestionSource, culture: contentCulture, state: preview.result.state, options: preview.result.options };
    if ((source.match?.length ?? 0) > 0 || !catalog || items.isError || !items.data) return null;
    return { source: JSON.parse(sourceStamp) as DraftQuestionSource, culture: contentCulture, state: "Ready", options: draftItems.filter(item => item.isActive).map(item => ({ id: item.itemId!, ...catalogOptionPresentation(item, source.presentation ?? catalog.presentation, draftFields, catalog.valueType, contentCulture, { yes: content("catalogs.presentation.yes"), no: content("catalogs.presentation.no") }, "en") })) };
  }, [preview.result, sourceStamp, source.match?.length, source.presentation, contentCulture, catalog, items.isError, items.data, draftItems, draftFields, content]);
  useEffect(() => { onPreviewChange?.(questionId, shown); }, [onPreviewChange, questionId, shown]);
  const change = (next: DraftQuestionSource) => { if (!readOnly && canRead) onSourceChange?.(normalizeCatalogQuestionSource(next)); };
  const own = source.presentation != null;
  // «Como en el catálogo» names the parts the catalog sends, in the menu language.
  const inheritedParts = presentationPartNames(catalog?.presentation ?? null, fields, scope.culture, key => t("catalogs.items." + key), t("catalogs.presentation.unavailable"));
  const inherited = [...inheritedParts.title, ...inheritedParts.description].join(" · ");
  // Folded, «En WhatsApp» says the mode and the parts it sends, like the description of «Como en el catálogo».
  const sentParts = own ? presentationPartNames(source.presentation ?? null, fields, scope.culture, key => t("catalogs.items." + key), t("catalogs.presentation.unavailable")) : inheritedParts;
  const presentationSummary = [t(own ? "catalogQuestion.presentation.own" : "catalogQuestion.presentation.inherit"), ...sentParts.title, ...sentParts.description].join(" · ");
  // «Como en el catálogo» uses the detail's check; an own presentation is checked by the server over every active option.
  // Completed only in the app nothing is checked: the length of the options is WhatsApp's.
  const ownCheck = useCatalogPresentationCheck(scope, catalog?.kind === "Manual" && !inApp ? catalog.id : "", catalog?.revision ?? null, source.presentation ?? null);
  const check = own ? ownCheck.data ?? null : catalog?.presentationCheck ?? null;
  // Retry is offered for a retryable failure of the samples or of the preview (network, 5xx, 429); during a 429 wait of the failed
  // read it stays disabled with the wait as its reason. A lost permission on the samples is the preview's denial.
  const offerRetry = samples.retryable || preview.canRetry || preview.waitSeconds > 0, retryWait = samples.isError ? samples.waitSeconds : preview.waitSeconds;
  const retryDisabled = samples.isError ? retryWait > 0 : !preview.canRetry;
  // What each zone holds that needs a look opens it: its errors and, in the filters, the people data, the test with a person
  // and a maximum that fails or warns; in «En WhatsApp», the length check that fails or warns.
  const issues = (prefix: string) => Object.entries(errors).filter(([path]) => path.startsWith(prefix)).map(([path, messages]) => path + ": " + messages.join(" ")).sort();
  const warning = maximum.result && (maximum.result.maximum === 0 || !fitsMaximum(maximum.result, maximumLimit(type))) ? "maximum " + maximum.result.maximum : "";
  const filtersProblem = [...issues("match"), attributes.isError ? "people data" : "", maximum.failed ? "maximum failed" : warning, preview.error || samples.isError ? "test failed" : "",
    preview.denied || samples.denied ? "test denied" : "", preview.result?.exceedsLimit ? "test exceeds" : ""].filter(Boolean).join("\n");
  const presentationProblem = [...issues("presentation"), own && ownCheck.isError && !ownCheck.isFetching ? "check failed" : "",
    ...(check?.cultures ?? []).filter(entry => entry.titleTooLongCount > 0 || entry.descriptionTooLongCount > 0).map(entry => `${entry.culture} ${entry.titleTooLongCount} ${entry.descriptionTooLongCount}`)].filter(Boolean).join("\n");
  const [filtersOpen, setFiltersOpen] = useZoneOpen(filtersProblem);
  const [presentationOpen, setPresentationOpen] = useZoneOpen(presentationProblem);
  const filtersTitle = t("catalogQuestion.filter.title"), presentationTitle = t("catalogs.presentation.title");
  // SA2-A: completed only in the app, «En WhatsApp» does not show; the app lists the options as the saved presentation says.
  // A list that depends on another answer (CW7) is tried by loading the form: neither the test with a person nor the maximum apply.
  const dependsOnAnswer = (source.match ?? []).some(match => matchKind(match) === "answer");
  return <div data-question-control="source" className="space-y-4"><CatalogQuestionSelector scope={scope} value={source.catalog ?? ""} selectedName={onSourceChange ? catalog ? administrativeName(catalog.name, scope.culture) : null : undefined} readOnly={readOnlyProp} lockedReason={lockedReason} error={error} onChange={onCatalogChange}/>{children}
    {onSourceChange && source.catalog && canRead ? catalog ? catalog.kind === "Manual" ? <>
      <CatalogGroupBySetting source={source} fields={fields} type={type} culture={scope.culture} readOnly={readOnly} error={errors.groupBy?.join(" ")} onChange={change}/>
      <CollapsibleSection title={filtersTitle} help={t("catalogQuestion.filter.hint")} open={filtersOpen} onOpenChange={open => { setFiltersOpen(open); setSamplesRequested(open); }} expandLabel={t("catalogQuestion.zones.expand", { name: filtersTitle })} collapseLabel={t("catalogQuestion.zones.collapse", { name: filtersTitle })}
        summary={<CatalogQuestionFilterSummary source={source} fields={fields} scope={scope} answers={answers}/>} actions={!readOnly ? <CatalogQuestionFilterActions source={source} fields={fields} attributes={attributes.data?.items ?? []} attributesLoading={attributes.isLoading} answers={answers} onChange={change}/> : null}>
        <div className="flex flex-col gap-4 p-4"><CatalogQuestionFilters source={source} fields={fields} attributes={attributes.data?.items ?? []} attributesLoading={attributes.isLoading} scope={scope} readOnly={readOnly} errors={errors} answers={answers} onChange={change}/>
        {attributes.isError ? <p role="alert" className="text-sm text-[var(--color-danger)]">{t("catalogQuestion.filter.dataFailed")}</p> : null}
        <FormField label={t("catalogQuestion.preview.asRecipient")}><DisabledReason reason={!definitionId ? t("catalogQuestion.preview.saveFirst") : dependsOnAnswer ? t("catalogQuestion.preview.dependsOnAnswer") : !preview.complete ? t("catalogQuestion.preview.completeFilters") : null} className="grid w-full"><Picker label={t("catalogQuestion.preview.asRecipient")} value={preview.person?.id ?? null} placeholder={t("catalogs.filters.samplePlaceholder")} disabled={!preview.available || !preview.complete}
          options={people.options.map(person => ({ id: person.id, label: person.name }))} selectedOptions={preview.person ? [{ id: preview.person.id, label: preview.person.name }] : undefined}
          // A failure of the people is said in the list too, but «Reintentar» is only the one under the field, which also waits a 429.
          search={samplePages.search} onSearchChange={samplePages.onSearchChange} total={people.total} loading={people.loading} failed={people.failed}
          onLoadMore={people.onLoadMore} loadingMore={people.loadingMore} pageSize={people.pageSize}
          onOpenChange={open => { if (open) setSamplesRequested(true); }}
          onChange={id => { const person = people.options.find(item => item.id === id); if (person && person.id !== preview.person?.id) { onPreviewChange?.(questionId, null); preview.select(person); } }}/></DisabledReason></FormField>
        {preview.busy ? <div role="status" className="flex items-center gap-2"><Spinner/><p className="text-sm">{t("catalogQuestion.preview.loading")}</p></div> : samplesRetrying ? <div role="status" className="flex items-center gap-2"><Spinner decorative/><p className="text-sm">{t("searching")}</p></div> : preview.denied || samples.denied ? <p role="alert" className="text-sm">{t("catalogQuestion.preview.denied")}</p> : preview.error || samples.isError ? <div role="alert"><p className="text-sm text-[var(--color-danger)]">{t("catalogQuestion.preview.failed")}</p>{offerRetry ? <DisabledReason reason={retryDisabled ? t("wait", { count: retryWait }) : null}><Button type="button" variant="link" disabled={retryDisabled} onClick={() => { if (samples.isError) retrySamples(); else preview.retry(); }}>{t("common:actions.retry")}</Button></DisabledReason> : null}</div> : preview.result ? <div role="status" className="space-y-1"><p className="text-sm font-medium">{t(preview.result.state === "Ready" ? "catalogQuestion.preview.count" : preview.result.state === "RecipientDataMissing" ? "catalogQuestion.preview.missingData" : "catalogQuestion.preview.unavailable", { count: preview.result.optionCount })}</p>{preview.result.recipient.values.length ? <DataList items={preview.result.recipient.values.map(value => ({ key: value.attributeId, label: value.name, value: value.text || "—" }))}/> : null}{preview.result.exceedsLimit ? <p className="text-sm text-[var(--color-warning-700)]">{t("catalogQuestion.preview.exceeds", { limit: preview.result.limit })}</p> : null}</div> : null}
        <RecipientMaximumState maximum={maximum} type={type} inApp={inApp} byPerson={(source.match ?? []).some(match => "personAttributeId" in match)}
          groupName={groupField ? administrativeName(groupField.name, scope.culture) : null}/></div>
      </CollapsibleSection>
      {inApp ? null : <CollapsibleSection title={presentationTitle} open={presentationOpen} onOpenChange={setPresentationOpen} expandLabel={t("catalogQuestion.zones.expand", { name: presentationTitle })} collapseLabel={t("catalogQuestion.zones.collapse", { name: presentationTitle })} summary={presentationSummary}>
        <div className="flex flex-col gap-4 p-4"><FormField label={t("catalogQuestion.presentation.mode")}><Picker label={t("catalogQuestion.presentation.mode")} disabled={readOnly} value={own ? "own" : "catalog"} onChange={mode => { if ((mode === "own") !== own) change({ ...source, presentation: mode === "own" ? { title: [...(catalog.presentation?.title ?? ["text"])], description: [...(catalog.presentation?.description ?? ["detail"])] } : null }); }} options={[{ id: "catalog", label: t("catalogQuestion.presentation.inherit"), description: inherited }, { id: "own", label: t("catalogQuestion.presentation.own") }]}/></FormField><CatalogPresentationSection embedded value={source.presentation ?? catalog.presentation} fields={draftFields} items={draftItems} valueType={catalog.valueType} culture={contentCulture} inputCulture="en" readOnly={readOnly || !own} errors={errors} check={check} onChange={presentation => change({ ...source, presentation })}/>
        {own && ownCheck.isFetching ? <div role="status" className="flex items-center gap-2"><Spinner decorative/><p className="text-sm">{t("catalogQuestion.presentation.checking")}</p></div> : null}
        {own && ownCheck.isError && !ownCheck.isFetching ? <div role="alert"><p className="text-sm">{t("catalogQuestion.presentation.checkFailed")}</p><Button type="button" variant="link" onClick={() => void ownCheck.refetch()}>{t("common:actions.retry")}</Button></div> : null}</div>
      </CollapsibleSection>}
    </> : null : detail.isError ? <div role="alert"><p className="text-sm">{t("catalogQuestion.preview.catalogFailed")}</p><Button type="button" variant="link" onClick={() => void detail.refetch()}>{t("common:actions.retry")}</Button></div> : <Spinner/> : null}
  </div>;
}
