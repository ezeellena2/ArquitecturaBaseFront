import type { ReactNode } from "react";
import type { ReportCell, ReportColumnType, ReportTone } from "@/shared/reports/api";
import { Badge } from "@/shared/ui/badge";
import { CellText } from "@/shared/ui/CellText";

const tones: Record<Exclude<ReportTone, "Muted">, "outline" | "success" | "warning" | "danger"> = { Neutral: "outline", Success: "success", Warning: "warning", Danger: "danger" };

/**
 * A datum of a report, as the server wrote it, in its table and in an opened record: a state in its color, also what asks for someone in
 * another column («Sin cargar»), and in grey what is not there («Sin dato»). Without words for it, «—».
 */
export function ReportValue({ cell: { text, tone }, type = "Code", strong = false }: { cell: ReportCell; type?: ReportColumnType; strong?: boolean }): ReactNode {
  if (text === null) return "—";
  if (tone === "Muted") return <span className="whitespace-nowrap text-[var(--color-content-muted)]">{text}</span>;
  if (type === "State" || tone !== "Neutral") return <Badge variant={tones[tone]}>{text}</Badge>;
  const content = type === "Text" ? <CellText text={text}/> : <span className="whitespace-nowrap">{text}</span>;
  return strong ? <span className="font-semibold">{content}</span> : content;
}
