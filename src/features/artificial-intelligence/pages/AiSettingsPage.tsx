import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { usePermissions } from "@/auth/usePermissions";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { Banner } from "@/shared/ui/Banner";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { FormField } from "@/shared/ui/FormField";
import { InfoTip } from "@/shared/ui/InfoTip";
import { Input } from "@/shared/ui/input";
import { Page } from "@/shared/ui/Page";
import { Picker } from "@/shared/ui/Picker";
import { FormSkeleton } from "@/shared/ui/FormSkeleton";
import { Surface } from "@/shared/ui/Surface";
import { aiConnectionQueryKey, fetchAiConnection, type AiConnection, type AiConnectionCheck, type AiModel, type AiProvider } from "../api/aiConnection";
import { changeProvider, dirty, endpointKind, hasCredential, sameDestination } from "../model";
import { useAiConnectionEditor } from "../hooks/useAiConnectionEditor";
import { useAiConnectionCheck } from "../hooks/useAiConnectionCheck";
import { ModelCostEstimate } from "../components/ModelCostEstimate";
import { useAiModels } from "../hooks/useAiModels";
import { formatNumber } from "@/shared/lib/numberFormat";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import type { TFunction } from "i18next";

export function AiSettingsPage() {
  const { t } = useTranslation("artificialIntelligence");
  const query = useQuery({ queryKey: aiConnectionQueryKey, queryFn: ({ signal }) => fetchAiConnection(signal), refetchOnMount: "always", retry: false });
  const permissions = usePermissions();
  const [initial, setInitial] = useState<AiConnection>();
  if (!initial && query.isFetchedAfterMount && query.isSuccess && !query.isFetching) setInitial(query.data);
  if (query.error instanceof ApiError && query.error.status === 403) return <ForbiddenPage title={t("title")} />;
  // Un cambio de permisos desmonta el editor y elimina sus referencias secretas.
  if (initial) return <AiEditor key={permissions.has("ai.manage") ? "manage" : "read"} initial={query.data ?? initial} canManage={permissions.has("ai.manage")} observedRevision={query.data?.revision ?? initial.revision} />;
  return <Page title={t("title")}>{query.isFetching || query.isPending ? <FormSkeleton zones={[{ fields: 4, stacked: true }, { fields: 1 }]} /> :
    <EmptyState title={t("unavailable")} action={<Button variant="outline" onClick={() => void query.refetch()}>{t("common:actions.retry")}</Button>} />}</Page>;
}

