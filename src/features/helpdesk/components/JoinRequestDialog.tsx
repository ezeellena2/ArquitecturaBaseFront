import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { supportContext } from "@/shared/lib/supportContext";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FormField } from "@/shared/ui/FormField";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { Textarea } from "@/shared/ui/textarea";
import {
  fetchHelpdeskLimits, helpdeskLimitsQueryKey, helpdeskReplyMaxLength, helpdeskRequestListsQueryKey, helpdeskRequestQueryKey,
  joinHelpdeskRequest, type HelpdeskRequestDetail,
} from "../api/helpdesk";

const visibleFields = ["text"] as const;

/**
 * «A mí también me pasa» (SO41, 32rem, `mobileFullscreen`): joins an open request of the company with an optional detail up to
 * 4.000 characters and the same diagnostic context as «Nuevo pedido» (`DataList` with recipient + ticket key, name, email,
 * previous screen, version and optional last `traceId`).
 */
export function JoinRequestDialog({
  request,
  onClose,
  onJoined,
  onFocusReply,
}: {
  request: HelpdeskRequestDetail;
  onClose: () => void;
  onJoined: () => void;
  onFocusReply: () => void;
}) {
  const { t } = useTranslation(["helpdesk", "common"]);
  const { data: user } = useCurrentUser();
  const client = useQueryClient();
  const reread = useRereadAfterForbidden();
  const restoreFocus = useRestoreFocusOnClose();
  const phone = useMediaQuery("(width < 640px)");
  const formId = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const joinedRef = useRef(false);
  const activeRef = useRef(true);
  const [capturedContext] = useState(() => supportContext());
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; };
  }, []);

  const limits = useQuery({
    queryKey: helpdeskLimitsQueryKey,
    queryFn: ({ signal }) => fetchHelpdeskLimits(signal),
    meta: { errorOwner: "local" },
  });

  const screen = capturedContext.screen ?? { name: t("title"), path: "/soporte" };
  const lastTraceId = capturedContext.lastTraceId;
  const noticeId = "helpdesk:join:" + request.id;
  const requestKey = helpdeskRequestQueryKey(request.id);

  const join = useMutation({
    mutationFn: (trimmedText: string) => joinHelpdeskRequest(request.id, {
      text: trimmedText || null,
      screenName: screen.name,
      screenPath: screen.path,
      lastTraceId,
    }),
    onMutate: () => setServerError(undefined),
    onSuccess: async message => {
      joinedRef.current = true;
      dismissNotification(noticeId);
      client.setQueryData<HelpdeskRequestDetail | null>(requestKey, current => current && {
        ...current,
        isFollowing: true,
        canJoin: undefined,
        canReply: true,
        messages: [...current.messages.filter(item => item.id !== message.id), message],
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: requestKey }),
        client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey }),
      ]);
      notify({ id: noticeId, kind: "success", message: t("join.joined", { key: request.ticketKey ?? "" }) });
      if (activeRef.current) onJoined();
    },
    onError: async error => {
      const feedback = errorFeedback(error, { writing: true, fields: visibleFields });
      if (feedback.kind === "session" || feedback.kind === "cancelled") return;
      if (feedback.kind === "forbidden") {
        if (activeRef.current) setForbidden(true);
        reread();
        return;
      }
      if (feedback.kind === "fields") {
        if (activeRef.current) {
          setServerError(feedback.fields.text?.[0]);
          boxRef.current?.focus();
        }
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        if (activeRef.current) onClose();
        notify({ id: noticeId, kind: "error", message: feedback.detail ?? t("common:states.error") });
        await Promise.all([
          client.invalidateQueries({ queryKey: requestKey }),
          client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey }),
        ]);
        return;
      }
      const uncertain = feedback.kind === "uncertain";
      notify({
        id: noticeId,
        kind: "error",
        message: uncertain ? operationalErrorMessage(error, t) : feedback.detail ?? t("common:states.error"),
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: requestKey }),
        ...(uncertain ? [client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey })] : []),
      ]);
    },
  });

  const pending = join.isPending;
  const trimmed = text.trim();
  const problem = trimmed.length > helpdeskReplyMaxLength ? t("tooLong", { max: helpdeskReplyMaxLength }) : undefined;
  const shownError = (checked ? problem : undefined) ?? serverError;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setChecked(true);
    if (problem) {
      boxRef.current?.focus();
      return;
    }
    join.mutate(trimmed);
  }

  const sent = [
    { key: "recipient", label: t("dialog.recipient"), value: t("join.recipientValue", { key: request.ticketKey ?? "—" }) },
    { key: "name", label: t("dialog.yourName"), value: user?.displayName ?? "—" },
    { key: "email", label: t("dialog.yourEmail"), value: user?.email ?? "—" },
    { key: "screen", label: t("dialog.screen"), value: screen.name },
    { key: "version", label: t("dialog.version"), value: limits.data?.version ?? "—" },
    ...lastTraceId ? [{ key: "lastError", label: t("dialog.lastError"), value: lastTraceId }] : [],
  ];

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent
        mobileFullscreen
        aria-describedby={undefined}
        closeDisabledReason={pending ? t("join.joining") : undefined}
        onCloseAutoFocus={event => {
          if (joinedRef.current) {
            event.preventDefault();
            onFocusReply();
            return;
          }
          restoreFocus(event);
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("join.title")}</DialogTitle>
        </DialogHeader>
        {forbidden ? (
          <>
            <EmptyState embedded title={t("common:errors.forbidden.title")} />
            <DialogFooter>
              <Button type="button" variant="outline" size={phone ? "touch" : "default"} onClick={onClose}>
                {t("common:actions.close")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <form id={formId} noValidate className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" onSubmit={submit}>
              <FormField label={t("join.whatHappened")} error={shownError}>
                <Textarea
                  ref={boxRef}
                  rows={3}
                  readOnly={pending}
                  value={text}
                  onChange={event => setText(event.target.value)}
                />
              </FormField>
              <DataList items={sent} />
            </form>
            <DialogFooter>
              <Button type="button" variant="outline" size={phone ? "touch" : "default"} disabled={pending} onClick={onClose}>
                {t("common:actions.cancel")}
              </Button>
              <Button type="submit" form={formId} size={phone ? "touch" : "default"} pending={pending}>
                {pending ? t("join.joining") : t("join.submit")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
