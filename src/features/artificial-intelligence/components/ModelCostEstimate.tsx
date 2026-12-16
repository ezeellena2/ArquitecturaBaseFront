import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { aiUsageKey, fetchAiUsage } from "@/shared/api/aiUsage";
import { useSystemPresentation } from "@/shared/api/presentation";
import { averageRequestUsd, formatRequestCost } from "@/shared/lib/aiRequestCost";
import { currentMonth } from "@/shared/lib/businessMonth";
import { formatNumber, formatPercent } from "@/shared/lib/numberFormat";
import { InfoTip } from "@/shared/ui/InfoTip";
import { Surface } from "@/shared/ui/Surface";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@/shared/ui/table";
import type { AiConnection } from "../api/aiConnection";

type Model = Pick<AiConnection, "provider" | "model">;

export function ModelCostEstimate({ provider, model, saved }: Model & { saved: Model }) {
  const { t, i18n } = useTranslation("usage");
  const { data: presentation } = useSystemPresentation();
  const month = presentation ? currentMonth(new Date(), presentation.defaultTimeZoneId) : "";
  const enabled = !!month && !!presentation?.installedFeatures?.includes("assistant");
  const usage = useQuery({ queryKey: aiUsageKey(month), queryFn: ({ signal }) => fetchAiUsage(month, signal),
    enabled });
  if (!enabled || !usage.data || usage.isError) return null;

  const selected = usage.data.models.find(row => row.provider === provider && row.model === model);
  const average = selected && averageRequestUsd(selected);
  if (!selected || average == null) {
    const state = !selected ? "estimate.empty" : !selected.price || selected.estimatedCostUsd === null ? "estimate.unpriced" : "estimate.incomplete";
    return <p className="text-sm text-[var(--color-content-muted)]">{t(state)}</p>;
  }

  // Compare prices on the same workload. A short request on one model and a long one on another would bias the saving.
  const previous = provider === saved.provider ? usage.data.models.find(row => row.provider === provider && row.model === saved.model) : undefined;
  const reference = previous && previous !== selected ? averageRequestUsd(selected, previous.price) : null;
  const language = i18n.language;
  const usd = (value: number) => t("usd", { amount: formatRequestCost(value, language) });
  const volume = 10_000;
  const label = t("estimate.title", { count: selected.requests });
  const rows = [{ name: model, cost: average }];
  if (previous && reference !== null) rows.push({ name: previous.model, cost: reference });
  return <div className="flex max-w-2xl flex-col gap-1.5">
    <div className="flex items-center gap-1 text-sm text-[var(--color-content-muted)]">
      {label}
      <InfoTip label={t("common:actions.moreInfo", { label })} text={t("estimate.help")} />
    </div>
    <Surface>
      <Table aria-label={label} scrollLabel={label}>
        <TableHeader><TableRow>
          <TableHead scope="col">{t("ai.model")}</TableHead>
          <TableHead scope="col" numeric>{t("ai.average")}</TableHead>
          <TableHead scope="col" numeric>{t("estimate.volume", { count: volume })}</TableHead>
          {reference ? <TableHead scope="col" numeric>{t("estimate.saving")}</TableHead> : null}
        </TableRow></TableHeader>
        <TableBody>{rows.map(({ name, cost }, index) => (
          <TableRow key={index ? "saved" : "selected"}>
            <TableRowHeader className="px-4 font-medium">{index ? t("estimate.saved", { model: name }) : name}</TableRowHeader>
            <TableCell numeric>{usd(cost)}</TableCell>
            <TableCell numeric>{t("usd", { amount: formatNumber(cost * volume, language, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })}</TableCell>
            {reference ? <TableCell numeric>{index ? "—" : formatPercent(1 - average / reference, language, { maximumFractionDigits: 1 })}</TableCell> : null}
          </TableRow>
        ))}</TableBody>
      </Table>
    </Surface>
  </div>;
}
