import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { calendarDateInZone, formatDateInZone, formatDateTimeInZone, formatTimeInZone } from "@/shared/lib/dateTime";
import { formatFileSize } from "@/shared/lib/fileSize";
import { VideoThumbnail } from "@/shared/ui/FileChoice";
import { AlertTriangleIcon } from "@/shared/ui/icons";
import { MessageBubble, MessageDateDivider, type MessageDeliveryState } from "@/shared/ui/MessageBubble";
import { MessageHistory } from "@/shared/ui/MessageHistory";
import { PhotoThumbnail } from "@/shared/ui/PhotoThumbnail";
import { PhotoViewer } from "@/shared/ui/PhotoViewer";
import { PrivateImage } from "@/shared/ui/PrivateImage";
import { Spinner } from "@/shared/ui/Spinner";
import {
  enableHelpdeskPlayback, fetchHelpdeskCapture, helpdeskCaptureQueryKey, type HelpdeskCapture, type HelpdeskMessage, type HelpdeskRequestDetail,
  type HelpdeskVideo,
} from "../api/helpdesk";

/** A bubble: the request itself or a message of its conversation. */
interface Entry {
  id: string;
  author: HelpdeskMessage["author"];
  authorName: string;
  text: string;
  atUtc: string;
  /** Only what is on its way or failed shows its delivery. */
  delivery: HelpdeskMessage["state"];
  withAttachments: boolean;
  /** What the app wrote by itself, with nobody asking: a «Sistema» request and its «Volvió a pasar», in grey (SO62-A). */
  bySystem: boolean;
}

type RequestAttachment =
  | { readonly kind: "capture"; readonly number: number; readonly file: HelpdeskCapture }
  | { readonly kind: "video"; readonly file: HelpdeskVideo };

function videoExtension(contentType: HelpdeskVideo["contentType"]): string {
  if (contentType === "video/quicktime") return "mov";
  if (contentType === "video/webm") return "webm";
  return "mp4";
}

/**
 * The conversation of a request (SO6-A, SO32 and SO41), with the shape of the app's WhatsApp chat: its background, the date of each
 * day and a bubble per message, starting at the bottom, in the last one. The request goes first, with its captures and its video; then
 * the support's comments and the replies, by date. The people of the company go on the right with their name («Vos» for whoever
 * opens it, «Sin nombre» for an account without one, AB-259) and the support on the left; an adhesion says «A mí también me pasa.»
 * and then what was written, if anything. What the app wrote by itself, a «Sistema» request (its description, one line per datum)
 * and «Volvió a pasar», goes on the right in grey, with «Sistema» (SO62-A).
 */
export function RequestConversation({ request, timeZone }: { request: HelpdeskRequestDetail; timeZone: string | undefined }) {
  const { t, i18n } = useTranslation("helpdesk");
  const language = i18n.language;
  const viewport = useRef<HTMLDivElement>(null);
  const system = request.origin === "system";
  const requester = system ? t("origins.system") : request.isMine ? t("panel.you") : request.requesterName ?? t("unnamed");
  const entries: Entry[] = [
    { id: request.id, author: "requester", authorName: requester, text: request.description, atUtc: request.createdAtUtc, withAttachments: true,
      delivery: request.state === "sending" || request.state === "failed" ? request.state : null, bySystem: system },
    ...request.messages.map(message => ({
      id: message.id,
      author: message.author,
      authorName: message.author === "support"
        ? t("panel.support")
        : message.kind === "recurred" ? t("origins.system")
        : message.isMine ? t("panel.you") : message.authorName ?? t("unnamed"),
      text: message.kind === "meToo"
        ? (message.text ? `${t("join.prefix")} ${message.text}` : t("join.prefix"))
        : message.text,
      atUtc: message.createdAtUtc,
      delivery: message.state,
      withAttachments: false,
      bySystem: message.kind === "recurred",
    })),
  ];
  const count = entries.length;
  // It starts at the bottom and goes back there when a message arrives.
  useLayoutEffect(() => { const node = viewport.current; if (node) node.scrollTop = node.scrollHeight; }, [count]);
  const deliveries: Partial<Record<NonNullable<Entry["delivery"]>, { state: MessageDeliveryState; label: string }>> = {
    sending: { state: "pending", label: t("panel.sending") }, failed: { state: "failed", label: t("panel.failed") } };
  const hasAttachments = request.captures.length > 0 || request.video !== null;

  return <MessageHistory ref={viewport} label={t("panel.conversation")}>
    {/* A short conversation sits at the bottom too, over the last message. */}
    <div className="flex min-h-full flex-col justify-end">
      {entries.map((entry, index) => {
        const day = calendarDateInZone(entry.atUtc, timeZone);
        const newDay = index === 0 || calendarDateInZone(entries[index - 1].atUtc, timeZone) !== day;
        return <Fragment key={entry.id}>
          {newDay ? <MessageDateDivider date={day} label={formatDateInZone(entry.atUtc, language, timeZone)} /> : null}
          <MessageBubble direction={entry.author === "requester" ? "outgoing" : "incoming"} tone={entry.bySystem ? "neutral" : undefined} text={entry.text}
            author={entry.authorName} timestamp={entry.atUtc}
            timeLabel={formatTimeInZone(entry.atUtc, language, timeZone)} dateLabel={formatDateTimeInZone(entry.atUtc, language, timeZone)}
            delivery={entry.delivery ? deliveries[entry.delivery] : undefined}
            attachment={entry.withAttachments && hasAttachments
              ? <RequestAttachments requestId={request.id} captures={request.captures} video={request.video} />
              : undefined} />
        </Fragment>;
      })}
    </div>
  </MessageHistory>;
}

