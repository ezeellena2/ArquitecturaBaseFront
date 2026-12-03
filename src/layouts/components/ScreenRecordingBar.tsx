import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { consumeScreenRecordingNavigation, useScreenRecording } from "@/shared/lib/screenRecording";
import { Button } from "@/shared/ui/button";
import { RecordDotIcon, StopIcon } from "@/shared/ui/icons";

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = String(safe % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/// Global bottom-center recording bar («● Grabando 0:42 de 5:00 · Detener», SO31-A): stays in sight across every screen of the
/// authenticated shell while a screen recording is running, and brings the user back to `/soporte/nuevo` when it stops.
export function ScreenRecordingBar(): ReactNode {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { active, pendingNavigation } = useScreenRecording();

  useEffect(() => {
    if (!pendingNavigation) return;
    consumeScreenRecordingNavigation();
    if (location.pathname !== pendingNavigation) {
      void navigate(pendingNavigation);
    }
  }, [pendingNavigation, location.pathname, navigate]);

  if (!active) return null;

  return (
    <div
      role="region"
      aria-label={t("layout.recording.label")}
      className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-[var(--radius-card)] bg-[var(--color-sidebar)] px-3.5 py-2 text-sm text-[var(--color-sidebar-foreground)] shadow-lg print:hidden"
    >
      <RecordDotIcon className="size-3.5 shrink-0" />
      <span className="whitespace-nowrap">
        <strong className="font-semibold">{t("layout.recording.status")}</strong>{" "}
        <span className="tabular-nums opacity-90">
          {t("layout.recording.progress", {
            elapsed: formatClock(active.elapsedSeconds),
            max: formatClock(active.maxSeconds),
          })}
        </span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={active.stop}>
        <StopIcon />
        {t("layout.recording.stop")}
      </Button>
    </div>
  );
}
