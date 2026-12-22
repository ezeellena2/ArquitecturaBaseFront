import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { EmojiDialog } from "@/shared/ui/EmojiDialog";
import { notify } from "@/shared/ui/notifications";
import type { FolderItemKind } from "../api/folders";
import { useFolderScope, useItemIcon } from "../hooks/useFormFolders";
import { folderWriteFailure } from "./folderFeedback";

/// «Ícono…» of a form or a catalog (IW1-B, IW3-A, 2026-12-22): «Elegir ícono», which saves what is chosen at once, without publishing.
/// If someone changed it in between, what is marked stays and the notice offers to read again. `onSaved` tells an editor, which
/// keeps the detail it opened with.
export function ItemIconDialog({ kind, id, name, icon, onSaved, onClose, focusFallback }: {
  kind: FolderItemKind;
  id: string;
  name: string;
  icon: string | null;
  onSaved?: (icon: string | null) => void;
  onClose: () => void;
  focusFallback?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation("formFolders");
  const { save, reread } = useItemIcon(useFolderScope(), kind, id);
  const [expected, setExpected] = useState(icon);
  const feedbackId = `form-folders:icon:${kind}:${id}`;
  const readAgain = async () => {
    try {
      const current = await reread();
      setExpected(current);
      onSaved?.(current);
    } catch (error) {
      folderWriteFailure(error, { t, id: feedbackId, fields: [], reread: () => { void readAgain(); } });
    }
  };
  const submit = async (next: string | null) => {
    if (next === expected) { onClose(); return; }
    try {
      const saved = await save.run(expected, next);
      notify({ id: feedbackId, kind: "success", message: t(saved === null ? "itemIcon.removed" : "itemIcon.done", { name }) });
      onSaved?.(saved);
      onClose();
    } catch (error) {
      folderWriteFailure(error, { t, id: feedbackId, fields: [], reread: () => { void readAgain(); } });
    }
  };
  return <EmojiDialog value={expected} title={t("itemIcon.title", { name })} pending={save.pending} focusFallback={focusFallback}
    onChoose={next => { void submit(next); }} onRemove={() => { void submit(null); }} onClose={onClose} />;
}
