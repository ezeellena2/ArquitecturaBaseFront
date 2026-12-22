import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ActionsMenu, type ActionsMenuEntry } from "@/shared/ui/ActionsMenu";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { BanIcon, EmojiIcon, FolderIcon, RefreshIcon, TrashIcon } from "@/shared/ui/icons";

/// ⋮ of a catalog editor, «Acciones del catálogo» (AC1-A, 2026-11-11; BC1-A, 2026-12-08): what else is done with a saved catalog
/// waits here, after «Descartar» and «Guardar», as in the form editor. First «Carpetas…» (CP2-A) and «Ícono…» (IW1-B), whose dialogs the page
/// mounts while they are open, then «Dar de baja» or «Reactivar», which asks with the confirmation of always and is applied with Save, and
/// last, separated by a line and in red, «Borrar» (or muted with its usage tooltip when in use). Without any of them (a new
/// catalog, a pending proposal, an External catalog) there is no ⋮. Every dialog gives the focus back to ⋮.
export function CatalogActionsMenu({ triggerRef, onFolders, onIcon, state, deletion }: {
  triggerRef: RefObject<HTMLButtonElement | null>;
  onFolders?: () => void;
  onIcon?: () => void;
  state?: { isActive: boolean; disabled: boolean; onChange: (isActive: boolean) => void };
  deletion?: { disabled: boolean; disabledReason: string | null; onDelete: () => void };
}) {
  const { t } = useTranslation(["forms", "formFolders"]);
  const [confirming, setConfirming] = useState(false);
  const action = state ? t(state.isActive ? "catalogs.lifecycle.deactivate" : "catalogs.lifecycle.reactivate") : "";
  const items: ActionsMenuEntry[] = [];
  if (onFolders) items.push({ label: t("formFolders:item.action"), icon: FolderIcon, onSelect: onFolders });
  if (onIcon) items.push({ label: t("formFolders:itemIcon.action"), icon: EmojiIcon, onSelect: onIcon });
  if (state) items.push({ label: action, icon: state.isActive ? BanIcon : RefreshIcon, unavailable: state.disabled, onSelect: () => setConfirming(true) });
  if (deletion) items.push({ label: t("catalogs.deletion.action"), icon: TrashIcon, destructive: true, unavailable: deletion.disabled, disabledReason: deletion.disabledReason, onSelect: deletion.onDelete });
  if (!items.length) return null;
  return <>
    <ActionsMenu label={t("catalogs.lifecycle.actions")} triggerRef={triggerRef} items={items} />
    {state ? <ConfirmDialog open={confirming} onOpenChange={setConfirming} focusFallback={triggerRef} title={action}
      description={t(state.isActive ? "catalogs.lifecycle.deactivateHint" : "catalogs.lifecycle.reactivateHint")}
      confirmLabel={action} destructive={state.isActive} onConfirm={() => { if (!state.disabled) state.onChange(!state.isActive); }} /> : null}
  </>;
}