function AiEditor({ initial, canManage, observedRevision }: { initial: AiConnection; canManage: boolean; observedRevision: number }) {
  const { t, i18n } = useTranslation("artificialIntelligence");
  const reread = useRereadAfterForbidden();
  const editor = useAiConnectionEditor(initial);
  const { draft, baseline, guard } = editor;
  // ADR 0046 (PM1-B): the voluntary check of the saved connection, in its own zone.
  const probe = useAiConnectionCheck(baseline, observedRevision, reread, editor.requireReview);
  const [removing, setRemoving] = useState(false);
  const [nextProvider, setNextProvider] = useState<AiProvider | null>(null);
  const [manualModel, setManualModel] = useState(false);
  const keyLabelId = useId();
  const busy = editor.busy || probe.busy !== undefined;
  const locked = !canManage || busy || editor.recovery !== "none";
  const credential = hasCredential(draft, baseline);
  const savedCredential = baseline.hasCredential && sameDestination(draft, baseline) && draft.credentialChange !== "Remove";
  const destination = endpointKind(draft.provider);
  const catalog = useAiModels(draft, baseline, editor.credentialRevision, observedRevision, canManage && editor.recovery === "none",
    reread, editor.requireReview);
  const selectingModel = !manualModel && !!catalog.models?.length;
  const error = (field: string) => editor.errors[field] ?? catalog.errors[field];
  // I7: the saved key cannot be read here; its message goes under the key and «Reemplazar clave», which fixes it, is the one highlighted.
  const keyUnreadable = catalog.credentialUnavailable;
  const keyErrorId = useId();
  function provider(next: AiProvider) { editor.change(changeProvider(draft, next)); setNextProvider(null); setManualModel(false); }
  function replaceKey(replacing: boolean) { editor.change({ replacing, apiKey: "", credentialChange: replacing ? "Replace" : "Keep" }); }
  // ADR 0046: the saved key belongs to its destination; another one asks for the key again in the same row.
  function changeEndpoint(endpoint: string) {
    const leaves = baseline.hasCredential && draft.provider === baseline.provider && draft.credentialChange === "Keep" && endpoint.trim() !== (baseline.endpoint ?? "");
    editor.change(leaves ? { endpoint, replacing: true, credentialChange: "Replace", apiKey: "" } : { endpoint });
  }
  // La banda lleva el título, el estado del objeto («Sólo lectura») y las acciones: Guardar habilitado ya dice que hay
  // cambios. Cada espera se ve en el botón que se tocó: consultar o reintentar no ponen «Guardando…» en Guardar.
  return <Page title={t("title")} status={!canManage ? <span className="text-xs text-[var(--color-content-muted)]">{t("readOnly")}</span> : undefined}
    actions={canManage ? <><Button variant="outline" disabled={!editor.changed || locked} onClick={editor.discard}>{t("discard")}</Button>
      <Button disabled={!editor.changed || locked} pending={editor.working === "save"} onClick={() => void editor.save()}>{t(editor.working === "save" ? "saving" : "save")}</Button></> : undefined}>
    <div className="flex flex-col gap-5">
      {/* I4: la conexión guardada usa un proveedor que esta versión no conoce; se lee vacía y pausada hasta elegir otro. Qué hacer
          lo lee sólo quien puede hacerlo. */}
      {baseline.unsupportedProvider ? <Banner tone="warning">{canManage ? `${t("unsupportedProvider")} ${t("unsupportedProviderAction")}` : t("unsupportedProvider")}</Banner> : null}
      {/* Una cosa, una zona (IA1-A, 2026-11-08): toda la conexión en una superficie, un renglón por dato en el orden en
          que se completa (los modelos se cargan con la clave) y cada botón en el renglón del dato que toca. Probar actúa
          sobre todo junto y va en la banda: su resultado va al Toaster y la espera de un 429 es su motivo, sin textos al
          lado. Que la prueba puede tener costo va en la (i) del título, sólo donde se puede probar. */}
      <Surface title={t("connectionSection")}>
        <div className="divide-y divide-[var(--color-border)] px-4">
          <div className="py-3">
            {/* The providers go in the shared piece for choosing, like any list (DS1-A, 2026-11-22). With a key, changing it asks
                first, so the chosen one stays until it is confirmed; choosing the one it has changes nothing. */}
            <div className="w-full sm:w-72"><FormField label={t("provider")} error={error("provider")}>
              <Picker label={t("provider")} disabled={locked} value={draft.provider}
                options={baseline.providers.map(item => ({ id: item, label: t(`providers.${item}`, { defaultValue: item }), description: providerNote(item, t) }))}
                onChange={item => { if (item === draft.provider) return; if (savedCredential || draft.apiKey) setNextProvider(item as typeof draft.provider); else provider(item as typeof draft.provider); }} />
            </FormField></div>
          </div>
          {/* ADR 0046 (PM1-B): Model Studio pide su región y un servicio compatible su URL; la clave vale sólo para ese destino. */}
          {destination ? <div className="py-3">
            {destination === "region" ? <div className="w-full sm:w-72"><FormField label={t("region")} help={t("regionHint")} error={error("endpoint")} required>
              <Picker label={t("region")} placeholder={t("chooseRegion")} disabled={locked} value={draft.endpoint || null}
                options={(baseline.modelStudioRegions ?? []).map(region => ({ id: region, label: t(`regions.${region}`, { defaultValue: region }), description: region }))}
                onChange={region => { if (region !== draft.endpoint) changeEndpoint(region); }} />
            </FormField></div> : <FormField label={t("endpoint")} help={t("endpointHint")} error={error("endpoint")} required>
              <Input className="sm:w-[28rem]" name="ai-provider-endpoint" type="url" inputMode="url" value={draft.endpoint} maxLength={300} disabled={locked} autoComplete="off"
                spellCheck={false} autoCapitalize="none" placeholder="https://" onChange={event => changeEndpoint(event.target.value)} />
            </FormField>}
          </div> : null}
          <div className="py-3">
            {/* La clave guardada se nombra sin mostrarse: por qué, en la (i) de su etiqueta. Reemplazarla abre su campo en
                el mismo renglón, con Cancelar al lado. */}
            {savedCredential && !draft.replacing ? <div role="group" aria-labelledby={keyLabelId} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-1"><p id={keyLabelId} className="text-sm leading-none font-medium">{t("key")}</p>
                <span className="-my-1 inline-flex"><InfoTip text={t("credentialHint")} label={t("common:actions.moreInfo", { label: t("key") })} /></span></div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm">{t("keyConfigured")}</p>
                {canManage ? <>
                  <Button variant={keyUnreadable ? "default" : "outline"} disabled={locked} aria-describedby={keyUnreadable ? keyErrorId : undefined}
                    onClick={() => replaceKey(true)}>{t("replace")}</Button>
                  <Button variant="destructive-outline" disabled={locked} onClick={() => setRemoving(true)}>{t("remove")}</Button>
                </> : null}
              </div>
              {error("apiKey") ? <p id={keyErrorId} role="alert" className="text-sm text-[var(--color-danger)]">{error("apiKey")}</p> : null}
            </div> : <FormField label={t(savedCredential ? "newKey" : "key")} error={error("apiKey")}
              beside={savedCredential && canManage ? <Button variant="outline" disabled={locked} onClick={() => replaceKey(false)}>{t("cancelReplace")}</Button> : undefined}>
              <Input className="sm:w-72" name="ai-provider-api-key" type="password" value={draft.apiKey} autoComplete="new-password" spellCheck={false} autoCapitalize="none" maxLength={4096} disabled={locked} onChange={event => editor.change({ apiKey: event.target.value, credentialChange: event.target.value ? "Replace" : savedCredential ? "Replace" : "Remove" })} />
            </FormField>}
          </div>
          <div className="flex flex-col gap-2 py-3">
            {/* La espera de un 429 es el motivo de Cargar modelos deshabilitado, no un texto debajo. */}
            <FormField label={t("model")} error={error("model")} required beside={canManage ? <>
              <DisabledReason reason={catalog.cooldown ? t("modelsCooldown", { count: catalog.cooldown }) : null}>
                <Button variant="outline" disabled={locked || !catalog.canLoad} pending={catalog.busy} onClick={() => void catalog.load()}>
                  {t(catalog.busy ? "loadingModels" : catalog.models ? "refreshModels" : "loadModels")}
                </Button>
              </DisabledReason>
              {catalog.models?.length ? <Button variant="muted-link" disabled={locked} onClick={() => setManualModel(previous => !previous)}>{t(manualModel ? "chooseFromCatalog" : "manualModel")}</Button> : null}
            </> : undefined}>
              {/* A model of the list in the Picker (DS1-A): its name and, in grey, its identifier; the saved one that the list does not
                  bring goes first, with «Fuera de la lista». Nothing is chosen for the user. */}
              {selectingModel ? <Picker className="sm:w-72" label={t("model")} placeholder={t("chooseModel")} value={draft.model || null} disabled={locked}
                options={[...draft.model && !catalog.models?.some(model => model.id === draft.model) ? [{ id: draft.model, label: draft.model, description: t("modelOutsideCatalog") }] : [],
                  ...(catalog.models ?? []).map(model => ({ id: model.id, label: model.displayName, description: modelNote(model, t) }))]}
                onChange={model => editor.change({ model })} /> : <Input className="sm:w-72" name="ai-provider-model" value={draft.model} maxLength={150} disabled={locked} autoComplete="off" spellCheck={false} autoCapitalize="none" onChange={event => editor.change({ model: event.target.value })} />}
            </FormField>
            {draft.model.trim() ? <ModelCostEstimate provider={draft.provider} model={draft.model.trim()} endpoint={draft.endpoint || null} saved={baseline} catalogModels={catalog.models} /> : null}
            {/* Una lista vacía es el resultado de la consulta, no una explicación: queda como estado, sin instrucciones. */}
            {catalog.catalogAvailable === false ? <p role="status" className="text-sm text-[var(--color-content-muted)]">{t("catalogUnavailable")}</p>
              : catalog.models?.length === 0 ? <p role="status" className="text-sm text-[var(--color-content-muted)]">{t("modelsEmpty")}</p> : null}
          </div>
          <div className="flex flex-col gap-1.5 py-3">
            {/* The availability goes in the shared piece too (DS1-A, 2026-11-22); without a key it cannot be available. */}
            <div className="w-full sm:w-72"><FormField label={t("availabilityLabel")} error={error("enabled")}>
              <Picker label={t("availability")} disabled={locked} value={draft.enabled ? "on" : "off"} onChange={value => { if ((value === "on") !== draft.enabled) editor.change({ enabled: value === "on" }); }}
                options={[{ id: "on", label: t("available"), disabledReason: credential ? null : t("absentKey") }, { id: "off", label: t("paused") }]} />
            </FormField></div>
          </div>
        </div>
      </Surface>
      {/* PM1-B (ADR 0046): la prueba voluntaria tiene su zona, con sus tres pasos; usa la configuración guardada, así que con cambios sin
          guardar o sin modelo y clave guardados, Probar se apaga con su motivo. Que consulta al proveedor y puede consumir saldo va en la (i). */}
      <Surface title={t("checkSection")} help={t("checkHint")} actions={canManage ? <>
        {probe.lost ? <Button variant="outline" disabled={probe.busy !== undefined} pending={probe.busy === "recover"} onClick={probe.recover}>{t(probe.busy === "recover" ? "consulting" : "checkRecover")}</Button> : null}
        <DisabledReason reason={checkBlocked(baseline, dirty(draft, baseline), probe.cooldown, probe.lost, t)}>
          <Button variant="outline" disabled={locked || checkBlocked(baseline, dirty(draft, baseline), probe.cooldown, probe.lost, t) !== null} pending={probe.busy === "check"} onClick={probe.start}>
            {t(probe.busy === "check" ? "checking" : probe.check ? "checkAgain" : "check")}</Button>
        </DisabledReason></> : undefined}>
        <CheckResult check={probe.check} />
      </Surface>
      <Surface title={t("quotaSection")} padded>
        <FormField label={t("homeDailyQuota")} required error={error("homeDailyQuota")}
          hint={t("sharedDailyQuota", { max: formatNumber(baseline.installationDailyQuota, i18n.language) })}
          beside={draft.homeDailyQuota === null
            ? <span className="text-sm text-[var(--color-content-muted)]">{t("defaultQuota")}</span>
            : canManage ? <Button variant="outline" disabled={locked} onClick={() => editor.change({ homeDailyQuota: null })}>
              {t("restoreQuota", { value: formatNumber(baseline.defaultHomeDailyQuota, i18n.language) })}
            </Button> : undefined}>
          <Input type="number" inputMode="numeric" step={1} min={1} max={baseline.installationDailyQuota} className="w-28" disabled={locked}
            value={draft.homeDailyQuota ?? String(baseline.defaultHomeDailyQuota)} onChange={event => editor.change({ homeDailyQuota: event.target.value })} />
        </FormField>
      </Surface>
      {/* RC1-A: cuánto se guardan las conversaciones de Inicio, como un número de Límites: el cuadro corto con su unidad al lado y el
          techo de la instalación en la (i). Se guarda con la conexión: el mismo Guardar, la misma revisión y el mismo 409. */}
      <Surface title={t("privacySection")} help={t("privacyHint")} padded>
        <FormField label={t("retentionDays")} help={t("retentionDaysHelp", { max: formatNumber(baseline.conversationRetentionCeilingDays, i18n.language) })} required
          error={error("conversationRetentionDays")} beside={<span className="text-sm text-[var(--color-content-muted)]">{t("days")}</span>}>
          <Input type="number" inputMode="numeric" step={1} min={1} max={baseline.conversationRetentionCeilingDays} className="w-24" disabled={locked}
            value={draft.retentionDays} onChange={event => editor.change({ retentionDays: event.target.value })} />
        </FormField>
      </Surface>
      {/* El cuerpo explica el estado del guardado; consultar, reintentar y elegir van en la banda, cada uno con su espera. */}
      {editor.recovery !== "none" ? <Surface title={t("reviewSection")} padded actions={<>
        <Button variant="outline" disabled={busy} pending={editor.working === "recover"} onClick={() => void editor.recover()}>{t(editor.working === "recover" ? "consulting" : editor.recovery === "conflict" ? "readCurrent" : "consultSave")}</Button>
        {editor.recovery === "missing" ? <Button disabled={busy} pending={editor.working === "retry"} onClick={() => void editor.save(true)}>{t(editor.working === "retry" ? "saving" : "retrySame")}</Button> : null}
        {editor.review ? <><Button variant="outline" disabled={busy} onClick={() => editor.acceptReview(false)}>{t("useCurrent")}</Button>
          <Button disabled={busy} onClick={() => editor.acceptReview(true)}>{t("keepDraft")}</Button></> : null}
      </>}>
        <p className="text-sm">{t(editor.recovery === "conflict" ? "conflict" : editor.recovery === "missing" ? "missingReceipt" : "uncertain")}</p>
        {editor.review ? <p className="text-sm">{t("currentSummary", { provider: editor.review.provider, model: editor.review.model, credential: t(editor.review.hasCredential ? "configuredKey" : "absentKey"), availability: t(editor.review.enabled ? "available" : "paused"),
          quota: formatNumber(editor.review.homeDailyQuota, i18n.language),
          retention: t("retentionSummary", { count: editor.review.conversationRetentionDays, days: formatNumber(editor.review.conversationRetentionDays, i18n.language) }) })}</p> : null}
      </Surface> : null}
    </div>
    <ConfirmDialog open={removing} onOpenChange={setRemoving} title={t("removeTitle")} description={t("removeHint")} confirmLabel={t("remove")} destructive onConfirm={() => editor.change({ credentialChange: "Remove", apiKey: "", replacing: false, enabled: false })} />
    <ConfirmDialog open={nextProvider !== null} onOpenChange={open => { if (!open) setNextProvider(null); }} title={t("providerChangeTitle")} description={t("providerChangeHint")} confirmLabel={t("changeProvider")} onConfirm={() => { if (nextProvider) provider(nextProvider); }} />
    <ConfirmDialog open={guard.isBlocked} onOpenChange={open => { if (!open) guard.stay(); }} title={t("leaveTitle")} description={t(editor.recovery !== "none" || editor.busy ? "leaveUncertain" : "leaveHint")} confirmLabel={t("discard")} cancelLabel={t("stay")} onConfirm={guard.leave} />
  </Page>;
}

