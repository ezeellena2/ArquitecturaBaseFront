import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { IconButton } from "@/shared/ui/IconButton";
import { TrashIcon } from "@/shared/ui/icons";
import { notify } from "@/shared/ui/notifications";
import { SidePanelFrame, type SidePanelNavigation } from "@/shared/ui/SidePanelFrame";
import { Spinner } from "@/shared/ui/Spinner";
import {
  deleteHelpdeskRequest, fetchHelpdeskRequest, helpdeskRequestListsQueryKey, helpdeskRequestQueryKey, type HelpdeskRequestDetail,
  type HelpdeskRequestPage,
} from "../api/helpdesk";
import { requestStateVariant } from "../columns";
import { JoinRequestDialog } from "./JoinRequestDialog";
import { RequestConfirmation } from "./RequestConfirmation";
import { RequestConversation } from "./RequestConversation";
import { RequestReply } from "./RequestReply";

/// While the request or a reply is «Enviando», the request is read again with the interval of the list (SO1), so its number and the
/// delivery of the reply show by themselves; it stops when nothing is left on its way.
const sendingRefetchMs = 2000;
const deleteNoticeId = "helpdesk:delete";

const onItsWay = (request: HelpdeskRequestDetail | null | undefined) =>
  !!request && (request.state === "sending" || request.messages.some(message => message.state === "sending"));

/// What «Sigue pasando» has written for a request (SO61-A), with the messages the request had when it began, and whether it already
/// went to «Tu respuesta» because its question left (AB-262).
interface StillHappeningDraft {
  readonly requestId: string;
  readonly text: string;
  readonly known: ReadonlySet<string>;
  readonly handedOver?: true;
}

/// What «Sigue pasando» wrote goes to «Tu respuesta» when the question leaves without it (a 409, or a read without `canConfirm`), not
/// when the answer is already there (an uncertain send that was saved): then it is a «Sigue pasando» of whoever asked that is new.
function textForReply(request: HelpdeskRequestDetail, draft: StillHappeningDraft): string | undefined {
  if (request.canConfirm || draft.requestId !== request.id || !draft.text.trim()) return undefined;
  const arrived = request.messages.some(message => message.isMine && message.kind === "stillHappening" && !draft.known.has(message.id));
  return arrived ? undefined : draft.text;
}

/// Reading their own request clears what was new for whoever asked, in the server: its dot leaves the pages of the list kept here.
function withoutNews(page: HelpdeskRequestPage, id: string): HelpdeskRequestPage {
  if (!page.items.some(item => item.id === id && item.hasNews)) return page;
  return { ...page, items: page.items.map(item => item.id === id ? { ...item, hasNews: undefined } : item) };
}

/// The request with its conversation, read when it opens and again with each question to Jira (the page's «Actualizar»). A 404 (it
/// does not exist, or it is someone else's without the permission to read the company's) is not a failure but an answer, null:
/// «No encontramos el pedido», without a notice. Any other failure goes to the common owner of the notices, with its code.
function useRequestDetail(requestId: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: helpdeskRequestQueryKey(requestId),
    queryFn: async ({ signal }) => {
      try {
        const request = await fetchHelpdeskRequest(requestId, signal);
        if (request.isMine || request.isFollowing) {
          client.setQueriesData<HelpdeskRequestPage>({ queryKey: helpdeskRequestListsQueryKey }, page => page && withoutNews(page, request.id));
        }
        // A state that changed since the list was read (a ticket that «Sigue pasando» reopened, SO61-A) reads the list again, so its
        // row says it too, with the filters and the order of the server. Only the pages in sight count (AB-262).
        if (client.getQueriesData<HelpdeskRequestPage>({ queryKey: helpdeskRequestListsQueryKey, type: "active" })
          .some(([, page]) => page?.items.some(item => item.id === request.id && item.state !== request.state))) {
          void client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey });
        }
        return request;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    // Moving with ↑ ↓ keeps the previous request in sight, dimmed, until the next one arrives (the frame's `busy`).
    placeholderData: keepPreviousData,
    refetchInterval: query => onItsWay(query.state.data) ? sendingRefetchMs : false,
  });
}

/**
 * The request open next to «Mis pedidos» (SO6-A, SO32, SO35 and SO61-A), with the frame of «Documentos recibidos»: ↑ ↓ go through
 * the list, × or Escape close it, and the trash icon on the left of ↑ ↓ × deletes a closed or Jira-deleted request. At its foot go
 * «¿Se arregló?» while the server says it is due, «Tu respuesta» or «A mí también me pasa».
 */
