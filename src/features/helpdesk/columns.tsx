import { Link, type To } from "react-router";
import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { CellText } from "@/shared/ui/CellText";
import type { Column } from "@/shared/ui/DataTable";
import type { HelpdeskRequestListItem, HelpdeskRequestState, HelpdeskSimilarRequest } from "./api/helpdesk";

type Translate = (key: string, options?: Record<string, unknown>) => string;

/// The state in `Badge` as in «Documentos recibidos» (SO1), in the list and in the panel; the green is only for «Resuelto» (SO7-A).
export const requestStateVariant: Record<HelpdeskRequestState, "outline" | "secondary" | "success" | "danger"> = {
  sending: "outline", received: "outline", inProgress: "secondary", resolved: "success", failed: "danger", deleted: "outline" };

/// The columns of «Mis pedidos» (SO1, SO7-A and SO42), in their order, one datum each; the id of each one that orders is the backend's
/// field to order by. «Pidió» goes always: «Míos» mixes the own requests and the followed ones. `requestPath` is where the title of a
/// row opens its request.
export function requestColumns(t: Translate, language: string, timeZone: string | undefined,
  requestPath: (id: string) => To): Column<HelpdeskRequestListItem>[] {
  return [
    // Something new for whoever asked or follows the request (SO7-A and SO42): a dot of the brand that the reader names. It is an
    // icon, so it does not order, and its title («Novedad») is only for the reader. Empty when there is nothing new.
    { id: "news", header: t("columns.news"), headerHidden: true, sortable: false,
      cell: request => request.hasNews
        ? <span role="img" aria-label={t("hasNews")} className="inline-block size-2 rounded-full bg-[var(--color-brand-600)] align-middle" />
        : null },
    // The number of the ticket; «—» in grey while it does not exist, and the state only in «Estado».
    { id: "ticketNumber", header: t("columns.ticketNumber"), sortable: true, sortKind: "number",
      cell: request => request.ticketKey ?? <span className="text-[var(--color-content-muted)]">—</span> },
    { id: "createdAtUtc", header: t("columns.createdAtUtc"), sortable: true, sortKind: "date",
      cell: request => <time dateTime={request.createdAtUtc}>{formatDateTimeInZone(request.createdAtUtc, language, timeZone)}</time> },
    { id: "type", header: t("columns.type"), sortable: true, sortKind: "text", cell: request => t("types." + request.type) },
    // The title opens the request from the keyboard, as the name of a document in «Documentos recibidos», and it is where the
    // focus comes back when the panel closes (`data-request-id`). It reads as the text of the row (SO7-A), not as a link.
    { id: "title", header: t("columns.title"), sortable: true, sortKind: "text",
      cell: request => <Link to={requestPath(request.id)} data-request-id={request.id}
        className="rounded-[var(--radius-control)] text-inherit no-underline outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--color-brand-600)]">
        <CellText text={request.title} />
      </Link> },
    // «Sistema» in grey for a failure the app logged by itself, which nobody asked (SO62-A); «Sin nombre» when the account of
    // whoever asked has no name (AB-259).
    { id: "requesterName", header: t("columns.requesterName"), sortable: true, sortKind: "text",
      cell: request => request.origin === "system"
        ? <span className="text-[var(--color-content-muted)]">{t("origins.system")}</span>
        : request.requesterName ?? t("unnamed") },
    { id: "state", header: t("columns.state"), sortable: true, sortKind: "state",
      cell: request => <Badge variant={requestStateVariant[request.state]}>{t("states." + request.state)}</Badge> },
  ];
}

/// The open requests of the company similar to what is being written in «Nuevo pedido» (SO40-A): up to three, without sorting or
/// paging, with the key, the title as the link that opens `/soporte/<id>` and the state in `Badge`.
export function similarRequestColumns(t: Translate): Column<HelpdeskSimilarRequest>[] {
  return [
    { id: "ticketNumber", header: t("columns.ticketNumber"), sortable: false, cell: request => request.ticketKey },
    { id: "title", header: t("columns.title"), sortable: false,
      cell: request => <Link to={"/soporte/" + request.id}
        className="rounded-[var(--radius-control)] text-[var(--color-brand-700)] underline underline-offset-2 outline-none hover:text-[var(--color-brand-600)] focus-visible:ring-2 focus-visible:ring-[var(--color-brand-600)]">
        <CellText text={request.title} />
      </Link> },
    { id: "state", header: t("columns.state"), sortable: false,
      cell: request => <Badge variant={requestStateVariant[request.state]}>{t("states." + request.state)}</Badge> },
  ];
}
