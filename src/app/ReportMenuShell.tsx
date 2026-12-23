import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { ReportMenuNavigationContext, type ReportMenuArea, type ReportMenuNavigation } from "@/layouts/reportMenuNavigation";
import { useSystemPresentation } from "@/shared/api/presentation";
import { fetchReports, reportListQueryKey, type ReportListItem } from "@/shared/reports/api";

/// The reports of the side menu (RM1-C) for the shell: the ones the server says this account can see, each in its area. An installation
/// without any report asks for nothing. They change with the account, its permissions and its language, and with nothing else while
/// the application is open, so they are read once for each.
export function ReportMenuShell({ children }: { children: ReactNode }) {
  const { data: user, isPending: userPending } = useCurrentUser();
  const presentation = useSystemPresentation();
  const { t, i18n } = useTranslation();
  const enabled = !!user && presentation.data?.installedFeatures?.includes("reports") === true;
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: reportListQueryKey([user?.id ?? "", ...[...(user?.permissions ?? [])].sort()].join(","), i18n.resolvedLanguage ?? i18n.language),
    queryFn: ({ signal }) => fetchReports(signal),
    enabled, staleTime: Infinity, meta: { errorOwner: "local" },
  });
  const others = t("navigation.reports");
  const pending = enabled ? isPending : userPending || presentation.isPending;
  const value = useMemo<ReportMenuNavigation>(() => ({
    areas: areasOf(data ?? [], others), pending, failed: enabled && isError && !isFetching, retry: () => { void refetch(); },
  }), [data, others, pending, enabled, isError, isFetching, refetch]);
  return <ReportMenuNavigationContext.Provider value={value}>{children}</ReportMenuNavigationContext.Provider>;
}

/// The reports come by name, so each area has its own in order.
function areasOf(reports: readonly ReportListItem[], others: string): ReportMenuArea[] {
  const areas = new Map<string, ReportMenuArea>();
  for (const { key, title, area } of reports) {
    const label = area?.name ?? others, known = areas.get(label);
    areas.set(label, { label, icon: known?.icon ?? area?.icon, links: [...(known?.links ?? []), { label: title, to: `/reportes/${key}` }] });
  }
  return [...areas.values()];
}
