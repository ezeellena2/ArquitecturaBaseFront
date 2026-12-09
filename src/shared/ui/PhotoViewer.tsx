import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { IconButton } from "./IconButton";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { PrivateImage } from "./PrivateImage";

function PrivateVideo({ blob, label, className }: { blob: Blob; label: string; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const url = URL.createObjectURL(blob);
    element.src = url;
    return () => {
      element.pause();
      element.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return <video ref={videoRef} controls playsInline aria-label={label} className={className} />;
}

// Presentation only: the authorized consumer owns content, loading and downloads.
export function PhotoViewer({
  title, name, size, index, count, blob, videoSrc, loading, thumbnails, onIndex, onClose, onDownload, downloading, focusFallback, date, description,
}: {
  title: string;
  name: string;
  size: string;
  index: number;
  count: number;
  blob?: Blob;
  videoSrc?: string;
  loading: boolean;
  thumbnails: ReactNode;
  onIndex: (index: number) => void;
  onClose: () => void;
  onDownload: () => void;
  downloading?: boolean;
  date?: string;
  description?: string;
  focusFallback?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const isVideo = Boolean(blob?.type.startsWith("video/"));
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        className="gap-0 overflow-hidden p-0 sm:max-w-5xl"
        onCloseAutoFocus={restoreFocus}
        onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
          if (event.target instanceof HTMLVideoElement) return;
          if (event.key === "ArrowLeft" && index > 0) { event.preventDefault(); onIndex(index - 1); }
          if (event.key === "ArrowRight" && index < count - 1) { event.preventDefault(); onIndex(index + 1); }
        }}
      >
        <DialogHeader className="border-b bg-[var(--color-surface-header)] px-5 py-4 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description ?? t("files.photoPosition", { index: index + 1, count })}</DialogDescription>
        </DialogHeader>
        <div className="relative flex min-h-48 items-center justify-center bg-[var(--color-sidebar)] px-12 py-4 sm:min-h-80">
          {videoSrc
            ? <video src={videoSrc} controls playsInline preload="metadata" aria-label={name} className="max-h-[55svh] max-w-full" />
            : blob
            ? (isVideo
              ? <PrivateVideo blob={blob} label={name} className="max-h-[55svh] max-w-full" />
              : <PrivateImage blob={blob} alt={name} className="max-h-[55svh] max-w-full object-contain" />)
            : <p role={loading ? "status" : undefined} aria-hidden={!loading} className="text-sm text-[var(--color-sidebar-foreground)]">{t(loading ? "files.loading" : "files.unavailable")}</p>}
          <div className="absolute inset-y-0 left-1 flex items-center">
            <IconButton variant="outline" label={t("files.previous")} disabled={index === 0} onClick={() => onIndex(index - 1)}>
              <ChevronLeftIcon className="size-5" />
            </IconButton>
          </div>
          <div className="absolute inset-y-0 right-1 flex items-center">
            <IconButton variant="outline" label={t("files.next")} disabled={index === count - 1} onClick={() => onIndex(index + 1)}>
              <ChevronRightIcon className="size-5" />
            </IconButton>
          </div>
        </div>
        <div className="flex justify-start gap-2 overflow-x-auto border-b p-3 sm:justify-center">{thumbnails}</div>
        {/* The file reads as its name and one grey line, «86 KB · 09/11/2026, 14:00» (lista de chequeo, 2026-11-11). The consumer
            writes the date with the common formatter: this piece knows no feature. */}
        <DialogFooter className="flex-col items-center gap-3 p-4 sm:flex-row">
          <div className="min-w-0 flex-1 text-sm">
            <p className="break-words">{name}</p>
            <p className="text-xs text-[var(--color-content-muted)]">{[size, date].filter(Boolean).join(" · ")}</p>
          </div>
          <Button type="button" variant="outline" disabled={downloading || !(blob || videoSrc)} onClick={onDownload}>{t("files.download")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
