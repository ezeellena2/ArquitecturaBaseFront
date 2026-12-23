import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { formatNumber } from "@/shared/lib/numberFormat";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FilterChip, FilterChipText } from "@/shared/ui/FilterChip";
import { FilterSheetHeader, filterSheetFrame } from "@/shared/ui/FilterSheet";
import { FilterSheetContext } from "@/shared/ui/filterSheetContext";
import { FormField } from "@/shared/ui/FormField";
import { ShareIcon } from "@/shared/ui/icons";
import { notify } from "@/shared/ui/notifications";
import { Picker, type PickerOption } from "@/shared/ui/Picker";
import { Skeleton } from "@/shared/ui/skeleton";
import { exportReport, fetchReport, previewReport, reportQueryKey, type ReportDefinition, type ReportExportRequest, type ReportFile, type ReportPart, type ReportQuery } from "./api";
import { ReportPreview } from "./ReportPreview";

/** A choice of the dialog: a field on a computer and a row on the phone, with the same list. */
interface Choice { key: string; label: string; help?: string; options: readonly PickerOption[]; value: readonly string[]; several?: boolean; onChange: (value: string[]) => void }

/// The phone can hand the PDF to another app only when the browser takes files, and the kind of this one.
const canSharePdf = () => typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([], "a.pdf", { type: "application/pdf" })] });

/**
 * «Exportar» for any screen (XP1-A and XP2-A): what goes out, what can be chosen and the file as it will be, drawn by the server.
 * It knows no report: the server says what this one has (`ReportDefinition`), and what it does not have is not offered.
 */
