import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { CellText } from "@/shared/ui/CellText";
import type { Column } from "@/shared/ui/DataTable";
import type { HelpdeskRequestListItem, HelpdeskRequestState } from "./api/helpdesk";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/// The state in `Badge` as in «Documentos recibidos» (SO1); the green is only for «Resuelto» (SO7-A).
const stateVariant: Record<HelpdeskRequestState, "outline" | "secondary" | "success" | "danger"> = {
  sending: "outline", received: "outline", inProgress: "secondary", resolved: "success", failed: "danger" };

/// The columns of «Mis pedidos» (SO1 and SO7-A), in their order, one datum each; the id of each one that orders is the backend's
/// field to order by. «Pidió» only with «De todos».
export function requestColumns(t: Translate, language: string, timeZone: string | undefined, everyone: boolean): Column<HelpdeskRequestListItem>[] {
  return [
    // Something new for whoever asked (SO7-A): a dot of the brand that the reader names. It is an icon, so it does not order, and
    // its title («Novedad») is only for the reader: the page keeps it out of sight. Empty when there is nothing new.
    { id: "news", header: t("columns.news"), sortable: false,
      cell: request => request.hasNews
        ? <span role="img" aria-label={t("hasNews")} className="inline-block size-2 rounded-full bg-[var(--color-brand-600)] align-middle" />
        : null },
    // The number of the ticket; «—» in grey while it does not exist, and the state only in «Estado».
    { id: "ticketNumber", header: t("columns.ticketNumber"), sortable: true, sortKind: "number",
      cell: request => request.ticketKey ?? <span className="text-[var(--color-content-muted)]">—</span> },
    { id: "createdAtUtc", header: t("columns.createdAtUtc"), sortable: true, sortKind: "date",
      cell: request => <time dateTime={request.createdAtUtc}>{formatDateTimeInZone(request.createdAtUtc, language, timeZone)}</time> },
    { id: "type", header: t("columns.type"), sortable: true, sortKind: "text", cell: request => t("types." + request.type) },
    { id: "title", header: t("columns.title"), sortable: true, sortKind: "text", cell: request => <CellText text={request.title} /> },
    ...everyone ? [{ id: "requesterName", header: t("columns.requesterName"), sortable: true as const, sortKind: "text" as const,
      cell: (request: HelpdeskRequestListItem) => request.requesterName ?? "—" }] : [],
    { id: "state", header: t("columns.state"), sortable: true, sortKind: "state",
      cell: request => <Badge variant={stateVariant[request.state]}>{t("states." + request.state)}</Badge> },
  ];
}
