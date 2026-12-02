import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { formatNumber } from "@/shared/lib/numberFormat";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FileProblems, ImageThumbnails } from "@/shared/ui/FileChoice";
import { IconButton } from "@/shared/ui/IconButton";
import { Input } from "@/shared/ui/input";
import { CloseIcon, DocumentIcon, PlusIcon } from "@/shared/ui/icons";
import { PrivateImage } from "@/shared/ui/PrivateImage";
import type { FormEntryKeptFile, FormEntryQuestion } from "../api/entries";
import { entryFileTypes } from "../entryForm";

interface Props {
  question: FormEntryQuestion;
  files: readonly File[];
  onChange: (files: File[]) => void;
  maxFileSizeMiB: number;
  id: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  /** While correcting (CW10-A): the files of the replaced response that stay; removing one leaves it out of the correction. */
  kept?: readonly FormEntryKeptFile[];
  onKeptChange?: (kept: FormEntryKeptFile[]) => void;
}

const photoAccept = "image/jpeg,image/png";

/**
 * Photos and documents (CW4). They travel with the send; nothing is uploaded before it, so removing one needs no
 * confirmation. The shared choice checks type, size and count (`useFileChoice`), the photos are its thumbnails and the
 * server checks the content again. The files that stay from a correction count in the limit.
 */
