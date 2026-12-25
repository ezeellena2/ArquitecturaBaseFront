import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useQueryUpdate } from "@/shared/hooks/useQueryUpdate";
import { PrivateFormFilesScopeProvider } from "@/shared/hooks/PrivateFormFilesScope";
import { memo, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { Page } from "@/shared/ui/Page";
import { Surface } from "@/shared/ui/Surface";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Picker } from "@/shared/ui/Picker";
import { Spinner } from "@/shared/ui/Spinner";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { formatNumber } from "@/shared/lib/numberFormat";
import { cn } from "@/shared/lib/utils";
import { ApiError } from "@/shared/api/ApiError";
import { useLiveQueryInvalidation } from "@/shared/api/liveNotices";
import { listChats, type Chat, type ChatFilter } from "../api/chat";
import { ChatThread } from "../components/ChatThread";
import type { ChatDraft } from "../components/ChatComposer";
import { NeedsPersonBadge } from "../components/ChatNeedsPerson";
import { chatReadScopeKey, useChatReadCleanup } from "../hooks/useChatReadScope";
import { previewText } from "../lib/messagePresentation";

export function WhatsAppChatPage() {
  const { data: user } = useCurrentUser();
  return user ? <Inbox key={user.id} actor={user.id} timeZone={user.timeZoneId} /> : null;
}

function Inbox({ actor, timeZone }: { actor: string; timeZone: string }) {
  const { t, i18n } = useTranslation("whatsapp");
  // The why of each answer of the agent (AS4) names its actions, its cases and its reasons with the words of «Asistente».
  useTranslation("whatsappAssistant");
  const { has, permissions } = usePermissions();
  const readScope = { actor, culture: i18n.resolvedLanguage ?? "es", permissions };
  const readRoot = chatReadScopeKey(readScope);
  const listRoot = [...readRoot, "list"] as const;
  useChatReadCleanup(listRoot);
  const [params] = useSearchParams();
  const updateQuery = useQueryUpdate();
  const selected = params.get("conversacion") || undefined;
  const setSelected = useCallback((id: string | undefined) => updateQuery({ conversacion: id }, { replace: false }), [updateQuery]);
  const back = useCallback(() => setSelected(undefined), [setSelected]);
  // As in every list, what was searched, filtered and paged is in the address, with the names of the backend: reloading keeps
  // it (AB-111). Another search or filter goes back to page 1.
  const search = params.get("search") ?? "";
  const filter: ChatFilter = params.get("unreadOnly") === "true" ? "unread" : params.get("needsPerson") === "true" ? "needsPerson" : "all";
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const setPage = (next: number) => updateQuery({ page: next === 1 ? undefined : String(next) });
  const setFilter = (next: ChatFilter) => updateQuery({ unreadOnly: next === "unread" ? "true" : undefined, needsPerson: next === "needsPerson" ? "true" : undefined, page: undefined });
  const [refreshing, setRefreshing] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, ChatDraft>>({});
  // Every key typed in the reply passes through here: the rows and the history are memoized and get the same callbacks.
  const updateDraft = useCallback((update: (current: ChatDraft) => ChatDraft) => {
    if (selected) setDrafts(current => ({ ...current, [selected]: update(current[selected] ?? { body: "" }) }));
  }, [selected]);
  // A reply written, an attempt not settled or the message of a form the operator edited. Choosing a form writes its opening,
  // which the operator did not write: after «Cancelar» nothing is left unsent (O54, 2026-11-24).
  const guard = useUnsavedChangesGuard(Object.values(drafts).some(draft => Boolean(draft.body.trim()) || Boolean(draft.attempt) || Boolean(draft.form?.messageEdited) || Boolean(draft.form?.attempt)));
  const listStamp = JSON.stringify(listRoot);
  const list = useQuery({ queryKey: [...listRoot, page, search, filter], enabled: has("whatsapp.read"), queryFn: async ({ signal }) => {
      const result = await listChats(page, search, filter, signal);
      signal.throwIfAborted();
      return result;
    },
    // Another search, filter or page keeps the conversations and their counts in sight while it reads; another reader
    // (account, language, permissions) starts from zero, so nothing withdrawn stays on screen.
    placeholderData: (previous, previousQuery) => previousQuery && JSON.stringify(previousQuery.queryKey.slice(0, listRoot.length)) === listStamp ? previous : undefined });
  // The inbox reads again when a conversation's row changes for everyone, or when this operator read one (in this tab or
  // another); delivery states and queued sends change only the open thread (A2, 2026-12-12).
  useLiveQueryInvalidation(["whatsapp.chat", "whatsapp.read-state"], listRoot, {
    enabled: has("whatsapp.read") && !(list.error instanceof ApiError && list.error.status === 403),
  });
  const changeSearch = useCallback((value: string) => updateQuery({ search: value, page: undefined }), [updateQuery]);
  // «Actualizar» has its own state: live notices also refresh in the background, and they are not the operator's action.
  async function refresh() {
    setRefreshing(true);
    try { await list.refetch(); } finally { setRefreshing(false); }
  }
  return (
    // Un refresco fallido conserva la bandeja visible y lo avisa la notificación común de la consulta (QueryCache):
    // `status` muestra sólo el estado del objeto, y el cuerpo dice que no se pudo cargar sólo si no hay nada que mostrar.
    <Page title={t("title")}
      actions={<Button variant="outline" size="sm" pending={refreshing} onClick={() => void refresh()}>{t(refreshing ? "refreshing" : "refreshAction")}</Button>}>
      <Surface>
        <div className="grid h-[calc(100svh-10rem)] min-h-[30rem] grid-cols-1 xl:grid-cols-[17.5rem_minmax(0,1fr)]">
          <div className={cn("flex min-h-0 flex-col border-r border-[var(--color-border)]", selected ? "max-xl:hidden" : "")}>
            <div className="flex flex-col gap-3 border-b border-[var(--color-border)] p-3">
              <SearchInput value={search} onChange={changeSearch} label={t("search")} />
              {/* Three sets (AS4 adds «Necesita una persona») in the only piece to choose, with the button of the bar (DS1-A, also
                  the filters since 2026-11-22), without counts (FO1-A): «Todos» first and apart. Choosing the one it has changes
                  nothing: it would go back to page 1. */}
              <div className="flex items-center gap-2"><Picker trigger="button" label={t("show")} first={{ id: "all", label: t("all") }}
                options={[{ id: "unread", label: t("unread") }, { id: "needsPerson", label: t("needsPerson.label") }]} value={filter}
                onChange={next => { if (next !== filter) setFilter(next === "unread" || next === "needsPerson" ? next : "all"); }}/>
                {list.isPlaceholderData ? <span role="status" className="ml-auto inline-flex"><Spinner decorative /><span className="sr-only">{t("loading")}</span></span> : null}</div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto" aria-label={t("conversations")}>
              {list.isPending ? <div role="status" className="flex items-center gap-2 p-4 text-sm text-[var(--color-content-muted)]"><Spinner decorative />{t("loading")}</div> : null}
              {list.isError && !list.data ? <p className="p-4 text-sm text-[var(--color-content-muted)]">{t("loadFailed")}</p> : null}
              {list.data?.items.map(chat => <ChatRow key={chat.id} chat={chat} selected={selected === chat.id} hasDraft={Boolean(drafts[chat.id]?.body)} onSelect={setSelected} />)}
              {list.data?.items.length === 0 ? <p className="p-4 text-sm text-[var(--color-content-muted)]">{t(search || filter !== "all" ? "noResults" : "empty")}</p> : null}
            </div>
            {/* PG1-A (A2, 2026-12-12): the server says only whether another page follows, without counting every contact. */}
            {list.data && (page > 1 || list.data.hasNext) ? <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] p-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>{t("previous")}</Button><span className="text-xs">{page}</span><Button variant="outline" size="sm" disabled={!list.data.hasNext} onClick={() => setPage(page + 1)}>{t("next")}</Button>
            </div> : null}
          </div>
          <div className={cn("min-h-0 min-w-0", selected ? "" : "max-xl:hidden")}>
            <PrivateFormFilesScopeProvider scope={has("whatsapp.read") && has("formrecords.read") ? JSON.stringify(readRoot) : null}>
            {selected ? <ChatThread key={selected} id={selected} actor={actor} readPermissions={permissions} timeZone={timeZone} canSend={has("whatsapp.send")} canConfigureAssistant={has("whatsapp.configureassistant")} draft={drafts[selected] ?? { body: "" }}
              updateDraft={updateDraft} onBack={back} /> :
              <div className="flex h-full items-center justify-center p-8 text-center text-sm text-[var(--color-content-muted)]">{t("select")}</div>}
            </PrivateFormFilesScopeProvider>
          </div>
        </div>
      </Surface>
      <ConfirmDialog open={guard.isBlocked} onOpenChange={open => { if (!open) guard.stay(); }} title={t("leave.title")} description={t("leave.description")} confirmLabel={t("leave.confirm")} cancelLabel={t("leave.cancel")} destructive onConfirm={guard.leave} />
    </Page>
  );
}

