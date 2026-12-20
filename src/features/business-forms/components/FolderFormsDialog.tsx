import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { FormField } from "@/shared/ui/FormField";
import { notify } from "@/shared/ui/notifications";
import { Picker } from "@/shared/ui/Picker";
import { Skeleton } from "@/shared/ui/skeleton";
import type { FolderFormChoice } from "../api/folders";
import { canReadFolderFormChoices, useFolderFormChoices, useFolderForms, type FolderScope } from "../hooks/useFormFolders";
import { usePickerPages } from "../hooks/usePickerPages";
import { folderWriteFailure } from "./folderFeedback";

type Marks = { readonly added: ReadonlyMap<string, FolderFormChoice>; readonly removed: ReadonlySet<string> };
const noMarks: Marks = { added: new Map(), removed: new Set() };

/// «Formularios de «Compras»» (CM2, DS1-A): the forms are chosen with the shared piece, several at a time, among those that are
/// not deactivated; those already in the folder go first and a draft says «Borrador» in grey. The membership arrives with the
/// dialog; the forms to choose, twenty at a time and only while the list is open (R5), and the server searches and loads more on
/// demand. Marks and their names survive another search or a concurrent membership change, so saving applies them to the set last
/// read, including the deactivated forms it contains.
export function FolderFormsDialog({ scope, folder, onClose, focusFallback }: {
  scope: FolderScope;
  folder: { readonly id: string; readonly name: string };
  onClose: () => void;
  focusFallback?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation("formFolders");
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const { query, save } = useFolderForms(scope, folder.id);
  const pages = usePickerPages<FolderFormChoice>();
  const [listOpen, setListOpen] = useState(false);
  const choices = useFolderFormChoices(scope, pages.page, pages.settled, listOpen);
  const list = pages.list(choices);
  // On the phone the picker returns all marked IDs at «Listo», possibly after a search hid some of them.
  const seenChoices = useRef(new Map<string, FolderFormChoice>());
  useEffect(() => {
    for (const choice of choices.data?.items ?? []) seenChoices.current.set(choice.id, choice);
  }, [choices.data]);
  const [marks, setMarks] = useState<Marks>(noMarks);
  const read = new Set(query.data?.formIds ?? []);
  const members = query.data?.choices ?? [];
  const formIds = [...new Set([...[...read].filter(id => !marks.removed.has(id)), ...marks.added.keys()])];
  const selected = [...members.filter(member => !marks.removed.has(member.id)), ...[...marks.added.values()].filter(item => !read.has(item.id))];
  const memberIds = new Set(members.map(member => member.id));
  const ordered = pages.search.trim() ? list.options : [...members, ...list.options.filter(item => !memberIds.has(item.id))];
  const option = (item: FolderFormChoice) => ({ id: item.id, label: item.name, description: item.isDraft ? t("formsDialog.draft") : null });
  const choose = (next: readonly string[]) => {
    const chosen = new Set(next);
    const known = new Map([...selected, ...ordered].map(item => [item.id, item]));
    const added = new Map<string, FolderFormChoice>();
    for (const id of next) {
      const item = known.get(id) ?? seenChoices.current.get(id);
      if (item && !read.has(id)) added.set(id, item);
    }
    const removed = new Set([...marks.removed, ...memberIds].filter(id => !chosen.has(id)));
    setMarks({ added, removed });
  };
  const denied = !canReadFolderFormChoices(scope) || [query.error, choices.error].some(error => error instanceof ApiError && error.status === 403);
  const changed = !denied && (formIds.length !== read.size || formIds.some(id => !read.has(id)));
  const failed = !query.data && query.isError;
  const pending = save.pending;
  const feedbackId = `form-folders:forms:${folder.id}`;
  const submit = async () => {
    if (!query.data || denied) return;
    try {
      await save.run(query.data.formIds, formIds);
      notify({ id: feedbackId, kind: "success", message: t("formsDialog.done", { name: folder.name }) });
      onClose();
    } catch (error) {
      folderWriteFailure(error, { t, id: feedbackId, fields: [], reread: () => { void query.refetch(); } });
    }
  };
  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={restoreFocus} closeDisabledReason={pending ? t("formsDialog.saving") : undefined}>
        <DialogHeader><DialogTitle>{t("formsDialog.title", { name: folder.name })}</DialogTitle></DialogHeader>
        {denied ? <EmptyState embedded title={t("common:errors.forbidden.title")} /> : query.isPending ? (
          <div role="status" aria-label={t("formsDialog.loading")} className="flex flex-col gap-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-[var(--height-control)] w-full" /></div>
        ) : failed ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-[var(--color-content-muted)]">{t("formsDialog.loadFailed")}</p>
            <Button type="button" variant="outline" size="sm" pending={query.isFetching} onClick={() => void query.refetch()}>
              {query.isFetching ? t("retrying") : t("common:actions.retry")}
            </Button>
          </div>
        ) : (
          <FormField label={t("formsDialog.forms")}>
            <Picker multiple label={t("formsDialog.forms")} placeholder={t("formsDialog.none")} disabled={pending} value={selected.map(item => item.id)} onChange={choose}
              options={ordered.map(option)} selectedOptions={selected.map(option)} search={pages.search} onSearchChange={pages.onSearchChange}
              total={list.total} loading={list.loading && !choices.paused} failed={list.failed || choices.paused} onRetry={choices.retry}
              retryReason={choices.cooldown.isRunning ? t("forms:wait", { count: choices.cooldown.seconds }) : null}
              onLoadMore={list.onLoadMore} loadingMore={list.loadingMore} pageSize={list.pageSize} onOpenChange={setListOpen} />
          </FormField>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t("common:actions.cancel")}</Button>
          <Button type="button" disabled={!changed} pending={pending} onClick={() => { void submit(); }}>
            {pending ? t("formsDialog.saving") : t("formsDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
