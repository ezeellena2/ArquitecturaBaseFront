import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { Button } from "@/shared/ui/button";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { readCatalogInUseUses } from "../api/catalogFieldFeedback";
import { deleteCatalog, fetchCatalog } from "../api/catalogs";
import { catalogDeletionDescription, catalogStartedInUseMessage } from "../catalogDeletion";
import type { CatalogReadScope } from "../hooks/useCatalogDraftEditor";

/// Confirmation dialog of BC1-A («¿Borrar «Clientes»?»): names the options (or filters), says nothing used it and that it cannot
/// be undone; if something started using it in the meantime (`Forms.Catalog.InUse`), shows the conflict in red inside the dialog
/// and turns off «Borrar catálogo» without firing a duplicate toast.
export function CatalogDeletionDialog({ id, name, revision, itemsCount, scope, focusFallback, onChanged, onDeleted, onClose }: {
  id: string;
  name: string;
  revision: number;
  itemsCount: number | null;
  scope: CatalogReadScope;
  focusFallback?: RefObject<HTMLElement | null>;
  onChanged?: () => void;
  onDeleted: () => void | Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation("forms");
  const [busy, setBusy] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const active = useRef(true);
  const flight = useRef<AbortController | null>(null);
  const cooldown = useCountdown(0);
  const feedbackId = "catalogs:delete:" + scope.actorId + ":" + scope.culture + ":" + id;
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const blocked = conflictMessage !== null;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      flight.current?.abort();
      dismissNotification(feedbackId);
    };
  }, [feedbackId]);

  const submit = async () => {
    if (flight.current || blocked || cooldown.isRunning || !scope.permissions.includes("formcatalogs.manage")) return;
    const controller = new AbortController();
    flight.current = controller;
    setBusy(true);
    dismissNotification(feedbackId);
    try {
      await deleteCatalog(id, revision, controller.signal);
      if (!active.current || controller.signal.aborted) return;
      notify({ id: feedbackId + ":deleted", kind: "success", message: t("catalogs.deletion.deleted", { name }) });
      await onDeleted();
      if (active.current) onClose();
    } catch (error) {
      if (!active.current || errorFeedback(error).kind === "cancelled") return;
      if (error instanceof ApiError && error.status === 409 && error.code === "Forms.Catalog.InUse") {
        setConflictMessage(catalogStartedInUseMessage(t, readCatalogInUseUses(error.problem)));
        onChanged?.();
        return;
      }
      if (error instanceof ApiError && error.status === 409) {
        setConflictMessage(t("catalogs.deletion.changed"));
        onChanged?.();
        return;
      }
      if (error instanceof ApiError && error.status === 403) {
        setConflictMessage(t("catalogs.deletion.noPermission"));
        onChanged?.();
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        setConflictMessage(t("catalogs.notFound"));
        onChanged?.();
        return;
      }
      if (error instanceof ApiError && error.status === 429) cooldown.restart(error.retryAfterSeconds ?? 60);
      const feedback = errorFeedback(error, { writing: true });
      if (!["cancelled", "session", "forbidden"].includes(feedback.kind)) {
        notify({ id: feedbackId, kind: "error", message: operationalErrorMessage(error, t) });
      }
      if (feedback.kind === "uncertain") {
        setConflictMessage(t("catalogs.deletion.changed"));
        try {
          const current = await fetchCatalog(id, controller.signal);
          if (!active.current || controller.signal.aborted) return;
          if (!current.deletion?.canDelete) {
            setConflictMessage(catalogStartedInUseMessage(t, current.deletion?.uses ?? null));
          } else if (current.revision === revision) {
            setConflictMessage(null);
          }
          onChanged?.();
        } catch (readError) {
          if (!active.current || controller.signal.aborted) return;
          if (readError instanceof ApiError && readError.status === 404 && readError.code === "Forms.Catalog.NotFound") {
            notify({ id: feedbackId + ":deleted", kind: "success", message: t("catalogs.deletion.deleted", { name }) });
            await onDeleted();
            if (active.current) onClose();
          } else if (readError instanceof ApiError && readError.status === 403) {
            setConflictMessage(t("catalogs.deletion.noPermission"));
            onChanged?.();
          }
        }
      }
    } finally {
      flight.current = null;
      if (active.current) setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent mobileFullscreen aria-describedby={undefined} showCloseButton={!busy} onCloseAutoFocus={restoreFocus}>
        <DialogHeader className="shrink-0">
          <DialogTitle className="pr-6">{t("catalogs.deletion.title", { name })}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          <p className="text-sm">{catalogDeletionDescription(t, itemsCount)}</p>
          {conflictMessage ? <p role="alert" className="text-sm text-[var(--color-danger)]">{conflictMessage}</p> : null}
        </div>
        <DialogFooter className="shrink-0">
          <Button variant="outline" disabled={busy} onClick={onClose}>{t("common:actions.cancel")}</Button>
          <DisabledReason reason={busy || blocked || !cooldown.isRunning ? null : t("wait", { count: cooldown.seconds })} className="max-sm:*:flex-1">
            <Button variant="destructive" disabled={busy || blocked || cooldown.isRunning} pending={busy} onClick={() => void submit()}>
              {t(busy ? "catalogs.deletion.deleting" : "catalogs.deletion.confirm")}
            </Button>
          </DisabledReason>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
