import { Children, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircleIcon, CheckCheckIcon, CheckIcon, ClockIcon, InfoIcon } from "./icons";

export type MessageDeliveryState = "pending" | "sent" | "delivered" | "read" | "failed" | "uncertain" | "reviewed" | "unknown";

const deliveryIcons = {
  pending: ClockIcon, sent: CheckIcon, delivered: CheckCheckIcon, read: CheckCheckIcon,
  failed: AlertCircleIcon, uncertain: AlertCircleIcon, reviewed: InfoIcon, unknown: InfoIcon,
} satisfies Record<MessageDeliveryState, typeof ClockIcon>;

// Presentation only: the caller supplies localized content and the delivery stage it can confirm.
export function MessageBubble({ direction, tone, text, timestamp, timeLabel, dateLabel, author, delivery, attachment, describedBy, children }: {
  direction: "incoming" | "outgoing";
  /** Grey instead of the colour of its side, for what no person wrote, such as a failure the app logged by itself. */
  tone?: "neutral";
  text: string;
  timestamp: string;
  timeLabel: string;
  dateLabel: string;
  author?: string;
  delivery?: { state: MessageDeliveryState; label: string };
  attachment?: ReactNode;
  /** The id of what explains the message outside it, such as a line of the history under it. */
  describedBy?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = delivery ? deliveryIcons[delivery.state] : undefined;
  const details = Children.toArray(children);
  return <article className="message-item" data-direction={direction} data-tone={tone} aria-label={t(`messages.${direction}`)} aria-describedby={describedBy}>
    <div className="message-bubble"><p>{text}</p>{attachment}</div>
    <div className="message-metadata">
      {author ? <span>{author} ·</span> : null}
      <time dateTime={timestamp} aria-label={dateLabel}>{timeLabel}</time>
      {delivery && Icon ? <span className="message-delivery" data-state={delivery.state}><Icon className="size-3.5" /><span>{delivery.label}</span></span> : null}
    </div>
    {details.length ? <div className="message-details" data-state={delivery?.state}>{details}</div> : null}
  </article>;
}

export function MessageDateDivider({ date, label }: { date: string; label: string }) {
  return <div className="message-date"><time dateTime={date}>{label}</time></div>;
}
