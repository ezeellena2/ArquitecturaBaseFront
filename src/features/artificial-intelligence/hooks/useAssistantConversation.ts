import { useEffect, useRef } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLiveOperationQuery } from "@/shared/hooks/useLiveOperation";
import { assistantApi, type AssistantTurn } from "../api/assistant";
import { assistantKey, isActiveTurn } from "../assistant/model";
import { isConversationGone } from "../errors";
export function useAssistantConversation(
  userId: string,
  conversationId: string | undefined,
  acceptedRequestId: string | undefined,
  language: string,
  permissionsVersion: string,
  turnTimeoutSeconds?: number,
) {
  const client = useQueryClient();
  const key = assistantKey(userId);
  const conversation = useQuery({
    queryKey: [
      ...key,
      "conversation",
      conversationId,
      language,
      permissionsVersion,
    ],
    queryFn: ({ signal }) => assistantApi.conversation(conversationId!, signal),
    enabled: !!conversationId,
    staleTime: 15_000,
    gcTime: 60000,
  });
  const requestId =
    conversation.data?.activeRequestId ?? acceptedRequestId ?? undefined;
  const turnKey = [...key, "turn", requestId, language, permissionsVersion];
  const turn = useQuery({
    queryKey: turnKey,
    queryFn: ({ signal }) => assistantApi.turn(requestId!, signal),
    enabled: !!requestId,
    // A notice may have arrived while another conversation was open, even within the normal cache window.
    staleTime: query => isActiveTurn(query.state.data) ? 0 : 15_000,
    gcTime: 60000,
  });
  const pendingId = !turn.data || isActiveTurn(turn.data) ? requestId : undefined;
  const overdue = useLiveOperationQuery("ai.turn", pendingId, turnKey, turnTimeoutSeconds);
  // A conversation without readable content (blocked or expired) shows no thread and keeps nothing in the cache. An unreadable one
  // (I8) is decided by its first turn, which names it: its turns still load, each with its own access, and the thread leaves out the
  // ones that cannot be read, like expired ones (I8, review).
  const blocked =
    conversation.data?.contentAccess === "blocked" ||
    conversation.data?.contentAccess === "expired" ||
    turn.data?.contentAccess === "blocked";
  const history = useInfiniteQuery({
    queryKey: [...key, "turns", conversationId, language, permissionsVersion],
    queryFn: ({ signal, pageParam }) =>
      assistantApi.turns(conversationId!, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (page) => (page.hasNext ? page.page + 1 : undefined),
    enabled: !!conversationId && !blocked,
    staleTime: 15_000,
    gcTime: 60000,
  });
  useEffect(() => {
    if (!conversationId) return;
    return () => {
      void client.cancelQueries({
        queryKey: [...assistantKey(userId), "conversation", conversationId],
      });
      void client.cancelQueries({
        queryKey: [...assistantKey(userId), "turns", conversationId],
      });
    };
  }, [client, conversationId, userId]);
  useEffect(() => {
    if (!requestId) return;
    return () => {
      void client.cancelQueries({
        queryKey: [...assistantKey(userId), "turn", requestId],
      });
    };
  }, [client, requestId, userId]);
  useEffect(() => {
    if (blocked) {
      client.removeQueries({
        queryKey: [...assistantKey(userId), "turns", conversationId],
      });
      for (const query of client
        .getQueryCache()
        .findAll({ queryKey: [...assistantKey(userId), "turn"] })) {
        const data = query.state.data as AssistantTurn | undefined;
        if (data?.conversationId === conversationId)
          client.setQueryData(query.queryKey, {
            ...data,
            contentAccess: "blocked",
            question: null,
            answer: null,
            evidences: [],
          });
      }
    }
  }, [blocked, client, userId, conversationId]);
  // I3, review: its GET or its turns answer 404, so it no longer exists: the page offers a new one, and the panel reads its list again.
  const gone = isConversationGone(conversation.error) || isConversationGone(history.error);
  useEffect(() => {
    if (gone) void client.invalidateQueries({ queryKey: [...assistantKey(userId), "conversations"] });
  }, [gone, client, userId]);
  const observedTerminalRequest = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (turn.data && !isActiveTurn(turn.data) && observedTerminalRequest.current !== turn.data.requestId) {
      observedTerminalRequest.current = turn.data.requestId;
      void client.invalidateQueries({ queryKey: [...assistantKey(userId), "conversations"] });
      void client.invalidateQueries({
        queryKey: [...assistantKey(userId), "conversation", conversationId],
      });
      void client.invalidateQueries({
        queryKey: [...assistantKey(userId), "turns", conversationId],
      });
    }
  }, [turn.data, client, userId, conversationId]);
  const turns = new Map<string, AssistantTurn>();
  if (!blocked) {
    for (const item of history.data?.pages.flatMap((page) => page.items) ?? [])
      turns.set(item.requestId, item);
    if (turn.data) turns.set(turn.data.requestId, turn.data);
  }
  const sorted = [...turns.values()].sort(
    (first, second) => first.ordinal - second.ordinal,
  );
  return {
    conversation,
    history,
    turn,
    turns: sorted,
    blocked,
    gone,
    // Says it cannot be read only when no loaded turn can; the conversation still goes on.
    unreadable:
      conversation.data?.contentAccess === "unavailable" &&
      history.isSuccess &&
      !sorted.some((item) => item.contentAccess === "allowed"),
    requestId,
    overdue,
    active:
      isActiveTurn(turn.data) ||
      (!!conversation.data?.activeRequestId && !turn.data),
    refetch: async () => {
      await Promise.allSettled([
        conversation.refetch(),
        history.refetch(),
        ...(requestId ? [turn.refetch()] : []),
      ]);
    },
  };
}