export function EntryFilesField({ question, files, onChange, maxFileSizeMiB, id, invalid, describedBy, disabled, kept = [], onKeptChange }: Props) {
  const { t, i18n } = useTranslation("formEntries");
  const mobile = useMediaQuery("(width < 640px)");
  const photo = question.type === "photo";
  const max = question.files?.maxFiles ?? 1;
  const camera = useRef<HTMLInputElement>(null);
  const choice = useFileChoice({ files, onChange, accept: entryFileTypes(question), maxBytes: maxFileSizeMiB * 1024 * 1024, maxFiles: max - kept.length, disabled });
  const full = choice.full;
  const megabytes = (size: number) => formatNumber(size / 1024 / 1024, i18n.language, { maximumFractionDigits: 1 });
  const describe = (file: File) => {
    const kind = file.type === "application/pdf" ? "PDF" : file.type.startsWith("image/") ? file.type.slice(6).toUpperCase().replace("JPEG", "JPG")
      : file.type.includes("sheet") || file.type.includes("excel") ? "Excel" : "Word";
    return kind + " · " + (file.size < 1024 * 1024 ? t("files.size_kb", { size: Math.max(1, Math.round(file.size / 1024)) }) : t("files.size_mb", { size: megabytes(file.size) }));
  };
  const problemText = (item: RejectedFile) => item.problem === "size" ? t("files.size", { name: item.name, size: megabytes(item.size), max: maxFileSizeMiB })
    : item.problem === "count" ? t("files.count", { name: item.name, max }) : t(photo ? "files.photoType" : "files.documentType", { name: item.name });
  const inputs = <>
    {choice.input}
    <Input ref={camera} type="file" hidden tabIndex={-1} accept={photoAccept} capture="environment"
      onChange={event => { choice.add([...(event.target.files ?? [])]); event.target.value = ""; }}/>
  </>;
  const messages = <FileProblems choice={choice} text={problemText}/>;
  const counter = files.length + kept.length ? <p className="text-xs text-[var(--color-content-muted)]">{t("files.counter", { count: files.length + kept.length, max })}</p> : null;
  const sizeText = (size: number) => size < 1024 * 1024 ? t("files.size_kb", { size: Math.max(1, Math.round(size / 1024)) }) : t("files.size_mb", { size: megabytes(size) });
  // The files of the replaced response go first, by name and size, with «Quitar»: they are on the server, not in this browser.
  const keptRows = kept.length ? <div className="flex flex-col gap-2">{kept.map(file => <div key={file.fileId} data-kept-file className="relative flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] py-2 pr-9 pl-3">
    <DocumentIcon className="size-5 shrink-0"/><div className="min-w-0"><p className="truncate text-sm">{file.name}</p><p className="text-xs text-[var(--color-content-muted)]">{t("files.kept", { size: sizeText(file.size) })}</p></div>
    <span className="absolute top-1 right-1"><IconButton variant="destructive-outline" size="icon-sm" label={t("files.remove", { name: file.name })} disabled={disabled}
      onClick={() => { choice.clearProblems(); onKeptChange?.(kept.filter(item => item.fileId !== file.fileId)); }}><CloseIcon className="size-3.5"/></IconButton></span>
  </div>)}</div> : null;
  const removeButton = (file: File, index: number, large = false) => large
    ? <Button type="button" variant="destructive-outline" size="touch" disabled={disabled} onClick={() => choice.remove(index)}>{t("files.removeShort")}</Button>
    : <span className="absolute top-1 right-1"><IconButton variant="destructive-outline" size="icon-sm" label={t("files.remove", { name: file.name })} disabled={disabled} onClick={() => choice.remove(index)}><CloseIcon className="size-3.5"/></IconButton></span>;

  if (mobile) {
    return <div className="flex flex-col gap-3">
      {inputs}
      {keptRows}
      {photo ? files.map((file, index) => <figure key={file.name + index} className="flex flex-col gap-2">
        <PrivateImage blob={file} alt={file.name} className="max-h-64 w-full rounded-[var(--radius-control)] border border-[var(--color-border)] object-cover"/>
        <figcaption className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{file.name}</span>{removeButton(file, index, true)}</figcaption>
      </figure>) : files.map((file, index) => <div key={file.name + index} className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
        <DocumentIcon className="size-5 shrink-0"/><div className="min-w-0 flex-1"><p className="truncate text-sm">{file.name}</p><p className="text-xs text-[var(--color-content-muted)]">{describe(file)}</p></div>{removeButton(file, index)}
      </div>)}
      {counter}
      {!full ? <div className="flex flex-col gap-2">
        {photo ? <Button type="button" id={id} size="touch" variant="outline" className="w-full" aria-invalid={invalid || undefined} aria-describedby={describedBy} disabled={disabled} onClick={() => camera.current?.click()}>{t("files.takePhoto")}</Button> : null}
        {!photo || question.files?.photoSource !== "camera" ? <Button type="button" id={photo ? undefined : id} size="touch" variant="outline" className="w-full" aria-invalid={!photo && invalid || undefined}
          aria-describedby={photo ? undefined : describedBy} disabled={disabled} onClick={choice.open}>{photo ? t("files.gallery") : files.length ? t("files.otherFile") : t("files.chooseFiles")}</Button> : null}
      </div> : <DisabledReason reason={t("files.maxReached", { max })}><Button type="button" size="touch" variant="outline" className="w-full" disabled>{photo ? t("files.takePhoto") : t("files.otherFile")}</Button></DisabledReason>}
      {messages}
    </div>;
  }

  const choose = <Button type="button" id={id} variant="outline" size="sm" aria-invalid={invalid || undefined} aria-describedby={describedBy} disabled={disabled}
    onClick={choice.open}>{photo ? max > 1 ? t("files.choosePhotos") : t("files.choosePhoto") : t("files.chooseFiles")}</Button>;
  return <div className="flex flex-col gap-2" {...choice.zone}>
    {inputs}
    {keptRows}
    {files.length === 0 && !full ? <div className={"flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-dashed px-4 py-5 text-sm " + (choice.dragging ? "border-[var(--color-brand-500)] bg-[var(--color-brand-50)]" : "border-[var(--color-input)]")}>
      <span className="text-[var(--color-content-muted)]">{photo ? t("files.dropPhotos") : t("files.dropFiles")}</span>{choose}
    </div> : photo ? <ImageThumbnails choice={choice} removeLabel={name => t("files.remove", { name })}>
      {!full ? <div className={"inline-flex aspect-square w-24 items-center justify-center rounded-[var(--radius-control)] border border-dashed " + (choice.dragging ? "border-[var(--color-brand-500)]" : "border-[var(--color-input)]")}>
        <Button type="button" id={id} variant="ghost" size="sm" className="flex-col" disabled={disabled} aria-invalid={invalid || undefined} aria-describedby={describedBy} onClick={choice.open}>
          <PlusIcon className="size-4"/>{t("files.add")}</Button></div> : null}
    </ImageThumbnails> : <div className="flex flex-col gap-2">
      {files.map((file, index) => <div key={file.name + index} className="relative flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] py-2 pr-9 pl-3">
        <DocumentIcon className="size-5 shrink-0"/><div className="min-w-0"><p className="truncate text-sm">{file.name}</p><p className="text-xs text-[var(--color-content-muted)]">{describe(file)}</p></div>{removeButton(file, index)}
      </div>)}
      {!full ? <div>{choose}</div> : null}
    </div>}
    {counter}
    {messages}
  </div>;
}
