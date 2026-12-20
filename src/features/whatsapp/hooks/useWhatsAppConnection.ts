import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useWaitText } from "@/shared/hooks/useWaitText";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { fetchWhatsAppConnection, whatsAppConnectionKey } from "../api/whatsappConnection";

const noticeId = "whatsapp:settings-connection";

export function useWhatsAppConnection(actor: string | undefined, enabled: boolean) {
  const { t } = useTranslation(["whatsapp", "common"]);
  const { seconds, isRunning, restart } = useCountdown(0);
  const waitText = useWaitText("long");
  const handledErrors = useRef(0);
  // Entering reads what Meta answered last; only an explicit check asks Meta again (AB-361).
  const refreshNext = useRef(false);
  const { data, error, errorUpdateCount, isFetching, isPending, refetch } = useQuery({
    queryKey: [...whatsAppConnectionKey, actor],
    queryFn: ({ signal }) => {
      const refresh = refreshNext.current;
      refreshNext.current = false;
      return fetchWhatsAppConnection(signal, refresh);
    },
    enabled,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { errorOwner: "local" },
  });
  const check = useCallback(() => {
    dismissNotification(noticeId);
    refreshNext.current = true;
    void refetch({ cancelRefetch: false });
  }, [refetch]);

  useEffect(() => () => dismissNotification(noticeId), []);
  useEffect(() => {
    if (!error || isFetching || errorUpdateCount === handledErrors.current) return;
    handledErrors.current = errorUpdateCount;
    const feedback = errorFeedback(error);
    if (feedback.kind === "wait") {
      restart(Math.max(1, Math.ceil(feedback.retryAfterSeconds ?? 30)));
      return;
    }
    if (feedback.kind !== "error") return;

    const metaUnavailable = error instanceof ApiError && error.code === "WhatsApp.Connection.MetaUnavailable";
    const cause = metaUnavailable ? t("settings.connection.notice.metaUnavailable") : readErrorMessage(error, t);
    notify({
      id: noticeId,
      kind: "error",
      message: data ? cause : t("settings.connection.notice.initial"),
      description: data ? t("settings.connection.notice.previous") : cause,
      action: data ? { label: t("common:actions.retry"), onClick: check } : undefined,
    });
  }, [check, data, error, errorUpdateCount, isFetching, restart, t]);

  return {
    data,
    isLoading: isPending || (isFetching && !data),
    isRefreshing: isFetching && !!data,
    isForbidden: error instanceof ApiError && error.status === 403,
    waitReason: isRunning ? t("settings.connection.wait", { wait: waitText(seconds) }) : undefined,
    check,
  };
}
