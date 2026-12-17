import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/lib/numberFormat";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Surface } from "@/shared/ui/Surface";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow, TableRowHeader } from "@/shared/ui/table";
import type { AiUsage } from "../api/usage";
import { minutesText } from "../usageFormat";
import { aiTotals } from "../usageModel";
import { zoneLoading } from "../zoneState";
import { UsageTableSkeleton } from "./UsageTableSkeleton";

/** A datum the provider did not report: in grey. */
function Muted({ children }: { children: ReactNode }) {
  return <span className="text-[var(--color-content-muted)]">{children}</span>;
}

/**
 * The zone «Inteligencia artificial» of Consumo: a row per model of the month with its requests, input tokens, output tokens and
 * audio minutes, plus the «Total» row. Technical notes live in the information icon next to the title.
 */
export function AiUsageZone({ query, monthLabel }: {
  query: UseQueryResult<AiUsage>;
  monthLabel: string;
}) {
  const { t, i18n } = useTranslation("usage");
  const language = i18n.language;
  const number = (value: number | null) => value === null ? <Muted>—</Muted> : formatNumber(value, language);
  const minutes = (seconds: number | null) => seconds === null ? <Muted>—</Muted> : t("ai.minutes", { value: minutesText(seconds, language) });
  const columns = [
    { key: "model", header: t("ai.model") },
    { key: "requests", header: t("ai.requests"), numeric: true },
    { key: "inputTokens", header: t("ai.inputTokens"), numeric: true },
    { key: "outputTokens", header: t("ai.outputTokens"), numeric: true },
    { key: "audio", header: t("ai.audio"), numeric: true },
  ];
  const usage = query.data;

  let body: ReactNode;
  if (zoneLoading(query)) body = <UsageTableSkeleton columns={columns} />;
  else if (!usage) body = <EmptyState embedded title={t("ai.loadFailed")}
    action={<Button type="button" variant="outline" onClick={() => void query.refetch()}>{t("common:actions.retry")}</Button>} />;
  else if (usage.models.length === 0) body = <EmptyState embedded title={t("ai.empty", { month: monthLabel })} />;
  else {
    const totals = aiTotals(usage.models);
    body = (
      <Surface>
        <Table aria-label={t("ai.table", { month: monthLabel })} scrollLabel={t("ai.table", { month: monthLabel })}>
          <TableHeader>
            <TableRow>
              {columns.map(column => <TableHead key={column.key} scope="col" numeric={column.numeric}>{column.header}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {usage.models.map(model => (
              <TableRow key={`${model.provider}:${model.model}`}>
                <TableCell>{model.model}</TableCell>
                <TableCell numeric>{formatNumber(model.requests, language)}</TableCell>
                <TableCell numeric>{number(model.inputTokens)}</TableCell>
                <TableCell numeric>{number(model.outputTokens)}</TableCell>
                <TableCell numeric>{minutes(model.audioSeconds)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableRowHeader className="px-4 font-medium">{t("ai.total")}</TableRowHeader>
              <TableCell numeric>{formatNumber(totals.requests, language)}</TableCell>
              <TableCell numeric>{number(totals.inputTokens)}</TableCell>
              <TableCell numeric>{number(totals.outputTokens)}</TableCell>
              <TableCell numeric>{minutes(totals.audioSeconds)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </Surface>
    );
  }

  return (
    <Surface title={t("ai.title")} help={t("ai.help")} padded>
      {body}
    </Surface>
  );
}
