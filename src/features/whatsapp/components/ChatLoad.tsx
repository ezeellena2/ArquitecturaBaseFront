import { useQuery } from "@tanstack/react-query";
import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { readErrorMessage } from "@/shared/api/errorFeedback";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Banner } from "@/shared/ui/Banner";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Spinner } from "@/shared/ui/Spinner";
import { chatLoadKey, getLoad, type ChatLoad, type ChatLoadQuestion } from "../api/loads";
import { formatFormReplyValue, type FormReplyDisplayValue } from "../lib/formReplyValue";

/** What a discard sends: the load and the revision the operator saw. */
export interface LoadDiscard { loadId: string; revision: number; form: string; uncertain: boolean }

/**
 * CC8-A (AB-338): the load a person has in course, in a strip above the thread like «Necesita una persona», so it is seen although its
 * summary stayed far up. It carries no values: «Ver la carga» reads them, only with `formrecords.read`; «Descartar la carga» is only for
 * a paused one (Atención manual) with `whatsapp.send`.
 */
export function ChatLoadBanner({ load, timeZone, onView, onDiscard }: {
  load: ChatLoad; timeZone?: string; onView?: () => void; onDiscard?: () => void;
}) {
  const { t, i18n } = useTranslation("whatsapp");
  const paused = load.state === "Paused";
  // Once its confirmation gave up, only that is said: the response may be saved.
  const details = load.uncertain ? t("load.unfinished") : [
    load.requiredTotal ? t("load.required", { filled: load.requiredFilled, total: load.requiredTotal }) : null,
    load.state === "InProgress" && load.requiredFilled === load.requiredTotal ? t("load.awaitingConfirm") : null,
    load.expiresAtUtc ? t("load.expires", { date: formatDateTimeInZone(load.expiresAtUtc, i18n.resolvedLanguage ?? "es", timeZone) }) : null,
  ].filter(Boolean).join(" · ");
  // Below 640 px one under the other: the banner does not shrink its actions, and side by side they run past it at 320 px.
  const actions = onView || onDiscard ? <div className="flex flex-col items-end gap-2 sm:flex-row">
    {onView ? <Button type="button" variant="outline" size="sm" onClick={onView}>{t("load.view")}</Button> : null}
    {onDiscard ? <Button type="button" variant="outline" size="sm" onClick={onDiscard}>{t("load.discard")}</Button> : null}
  </div> : undefined;
  return <Banner tone="info" action={actions}>
    <span className="font-semibold">{t(paused ? "load.paused" : "load.inCourse", { form: load.form })}</span>{details ? " · " + details : null}
  </Banner>;
}

/**
 * «Ver la carga»: the data of the latest revision, like its summary. The operator neither edits nor confirms it. The values are read on
 * every opening and are not kept after it closes.
 */
