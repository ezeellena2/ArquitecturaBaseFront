import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Button } from "@/shared/ui/button";
import { ComparisonTable } from "@/shared/ui/ComparisonTable";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DataList } from "@/shared/ui/DataList";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { FormField } from "@/shared/ui/FormField";
import { PlayIcon } from "@/shared/ui/icons";
import { InfoTip } from "@/shared/ui/InfoTip";
import { notify } from "@/shared/ui/notifications";
import { Picker } from "@/shared/ui/Picker";
import { Surface } from "@/shared/ui/Surface";
import {
  runScheduledJob, saveScheduledJobs, scheduledJobFrequencies, scheduledJobModes, systemSettingsQueryKey,
  type ScheduledJob, type ScheduledJobChange, type ScheduledJobsSettings,
} from "../api/settings";
import { jobNextRun, originalSchedule, scheduledJobsQuery, useJobLabels } from "../scheduledJobSchedule";

const noticeId = "settings:scheduled-jobs";

interface JobVersion {
  job: ScheduledJob;
  revision: number;
}
interface JobDialogProps extends JobVersion {
  timeZone: string | undefined;
  focusFallback: RefObject<HTMLDivElement | null>;
  latest: ScheduledJob | undefined;
  onClose: () => void;
}

export function ScheduledJobDialog({ job, revision, timeZone, latest, focusFallback, onClose }: JobDialogProps) {
  const { t, i18n } = useTranslation("settings");
  const { jobName, modeLabel } = useJobLabels();
  const client = useQueryClient();
  const reread = useRereadAfterForbidden();
  const restoreFocus = useRestoreFocusOnClose(true, focusFallback);
  const [base, setBase] = useState({ job, revision });
  const [draft, setDraft] = useState<ScheduledJobChange>({ id: job.id, mode: job.mode, frequency: job.frequency });
  const [reviewRequired, setReviewRequired] = useState(false);
  const [current, setCurrent] = useState<JobVersion>();
  const [confirmRun, setConfirmRun] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const dirty = base.job.mode !== draft.mode || base.job.frequency !== draft.frequency;
  const frequencyLabel = (value: ScheduledJobChange["frequency"]) => t("cleanup.frequencies." + value);
  const date = (instant: string | null) => instant ? formatDateTimeInZone(instant, i18n.language, timeZone) : "—";
  const shown = latest ?? base.job;
  const name = jobName(job);
  const help = t("cleanup.jobs." + job.id + ".help", { defaultValue: "" });

  useLayoutEffect(() => { if (current) reviewHeading.current?.focus(); }, [current]);

  const save = useMutation({
    mutationFn: () => saveScheduledJobs(base.revision, [draft]),
    meta: scheduledJobsQuery.meta,
    onSuccess: () => {
      client.setQueryData<ScheduledJobsSettings>(scheduledJobsQuery.queryKey, snapshot =>
        snapshot?.revision === base.revision ? { revision: snapshot.revision + 1,
          jobs: snapshot.jobs.map(row => row.id === draft.id ? { ...row, ...draft, nextExecutionUtc: null } : row) } : snapshot);
      void client.invalidateQueries({ queryKey: systemSettingsQueryKey });
      void client.invalidateQueries({ queryKey: scheduledJobsQuery.queryKey });
      notify({ id: noticeId, kind: "success", message: t("feedback.saved") });
      onClose();
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 403) { reread(); return; }
      const uncertain = !(error instanceof ApiError) || error.isNetworkError || error.status >= 500 || error.status === 409;
      setReviewRequired(uncertain);
      notify({ id: noticeId, kind: "error", message: t(uncertain ? "cleanup.reviewRequired" : "feedback.failed") });
    },
  });
  const read = useMutation({
    mutationFn: () => client.fetchQuery({ ...scheduledJobsQuery, staleTime: 0 }),
    meta: scheduledJobsQuery.meta,
    onSuccess: snapshot => {
      const row = snapshot.jobs.find(item => item.id === job.id);
      if (row) setCurrent({ job: row, revision: snapshot.revision });
      else notify({ id: noticeId, kind: "error", message: t("cleanup.taskUnavailable") });
    },
    onError: error => {
      if (error instanceof ApiError && error.status === 403) { reread(); return; }
      notify({ id: noticeId, kind: "error", message: t("feedback.reviewFailed") });
    },
  });
  const run = useMutation({
    mutationFn: () => runScheduledJob(job.id),
    meta: scheduledJobsQuery.meta,
    onSuccess: () => {
      setConfirmRun(false);
      void client.invalidateQueries({ queryKey: scheduledJobsQuery.queryKey });
      notify({ id: noticeId, kind: "success", message: t("cleanup.queued") });
    },
    onError: error => {
      setConfirmRun(false);
      if (error instanceof ApiError && error.status === 403) { reread(); return; }
      if (error instanceof ApiError && error.status === 409)
        void client.invalidateQueries({ queryKey: scheduledJobsQuery.queryKey });
      notify({ id: noticeId, kind: "error", message: t("cleanup.runFailed") });
    },
  });

  const busy = save.isPending || read.isPending || run.isPending;
  const guard = useUnsavedChangesGuard(dirty && !save.isPending);
  const runReason = reviewRequired ? t("cleanup.reviewRequired") : dirty ? t("cleanup.saveBeforeRun")
    : shown.mode === "Disabled" ? t("cleanup.disabled") : null;

  function requestClose() {
    if (busy) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }

  const reviewedDraft = current ? {
    id: job.id,
    mode: draft.mode === base.job.mode ? current.job.mode : draft.mode,
    frequency: draft.frequency === base.job.frequency ? current.job.frequency : draft.frequency,
  } : undefined;

  function acceptReview(keepDraft: boolean) {
    if (!current || !reviewedDraft) return;
    setDraft(keepDraft ? reviewedDraft : { id: job.id, mode: current.job.mode, frequency: current.job.frequency });
    setBase(current);
    setCurrent(undefined);
    setReviewRequired(false);
  }

  const reviewRows = current && reviewedDraft ? ([
    { key: "mode", label: t("cleanup.mode"), before: modeLabel(current.job.mode), after: modeLabel(reviewedDraft.mode) },
    { key: "frequency", label: t("cleanup.frequency"), before: frequencyLabel(current.job.frequency), after: frequencyLabel(reviewedDraft.frequency) },
  ]).filter(row => row.before !== row.after) : [];

  return <>
    <Dialog open onOpenChange={open => { if (!open) requestClose(); }}>
      <DialogContent mobileFullscreen aria-describedby={undefined} onCloseAutoFocus={restoreFocus}
        closeDisabledReason={busy ? t("common:states.loading") : undefined}>
        <DialogHeader><DialogTitle className="pr-6">{name}</DialogTitle></DialogHeader>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          {current ? <Surface title={t("review.title")} titleRef={reviewHeading}>
            {reviewRows.length ? <ComparisonTable columns={{
              identity: [{ key: "field", header: t("review.setting") }], before: t("review.current"), after: t("review.mine"),
            }} groups={reviewRows.map(row => ({
              key: row.key, identity: [row.label], lines: [{ key: row.key, before: row.before, after: row.after }],
            }))} /> : <p className="p-4 text-sm">{t("cleanup.reviewMatches")}</p>}
          </Surface> : <>
            <div className="flex items-center gap-1 text-sm font-medium">
              {t("cleanup.schedule")}
              {help ? <InfoTip label={t("common:actions.moreInfo", { label: name })} text={help} /> : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t("cleanup.mode")}>
                <Picker label={t("cleanup.mode")} value={draft.mode} disabled={busy || reviewRequired}
                  options={scheduledJobModes.map(id => ({ id, label: modeLabel(id) }))}
                  onChange={value => {
                    const mode = scheduledJobModes.find(item => item === value);
                    if (mode) setDraft({ ...draft, mode });
                  }} />
              </FormField>
              {draft.mode === "Automatic" ? <FormField label={t("cleanup.frequency")}
                hint={draft.frequency === "Original" ? originalSchedule(shown, t, i18n.language, timeZone) : undefined}>
                <Picker label={t("cleanup.frequency")} value={draft.frequency} disabled={busy || reviewRequired}
                  options={scheduledJobFrequencies.map(id => ({ id, label: frequencyLabel(id) }))}
                  onChange={value => {
                    const frequency = scheduledJobFrequencies.find(item => item === value);
                    if (frequency) setDraft({ ...draft, frequency });
                  }} />
              </FormField> : null}
            </div>
            <Surface title={t("cleanup.executions")} actions={<DisabledReason reason={runReason}>
              <Button variant="outline" disabled={busy || !!runReason} onClick={() => setConfirmRun(true)}>
                <PlayIcon className="size-4" />{t("cleanup.run")}
              </Button>
            </DisabledReason>}>
              <DataList items={[{ label: t("cleanup.next"), value: date(jobNextRun(shown)) },
                { label: t("cleanup.last"), value: date(shown.lastExecutionUtc) }]} />
            </Surface>
          </>}
        </div>
        <DialogFooter className="shrink-0 max-sm:mt-auto">
          {current ? <>
            <Button variant="outline" onClick={() => acceptReview(false)}>{t("review.useCurrent")}</Button>
            <Button onClick={() => acceptReview(true)}>{t("review.keepMine")}</Button>
          </> : <>
            <Button variant="outline" disabled={busy} onClick={requestClose}>{t("common:actions.cancel")}</Button>
            {reviewRequired ? <Button pending={read.isPending} disabled={busy} onClick={() => read.mutate()}>{t("review.action")}</Button>
              : <Button pending={save.isPending} disabled={!dirty || busy} onClick={() => save.mutate()}>{t(save.isPending ? "saving" : "save")}</Button>}
          </>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <ConfirmDialog open={confirmRun} onOpenChange={setConfirmRun} title={t("cleanup.runTitle")}
      description={t("cleanup.runDescription")} confirmLabel={t("cleanup.run")}
      pending={run.isPending} onConfirm={() => run.mutate()} />
    <ConfirmDialog open={confirmClose || guard.isBlocked} onOpenChange={open => {
      if (!open) { setConfirmClose(false); if (guard.isBlocked) guard.stay(); }
    }} title={t("common:unsavedChanges.title")} description={t("common:unsavedChanges.description")}
      confirmLabel={t("common:unsavedChanges.confirm")} cancelLabel={t("common:unsavedChanges.cancel")}
      onConfirm={() => { if (guard.isBlocked) guard.leave(); else onClose(); }} />
  </>;
}