export function ReportExportDialog({ report, query, count, columns, onClose }: {
  report: string;
  query: ReportQuery;
  count: number;
  columns?: readonly string[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("reports");
  const language = i18n.resolvedLanguage ?? i18n.language;
  const restore = useRestoreFocusOnClose();
  const phone = useMediaQuery("(width < 640px)");
  const definition = useQuery({
    queryKey: reportQueryKey(report, language), queryFn: ({ signal }) => fetchReport(report, signal), meta: { errorOwner: "local" },
  });
  const title = definition.data ? t("export.title", { many: definition.data.many }) : t("export.action");
  const frame = {
    "aria-describedby": undefined, onCloseAutoFocus: restore,
    // It opens on itself: on its first (i), a tooltip would cover the choice.
    onOpenAutoFocus: (event: Event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); },
  };
  const content = definition.data
    ? <ExportContent definition={definition.data} query={query} count={count} columns={columns} language={language} phone={phone} onClose={onClose}/>
    : <ExportFrame phone={phone} onClose={onClose} fields={<Skeleton aria-hidden="true" className="h-24 w-full max-sm:h-14"/>} preview={
      <ReportPreview title={title} pages phone={phone} loading={definition.isPending} problem={definition.error ? readErrorMessage(definition.error, t) : undefined} onSheet={() => {}}
        onRetry={definition.error && !isFinal(definition.error) ? () => { void definition.refetch(); } : undefined}/>}/>;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    {phone ? <DialogContent {...frame} placement="right" showCloseButton={false} className={filterSheetFrame}><FilterSheetHeader title={title} onClose={onClose}/>{content}</DialogContent>
      : <DialogContent {...frame} className="flex h-[min(62rem,calc(100svh-2rem))] flex-col sm:max-w-7xl"><DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>{content}</DialogContent>}
  </Dialog>;
}

/// Asking again changes nothing: the report or its permission are not there.
const isFinal = (error: unknown) => error instanceof ApiError && (error.status === 403 || error.status === 404);

/** Two columns on a computer; on the phone, the choices as rows, the preview under them and the actions at the foot. */
function ExportFrame({ phone, fields, preview, actions, onClose }: { phone: boolean; fields: ReactNode; preview: ReactNode; actions?: ReactNode; onClose: () => void }) {
  const { t } = useTranslation("reports");
  const cancel = <Button type="button" variant="outline" size={phone ? "touch" : undefined} onClick={onClose}>{t("common:actions.cancel")}</Button>;
  if (phone) return <>
    <div className="shrink-0">{fields}</div>
    {preview}
    <footer className="grid shrink-0 auto-cols-fr grid-flow-col gap-2 border-t border-[var(--color-border)] px-4 py-3">{actions ?? cancel}</footer>
  </>;
  return <>
    <div className="grid min-h-0 flex-1 grid-cols-[22rem_minmax(0,1fr)] gap-4 overflow-hidden">
      <div className="flex min-w-0 flex-col gap-4 overflow-y-auto p-0.5">{fields}</div>
      {preview}
    </div>
    <DialogFooter>{cancel}{actions}</DialogFooter>
  </>;
}

function ExportContent({ definition, query, count, columns, language, phone, onClose }: {
  definition: ReportDefinition; query: ReportQuery; count: number; columns?: readonly string[]; language: string; phone: boolean; onClose: () => void;
}) {
  const { t } = useTranslation("reports");
  const parts = (["Totals", "Charts", "Table"] as const).filter(part => part === "Table" || (part === "Totals" ? definition.hasTotals : definition.hasCharts));
  const [file, setFile] = useState<ReportFile>(definition.files[0]!);
  const [chosen, setChosen] = useState<readonly ReportPart[]>(parts);
  const [detail, setDetail] = useState(false);
  const [everyColumn, setEveryColumn] = useState(false);
  const [sheet, setSheet] = useState(1);
  const [exporting, setExporting] = useState(false);
  /// A PDF the phone already has and could not hand over, because the tap was too long ago: the next tap does it at once.
  const [ready, setReady] = useState<File | null>(null);
  const cooldown = useCountdown(0);
  const working = useRef<AbortController | null>(null);
  useEffect(() => () => working.current?.abort(), []);

  const { one, many, maximumRecords } = definition;
  const excel = file === "Excel";
  const visible = columns ?? definition.columns.filter(column => !column.hidden).map(column => column.id);
  const request: ReportExportRequest = {
    ...query, file,
    ...(excel ? { detail, columns: everyColumn && !detail ? definition.columns.map(column => column.id) : columns } : { parts: chosen, columns }),
  };
  const tooMany = count > maximumRecords ? t("export.tooMany", { max: maximumRecords, many }) : null;
  const preview = useQuery({
    queryKey: [...reportQueryKey(definition.key, language), "preview", request, excel ? 1 : sheet],
    queryFn: ({ signal }) => previewReport(definition.key, excel ? request : { ...request, sheet }, signal),
    enabled: !tooMany,
    // Going over the sheets keeps the one before; another choice is another file, and waits for its own.
    placeholderData: (previous, previousQuery) => sameFile(previousQuery?.queryKey, request) ? keepPreviousData(previous) : undefined,
    // It has data of people: it leaves the memory with the dialog.
    gcTime: 0, staleTime: Infinity, meta: { errorOwner: "local" },
  });
  const feedback = preview.error ? errorFeedback(preview.error) : null;
  const { restart } = cooldown;
  useEffect(() => { if (feedback?.kind === "wait") restart(feedback.retryAfterSeconds ?? 1); }, [preview.errorUpdatedAt, feedback?.kind, feedback?.retryAfterSeconds, restart]);
  // What the server says of this file (too many rows, too slow) also turns the export off; a failure without words only leaves it without a preview.
  const refused = feedback && preview.error instanceof ApiError && preview.error.status >= 400 && preview.error.status < 500 && feedback.kind !== "wait" ? feedback.detail ?? null : null;
  const wait = cooldown.isRunning ? t("export.wait", { count: cooldown.seconds }) : null;
  const reason = exporting ? null : tooMany ?? refused ?? wait;

  const run = async (share: boolean) => {
    if (exporting || reason) return;
    const current = new AbortController();
    working.current = current;
    setExporting(true);
    try {
      const received = ready ?? await exportReport(definition.key, request, current.signal);
      if (current.signal.aborted) return;
      const made = received instanceof File ? received : new File([received.blob], received.fileName ?? preview.data?.fileName ?? definition.title, { type: received.blob.type });
      if (share) {
        if (!await handOver(made)) {
          setReady(made);
          notify({ id: `report:${definition.key}:export`, kind: "info", message: t("export.ready") });
          return;
        }
      } else {
        savePrivateBlob(made, made.name);
        notify({ id: `report:${definition.key}:export`, kind: "success", message: t(excel ? "export.doneExcel" : "export.donePdf") });
      }
      onClose();
    } catch (error) {
      if (current.signal.aborted) return;
      const { kind, retryAfterSeconds } = errorFeedback(error);
      if (kind === "wait") cooldown.restart(retryAfterSeconds ?? 60);
      else if (kind !== "session" && kind !== "cancelled") notify({ id: `report:${definition.key}:export`, kind: "error", message: readErrorMessage(error, t) });
    } finally {
      if (!current.signal.aborted) setExporting(false);
    }
  };

  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setSheet(1); setReady(null); };
  const rowsOf = (name: string, total: number | null | undefined) => total === null || total === undefined ? t("export.rowPer", { name }) : t("export.rowPerTotal", { name, total });
  const choices: Choice[] = [
    ...definition.files.length > 1 ? [{
      key: "file", label: t("export.file"), help: t("export.fileHelp"), value: [file], onChange: ([value]: string[]) => change(setFile)(value as ReportFile),
      options: definition.files.map(id => ({ id, label: t(`export.files.${id}`) })),
    }] : [],
    ...!excel && parts.length > 1 ? [{
      key: "parts", label: t("export.parts"), several: true, value: chosen, onChange: (value: string[]) => change(setChosen)(parts.filter(part => value.includes(part))),
      options: parts.map(id => ({ id, label: t(`export.part.${id}`), disabledReason: chosen.length === 1 && chosen[0] === id ? t("export.onePart") : null })),
    }] : [],
    ...excel && definition.detail ? [{
      key: "rows", label: t("export.rows"), help: t("export.rowsHelp", { one, inside: definition.detail.one }), value: [detail ? "detail" : "record"], onChange: ([value]: string[]) => change(setDetail)(value === "detail"),
      options: [{ id: "record", label: rowsOf(one, count) }, { id: "detail", label: rowsOf(definition.detail.one, preview.data?.detailRows) }],
    }] : [],
    ...excel && !detail && visible.length < definition.columns.length ? [{
      key: "columns", label: t("export.columns"), value: [everyColumn ? "all" : "visible"], onChange: ([value]: string[]) => change(setEveryColumn)(value === "all"),
      options: [{ id: "visible", label: t("export.visible", { total: visible.length }) }, { id: "all", label: t("export.all", { total: definition.columns.length }) }],
    }] : [],
  ];
  const pick = ({ label, options, value, several, onChange }: Choice) => several ? <Picker multiple label={label} options={options} value={value} onChange={onChange}/>
    : <Picker label={label} options={options} value={value[0]!} onChange={id => onChange([id])}/>;
  const arriving = <Skeleton aria-hidden="true" className="h-4 w-2/3"/>;
  const said = preview.data?.filters;
  const fields = phone ? <FilterSheetContext.Provider value={{ leave: () => {}, applied: false }}>{choices.map(choice => <Fragment key={choice.key}>{pick(choice)}</Fragment>)}</FilterSheetContext.Provider> : <>
    <DataList items={[
      { key: "records", label: definition.title, value: formatNumber(count, language) },
      {
        key: "filters", label: t("export.filters"), value: tooMany || refused ? "—" : !said ? arriving : said.length === 0 ? <span className="text-[var(--color-content-muted)]">{t("export.noFilters")}</span>
          : <span className="flex flex-wrap gap-1.5">{said.map(filter => <FilterChip key={filter.title}><FilterChipText label={filter.title} names={filter.names}/></FilterChip>)}</span>,
      },
    ]}/>
    {choices.map(choice => <FormField key={choice.key} label={choice.label} help={choice.help}>{pick(choice)}</FormField>)}
    <DataList items={[{ key: "name", label: t("export.name"), value: preview.data?.fileName ?? (tooMany || preview.error ? "—" : arriving) }]}/>
  </>;

  const action = t(exporting ? "export.exporting" : excel ? "export.toExcel" : "export.toPdf");
  const shares = phone && !excel && canSharePdf();
  const download = (primary: boolean) => <DisabledReason reason={reason} className="max-sm:*:w-full">
    <Button type="button" variant={primary ? undefined : "outline"} size={phone ? "touch" : undefined} pending={exporting && primary} disabled={!!reason || exporting} onClick={() => { void run(false); }}>{primary ? action : t("export.toPdf")}</Button>
  </DisabledReason>;
  const actions = !phone ? download(true) : shares ? <>
    {download(false)}
    <DisabledReason reason={reason} className="max-sm:*:w-full"><Button type="button" size="touch" pending={exporting} disabled={!!reason || exporting} onClick={() => { void run(true); }}>
      {exporting ? null : <ShareIcon className="size-4"/>}{t(exporting ? "export.exporting" : "export.share")}
    </Button></DisabledReason>
  </> : <><Button type="button" variant="outline" size="touch" onClick={onClose}>{t("common:actions.cancel")}</Button>{download(true)}</>;

  return <ExportFrame phone={phone} fields={fields} actions={actions} onClose={onClose} preview={
    <ReportPreview title={definition.title} pages={!excel} page={sheet} phone={phone} preview={preview.data} loading={preview.isPlaceholderData || (preview.isFetching && !preview.data)}
      problem={tooMany ?? refused ?? (preview.error ? t("preview.failed") : undefined)} onSheet={setSheet}
      onRetry={!tooMany && !refused && preview.error ? () => { void preview.refetch(); } : undefined} retryReason={wait}/>}/>;
}

/// Whether two previews are sheets of the same file: the key says what was asked, and the sheet goes last.
const sameFile = (key: readonly unknown[] | undefined, request: ReportExportRequest) => !!key && JSON.stringify(key[key.length - 2]) === JSON.stringify(request);

/** Hands the file to the phone. False when the browser asks for a new tap; leaving its menu without choosing is not a failure. */
async function handOver(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title: file.name });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return true;
    if (error instanceof DOMException && error.name === "NotAllowedError") return false;
    throw error;
  }
}
