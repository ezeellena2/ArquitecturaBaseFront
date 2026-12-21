import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/lib/numberFormat";
import { cn } from "@/shared/lib/utils";
import { StatCard } from "@/shared/ui/charts/StatCard";
import { Surface } from "@/shared/ui/Surface";
import type { AiCosts, WhatsAppUsage } from "../api/usage";
import { amountText } from "../usageFormat";
import { zoneLoading } from "../zoneState";

const columns = ["", "sm:grid-cols-1", "sm:grid-cols-2", "sm:grid-cols-3", "sm:grid-cols-2 lg:grid-cols-4"];

/**
 * «Resumen de 11/2026»: only the cards of the configured billing providers (OpenAI, OpenRouter, WhatsApp), each with its name and
 * its provider-reported spend, distributed dynamically across the full available width. A provider that fails to respond displays
 * «No disponible», never USD 0. The AI cards come from their own reading (AB-441), apart from the table of the zone.
 */
export function UsageSummary({ monthLabel, aiCosts, whatsapp }: {
  monthLabel: string;
  /** Undefined when the zone is not in sight. */
  aiCosts?: UseQueryResult<AiCosts>;
  whatsapp?: UseQueryResult<WhatsAppUsage>;
}) {
  const { t, i18n } = useTranslation("usage");
  const unavailableText = t("unavailable");
  const cells: ReactElement[] = [];

  if (aiCosts) {
    if (zoneLoading(aiCosts)) {
      cells.push(<StatCard key="ai-loading" flush label={t("summary.providers")} loading />);
    } else if (!aiCosts.data) {
      cells.push(<StatCard key="ai-unavailable" flush label={t("summary.providers")} value={unavailableText} />);
    } else {
      const reports = aiCosts.data.providerCosts;
      if (reports?.length === 0) {
        cells.push(<StatCard key="providers-offline" flush label={t("summary.providers")} value={unavailableText} />);
      } else if (reports) {
        for (const { provider, amountUsd } of reports) {
          cells.push(
            <StatCard
              key={provider}
              flush
              label={t(provider === "OpenAI" ? "summary.openAi" : "summary.openRouter")}
              value={amountUsd === null ? unavailableText : t("usd", {
                amount: formatNumber(amountUsd, i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 8 }),
              })}
            />,
          );
        }
      }
    }
  }

  if (whatsapp) {
    if (zoneLoading(whatsapp)) {
      cells.push(<StatCard key="whatsapp" flush label={t("summary.whatsapp")} loading />);
    } else if (!whatsapp.data) {
      cells.push(<StatCard key="whatsapp" flush label={t("summary.whatsapp")} value={unavailableText} />);
    } else if (whatsapp.data.configured) {
      cells.push(
        <StatCard
          key="whatsapp"
          flush
          label={t("summary.whatsapp")}
          value={whatsapp.data.currency
            ? t("money", { currency: whatsapp.data.currency, amount: amountText(whatsapp.data.totalCost, i18n.language) })
            : unavailableText}
        />,
      );
    }
  }

  if (cells.length === 0) return null;

  return (
    <Surface title={t("summary.title", { month: monthLabel })}>
      <div className={cn("grid divide-y divide-[var(--color-border)] sm:divide-x sm:divide-y-0", columns[cells.length] ?? "sm:grid-cols-3")}>
        {cells}
      </div>
    </Surface>
  );
}
