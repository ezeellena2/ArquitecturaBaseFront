import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { SidePanelFrame, type SidePanelNavigation } from "@/shared/ui/SidePanelFrame";
import { Spinner } from "@/shared/ui/Spinner";
import { fetchHelpdeskRequest, helpdeskRequestListsQueryKey, helpdeskRequestQueryKey, type HelpdeskRequestDetail, type HelpdeskRequestPage } from "../api/helpdesk";
import { requestStateVariant } from "../columns";
import { RequestConversation } from "./RequestConversation";
import { RequestReply } from "./RequestReply";

/// While the request or a reply is «Enviando», the request is read again with the interval of the list (SO1), so its number and the
/// delivery of the reply show by themselves; it stops when nothing is left on its way.
const sendingRefetchMs = 2000;

const onItsWay = (request: HelpdeskRequestDetail | null | undefined) =>
  !!request && (request.state === "sending" || request.messages.some(message => message.state === "sending"));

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
        if (request.isMine) client.setQueriesData<HelpdeskRequestPage>({ queryKey: helpdeskRequestListsQueryKey }, page => page && withoutNews(page, request.id));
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
 * The request open next to «Mis pedidos» (SO6-A), with the frame of «Documentos recibidos»: ↑ ↓ go through the list and × or Escape
 * close it. The header is its title with its state and, in grey, the number (once it exists), the type, who asked (only when it is
 * someone else) and when it was sent. The body is its conversation, which fills the panel, and, in a request of whoever opens it,
 * «Tu respuesta» at its foot. It goes in the body and not in the frame's `footer`, a row of actions with the position on their left:
 * so the box takes the whole width and, while another request arrives, it is dimmed and out of reach with the rest. A 403 takes the
 * whole page away (`onDenied`), as the list does.
 */
export function RequestPanel({ requestId, navigation, onDenied }: { requestId: string; navigation: SidePanelNavigation; onDenied: () => void }) {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const { data: user } = useCurrentUser();
  const detail = useRequestDetail(requestId);
  const denied = detail.error instanceof ApiError && detail.error.status === 403;
  useEffect(() => { if (denied) onDenied(); }, [denied, onDenied]);

  const frame = { label: t("panel.label"), failedLabel: t("loadFailed"), flush: true };
  const shown = detail.data;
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
  // «SOP-99 · Problema · 30/10/2026, 13:05»: the grey line of the panel of «Documentos recibidos» (DOC5-A).
  const line = [shown.ticketKey, t("types." + shown.type), shown.isMine ? null : shown.requesterName, formatDateTimeInZone(shown.createdAtUtc, i18n.language, zone)];
  return <SidePanelFrame {...frame} title={shown.title} loading={!current} navigation={{ ...navigation, busy: navigation.busy || !current }}
    status={<Badge variant={requestStateVariant[shown.state]}>{t("states." + shown.state)}</Badge>}
    subtitle={line.filter(Boolean).join(" · ")}>
    {/* One of each per request: two siblings with the same key made React keep the conversation of the request it left. */}
    <RequestConversation key={"conversation-" + shown.id} request={shown} timeZone={zone} />
    {shown.isMine ? <RequestReply key={"reply-" + shown.id} request={shown} /> : null}
  </SidePanelFrame>;
}