function attachmentBlobOptions(requestId: string, file: { id: string }) {
  return queryOptions({
    queryKey: helpdeskCaptureQueryKey(requestId, file.id),
    queryFn: ({ signal }) => fetchHelpdeskCapture(requestId, file.id, signal),
    staleTime: Infinity,
  });
}

/** The captures and the video of the request in thumbnails inside its first bubble; clicking any opens PhotoViewer (SO32). */
function RequestAttachments({
  requestId, captures, video,
}: {
  requestId: string;
  captures: readonly HelpdeskCapture[];
  video: HelpdeskVideo | null;
}) {
  const { t } = useTranslation("helpdesk");
  const [open, setOpen] = useState<number | null>(null);
  const items: RequestAttachment[] = [
    ...captures.map((file, index): RequestAttachment => ({ kind: "capture", number: index + 1, file })),
    ...(video ? [{ kind: "video", file: video } satisfies RequestAttachment] : []),
  ];

  // The video's thumbnail is the dark frame with ▶ of `VideoThumbnail` without bytes (SO32): drawing its first frame would download
  // all of it before anyone touches ▶.
  const thumbnails = (selected?: number) => items.map((item, index) => item.kind === "capture"
    ? <CaptureThumbnail key={item.file.id} requestId={requestId} capture={item}
      selected={selected === undefined ? undefined : selected === index} onOpen={() => setOpen(index)} />
    : <VideoThumbnail key={item.file.id} size="compact" openLabel={t("panel.openVideo")} onOpen={() => setOpen(index)} />);

  return <>
    <div className="mt-2 flex flex-wrap gap-2">{thumbnails()}</div>
    {open !== null ? (
      <AttachmentViewer
        requestId={requestId}
        items={items}
        hasVideo={video !== null}
        index={open}
        thumbnails={thumbnails(open)}
        onIndex={setOpen}
        onClose={() => setOpen(null)}
      />
    ) : null}
  </>;
}

function CaptureThumbnail({ requestId, capture, selected, onOpen }: {
  requestId: string; capture: Extract<RequestAttachment, { kind: "capture" }>; selected?: boolean; onOpen: () => void;
}) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const query = useQuery(attachmentBlobOptions(requestId, capture.file));
  // While it loads its place turns, as every wait does, and its name already says «Cargando…».
  const state = query.data ? "" : " · " + t(query.isPending ? "common:files.loading" : "common:files.unavailable");
  return <PhotoThumbnail label={t("panel.openCapture", { number: capture.number }) + state} selected={selected} onClick={onOpen}>
    {query.data ? <PrivateImage blob={query.data} alt="" className="h-full w-full object-cover" />
      : query.isPending ? <Spinner decorative /> : <span aria-hidden="true"><AlertTriangleIcon className="size-5" /></span>}
  </PhotoThumbnail>;
}

function AttachmentViewer({
  requestId, items, hasVideo, index, thumbnails, onIndex, onClose,
}: {
  requestId: string;
  items: readonly RequestAttachment[];
  hasVideo: boolean;
  index: number;
  thumbnails: ReactNode;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("helpdesk");
  const item = items[index]!;
  const capture = useQuery({ ...attachmentBlobOptions(requestId, item.file), enabled: item.kind === "capture" });
  const playback = useQuery({
    queryKey: ["helpdesk-playback", requestId, item.file.id],
    queryFn: ({ signal }) => enableHelpdeskPlayback(requestId, item.file.id, signal),
    enabled: item.kind === "video",
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const download = useMutation({
    mutationFn: ({ fileId, fileName }: { fileId: string; fileName: string }) =>
      fetchHelpdeskCapture(requestId, fileId).then(content => savePrivateBlob(content, fileName)),
  });
  const title = item.kind === "capture" ? t("panel.capture", { number: item.number }) : t("panel.video");
  const name = item.kind === "capture"
    ? t("panel.captureFile", { number: item.number, extension: item.file.contentType === "image/png" ? "png" : "jpg" })
    : t("panel.videoFile", { extension: videoExtension(item.file.contentType) });
  const description = hasVideo ? t("panel.attachmentPosition", { index: index + 1, count: items.length }) : undefined;

  const content = item.kind === "capture" ? capture.data : undefined;
  const size = item.kind === "video" ? item.file.size : content?.size;

  return (
    <PhotoViewer
      title={title}
      name={name}
      size={size === undefined ? "" : formatFileSize(size, i18n.language)}
      index={index}
      count={items.length}
      blob={content}
      videoSrc={item.kind === "video" ? playback.data : undefined}
      loading={item.kind === "video" ? playback.isPending : capture.isPending}
      thumbnails={thumbnails}
      description={description}
      onIndex={onIndex}
      onClose={onClose}
      downloading={download.isPending}
      onDownload={() => {
        if (content) savePrivateBlob(content, name);
        else download.mutate({ fileId: item.file.id, fileName: name });
      }}
    />
  );
}
