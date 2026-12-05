import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FormField } from "@/shared/ui/FormField";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { Textarea } from "@/shared/ui/textarea";
import { helpdeskReplyMaxLength, helpdeskRequestQueryKey, replyToHelpdeskRequest, type HelpdeskRequestDetail } from "../api/helpdesk";

/** What a reply sends, trimmed, and the messages that were already in sight, to recognise it if its answer gets lost. */
interface ReplySend {
  text: string;
  known: ReadonlySet<string>;
}

/**
 * «Tu respuesta» (SO6-A and SO42), at the foot of a request of whoever opens it or that they follow, which goes back to the ticket as
 * a comment with their name: whoever follows replies as whoever asked. It checks on replying, and then while it is corrected, that
 * something is written and the server's limit. While the request has no ticket yet («Enviando» or «No se pudo enviar») the box and
 * «Responder» are off, with the reason on «Responder». The panel mounts one per request, so what is written goes with its request.
 * It starts with `initialText`: what «Sigue pasando» had written when its question left without sending it (AB-262).
 */
export function RequestReply({ request, inputRef, initialText = "" }: {
  request: HelpdeskRequestDetail;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  initialText?: string;
}) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const client = useQueryClient();
  const reread = useRereadAfterForbidden();
  const phone = useMediaQuery("(width < 640px)");
  const ownBox = useRef<HTMLTextAreaElement>(null);
  const box = inputRef ?? ownBox;
  const [text, setText] = useState(initialText);
  // It checks on replying; after the first try, while it is corrected.
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const key = helpdeskRequestQueryKey(request.id);
  // One notice for what happened with a reply to this request; the next one takes its place.
  const noticeId = "helpdesk:reply:" + request.id;
  const noTicket = request.state === "sending" || request.state === "failed";
  const deletedTicket = request.state === "deleted";
  const off = noTicket || deletedTicket;
  // What was sent leaves the box only while it is still what the box says.
  const clear = (sent: string) => setText(current => current.trim() === sent ? "" : current);
  const send = useMutation({
    mutationFn: ({ text: sent }: ReplySend) => replyToHelpdeskRequest(request.id, sent),
    onMutate: () => setServerError(undefined),
    // Saved: the reply goes to the bottom of the conversation «Enviando», and reading the request every 2 s takes it to sent.
    onSuccess: async (message, { text: sent }) => {
      dismissNotification(noticeId);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<HelpdeskRequestDetail | null>(key, current => current && { ...current,
        messages: [...current.messages.filter(item => item.id !== message.id), message] });
      clear(sent);
      setChecked(false);
      box.current?.focus();
    },
    // A failure keeps what was written. The error of a 400 goes under the box, and a 403 reads the permissions again (SP1-B).
    // Anything else reads the request again: without a ticket the box turns off with its reason (409), a request that is gone
    // says so in the panel (404) and, after a 5xx or a cut network, which are uncertain, the box clears only if the reply is there
    // as one of whoever opens it: in a followed request, other people of the company write too (SO42).
    onError: async (error, { text: sent, known }) => {
      const feedback = errorFeedback(error, { writing: true, fields: ["text"] });
      if (feedback.kind === "session" || feedback.kind === "cancelled") return;
      if (feedback.kind === "forbidden") { reread(); return; }
      if (feedback.kind === "fields") { setServerError(feedback.fields.text?.[0]); box.current?.focus(); return; }
      const uncertain = feedback.kind === "uncertain";
      if (uncertain) notify({ id: noticeId, kind: "error", message: operationalErrorMessage(error, t) });
      else if (!(error instanceof ApiError && error.status === 404)) notify({ id: noticeId, kind: "error", message: feedback.detail ?? t("common:states.error") });
      await client.invalidateQueries({ queryKey: key });
      const read = client.getQueryData<HelpdeskRequestDetail | null>(key);
      if (uncertain && read?.messages.some(item => item.isMine && !known.has(item.id) && item.text === sent)) clear(sent);
    },
  });
  const trimmed = text.trim();
  const problem = !trimmed ? t("required") : trimmed.length > helpdeskReplyMaxLength ? t("tooLong", { max: helpdeskReplyMaxLength }) : undefined;
  // The check of the browser goes first; what the server said stays under the box until the next reply.
  const error = (checked ? problem : undefined) ?? serverError;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (off || send.isPending) return;
    setChecked(true);
    if (problem) { box.current?.focus(); return; }
    send.mutate({ text: trimmed, known: new Set(request.messages.map(message => message.id)) });
  }

  return <form noValidate onSubmit={submit} className="flex shrink-0 flex-col gap-2 border-t border-[var(--color-border)] px-4 py-3">
    {/* The box is named for the reader only, as the board draws it: its label stays out of sight. */}
    <div className="[&_label]:sr-only">
      <FormField label={t("reply.label")} error={error}>
        <Textarea ref={box} className="max-h-40" value={text} disabled={off} onChange={event => setText(event.target.value)} />
      </FormField>
    </div>
    <div className="flex justify-end">
      <DisabledReason reason={noTicket ? t("reply.noTicket") : deletedTicket ? t("reply.ticketDeleted") : null} className="max-sm:w-full">
        <Button type="submit" size={phone ? "touch" : "default"} className="max-sm:w-full" pending={send.isPending}>
          {t(send.isPending ? "reply.sending" : "reply.send")}
        </Button>
      </DisabledReason>
    </div>
  </form>;
}
