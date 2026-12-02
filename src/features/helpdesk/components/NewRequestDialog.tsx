import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { formatNumber } from "@/shared/lib/numberFormat";
import { supportContext } from "@/shared/lib/supportContext";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { AttachButton, FileProblems, ImageThumbnails } from "@/shared/ui/FileChoice";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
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
  // The focus goes to «Tipo» when the form shows, also if the limits arrived after the dialog opened.
  useEffect(() => document.getElementById(ids.type)?.focus(), [ids.type]);
  const send = useMutation({
    mutationFn: createHelpdeskRequest,
    // The list is read again before closing: its new row is in sight and a «Nuevo pedido» that left with the empty list is gone.
    onSuccess: async request => { await queryClient.invalidateQueries({ queryKey: [...helpdeskQueryKeyRoot, "requests"] }); onSent(request); },
  });
  const choice = useFileChoice({ files, onChange: setFiles, accept: limits.acceptedTypes, maxBytes: limits.maxCaptureBytes, maxFiles: limits.maxCaptures,
    disabled: send.isPending });
  const megabytes = (bytes: number) => formatNumber(bytes / 1024 / 1024, i18n.language, { maximumFractionDigits: 1 });
  const problemText = ({ name, size, problem }: RejectedFile) => problem === "type" ? t("dialog.captureType", { name })
    : problem === "size" ? t("dialog.captureSize", { name, size: megabytes(size), max: megabytes(limits.maxCaptureBytes) })
    : t("dialog.captureCount", { name, max: limits.maxCaptures });
  const check = (value: string, max: number) => !value.trim() ? t("dialog.required") : value.trim().length > max ? t("dialog.tooLong", { max }) : undefined;
  const problems: Problems = { title: check(title, limits.maxTitleLength), description: check(description, limits.maxDescriptionLength) };
  const shown: Problems = checked ? problems : {};

  function submit(event: FormEvent) {
    event.preventDefault();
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

  return (
    <form noValidate className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={submit}>
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
        <FormField label={t("dialog.type")}>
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
          <FormField label={t("dialog.captures")} action={<AttachButton choice={choice} label={t("dialog.attach")} size={phone ? "touch" : "sm"}
            fullReason={limits.maxCaptures === 0 ? t("dialog.noCaptures") : t("dialog.capturesFull", { count: limits.maxCaptures })} />}>
            <ImageThumbnails choice={choice} removeLabel={name => t("dialog.removeCapture", { name })} />
          </FormField>
          <FileProblems choice={choice} text={problemText} />
        </div>
        <DataList items={sent} />
      </div>
      <DialogFooter className="shrink-0 max-sm:grid max-sm:grid-cols-2">
        <Button type="button" variant="outline" onClick={onCancel}>{t("common:actions.cancel")}</Button>
        <Button type="submit" pending={send.isPending}>{send.isPending ? t("dialog.sending") : t("dialog.send")}</Button>
      </DialogFooter>
    </form>
  );
}
