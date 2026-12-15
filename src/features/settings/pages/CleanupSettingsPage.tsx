import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { useClientSort } from "@/shared/hooks/useClientSort";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useQueryUpdate } from "@/shared/hooks/useQueryUpdate";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { toggledSort } from "@/shared/lib/sort";
import { Button } from "@/shared/ui/button";
import { CellText } from "@/shared/ui/CellText";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { PencilIcon } from "@/shared/ui/icons";
import { Page } from "@/shared/ui/Page";
import { Picker } from "@/shared/ui/Picker";
import { RowActions } from "@/shared/ui/RowActions";
import { SortMenu } from "@/shared/ui/SortMenu";
import { Surface } from "@/shared/ui/Surface";
import { scheduledJobModes, type ScheduledJob } from "../api/settings";
import { ScheduledJobDialog } from "../components/ScheduledJobDialog";
import { jobNextRun, jobSchedule, scheduledJobsQuery, useJobLabels } from "../scheduledJobSchedule";

const noJobs: readonly ScheduledJob[] = [];

export function CleanupSettingsPage() {
  const { t, i18n } = useTranslation("settings");
  const { data: user } = useCurrentUser();
  const timeZone = user?.timeZoneId;
  const query = useQuery({ ...scheduledJobsQuery, refetchOnMount: "always" });
  const [editor, setEditor] = useState<{ job: ScheduledJob; revision: number }>();
  const [params] = useSearchParams();
  const updateQuery = useQueryUpdate();
  const tableFocus = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery("(width < 640px)");
  const { jobName, modeLabel } = useJobLabels();
  const mode = scheduledJobModes.find(item => item === params.get("mode")) ?? "";
  const sort = params.get("sort") ?? undefined;
  const values = useMemo(() => ({
    name: jobName,
    mode: (job: ScheduledJob) => modeLabel(job.mode),
    frequency: (job: ScheduledJob) => jobSchedule(job, t, i18n.language, timeZone),
    next: jobNextRun,
    last: (job: ScheduledJob) => job.lastExecutionUtc,
  }), [jobName, modeLabel, t, i18n.language, timeZone]);
  const rows = useClientSort(query.data?.jobs ?? noJobs, values).filter(job => !mode || job.mode === mode);
  const date = (instant: string | null) => instant ? formatDateTimeInZone(instant, i18n.language, timeZone) : "—";
  const canEdit = query.isFetchedAfterMount && query.isSuccess;
  const title = t("cleanup.title");
  const open = (job: ScheduledJob) => {
    if (canEdit && query.data) setEditor({ job, revision: query.data.revision });
  };
  const columns: Column<ScheduledJob>[] = [
    { id: "name", header: t("cleanup.task"), sortable: true, sortKind: "text",
      cell: job => <span className="font-medium"><CellText text={jobName(job)} /></span> },
    { id: "mode", header: t("cleanup.mode"), sortable: true, sortKind: "text", cell: job => modeLabel(job.mode) },
    { id: "frequency", header: t("cleanup.frequency"), sortable: true, sortKind: "text", cell: job => <CellText text={values.frequency(job) ?? "—"} /> },
    { id: "next", header: t("cleanup.next"), sortable: true, sortKind: "date", cell: job => <span className="whitespace-nowrap">{date(jobNextRun(job))}</span> },
    { id: "last", header: t("cleanup.last"), sortable: true, sortKind: "date", cell: job => <span className="whitespace-nowrap">{date(job.lastExecutionUtc)}</span> },
    { id: "actions", header: t("cleanup.actions"), sortable: false,
      cell: job => <RowActions size={phone ? "touch" : "default"} actions={[{
        icon: PencilIcon, label: t("cleanup.edit"), accessibleName: t("cleanup.editTask", { name: jobName(job) }),
        disabled: !canEdit, onSelect: () => open(job),
      }]} /> },
  ];
  if (query.error instanceof ApiError && query.error.status === 403) return <ForbiddenPage title={title} />;

  return <Page title={title}>
    <FilterBar ref={tableFocus} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-2">
      <Picker label={t("cleanup.mode")} trigger="button" value={mode}
        options={[{ id: "", label: t("cleanup.anyMode") }, ...scheduledJobModes.map(id => ({ id, label: modeLabel(id) }))]}
        onChange={value => updateQuery({ mode: value })} />
      <SortMenu columns={columns} sort={sort} onSortChange={value => updateQuery({ sort: value })} compactOnPhone />
    </FilterBar>
    <Surface>
      <DataTable columns={columns} rows={rows} rowKey={job => job.id}
        scrollLabel={title} sort={sort} onSortChange={(field, kind) => updateQuery({ sort: toggledSort(sort, field, kind) })}
        size={phone ? "touch" : "default"} isLoading={query.isPending} hasData={!!query.data}
        error={query.isError ? t("unavailable") : undefined} onRetry={() => void query.refetch()}
        emptyTitle={t(mode ? "cleanup.noMatches" : "cleanup.empty")} keepHeaderWhenEmpty
        emptyAction={mode ? <Button variant="outline" onClick={() => updateQuery({ mode: undefined })}>{t("cleanup.showAll")}</Button> : undefined} />
    </Surface>
    {editor ? <ScheduledJobDialog job={editor.job} revision={editor.revision} timeZone={timeZone} focusFallback={tableFocus}
      latest={query.data?.jobs.find(job => job.id === editor.job.id)} onClose={() => setEditor(undefined)} /> : null}
  </Page>;
}
