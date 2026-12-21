import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/FormField";
import { DocumentIcon, DownloadIcon, ExternalLinkIcon, ShieldIcon } from "@/shared/ui/icons";
import { Input } from "@/shared/ui/input";
import { Picker } from "@/shared/ui/Picker";
import { StepList } from "@/shared/ui/StepList";
import {
  chooseArcaServices, downloadArcaRequest, replaceArcaConnection, startArcaCertificateRequest, testArcaConnection, uploadArcaCertificate,
  type ArcaAccessMode, type ArcaConnection, type ArcaEnvironment, type ArcaTest,
} from "./api";
import { ArcaZone } from "./ArcaZone";
import { CertificatePicker } from "./CertificatePicker";
import { DelegationGuide, type DelegationGuideProps } from "./DelegationGuide";
import type { ArcaFamilyGuideStep } from "./families";
import { arcaPortal, certificateOf, formatCuit, isDelegation, isValidAlias, normalizeCuit, platformOf, setupZonesOf } from "./model";
import { useArcaRobotRun } from "./robot";
import { RobotZone } from "./RobotZone";
import { ServiceRows } from "./ServiceRows";
import { useArcaAction } from "./useArcaAction";
import { useArcaFormat } from "./useArcaFormat";

interface SetupZonesProps {
  connection: ArcaConnection;
  canManage: boolean;
  lastTest: ArcaTest | null;
  onChanged: (connection: ArcaConnection) => void;
  onTested: (test: ArcaTest) => void;
  onConflict: () => void;
  /// Los datos de la empresa que trae el padrón, debajo de los servicios de la prueba.
  testDetail?: ReactNode;
  /// En delegación, los pasos que las familias elegidas suman a la guía del lado de la empresa (el punto de venta).
  guideSteps?: readonly ArcaFamilyGuideStep[];
  /// Desde dónde sigue la guía y qué ya hizo el robot de la etapa 6, cuando se frenó (RB3-A).
  guideProgress?: Pick<DelegationGuideProps, "startAt" | "done" | "doneLabel">;
  /// Las zonas de las familias elegidas, numeradas desde el 5.
  children?: ReactNode;
}

/// Un certificado que no corresponde se dice junto a la carga, con el texto del servidor.
const isCertificateError = (error: unknown): error is ApiError =>
  error instanceof ApiError && !!error.code && (error.code.startsWith("Arca.Connection.Certificate") || error.code === "Arca.Connection.NoPendingRequest");