// Memoized: typing a reply changes the drafts of the page, and only the row whose preview turns into «Borrador sin enviar»
// redraws (performance review 26, 2026-11-07).
const ChatRow = memo(function ChatRow({ chat, selected, hasDraft, onSelect }: { chat: Chat; selected: boolean; hasDraft: boolean; onSelect: (id: string) => void }) {
  const { t, i18n } = useTranslation("whatsapp");
  // The open one, as in a list with a detail: the brand tint and a 3 px bar at its start (OE1-A, 2026-11-03).
  return <div className={cn("border-b border-[var(--color-border)] p-2", selected ? "bg-[var(--color-brand-50)] shadow-[inset_3px_0_0_var(--color-brand-600)]" : "")}>
    <Button variant="ghost" className="w-full justify-start text-left" aria-label={chat.profileName ?? chat.phoneNumber ?? t("unnamed")} aria-pressed={selected} onClick={() => onSelect(chat.id)}>
      <span className="flex w-full min-w-0 items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate">{chat.profileName ?? chat.phoneNumber ?? t("unnamed")}</span>{chat.mode === "Assistant" ? <Badge variant="outline">{t("mode.Assistant")}</Badge> : null}{chat.unreadCount ? <span className="text-xs">{formatNumber(chat.unreadCount, i18n.language)}</span> : null}</span>
    </Button>
    {/* AS4: the same mark as in the header of the conversation; why, inside it. */}
    {chat.needsPerson ? <div className="px-2 pb-1"><NeedsPersonBadge /></div> : null}
    <p className="truncate px-2 text-xs text-[var(--color-content-muted)]">{hasDraft ? t("draft") : previewText(t, chat.previewPurpose, chat.previewAccessEventKind, chat.preview)}</p>
  </div>;
});
