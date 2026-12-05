import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/FormField";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { Textarea } from "@/shared/ui/textarea";
import {
  confirmHelpdeskRequest, helpdeskRequestListsQueryKey, helpdeskRequestQueryKey, helpdeskStillHappeningMaxLength,
  type HelpdeskConfirmationSend, type HelpdeskRequestDetail,
} from "../api/helpdesk";

/**
 * «¿Se arregló?» (SO61-A), at the foot of the panel in the place of «Tu respuesta» while the server says the question waits for
 * whoever asked a resolved problem (`canConfirm`): the panel counts no days. «Se arregló» answers at once. «Sigue pasando» changes
 * the foot, right there, for what still happens, required and up to the server's limit, with «Cancelar», which goes back to the
 * question. The answer goes to the bottom of the conversation «Enviando», as a message of whoever asked, and «Tu respuesta» comes
 * back: `onAnswered` takes the focus there. Its errors go as in «Tu respuesta»; a 409 (the question is no longer due) reads the
 * request again, and the question goes away. What is written lives in the panel (`text`, `onTextChange`), so it is not lost if the
 * question leaves before it is sent (AB-262).
 */
export function RequestConfirmation({ request, text, onTextChange, onAnswered }: {
  request: HelpdeskRequestDetail;
  text: string;
  onTextChange: (text: string) => void;
  onAnswered: () => void;
}) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const client = useQueryClient();
  const reread = useRereadAfterForbidden();
  const phone = useMediaQuery("(width < 640px)");
  const questionId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const stillHappeningButton = useRef<HTMLButtonElement>(null);
  const [writing, setWriting] = useState(false);
  // Where the focus goes when the foot changes: the box when it opens, «Sigue pasando» when «Cancelar» closes it.
  const focusNext = useRef<"box" | "question" | null>(null);
  // It checks on sending; after the first try, while it is corrected.
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const key = helpdeskRequestQueryKey(request.id);
  // One notice for what happened with the answer; the next one takes its place.
  const noticeId = "helpdesk:confirmation:" + request.id;

  useLayoutEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "box") box.current?.focus();
    else if (target === "question") stillHappeningButton.current?.focus();
  }, [writing]);

  const confirm = useMutation({
    mutationFn: (body: HelpdeskConfirmationSend) => confirmHelpdeskRequest(request.id, body),
    onMutate: () => setServerError(undefined),
    // Saved: the answer goes to the bottom «Enviando» and the question leaves; reading the request every 2 s takes it to sent and,
    // with «Sigue pasando», to «Recibido» once the ticket is reopened. The request and the list are read again.
    onSuccess: async message => {
      dismissNotification(noticeId);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<HelpdeskRequestDetail | null>(key, current => current && { ...current, canConfirm: undefined,
        messages: [...current.messages.filter(item => item.id !== message.id), message] });
      onAnswered();
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey }),
      ]);
    },
    // As «Tu respuesta»: a failure keeps what was written, the error of a 400 goes under the box and a 403 reads the permissions
    // again (SP1-B). Anything else reads the request again: a 409 takes the question away, a request that is gone says so in the
    // panel (404) and, after a 5xx or a cut network, which are uncertain, the question stays only if the answer was not saved.
    onError: async error => {
      const feedback = errorFeedback(error, { writing: true, fields: ["text"] });
      if (feedback.kind === "session" || feedback.kind === "cancelled") return;
      if (feedback.kind === "forbidden") { reread(); return; }
      if (feedback.kind === "fields") { setServerError(feedback.fields.text?.[0]); box.current?.focus(); return; }
      if (feedback.kind === "uncertain") notify({ id: noticeId, kind: "error", message: operationalErrorMessage(error, t) });
      else if (!(error instanceof ApiError && error.status === 404)) notify({ id: noticeId, kind: "error", message: feedback.detail ?? t("common:states.error") });
      await client.invalidateQueries({ queryKey: key });
    },
  });
  const sending = confirm.isPending;
  const trimmed = text.trim();
  const problem = !trimmed ? t("required")
    : trimmed.length > helpdeskStillHappeningMaxLength ? t("tooLong", { max: helpdeskStillHappeningMaxLength }) : undefined;
  // The check of the browser goes first; what the server said stays under the box until the next send.
  const error = (checked ? problem : undefined) ?? serverError;
  const size = phone ? "touch" : "default";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setChecked(true);
    if (problem) { box.current?.focus(); return; }
    confirm.mutate({ fixed: false, text: trimmed });
  }

  if (writing) return <form noValidate onSubmit={submit} className="flex shrink-0 flex-col gap-2 border-t border-[var(--color-border)] px-4 py-3">
    <FormField label={t("confirm.whatStillHappens")} error={error}>
      <Textarea ref={box} className="max-h-40" value={text} onChange={event => onTextChange(event.target.value)} />
    </FormField>
    <div className="flex justify-end gap-2 max-sm:grid max-sm:grid-cols-2">
      <Button type="button" variant="outline" size={size} disabled={sending}
        onClick={() => { focusNext.current = "question"; setWriting(false); onTextChange(""); setChecked(false); setServerError(undefined); }}>
        {t("common:actions.cancel")}
      </Button>
      <Button type="submit" size={size} pending={sending}>{t(sending ? "confirm.sending" : "confirm.send")}</Button>
    </div>
  </form>;

  return <div role="group" aria-labelledby={questionId}
    className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--color-border)] px-4 py-3 max-sm:flex-col max-sm:items-stretch">
    <p id={questionId}>{t("confirm.question")}</p>
    <div className="flex gap-2 max-sm:grid max-sm:grid-cols-2">
      <Button ref={stillHappeningButton} type="button" variant="outline" size={size} disabled={sending}
        onClick={() => { focusNext.current = "box"; setWriting(true); }}>
        {t("confirm.stillHappening")}
      </Button>
      <Button type="button" size={size} pending={sending} onClick={() => confirm.mutate({ fixed: true })}>
        {t(sending ? "confirm.sending" : "confirm.fixed")}
      </Button>
    </div>
  </div>;
}