// ADR 0046: what the provider list says about a provider that is not obvious from its name.
function providerNote(provider: AiProvider, t: TFunction<"artificialIntelligence">): string | null {
  if (provider === "OpenRouter") return t("providerNotes.OpenRouter");
  return provider === "AlibabaModelStudio" ? t("providerNotes.AlibabaModelStudio") : provider === "OpenAICompatible" ? t("providerNotes.OpenAICompatible") : null;
}

// The identifier in grey and, when the provider says so, whether it writes text: what nobody checked is not claimed.
function modelNote(model: AiModel, t: TFunction<"artificialIntelligence">): string | null {
  const parts = [model.displayName === model.id ? null : model.id,
    model.textGeneration === "Supported" ? t("capabilities.writesText") : model.textGeneration === "Unsupported" ? t("capabilities.noText") : null,
    model.tools === "Supported" ? t("capabilities.tools") : model.tools === "Unsupported" ? t("capabilities.noTools") : null];
  return parts.filter(Boolean).join(" · ") || null;
}

function checkBlocked(saved: AiConnection, changed: boolean, cooldown: number, lost: boolean, t: TFunction<"artificialIntelligence">): string | null {
  if (lost) return t("checkLost");
  if (!saved.hasCredential || !saved.model || saved.unsupportedProvider) return t("checkNeedsSaved");
  if (changed) return t("checkNeedsSave");
  return cooldown ? t("cooldown", { count: cooldown }) : null;
}

