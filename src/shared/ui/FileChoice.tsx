import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FileChoice, RejectedFile } from "@/shared/hooks/useFileChoice";
import { Button } from "./button";
import { DisabledReason } from "./DisabledReason";
import { IconButton } from "./IconButton";
import { CloseIcon, PlayIcon } from "./icons";
import { PrivateImage } from "./PrivateImage";

/// The chosen images, each in its thumbnail with its ×: removing one does not ask, because nothing goes up before sending.
/// `children` goes at the end of the same row (another way to add). As the control of a `FormField` it is a group named by
/// its label, which receives the error.
export function ImageThumbnails({ choice, removeLabel, children, id, "aria-describedby": describedBy }: {
  choice: FileChoice;
  removeLabel: (name: string) => string;
  children?: ReactNode;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}): ReactNode {
  return (
    <div id={id} role={id ? "group" : undefined} aria-labelledby={id ? id + "-label" : undefined} aria-describedby={describedBy}
      className="flex flex-wrap items-start gap-2">
      {choice.files.map((file, index) => (
        <figure key={file.name + index} className="relative flex w-24 flex-col gap-1">
          <PrivateImage blob={file} alt={file.name} className="aspect-square w-24 rounded-[var(--radius-control)] border border-[var(--color-border)] object-cover" />
          <span className="absolute top-1 right-1">
            <IconButton variant="destructive-outline" size="icon-sm" label={removeLabel(file.name)} disabled={choice.disabled} onClick={() => choice.remove(index)}>
              <CloseIcon className="size-3.5" />
            </IconButton>
          </span>
          <figcaption className="truncate text-xs text-[var(--color-content-muted)]">{file.name}</figcaption>
        </figure>
      ))}
      {children}
    </div>
  );
}

/// «Adjuntar»: opens the picker. With no room left it stays off with its reason on the same button (MA1-A); while the whole
/// field is off (sending), it is simply off.
export function AttachButton({ choice, label, fullReason, size = "sm" }: {
  choice: FileChoice;
  label: string;
  fullReason: string;
  /// `touch` on the phone (44 px).
  size?: "sm" | "touch";
}): ReactNode {
  if (choice.full && !choice.disabled) {
    return <DisabledReason reason={fullReason}><Button type="button" variant="outline" size={size} disabled>{label}</Button></DisabledReason>;
  }
  return <Button type="button" variant="outline" size={size} disabled={choice.disabled} onClick={choice.open}>{label}</Button>;
}

/// What the last choice rejected (the type, the size, one too many), under the field, one line each.
export function FileProblems({ choice, text }: { choice: FileChoice; text: (file: RejectedFile) => string }): ReactNode {
  return choice.problems.length ? (
    <ul className="flex flex-col gap-1 text-sm text-[var(--color-danger-700)]" aria-live="polite">
      {choice.problems.map((item, index) => <li key={index}>{text(item)}</li>)}
    </ul>
  ) : null;
}

function formatVideoDuration(totalSeconds: number): string {
  const rounded = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(rounded / 60);
  const seconds = String(rounded % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/// A 16:9 video thumbnail with its first frame, ▶, duration (`m:ss`), optional upload progress bar and × (SO30-B, SO32, SO34).
/// When `onOpen` is passed it acts as a button that opens the viewer; in a form it carries its caption and its ×.
export function VideoThumbnail({
  blob,
  src,
  name,
  durationSeconds,
  progress,
  progressLabel,
  removeLabel,
  onRemove,
  onOpen,
  openLabel,
  disabled = false,
  size = "default",
}: {
  blob?: Blob;
  src?: string;
  name?: string;
  durationSeconds?: number;
  progress?: number | null;
  progressLabel?: string;
  removeLabel?: string;
  onRemove?: () => void;
  onOpen?: () => void;
  openLabel?: string;
  disabled?: boolean;
  size?: "default" | "compact";
}): ReactNode {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceKey = blob ?? src;
  const [measured, setMeasured] = useState<{ source: Blob | string | undefined; seconds: number } | null>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (blob) {
      const url = URL.createObjectURL(blob);
      element.src = url;
      return () => {
        element.removeAttribute("src");
        URL.revokeObjectURL(url);
      };
    }
    if (src) {
      element.src = src;
      return () => element.removeAttribute("src");
    }
    return undefined;
  }, [blob, src]);

  const measuredDuration = measured && measured.source === sourceKey ? measured.seconds : null;
  const effectiveDuration = durationSeconds !== undefined && Number.isFinite(durationSeconds)
    ? durationSeconds
    : measuredDuration;
  const percent = progress !== undefined && progress !== null
    ? Math.max(0, Math.min(100, Math.round(progress * 100)))
    : null;
  const widthClass = size === "compact" ? "h-16 aspect-video" : "w-42";

  const frameContent = (
    <>
      <video
        ref={videoRef}
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="size-full object-cover"
        onLoadedMetadata={event => {
          const element = event.currentTarget;
          if (Number.isFinite(element.duration) && element.duration >= 0) {
            setMeasured({ source: sourceKey, seconds: element.duration });
          }
          if (element.currentTime === 0) {
            try { element.currentTime = 0.001; } catch { /* jsdom does not seek media */ }
          }
        }}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="flex size-7 items-center justify-center rounded-full bg-white/90 text-[var(--color-sidebar)] shadow-xs">
          <PlayIcon className="size-3.5 translate-x-0.25" />
        </span>
      </span>
      {effectiveDuration !== null ? (
        <span className="pointer-events-none absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] leading-none font-medium tabular-nums text-white">
          {formatVideoDuration(effectiveDuration)}
        </span>
      ) : null}
      {percent !== null ? (
        <div
          role="progressbar"
          aria-label={progressLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-black/40"
        >
          <div className="h-full bg-[var(--color-brand-500)] transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
    </>
  );

  if (onOpen) {
    return (
      <Button
        type="button"
        variant="outline"
        aria-label={openLabel ?? name}
        onClick={onOpen}
        className={`relative ${widthClass} shrink-0 overflow-hidden bg-[var(--color-sidebar)] p-0`}
      >
        {frameContent}
      </Button>
    );
  }

  return (
    <figure className={`relative flex ${widthClass} flex-col gap-1`}>
      <div className="relative aspect-video w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-sidebar)]">
        {frameContent}
      </div>
      {onRemove && removeLabel ? (
        <span className="absolute top-1 right-1">
          <IconButton variant="destructive-outline" size="icon-sm" label={removeLabel} disabled={disabled} onClick={onRemove}>
            <CloseIcon className="size-3.5" />
          </IconButton>
        </span>
      ) : null}
      {name ? <figcaption className="truncate text-xs text-[var(--color-content-muted)]">{name}</figcaption> : null}
    </figure>
  );
}
