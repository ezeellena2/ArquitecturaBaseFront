import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { formatTimeInZone } from "@/shared/lib/dateTime";
import { fetchScheduledJobs, scheduledJobsQueryKey, type ScheduledJob, type ScheduledJobChange } from "./api/settings";

export const scheduledJobsQuery = {
  queryKey: scheduledJobsQueryKey, queryFn: fetchScheduledJobs, meta: { errorOwner: "local" },
} as const;

export function useJobLabels() {
  const { t } = useTranslation("settings");
  return {
    jobName: useCallback((job: ScheduledJobChange) => t("cleanup.jobs." + job.id + ".name", { defaultValue: job.id }), [t]),
    modeLabel: useCallback((mode: ScheduledJobChange["mode"]) => t("cleanup.modes." + mode), [t]),
  };
}

export function jobNextRun(job: ScheduledJob) {
  return job.mode === "Automatic" ? job.nextExecutionUtc : null;
}

export function jobSchedule(job: ScheduledJob, t: TFunction<"settings">, language: string, timeZone: string | undefined) {
  if (job.mode !== "Automatic") return null;
  if (job.frequency === "Original") return originalSchedule(job, t, language, timeZone);
  if (job.frequency === "Hourly") {
    const minute = job.defaultCron.split(" ", 1)[0];
    return t("cleanup.cron.hourly", { minute: /^\d+$/.test(minute) ? minute.padStart(2, "0") : "00" });
  }
  return t("cleanup.frequencies." + job.frequency);
}

export function originalSchedule(job: ScheduledJob, t: TFunction<"settings">, language: string, timeZone: string | undefined) {
  const [minute, hour, day, month, weekday] = job.defaultCron.split(" ");
  if (day === "*" && month === "*" && weekday === "*") {
    if (/^\*\/\d+$/.test(minute) && hour === "*")
      return t("cleanup.cron.minuteInterval", { count: Number(minute.slice(2)) });
    if (/^\d+$/.test(minute)) {
      const formattedMinute = minute.padStart(2, "0");
      if (hour === "*") return t("cleanup.cron.hourly", { minute: formattedMinute });
      if (/^\d+$/.test(hour)) {
        const date = (job.nextExecutionUtc ?? new Date().toISOString()).slice(0, 10);
        const utc = date + "T" + hour.padStart(2, "0") + ":" + formattedMinute + ":00Z";
        return t("cleanup.cron.dailyLocal", { time: formatTimeInZone(utc, language, timeZone) });
      }
      if (/^\*\/\d+$/.test(hour))
        return t("cleanup.cron.hourInterval", { count: Number(hour.slice(2)), minute: formattedMinute });
    }
  }
  return t("cleanup.cron.expression", { cron: job.defaultCron });
}
