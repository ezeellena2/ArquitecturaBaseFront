import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useSystemPresentation } from "@/shared/api/presentation";
import { formatMonth } from "@/shared/lib/dateTime";
import { formatNumber, formatPercent } from "@/shared/lib/numberFormat";
import { Badge } from "@/shared/ui/badge";
import { InfoTip } from "@/shared/ui/InfoTip";
import { Surface } from "@/shared/ui/Surface";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@/shared/ui/table";
import { aiWorkloadQueryKey, fetchAiWorkload, type AiConnection, type AiModel, type AiProvider } from "../api/aiConnection";
import { buildModelComparison, formatConsultationUsd, formatPeriodUsd, type CostChange } from "../modelCostComparison";

export function ModelCostEstimate({
  provider,
  model,
  endpoint,
  saved,
  catalogModels,
}: {
  provider: AiProvider;
  model: string;
  endpoint: string | null;
  saved: Pick<AiConnection, "provider" | "model" | "endpoint" | "unsupportedProvider">;
  catalogModels?: readonly AiModel[];
}) {
  const { t, i18n } = useTranslation("artificialIntelligence");
  const { data: presentation } = useSystemPresentation();
  const enabled = !!presentation?.installedFeatures?.includes("assistant");
  const workloadQuery = useQuery({
    queryKey: aiWorkloadQueryKey,
    queryFn: ({ signal }) => fetchAiWorkload(signal),
    enabled,
    staleTime: 60_000,
  });

  if (!enabled || workloadQuery.isPending) return null;
  if (workloadQuery.isError || !workloadQuery.data) {
    return <p role="status" className="text-sm text-[var(--color-content-muted)]">{t("comparison.insufficient")}</p>;
  }

  const sameCatalog = saved.provider === provider && (saved.endpoint ?? "").trim() === (endpoint ?? "").trim();
  const comparison = buildModelComparison({
    selected: { provider, model, endpoint },
    saved,
    workload: workloadQuery.data.workload,
    selectedCatalogModels: catalogModels,
    savedCatalogModels: sameCatalog ? catalogModels : undefined,
    publicTariffs: workloadQuery.data.tariffs,
  });

  if (comparison.status === "insufficient") {
    return <p role="status" className="text-sm text-[var(--color-content-muted)]">{t("comparison.insufficient")}</p>;
  }

  const language = i18n.language;
  const dailyText = formatNumber(comparison.averageDailyConsultations, language, { maximumFractionDigits: 1 });
  const monthlyText = formatNumber(comparison.projectedMonthlyConsultations, language, { maximumFractionDigits: 1 });
  const inputText = formatNumber(Math.round(comparison.averageInputTokensPerConsultation), language);
  const outputText = formatNumber(Math.round(comparison.averageOutputTokensPerConsultation), language);
  const callsText = formatNumber(comparison.averageProviderCallsPerConsultation, language, { maximumFractionDigits: 1 });
  const cachedTokens = comparison.averageCachedInputTokensPerConsultation;
  const hasCached = cachedTokens !== null && cachedTokens > 0;
  const cachedText = hasCached ? formatNumber(Math.round(cachedTokens), language) : "";
  const monthLabel = comparison.sampleMonth ? (formatMonth(comparison.sampleMonth, language) ?? comparison.sampleMonth) : "";

  const helpText = comparison.limitedSample
    ? t(hasCached ? "comparison.helpLimitedCached" : "comparison.helpLimited", {
        input: inputText,
        cached: cachedText,
        output: outputText,
        calls: callsText,
      })
    : t(hasCached ? "comparison.helpMonthCached" : "comparison.helpMonth", {
        month: monthLabel,
        input: inputText,
        cached: cachedText,
        output: outputText,
        calls: callsText,
      });

  const tableLabel = t("comparison.label");
  const workloadLabel = t("comparison.workload", { daily: dailyText, monthly: monthlyText });
  const usd = (amount: string) => t("comparison.usd", { amount });

  function renderDelta(change: CostChange) {
    if (change.kind === "baseline") return <span className="text-[var(--color-content-muted)]">—</span>;
    if (change.kind === "insufficient") return <span className="text-[var(--color-content-muted)]">{t("comparison.insufficient")}</span>;
    if (change.kind === "equal") return t("comparison.noChange");
    const percent = formatPercent(change.share, language, { maximumFractionDigits: 1 });
    return change.kind === "saving"
      ? t("comparison.saving", { percent })
      : t("comparison.increase", { percent });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--color-content-muted)]">
        <span>
          {workloadLabel}{" "}
          <span className="inline-flex align-middle">
            <InfoTip label={t("common:actions.moreInfo", { label: tableLabel })} text={helpText} />
          </span>
        </span>
        {comparison.limitedSample ? (
          <Badge variant="warning">
            {t("comparison.limitedSample", {
              count: comparison.sampleDays,
              days: formatNumber(comparison.sampleDays, language),
            })}
          </Badge>
        ) : null}
      </div>
      <Surface>
        <Table aria-label={tableLabel} scrollLabel={tableLabel}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t("comparison.modelColumn")}</TableHead>
              <TableHead scope="col" numeric>{t("comparison.perConsultationColumn")}</TableHead>
              <TableHead scope="col" numeric>{t("comparison.dailyColumn")}</TableHead>
              <TableHead scope="col" numeric>{t("comparison.monthlyColumn")}</TableHead>
              <TableHead scope="col" numeric>{t("comparison.deltaColumn")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {comparison.rows.map(row => (
              <TableRow key={row.key}>
                <TableRowHeader className="px-4 font-medium whitespace-nowrap">
                  {row.role === "current" ? t("comparison.currentModel", { model: row.model }) : row.model}
                </TableRowHeader>
                <TableCell numeric>
                  {row.costs ? usd(formatConsultationUsd(row.costs.perConsultationUsd, language)) : <span className="text-[var(--color-content-muted)]">{t("comparison.insufficient")}</span>}
                </TableCell>
                <TableCell numeric>
                  {row.costs ? usd(formatPeriodUsd(row.costs.dailyUsd, language)) : <span className="text-[var(--color-content-muted)]">{t("comparison.insufficient")}</span>}
                </TableCell>
                <TableCell numeric>
                  {row.costs ? usd(formatPeriodUsd(row.costs.monthlyUsd, language)) : <span className="text-[var(--color-content-muted)]">{t("comparison.insufficient")}</span>}
                </TableCell>
                <TableCell numeric>{renderDelta(row.change)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Surface>
    </div>
  );
}