const stepVariant = { Passed: "success", Failed: "danger", NotRun: "outline" } as const;

// AB-330: a model that already called the check tool supports tools, so an answer to its result that we could not read is unexpected,
// never a sign that the model does not support them.
function failureReason(check: AiConnectionCheck): string {
  const code = (check.failureCode ?? "").split(".").at(-1) ?? "";
  return code === "InvalidOutput" && check.toolCall === "Passed" ? "UnexpectedAnswer" : code;
}

// PM1-B: the three steps of the last check of this revision, its date and usage or, when it failed, why.
function CheckResult({ check }: { check: AiConnectionCheck | undefined }) {
  const { t, i18n } = useTranslation("artificialIntelligence");
  const { data: me } = useCurrentUser();
  if (!check) return <p role="status" className="px-4 py-3 text-sm text-[var(--color-content-muted)]">{t("checkNone")}</p>;
  const uncertain = check.state === "Uncertain";
  const steps = [["connection", check.connection], ["toolCall", check.toolCall], ["toolResult", check.toolResult]] as const;
  const when = formatDateTimeInZone(check.finishedAtUtc ?? check.startedAtUtc, i18n.language, me?.timeZoneId);
  return <>
    <Table>
      <TableHeader><TableRow><TableHead>{t("checkStep")}</TableHead><TableHead>{t("checkOutcome")}</TableHead></TableRow></TableHeader>
      <TableBody>{steps.map(([step, value], index) => {
        const pending = (uncertain || check.state === "Pending") && value === "NotRun" && steps.slice(0, index).every(([, previous]) => previous === "Passed");
        return <TableRow key={step}><TableCell className="whitespace-normal">{t(`checkSteps.${step}`)}</TableCell><TableCell className="w-px">
          <Badge variant={pending ? "warning" : stepVariant[value]}>{t(pending ? (uncertain ? "checkStepUncertain" : "checkStepPending") : `checkStepStates.${value}`)}</Badge></TableCell></TableRow>;
      })}</TableBody>
    </Table>
    <p className="px-4 py-3 text-sm" role={check.state === "Failed" ? "alert" : undefined}>
      {check.state === "Passed" ? t("checkPassed", { when, input: formatNumber(check.inputTokens ?? 0, i18n.language), output: formatNumber(check.outputTokens ?? 0, i18n.language) })
        : check.state === "Pending" ? t("checkPending", { when })
        : uncertain ? t("checkUncertainResult", { when })
        : t("checkFailed", { when, reason: t(`checkFailures.${failureReason(check)}`, { defaultValue: t("checkFailures.other") }) })}
    </p>
  </>;
}