/// El alta por zonas (AC1-A): datos, pedido, certificado y prueba; después, la zona de cada familia elegida. En
/// delegación (DG1-A), el certificado es el de la plataforma y la prueba es la zona «Delegación», con la guía (DG2-A). En la
/// del robot (etapa 6), la zona del robot reemplaza al pedido, al certificado y a la guía: los hace él, y la guía aparece
/// sólo si se frena (RB1-A a RB3-A); la prueba se abre cuando terminó.
export function SetupZones({ connection, canManage, lastTest, onChanged, onTested, onConflict, testDetail, guideSteps, guideProgress, children }: SetupZonesProps) {
  const { t, i18n } = useTranslation("arca");
  const format = useArcaFormat();
  const action = useArcaAction(onConflict);
  const [editing, setEditing] = useState(false);
  const [showingGuide, setShowingGuide] = useState(false);
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const zones = setupZonesOf(connection, editing, showingGuide);
  const delegation = isDelegation(connection.mode);
  const platform = platformOf(connection);
  const pending = certificateOf(connection, "Pending");
  const active = certificateOf(connection, "Active");
  const alias = pending?.alias ?? active?.alias ?? "";
  const environment = connection.environment ?? "Production";
  const testing = environment === "Testing";
  const chosen = connection.installedServices.filter(service => connection.enabledServices.includes(service.code));
  // En homologación, WSASS elige cada servicio por su código: va entre paréntesis después del nombre.
  const names = (services: typeof chosen) => new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(services.map(service => {
    const name = t(`services.names.${service.code}`, { defaultValue: service.code });
    return testing ? `${name} (${service.code})` : name;
  }));
  const serviceNames = names(chosen);
  const consulted = chosen.filter(service => !service.delegated);
  const automated = connection.mode === "PlatformDelegationAutomated";
  const robot = useArcaRobotRun(automated);
  const robotDone = robot.data?.company?.state === "Succeeded" && robot.data.platform?.state === "Succeeded";
  const portal = <Button variant="link" asChild>
    <a href={arcaPortal} target="_blank" rel="noreferrer">{t(testing ? "certificate.openWsass" : "certificate.openArca")}<ExternalLinkIcon className="size-4" /></a>
  </Button>;

  async function download() {
    const file = await action.run("download", downloadArcaRequest);
    if (file) savePrivateBlob(file.blob, file.fileName ?? `arca-${alias}.csr`);
  }

  async function upload(pem: string) {
    setCertificateError(null);
    const test = await action.run("upload", () => uploadArcaCertificate(pem, connection.revision), error => {
      if (!isCertificateError(error)) return false;
      setCertificateError(error.detail ?? error.message);
      return true;
    });
    if (test) onTested(test);
  }

  async function test() {
    const result = await action.run("test", testArcaConnection);
    if (result) onTested(result);
  }

  return <div className="flex flex-col gap-5">
    <DataZone connection={connection} state={zones.data} canManage={canManage} editing={editing} onEditingChange={setEditing}
      onChanged={next => { setEditing(false); onChanged(next); }} onConflict={onConflict}
      summary={!connection.cuit ? undefined : delegation
        ? t("data.delegationSummary", { cuit: formatCuit(connection.cuit), environment: t(`environment.${environment}`), platform: platform.name })
        : t("data.summary", { cuit: formatCuit(connection.cuit), environment: t(`environment.${environment}`), alias })} />
    {automated ? <>
      <RobotZone step={2} available={zones.data !== "open"} connection={connection} canManage={canManage}
        platform={{ name: platform.name, cuit: connection.platformCuit ?? connection.platform?.cuit ?? "" }}
        delegatedServices={chosen.filter(service => service.delegated).map(service => service.code)} authorizedServices={consulted.map(service => service.code)}
        familySteps={(guideSteps ?? []).map(step => step.key)} onTested={onTested} onConflict={onConflict}
        renderGuide={fallback => <DelegationGuide connection={connection} alias={alias} familySteps={guideSteps} startAt={fallback.step} done={fallback.done}
          doneLabel={fallback.doneLabel} />} />
      <ArcaZone step={3} title={t("test.title")} state={zones.data !== "open" && robotDone ? "open" : "off"}
        actions={canManage ? <Button variant="outline" pending={action.pending === "test"} disabled={action.pending !== null} onClick={() => void test()}>
          {t(action.pending === "test" ? "test.running" : lastTest ? "test.again" : "test.run")}</Button> : undefined}>
        <ServiceRows services={chosen} checks={lastTest?.checks} tested={connection.lastTestedAtUtc !== null} alias={alias} delegation />
        {testDetail}
      </ArcaZone>
    </> : <>
    <ArcaZone step={2} title={t("request.title")} state={zones.request} summary={t("request.summary", { alias })}
      actions={canManage && pending && !pending.isLoaded ? <Button variant="outline" pending={action.pending === "download"} disabled={action.pending !== null}
        onClick={() => void download()}><DownloadIcon className="size-4" />{t(action.pending === "download" ? "request.downloading" : "request.downloadAgain")}</Button> : undefined} />
    <ArcaZone step={3} title={t(delegation ? "certificate.platformTitle" : "certificate.title")} state={zones.certificate}
      help={testing ? t("certificate.testingHelp") : undefined}
      summary={active?.notAfterUtc ? t("certificate.summary", { date: format.date(active.notAfterUtc) }) : undefined}
      actions={zones.certificate === "open" ? portal : undefined}>
      {delegation ? <p className="text-sm font-medium">{t("certificate.platformBy", { platform: platform.name })}</p> : null}
      {/* In homologation the certificate and the authorizations are made in WSASS, each service authorized with the represented
          CUIT: the company's own, or in delegation the platform's for what it queries (the company's goes in the guide). */}
      <StepList steps={[
        { key: "alias", icon: <DocumentIcon />, content: t(testing ? "certificate.testingStepAlias" : "certificate.stepAlias", { alias }) },
        { key: "download", icon: <DownloadIcon />, content: t(testing ? "certificate.testingStepDownload" : "certificate.stepDownload", { alias }) },
        ...delegation
          ? consulted.length > 0 ? [{ key: "platform.authorize", icon: <ShieldIcon />,
            content: t(testing ? "delegation.authorizeTesting" : "delegation.authorize", { platform: platform.name, cuit: platform.cuit, service: names(consulted) }) }] : []
          : [{ key: "authorize", icon: <ShieldIcon />, content: t(testing ? "certificate.testingStepAuthorize" : "certificate.stepAuthorize",
            { services: serviceNames, cuit: connection.cuit ? formatCuit(connection.cuit) : "" }) }],
      ]} />
      {canManage ? <CertificatePicker label={t("certificate.choose")} pending={action.pending === "upload"} disabled={action.pending !== null}
        error={certificateError} dropZone onPick={pem => void upload(pem)} /> : null}
    </ArcaZone>
    {delegation ? <ArcaZone step={4} title={t("delegation.title")} state={zones.test} summary={t("delegation.summary", { platform: platform.name })}
      actions={zones.test === "done"
        ? <Button variant="link" onClick={() => setShowingGuide(true)}>{t("delegation.showGuide")}</Button>
        : <>
          {showingGuide ? <Button variant="link" onClick={() => setShowingGuide(false)}>{t("delegation.hideGuide")}</Button> : portal}
          {canManage ? <Button variant="outline" pending={action.pending === "test"} disabled={action.pending !== null} onClick={() => void test()}>
            {t(action.pending === "test" ? "delegation.verifying" : "delegation.verify")}</Button> : null}
        </>}>
      <DelegationGuide connection={connection} alias={alias} familySteps={guideSteps} {...guideProgress} />
      <ServiceRows services={chosen} checks={lastTest?.checks} tested={connection.lastTestedAtUtc !== null} alias={alias} delegation />
      {testDetail}
    </ArcaZone> : <ArcaZone step={4} title={t("test.title")} state={zones.test}
      actions={canManage ? <Button variant="outline" pending={action.pending === "test"} disabled={action.pending !== null} onClick={() => void test()}>
        {t(action.pending === "test" ? "test.running" : lastTest ? "test.again" : "test.run")}</Button> : undefined}>
      <ServiceRows services={chosen} checks={lastTest?.checks} tested={connection.lastTestedAtUtc !== null} alias={alias} />
      {testDetail}
    </ArcaZone>}
    </>}
    {children}
  </div>;
}

