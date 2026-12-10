import { useTranslation } from "react-i18next";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { CheckCircleIcon, PlugIcon } from "@/shared/ui/icons";
import { Skeleton } from "@/shared/ui/skeleton";
import type { McpConnection } from "../api/mcp";

export function McpQuota({ count, limit }: { count?: number; limit?: number }) {
  const { t } = useTranslation("mcp");
  if (count === undefined || limit === undefined) return <Skeleton aria-hidden="true" className="h-5 w-40" />;
  return <Badge variant="outline"><PlugIcon aria-hidden="true" />{t("quota", { count, limit })}</Badge>;
}

export function McpConnectionState({ enabled, badge = false }: { enabled: boolean; badge?: boolean }) {
  const { t } = useTranslation("mcp");
  const label = t(enabled ? "status.active" : "status.paused");
  return badge ? (
    <Badge variant={enabled ? "success" : "outline"}>
      {enabled ? <CheckCircleIcon aria-hidden="true" /> : null}{label}
    </Badge>
  ) : label;
}

export function McpAddress({ url }: { url: string }) {
  return <span className="font-mono [overflow-wrap:anywhere]">{url}</span>;
}

export function McpChecked({ connection, language, zone }: { connection: McpConnection; language: string; zone?: string }) {
  const when = connection.lastDiscoveredAtUtc;
  return when ? <span className="whitespace-nowrap tabular-nums">{formatDateTimeInZone(when, language, zone)}</span> : "—";
}
