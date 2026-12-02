import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { formatNumber } from "@/shared/lib/numberFormat";
import { supportContext } from "@/shared/lib/supportContext";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { AttachButton, FileProblems, ImageThumbnails } from "@/shared/ui/FileChoice";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { notify } from "@/shared/ui/notifications";
import { Picker } from "@/shared/ui/Picker";
import { Spinner } from "@/shared/ui/Spinner";
import { Textarea } from "@/shared/ui/textarea";
import { createHelpdeskRequest, fetchHelpdeskLimits, helpdeskLimitsQueryKey, helpdeskQueryKeyRoot, type HelpdeskLimits, type HelpdeskRequest,
  type HelpdeskRequestType } from "../api/helpdesk";

interface Props {
  onClose: () => void;
  /// The request was saved: the list was read again before, so a button that left with the empty list is already gone.
  onSent: (request: HelpdeskRequest) => void;
  /// Where the focus goes when the button that opened the dialog is no longer there: the band's «Nuevo pedido».
  fallbackFocus: RefObject<HTMLElement | null>;
}

/// «Nuevo pedido al soporte» (SO2): the usual dialog of 32rem, full screen on the phone (SO5). It is mounted only while open, and
/// closing does not ask. The limits, the accepted types and the version come from the server (`GET api/helpdesk/limits`).
export function NewRequestDialog({ onClose, onSent, fallbackFocus }: Props) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const restoreFocus = useRestoreFocusOnClose(true, fallbackFocus);
  const limits = useQuery({ queryKey: helpdeskLimitsQueryKey, queryFn: ({ signal }) => fetchHelpdeskLimits(signal) });
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent mobileFullscreen aria-describedby={undefined} className="flex flex-col" onCloseAutoFocus={restoreFocus}>
        <DialogHeader><DialogTitle>{t("dialog.title")}</DialogTitle></DialogHeader>
        {limits.data ? <NewRequestForm limits={limits.data} onCancel={onClose} onSent={onSent} />
          : limits.isError ? <EmptyState embedded title={t("dialog.limitsFailed")}
            action={<Button type="button" variant="outline" onClick={() => void limits.refetch()}>{t("common:actions.retry")}</Button>} />
          : <div className="flex justify-center py-8"><Spinner /></div>}
      </DialogContent>
    </Dialog>
  );
}

type Problems = { title?: string; description?: string };

/// The fields of the dialog where a 400 of the server goes; anything else goes to the notice.
const visibleFields = ["type", "title", "description", "files"];
/// One notice for what happened with a send; a new one takes its place.
const feedbackId = "helpdesk:new-request";
const requestsKey = [...helpdeskQueryKeyRoot, "requests"];