interface DataZoneProps {
  connection: ArcaConnection;
  state: ReturnType<typeof setupZonesOf>["data"];
  canManage: boolean;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onChanged: (connection: ArcaConnection) => void;
  onConflict: () => void;
  summary?: string;
}

/// El paso 1: cómo se conecta (DG1-A), CUIT con el dígito validado, ambiente, alias y los servicios que usa la empresa.
/// «Generar el pedido» crea la clave en el servidor y no llama a ARCA; en delegación, el pedido es de la CUIT de la
/// plataforma. Con otro modo, otra CUIT u otro ambiente, la conexión del alta se reemplaza.
function DataZone({ connection, state, canManage, editing, onEditingChange, onChanged, onConflict, summary }: DataZoneProps) {
  const { t } = useTranslation(["arca", "arcaRobot"]);
  const action = useArcaAction(onConflict);
  const pending = certificateOf(connection, "Pending");
  const [cuit, setCuit] = useState(connection.cuit ? formatCuit(connection.cuit) : "");
  const [environment, setEnvironment] = useState<ArcaEnvironment>(connection.environment ?? "Production");
  const [mode, setMode] = useState<ArcaAccessMode>(connection.mode ?? "CompanyCertificate");
  const delegation = isDelegation(mode);
  const platform = connection.platform ?? null;
  // El robot de la etapa 6 se ofrece sólo prendido en la instalación y en producción, donde existe el Administrador de Relaciones.
  const robotEnabled = useArcaRobotRun(platform !== null).data?.enabled === true;
  const [alias, setAlias] = useState(pending?.alias ?? "");
  const [services, setServices] = useState<string[]>(connection.status ? connection.enabledServices : connection.installedServices.map(service => service.code));
  const [errors, setErrors] = useState<{ cuit?: string; alias?: string }>({});
  const locked = !canManage || action.pending !== null;

  async function generate() {
    const normalized = normalizeCuit(cuit);
    const next = { cuit: normalized ? undefined : t("data.cuitInvalid"), alias: isValidAlias(alias) ? undefined : t("data.aliasInvalid") };
    setErrors(next);
    if (!normalized || next.alias) return;
    const result = await action.run("generate", async () => {
      const request = { cuit: normalized, environment, alias, services, expectedRevision: connection.revision, mode };
      const replacing = connection.status !== null && (normalized !== connection.cuit || environment !== connection.environment || mode !== connection.mode);
      // H30: otra CUIT, otro ambiente u otro modo reemplazan la conexión en el servidor, en un solo pedido y con los servicios elegidos.
      if (replacing) return await replaceArcaConnection(request);
      let started = await startArcaCertificateRequest(request);
      // Con la misma conexión, el servidor conserva sus servicios: los elegidos de nuevo se guardan aparte.
      const sameServices = started.enabledServices.length === services.length && services.every(code => started.enabledServices.includes(code));
      if (!sameServices) started = await chooseArcaServices(services, started.revision);
      return started;
    });
    if (result) onChanged(result);
  }

  return <ArcaZone step={1} title={t("data.title")} state={state} summary={summary}
    actions={state === "open" ? canManage ? <>
      {editing ? <Button variant="outline" disabled={locked} onClick={() => onEditingChange(false)}>{t("data.cancel")}</Button> : null}
      <Button pending={action.pending === "generate"} disabled={locked} onClick={() => void generate()}>{t(action.pending === "generate" ? "data.generating" : "data.generate")}</Button>
    </> : undefined : canManage && connection.status === "AwaitingCertificate"
      ? <Button variant="link" onClick={() => onEditingChange(true)}>{t("data.change")}</Button> : undefined}>
    {/* How it connects and the environment go in the shared piece for choosing, like any list (DS1-A, 2026-11-22); an option
        that does not apply says why after its name. */}
    <div className="w-full sm:w-96"><FormField label={t("data.mode")} help={t("data.modeHelp")}>
      <Picker label={t("data.mode")} disabled={locked} value={delegation ? mode : "CompanyCertificate"}
        onChange={next => { if (next !== (delegation ? mode : "CompanyCertificate")) setMode(next as typeof mode); }}
        options={[
          { id: "CompanyCertificate", label: t("data.modeCompany") },
          { id: "PlatformDelegation", label: platform ? t("data.modeDelegation", { platform: platform.name }) : t("data.modeDelegationUnknown"),
            disabledReason: platform ? null : t("data.platformMissing") },
          ...robotEnabled ? [{ id: "PlatformDelegationAutomated", label: t("arcaRobot:mode"),
            disabledReason: environment === "Testing" ? t("arcaRobot:modeProductionOnly") : null }] : [],
        ]} />
    </FormField></div>
    <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
      <FormField label={t(delegation ? "data.companyCuit" : "data.cuit")} error={errors.cuit} required>
        <Input value={cuit} inputMode="numeric" autoComplete="off" maxLength={13} disabled={locked} onChange={event => setCuit(event.target.value)} />
      </FormField>
      <FormField label={t(delegation ? "data.platformAlias" : "data.alias")}
        help={delegation ? t("data.platformAliasHelp", { platform: platform?.name ?? "" }) : t("data.aliasHelp")} error={errors.alias} required>
        <Input value={alias} autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={30} disabled={locked} onChange={event => setAlias(event.target.value)} />
      </FormField>
    </div>
    <div className="w-full sm:w-72"><FormField label={t("data.environment")} help={t("data.environmentHelp")}>
      <Picker label={t("data.environment")} disabled={locked} value={environment}
        options={(["Testing", "Production"] as const).map(option => ({ id: option, label: t(`environment.${option}`) }))}
        onChange={next => {
          const option = next as "Testing" | "Production";
          if (option === environment) return;
          setEnvironment(option);
          // En homologación no hay Administrador de Relaciones: el modo del robot pasa a la delegación guiada.
          if (option === "Testing" && mode === "PlatformDelegationAutomated") setMode("PlatformDelegation");
        }} />
    </FormField></div>
    {/* The services are chosen with the shared piece, several at a time (DS1-A); the one ARCA always needs stays chosen and off,
        with its reason after its name. */}
    <FormField label={t("data.services")}>
      <Picker multiple label={t("data.services")} placeholder={t("data.noServices")} disabled={locked}
        value={connection.installedServices.filter(service => service.required || services.includes(service.code)).map(service => service.code)}
        onChange={next => setServices(next.filter(code => !connection.installedServices.some(service => service.code === code && service.required) || services.includes(code)))}
        options={connection.installedServices.map(service => ({ id: service.code, label: t(`services.names.${service.code}`, { defaultValue: service.code }),
          disabledReason: service.required ? t("data.requiredHelp") : null }))} />
    </FormField>
  </ArcaZone>;
}
