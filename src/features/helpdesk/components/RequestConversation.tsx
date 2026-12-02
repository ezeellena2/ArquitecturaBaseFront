import { useQuery } from "@tanstack/react-query";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { savePrivateBlob } from "@/shared/hooks/usePrivateFormFile";
import { calendarDateInZone, formatDateInZone, formatDateTimeInZone, formatTimeInZone } from "@/shared/lib/dateTime";
import { formatFileSize } from "@/shared/lib/fileSize";
import { AlertTriangleIcon } from "@/shared/ui/icons";
import { MessageBubble, MessageDateDivider, type MessageDeliveryState } from "@/shared/ui/MessageBubble";
import { MessageHistory } from "@/shared/ui/MessageHistory";
import { PhotoThumbnail } from "@/shared/ui/PhotoThumbnail";
import { PhotoViewer } from "@/shared/ui/PhotoViewer";
import { PrivateImage } from "@/shared/ui/PrivateImage";
import { Spinner } from "@/shared/ui/Spinner";
import { fetchHelpdeskCapture, helpdeskCaptureQueryKey, type HelpdeskCapture, type HelpdeskMessage, type HelpdeskRequestDetail } from "../api/helpdesk";

/** A bubble: the request itself or a message of its conversation. */
interface Entry {
  id: string;
  author: HelpdeskMessage["author"];
  text: string;
  atUtc: string;
  /** Only what is on its way or failed shows its delivery. */
  delivery: HelpdeskMessage["state"];
  withCaptures: boolean;
}

/**
 * The conversation of a request (SO6-A), with the shape of the app's WhatsApp chat: its background, the date of each day and a bubble
 * per message, starting at the bottom, in the last one. The request goes first, with its captures; then the support's comments and the
 * replies, by date. Whoever asked goes on the right, as «Vos» or by their name when it is someone else; the support, on the left. A
 * request or a reply on its way says «Enviando» after the hour, and one that failed, «No se pudo enviar» in the tone of a failed
 * delivery (the server retries it).
 */
export function RequestConversation({ request, timeZone }: { request: HelpdeskRequestDetail; timeZone: string | undefined }) {
  const { t, i18n } = useTranslation("helpdesk");
  const language = i18n.language;
  const viewport = useRef<HTMLDivElement>(null);
  const entries: Entry[] = [
    { id: request.id, author: "requester", text: request.description, atUtc: request.createdAtUtc, withCaptures: true,
      delivery: request.state === "sending" || request.state === "failed" ? request.state : null },
    ...request.messages.map(message => ({ id: message.id, author: message.author, text: message.text, atUtc: message.createdAtUtc, delivery: message.state, withCaptures: false })),
  ];
  const count = entries.length;
  // It starts at the bottom and goes back there when a message arrives.
  useLayoutEffect(() => { const node = viewport.current; if (node) node.scrollTop = node.scrollHeight; }, [count]);
  const deliveries: Partial<Record<NonNullable<Entry["delivery"]>, { state: MessageDeliveryState; label: string }>> = {
    sending: { state: "pending", label: t("panel.sending") }, failed: { state: "failed", label: t("panel.failed") } };
  const requester = request.isMine ? t("panel.you") : request.requesterName;
  return <MessageHistory ref={viewport} label={t("panel.conversation")}>
    {/* A short conversation sits at the bottom too, over the last message. */}
    <div className="flex min-h-full flex-col justify-end">
      {entries.map((entry, index) => {
        const day = calendarDateInZone(entry.atUtc, timeZone);
        const newDay = index === 0 || calendarDateInZone(entries[index - 1].atUtc, timeZone) !== day;
        return <Fragment key={entry.id}>
          {newDay ? <MessageDateDivider date={day} label={formatDateInZone(entry.atUtc, language, timeZone)} /> : null}
          <MessageBubble direction={entry.author === "requester" ? "outgoing" : "incoming"} text={entry.text}
            author={entry.author === "requester" ? requester : t("panel.support")} timestamp={entry.atUtc}
            timeLabel={formatTimeInZone(entry.atUtc, language, timeZone)} dateLabel={formatDateTimeInZone(entry.atUtc, language, timeZone)}
            delivery={entry.delivery ? deliveries[entry.delivery] : undefined}
            attachment={entry.withCaptures && request.captures.length ? <RequestCaptures requestId={request.id} captures={request.captures} /> : undefined} />
        </Fragment>;
      })}
    </div>
  </MessageHistory>;
}

/** The bytes of a capture, read once with the visibility of its request (private, like the photos of Formularios). */
function useCapture(requestId: string, capture: HelpdeskCapture) {
  return useQuery({
    queryKey: helpdeskCaptureQueryKey(requestId, capture.id), queryFn: ({ signal }) => fetchHelpdeskCapture(requestId, capture.id, signal), staleTime: Infinity,
  });
}

/** The captures of the request in thumbnails inside its bubble; one opens the viewer, which goes through all of them. */
function RequestCaptures({ requestId, captures }: { requestId: string; captures: readonly HelpdeskCapture[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const thumbnails = (selected?: number) => captures.map((capture, index) => <CaptureThumbnail key={capture.id} requestId={requestId} capture={capture}
    number={index + 1} selected={selected === undefined ? undefined : selected === index} onOpen={() => setOpen(index)} />);
  return <>
    <div className="mt-2 flex flex-wrap gap-2">{thumbnails()}</div>
    {open !== null ? <CaptureViewer requestId={requestId} captures={captures} index={open} thumbnails={thumbnails(open)} onIndex={setOpen} onClose={() => setOpen(null)} /> : null}
  </>;
}

function CaptureThumbnail({ requestId, capture, number, selected, onOpen }: {
  requestId: string; capture: HelpdeskCapture; number: number; selected?: boolean; onOpen: () => void;
}) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const query = useCapture(requestId, capture);
  // While it loads its place turns, as every wait does, and its name already says «Cargando…».
  const state = query.data ? "" : " · " + t(query.isPending ? "common:files.loading" : "common:files.unavailable");
  return <PhotoThumbnail label={t("panel.openCapture", { number }) + state} selected={selected} onClick={onOpen}>
    {query.data ? <PrivateImage blob={query.data} alt="" className="h-full w-full object-cover" />
      : query.isPending ? <Spinner decorative /> : <span aria-hidden="true"><AlertTriangleIcon className="size-5" /></span>}
  </PhotoThumbnail>;
}

function CaptureViewer({ requestId, captures, index, thumbnails, onIndex, onClose }: {
  requestId: string; captures: readonly HelpdeskCapture[]; index: number; thumbnails: ReactNode; onIndex: (index: number) => void; onClose: () => void;
}) {
  const { t, i18n } = useTranslation("helpdesk");
  const capture = captures[index];
  const query = useCapture(requestId, capture);
  const name = t("panel.captureFile", { number: index + 1, extension: capture.contentType === "image/png" ? "png" : "jpg" });
  return <PhotoViewer title={t("panel.capture", { number: index + 1 })} name={name} size={query.data ? formatFileSize(query.data.size, i18n.language) : ""}
    index={index} count={captures.length} blob={query.data} loading={query.isPending} thumbnails={thumbnails} onIndex={onIndex} onClose={onClose}
    onDownload={() => { if (query.data) savePrivateBlob(query.data, name); }} />;
}