export function ChatLoadDialog({ readRoot, contactId, load, timeZone, open, onOpenChange, onDiscard, focusFallback }: {
  readRoot: readonly unknown[]; contactId: string; load: ChatLoad; timeZone?: string; open: boolean; onOpenChange: (open: boolean) => void;
  onDiscard?: (discard: LoadDiscard) => void; focusFallback: RefObject<HTMLElement | null>;
}) {
  const { t, i18n } = useTranslation("whatsapp");
  const { t: common } = useTranslation();
  const restoreFocus = useRestoreFocusOnClose(open, focusFallback);
  const language = i18n.resolvedLanguage ?? "es";
  const query = useQuery({ queryKey: [...chatLoadKey(readRoot, contactId), load.revision, load.state], enabled: open, gcTime: 0, staleTime: 0, retry: false,
    queryFn: ({ signal }) => getLoad(contactId, signal) });
  const data = query.data;
  const at = (instant: string) => formatDateTimeInZone(instant, language, timeZone);
  const subtitle = data ? [t("load.revision", { revision: data.revision }), t("load.started", { date: at(data.startedAtUtc) }),
    data.expiresAtUtc ? t("load.expires", { date: at(data.expiresAtUtc) }) : null, data.state === "Paused" ? t("load.statePaused") : null]
    .filter(Boolean).join(" · ") : undefined;
  // The load ended while the dialog was open or before it was read.
  const ended = query.error instanceof ApiError && query.error.status === 404;
  const labels = { missing: "—", yes: t("forms.reply.yes"), no: t("forms.reply.no") };
  function value(question: ChatLoadQuestion) {
    if (question.type === "photo" || question.type === "document") {
      if (!question.files.length) return "—";
      const unnamed = question.type === "photo" ? "load.photo" : "load.document";
      return <ul>{question.files.map((file, index) => <li key={index}>{file.name ?? t(unnamed, { date: at(file.receivedAtUtc) })}</li>)}</ul>;
    }
    return <span className="whitespace-pre-wrap">{formatFormReplyValue(display(question), language, labels) ?? "—"}</span>;
  }
  // As the summary: the questions under the title of their section, in the version's order.
  const sections: { title?: string; questions: ChatLoadQuestion[] }[] = [];
  for (const question of data?.questions ?? []) {
    const last = sections.at(-1);
    if (last && last.title === question.section) last.questions.push(question);
    else sections.push({ title: question.section, questions: [question] });
  }
  function row(question: ChatLoadQuestion) {
    const marks = [question.review ? t("load.review") : null, question.isDefault ? t("load.byDefault") : null].filter(Boolean).join(" ");
    return { key: question.fieldId, label: question.label,
      value: marks ? <>{value(question)} <span className="text-[var(--color-content-muted)]">{marks}</span></> : value(question) };
  }
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent onCloseAutoFocus={restoreFocus} {...(subtitle ? {} : { "aria-describedby": undefined })}>
      <DialogHeader>
        <DialogTitle>{t("load.dialogTitle", { form: data?.form ?? load.form })}</DialogTitle>
        {subtitle ? <DialogDescription>{subtitle}</DialogDescription> : null}
      </DialogHeader>
      {/* The box keeps its height while it loads, so the dialog does not jump when the data arrives. */}
      <div className="min-h-48 min-w-0">
        {query.isPending ? <div role="status" className="flex items-center gap-2 text-sm text-[var(--color-content-muted)]"><Spinner decorative />{t("load.loading")}</div>
          : ended ? <p className="text-sm text-[var(--color-content-muted)]">{t("load.ended")}</p>
          : query.isError ? <Banner tone="danger" action={<Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>{t("retry")}</Button>}>{readErrorMessage(query.error, t)}</Banner>
          : data?.questions ? <div className="space-y-3">{sections.map((section, index) => <section key={index} className="space-y-1" aria-label={section.title}>
              {section.title ? <h3 className="text-sm font-semibold">{section.title}</h3> : null}
              <DataList items={section.questions.map(row)} />
            </section>)}</div>
          : <p className="text-sm text-[var(--color-content-muted)]">{t("forms.reply.noPermission")}</p>}
      </div>
      <p className="text-sm text-[var(--color-content-muted)]">{t(data?.uncertain ?? load.uncertain ? "load.uncertainNote" : "load.onlyPerson")}</p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{common("actions.close")}</Button>
        {onDiscard && data?.state === "Paused" ? <Button type="button" variant="outline" onClick={() => onDiscard({ loadId: data.loadId, revision: data.revision, form: data.form, uncertain: data.uncertain })}>{t("load.discard")}</Button> : null}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function display(question: Exclude<ChatLoadQuestion, { type: "photo" | "document" }>): FormReplyDisplayValue {
  if (question.type === "multiChoice") return { type: "multiChoice", value: question.value?.map(choice => ({ label: choice.label })) ?? null };
  if (question.type === "choice") return { type: "choice", value: question.value?.label ?? null };
  if (question.type === "location") return { type: "location", value: question.value };
  if (question.type === "boolean") return { type: "boolean", value: question.value };
  return { type: question.type, value: question.value };
}
