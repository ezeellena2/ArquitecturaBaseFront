import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/button";
import { DataList, type DataListItem } from "@/shared/ui/DataList";
import { ChevronDownIcon } from "@/shared/ui/icons";
import type { AssistantReply } from "../api/chat";
import { handoffReasonText } from "../lib/assistantAgentDraft";
import { AssistantActionTag } from "./AssistantActionTag";
import { NeedsPersonBadge } from "./ChatNeedsPerson";

/**
 * What the assistant did and why, as the server kept it (AS4): the action with the tag of «Asistente», then in two columns its
 * place in a reply of several actions, the case (none when the assistant could not reply, H5, or followed no case: «Fallback»,
 * since «Cualquier otra cosa» was removed on 2026-12-21), the button the person tapped, why and what it used; a handoff ends with the mark and its reason, as in Probar. Empty data
 * do not show.
 */
function ReplyDetails({ reply, withAction }: { reply: AssistantReply; withAction: boolean }) {
  const { t } = useTranslation("whatsapp");
  const { t: agent } = useTranslation("whatsappAssistant");
  // A handoff because of a button already says what was tapped in its reason: it is not said twice.
  const tappedInReason = reply.kind === "Handoff" && reply.handoffReasonCode === "button";
  const button = reply.button?.trim();
  // H5: a handoff because the assistant could not reply followed no case; «Fallback» is a reply without a case either.
  const withoutCase = reply.caseSource === "Fallback" || reply.kind === "Handoff" && reply.handoffReasonCode === "assistantFailed";
  const rows: DataListItem[] = [
    ...(reply.count > 1 ? [{ key: "place", label: t("assistantReply.place"), value: t("assistantReply.placeValue", { ordinal: reply.ordinal, count: reply.count }) }] : []),
    ...(withoutCase ? [] : [{ key: "case", label: t("assistantReply.case"), value: reply.caseTitle?.trim() || "—" }]),
    ...(button && !tappedInReason ? [{ key: "tapped", label: t("assistantReply.tapped"), value: t("assistantReply.tappedValue", { title: button }) }] : []),
    ...(reply.reason.trim() ? [{ key: "why", label: t("assistantReply.why"), value: reply.reason }] : []),
    ...(reply.used.length ? [{ key: "used", label: t("assistantReply.used"), value: <ul className="flex flex-col gap-1">{reply.used.map((item, index) => <li key={index}>{item}</li>)}</ul> }] : []),
  ];
  return <div className="flex min-w-0 flex-col gap-2 text-left">
    {withAction ? <div><AssistantActionTag kind={reply.kind} label={agent("actions." + reply.kind)} /></div> : null}
    {rows.length ? <DataList items={rows} /> : null}
    {reply.kind === "Handoff" ? <p className="flex flex-wrap items-center gap-2"><NeedsPersonBadge /><span className="min-w-0 break-words">{handoffReasonText(agent, reply.handoffReasonCode, reply.handoffReason)}</span></p> : null}
  </div>;
}

/** Each reply keeps its own explanation closed until the operator asks for it. */
export function AssistantReplyWhy({ reply }: { reply: AssistantReply }) {
  const { t } = useTranslation("whatsapp");
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const section = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (expanded) section.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);

  return <section ref={section}>
    <Button type="button" variant="muted-link" size="sm" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(value => !value)}>
      {t("assistantReply.title")}
      <ChevronDownIcon aria-hidden="true" className={expanded ? "size-4 rotate-180" : "size-4"} />
    </Button>
    <div id={detailsId} hidden={!expanded} className="mt-1 rounded-[var(--radius-control)] bg-[var(--color-surface-muted)] p-3 text-sm">
      {expanded ? <ReplyDetails reply={reply} withAction /> : null}
    </div>
  </section>;
}

/**
 * A line of the history for what the assistant decided without a message: «Sin respuesta del asistente», or a handoff whose
 * message could not go out. The line says what happened and, under it, the same data as a why.
 */
export function AssistantEventLine({ reply }: { reply: AssistantReply }) {
  const { t } = useTranslation("whatsapp");
  return <div className="mx-auto mb-3 flex w-fit max-w-[min(88%,36.25rem)] flex-col items-center gap-1.5">
    <p className="text-center text-xs text-[var(--color-content-muted)]">{t(reply.kind === "Handoff" ? "assistantReply.handoff" : "assistantReply.noReply")}</p>
    <div className="w-full rounded-[var(--radius-control)] bg-[var(--color-surface-muted)] p-3 text-sm"><ReplyDetails reply={reply} withAction={false} /></div>
  </div>;
}