function NewRequestForm({ limits, onCancel, onSent }: { limits: HelpdeskLimits; onCancel: () => void; onSent: (request: HelpdeskRequest) => void }) {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const phone = useMediaQuery("(width < 640px)");
  // What travels besides what the person writes, read once when the dialog opens: the screen before Soporte and the last error.
  const [context] = useState(supportContext);
  const screen = context.screen ?? { name: t("title"), path: "/soporte" };
  const [type, setType] = useState<HelpdeskRequestType>("problem");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  // It checks on sending; after the first try, while it is corrected.
  const [checked, setChecked] = useState(false);
  const ids = { type: useId(), title: useId(), description: useId() };
  // What the server said of the last send: its errors in their fields, its wait and its lack of permission (SO3).
  const [serverErrors, setServerErrors] = useState<Record<string, string[]>>({});
  const [forbidden, setForbidden] = useState(false);
  const reread = useRereadAfterForbidden();
  const wait = useCountdown(0);
  const waitText = useWaitText();
  const { restart } = wait;
  // The focus goes to «Tipo» when the form shows, also if the limits arrived after the dialog opened.
  useEffect(() => document.getElementById(ids.type)?.focus(), [ids.type]);
  const send = useMutation({
    mutationFn: createHelpdeskRequest,
    onMutate: () => setServerErrors({}),
    // The request is saved and the ticket is created apart (SO3). The list is read again before closing: its new row is in sight
    // and a «Nuevo pedido» that left with the empty list is gone. The notice says the number if Jira answered in time.
    onSuccess: async request => {
      await queryClient.invalidateQueries({ queryKey: requestsKey });
      notify(request.state === "received" && request.ticketKey
        ? { id: feedbackId, kind: "success", message: t("sent.received", { key: request.ticketKey }) }
        : { id: feedbackId, kind: "info", message: t("sent.saved") });
      onSent(request);
    },
    // A failure keeps the dialog open with what was written. Each error of a 400 goes under its field; a 403 is the lack of
    // permission inside the dialog and reads the permissions again (SP2); a 429 waits on «Enviar»; a 5xx or a cut network is
    // uncertain: the request may have been saved, so the list is read again and the notice never says it could not be done.
    onError: error => {
      const feedback = errorFeedback(error, { writing: true, fields: visibleFields });
      setServerErrors(feedback.fields);
      if (feedback.kind === "forbidden") { setForbidden(true); reread(); return; }
      if (feedback.kind === "session" || feedback.kind === "cancelled" || feedback.kind === "fields") return;
      if (feedback.kind === "wait") restart(Math.max(1, feedback.retryAfterSeconds ?? 60));
      if (feedback.kind === "uncertain") void queryClient.invalidateQueries({ queryKey: requestsKey });
      notify({ id: feedbackId, kind: "error", message: feedback.kind === "uncertain" ? operationalErrorMessage(error, t) : feedback.detail ?? t("common:states.error") });
    },
  });
  const choice = useFileChoice({ files, onChange: setFiles, accept: limits.acceptedTypes, maxBytes: limits.maxCaptureBytes, maxFiles: limits.maxCaptures,
    disabled: send.isPending });
  const megabytes = (bytes: number) => formatNumber(bytes / 1024 / 1024, i18n.language, { maximumFractionDigits: 1 });
  const problemText = ({ name, size, problem }: RejectedFile) => problem === "type" ? t("dialog.captureType", { name })
    : problem === "size" ? t("dialog.captureSize", { name, size: megabytes(size), max: megabytes(limits.maxCaptureBytes) })
    : t("dialog.captureCount", { name, max: limits.maxCaptures });
  const check = (value: string, max: number) => !value.trim() ? t("dialog.required") : value.trim().length > max ? t("dialog.tooLong", { max }) : undefined;
  const problems: Problems = { title: check(title, limits.maxTitleLength), description: check(description, limits.maxDescriptionLength) };
  // The check of the browser goes first; what the server said stays under its field until the next send.
  const shown: Problems = { title: (checked ? problems.title : undefined) ?? serverErrors.title?.[0],
    description: (checked ? problems.description : undefined) ?? serverErrors.description?.[0] };

  function submit(event: FormEvent) {
    event.preventDefault();
    // Enter in a field submits too: while the server asks to wait, nothing goes.
    if (wait.isRunning || send.isPending) return;
    setChecked(true);
    const first = problems.title ? ids.title : problems.description ? ids.description : undefined;
    if (first) { document.getElementById(first)?.focus(); return; }
    send.mutate({ type, title: title.trim(), description: description.trim(), screenName: screen.name, screenPath: screen.path,
      lastTraceId: context.lastTraceId, files });
  }

  const sent = [
    { key: "recipient", label: t("dialog.recipient"), value: t("dialog.recipientValue") },
    { key: "name", label: t("dialog.yourName"), value: user?.displayName ?? "—" },
    { key: "email", label: t("dialog.yourEmail"), value: user?.email ?? "—" },
    { key: "screen", label: t("dialog.screen"), value: screen.name },
    { key: "version", label: t("dialog.version"), value: limits.version },
    ...context.lastTraceId ? [{ key: "lastError", label: t("dialog.lastError"), value: context.lastTraceId }] : [],
  ];

  if (forbidden) return <>
    <EmptyState embedded title={t("common:errors.forbidden.title")} />
    <DialogFooter className="shrink-0"><Button type="button" variant="outline" onClick={onCancel}>{t("common:actions.close")}</Button></DialogFooter>
  </>;

  return (
    <form noValidate className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={submit}>
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
        <FormField label={t("dialog.type")} error={serverErrors.type?.[0]}>
          <Picker id={ids.type} label={t("dialog.type")} options={(["problem", "improvement"] as const).map(option => ({ id: option, label: t("types." + option) }))}
            value={type} onChange={next => setType(next === "improvement" ? "improvement" : "problem")} />
        </FormField>
        <FormField label={t("dialog.subject")} error={shown.title}>
          <Input id={ids.title} value={title} onChange={event => setTitle(event.target.value)} />
        </FormField>
        <FormField label={type === "problem" ? t("dialog.whatHappened") : t("dialog.whatYouNeed")} error={shown.description}>
          <Textarea id={ids.description} rows={5} value={description} onChange={event => setDescription(event.target.value)} />
        </FormField>
        {/* The screenshots: «Adjuntar» in the row of the label; they can also be pasted or dropped on the field (SO2). */}
        <div className="flex flex-col gap-1.5" {...choice.zone}>
          {choice.input}
          <FormField label={t("dialog.captures")} error={serverErrors.files?.[0]} action={<AttachButton choice={choice} label={t("dialog.attach")} size={phone ? "touch" : "sm"}
            fullReason={limits.maxCaptures === 0 ? t("dialog.noCaptures") : t("dialog.capturesFull", { count: limits.maxCaptures })} />}>
            <ImageThumbnails choice={choice} removeLabel={name => t("dialog.removeCapture", { name })} />
          </FormField>
          <FileProblems choice={choice} text={problemText} />
        </div>
        <DataList items={sent} />
      </div>
      <DialogFooter className="shrink-0 max-sm:grid max-sm:grid-cols-2">
        <Button type="button" variant="outline" onClick={onCancel}>{t("common:actions.cancel")}</Button>
        <DisabledReason reason={wait.isRunning ? t("common:code.retryIn", { wait: waitText(wait.seconds) }) : null} className="max-sm:*:w-full">
          <Button type="submit" disabled={wait.isRunning} pending={send.isPending}>{send.isPending ? t("dialog.sending") : t("dialog.send")}</Button>
        </DisabledReason>
      </DialogFooter>
    </form>
  );
}
