import { useQueryClient, type QueryFunction, type QueryKey } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { dismissNotification, notify } from "@/shared/ui/notifications";

interface Options<T> {
  queryKey: QueryKey;
  queryFn: QueryFunction<T>;
  noticeId: string;
  onForbidden: () => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}

/** Reads the current revision for comparison. The editor owns the draft and decides what to keep. */
export function useRevisionReview<T>({ queryKey, queryFn, noticeId, onForbidden, t }: Options<T>) {
  const client = useQueryClient();
  const [review, setReview] = useState<T>();
  const [reading, setReading] = useState(false);
  const active = useRef(true);
  const reviewTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; dismissNotification(noticeId); };
  }, [noticeId]);
  useEffect(() => { if (review) reviewTitle.current?.focus(); }, [review]);

  async function readCurrent() {
    if (!active.current) return;
    setReading(true);
    try {
      const current = await client.fetchQuery({ queryKey, queryFn, staleTime: 0, meta: { errorOwner: "local" } });
      if (!active.current) return;
      setReview(() => current);
      dismissNotification(noticeId);
    } catch (error) {
      if (!active.current) return;
      const feedback = errorFeedback(error);
      if (feedback.kind === "forbidden") { onForbidden(); return; }
      if (feedback.kind !== "session") notify({ id: noticeId, kind: "error", message: t("feedback.reviewFailed"),
        description: feedback.traceId ? t("errorTraceId", { traceId: feedback.traceId }) : undefined,
        action: { label: t("review.action"), onClick: () => void readCurrent() } });
    } finally {
      if (active.current) setReading(false);
    }
  }

  return { review, reading, active, reviewTitle, readCurrent, clearReview: () => setReview(undefined) };
}