export function RequestPanel({ requestId, navigation, onDenied }: { requestId: string; navigation: SidePanelNavigation; onDenied: () => void }) {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const { data: user } = useCurrentUser();
  const { has } = usePermissions();
  const reread = useRereadAfterForbidden();
  const client = useQueryClient();
  const mobile = useMediaQuery("(width < 640px)");
  const detail = useRequestDetail(requestId);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [focusReplyForId, setFocusReplyForId] = useState<string | null>(null);
  const [stillHappening, setStillHappening] = useState<StillHappeningDraft | null>(null);
  const replyInputRef = useRef<HTMLTextAreaElement>(null);
  const denied = detail.error instanceof ApiError && detail.error.status === 403;
  useEffect(() => { if (denied) onDenied(); }, [denied, onDenied]);

  const remove = useMutation({
    mutationFn: ({ id }: { id: string; ticketKey: string | null }) => deleteHelpdeskRequest(id),
    onSuccess: async (_data, { id, ticketKey }) => {
      setConfirmingDeleteId(null);
      client.removeQueries({ queryKey: helpdeskRequestQueryKey(id) });
      await client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey });
      notify({
        id: deleteNoticeId,
        kind: "success",
        message: ticketKey ? t("delete.deletedKey", { key: ticketKey }) : t("delete.deleted"),
      });
      navigation.onClose();
    },
    // Nothing was deleted: the request and the list are read again, so the panel shows what is there now. A 404 does not say whether
    // it is gone or the permission to delete someone else's was lost (the server does not reveal it), so its notice names both.
    onError: async (error, { id, ticketKey }) => {
      const feedback = errorFeedback(error, { writing: true });
      if (feedback.kind === "session" || feedback.kind === "cancelled") return;
      setConfirmingDeleteId(null);
      if (feedback.kind === "forbidden") { reread(); onDenied(); return; }
      await Promise.all([
        client.invalidateQueries({ queryKey: helpdeskRequestQueryKey(id) }),
        client.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey }),
      ]);
      notify({
        id: deleteNoticeId,
        kind: "error",
        message: error instanceof ApiError && error.status === 404
          ? ticketKey ? t("delete.notFoundKey", { key: ticketKey }) : t("delete.notFound")
          : feedback.kind === "uncertain" ? operationalErrorMessage(error, t) : feedback.detail ?? t("common:states.error"),
      });
    },
  });

  const frame = { label: t("panel.label"), failedLabel: t("loadFailed"), flush: true };
  const shown = detail.data;
  const showReply = Boolean(shown && (shown.isMine || shown.isFollowing || shown.canReply));

  useLayoutEffect(() => {
    if (shown && focusReplyForId === shown.id && showReply && replyInputRef.current) {
      replyInputRef.current.focus();
      setFocusReplyForId(null);
    }
  }, [focusReplyForId, shown, showReply]);

  // What «Sigue pasando» wrote lives while its question is in sight. When the question leaves, it goes to «Tu respuesta», which
  // mounts with it and takes the focus; moving to another request drops it, as what is written in «Tu respuesta». It is adjusted
  // while rendering, when the read that took the question away arrives, so «Tu respuesta» never mounts empty first.
  if (stillHappening && !stillHappening.handedOver && !(shown?.canConfirm && shown.id === stillHappening.requestId)) {
    const text = shown && showReply ? textForReply(shown, stillHappening) : undefined;
    setStillHappening(text === undefined ? null : { ...stillHappening, text, handedOver: true });
    if (text !== undefined) setFocusReplyForId(stillHappening.requestId);
  } else if (stillHappening?.handedOver && (shown?.id !== stillHappening.requestId || shown.canConfirm)) {
    setStillHappening(null);
  }
  const replyText = stillHappening?.handedOver && stillHappening.requestId === shown?.id ? stillHappening.text : undefined;

  if (!shown) return <SidePanelFrame {...frame} title={t("panel.label")} navigation={navigation} loading={detail.isPending}>
    {detail.isPending
      // The ring in the place of the conversation, on its background.
      ? <div className="flex flex-1 items-center justify-center bg-[var(--color-message-background)]"><Spinner /></div>
      : <div className="flex flex-1 flex-col justify-center">
        <EmptyState embedded title={t(shown === null ? "panel.notFound" : "panel.loadFailed")}
          action={shown === null ? undefined : <Button type="button" variant="outline" pending={detail.isFetching} onClick={() => void detail.refetch()}>
            {t("common:actions.retry")}
          </Button>} />
      </div>}
  </SidePanelFrame>;

  const current = !detail.isPlaceholderData;
  const zone = user?.timeZoneId;
  // «SOP-99 · Problema · 30/10/2026, 13:05» (or «SOP-133 · Problema · Por WhatsApp · 02/12/2026, 10:05», SO72-A); a failure the app
  // logged by itself says «Sistema» where who asked goes (SO62-A).
  const line = [
    shown.ticketKey,
    t("types." + shown.type),
    shown.origin === "whatsapp" ? t("origins.whatsapp") : null,
    shown.origin === "system" ? t("origins.system") : shown.isMine ? null : shown.requesterName ?? t("unnamed"),
    formatDateTimeInZone(shown.createdAtUtc, i18n.language, zone),
  ];
  const showDelete = shown.isMine || has("helpdesk.delete");
  const canDelete = shown.state === "resolved" || shown.state === "deleted";
  const confirming = confirmingDeleteId === shown.id;
  const showJoin = !showReply && Boolean(shown.canJoin);
  const unlisted = Boolean(navigation.unlisted && !shown.isMine && !shown.isFollowing);
  const joining = joiningId === shown.id && showJoin;

  const deleteAction = showDelete ? (
    <IconButton
      variant="destructive-ghost"
      size={mobile ? "icon-touch" : "icon"}
      label={t("delete.action")}
      disabled={!canDelete || !current}
      disabledLabel={!canDelete && current ? t("delete.onlyClosed") : undefined}
      onClick={() => setConfirmingDeleteId(shown.id)}
    >
      <TrashIcon className="size-4" />
    </IconButton>
  ) : null;

  return <>
    <SidePanelFrame {...frame} title={shown.title} loading={!current} navigation={{ ...navigation, unlisted, busy: navigation.busy || !current }}
      navigationActions={deleteAction}
      status={<Badge variant={requestStateVariant[shown.state]}>{t("states." + shown.state)}</Badge>}
      subtitle={line.filter(Boolean).join(" · ")}>
      <RequestConversation key={"conversation:" + shown.id} request={shown} timeZone={zone} />
      {/* «¿Se arregló?» takes the place of «Tu respuesta» while the server says it is due (SO61-A); answered, the reply comes back. */}
      {shown.canConfirm ? (
        <RequestConfirmation key={"confirmation:" + shown.id} request={shown}
          text={stillHappening?.requestId === shown.id ? stillHappening.text : ""}
          onTextChange={text => setStillHappening(current => current?.requestId === shown.id && !current.handedOver ? { ...current, text }
            : { requestId: shown.id, text, known: new Set(shown.messages.map(message => message.id)) })}
          onAnswered={() => {
            setStillHappening(null);
            setFocusReplyForId(shown.id);
          }} />
      ) : showReply ? (
        <RequestReply key={"reply:" + shown.id} request={shown} inputRef={replyInputRef} initialText={replyText} />
      ) : showJoin ? (
        <div className="flex shrink-0 justify-end border-t border-[var(--color-border)] px-4 py-3">
          <Button type="button" size={mobile ? "touch" : "default"} className="max-sm:w-full" onClick={() => setJoiningId(shown.id)}>
            {t("join.action")}
          </Button>
        </div>
      ) : null}
    </SidePanelFrame>
    {joining ? (
      <JoinRequestDialog
        key={"join:" + shown.id}
        request={shown}
        onClose={() => setJoiningId(null)}
        onJoined={() => {
          setJoiningId(null);
          setFocusReplyForId(shown.id);
        }}
        onFocusReply={() => replyInputRef.current?.focus()}
      />
    ) : null}
    {showDelete ? (
      <ConfirmDialog
        open={confirming}
        onOpenChange={open => setConfirmingDeleteId(open ? shown.id : null)}
        title={shown.ticketKey ? t("delete.confirmTitleKey", { key: shown.ticketKey }) : t("delete.confirmTitle")}
        description={t("delete.confirmDescription")}
        confirmLabel={t("delete.confirm")}
        destructive
        actionSize={mobile ? "touch" : "default"}
        pending={remove.isPending}
        pendingLabel={t("delete.deleting")}
        onConfirm={() => remove.mutate({ id: shown.id, ticketKey: shown.ticketKey })}
      />
    ) : null}
  </>;
}
