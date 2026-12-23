import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useMatch, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { errorFeedback, readErrorMessage } from "@/shared/api/errorFeedback";
import { useSystemPresentation } from "@/shared/api/presentation";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { usePagination } from "@/shared/hooks/usePagination";
import { useSidePanelNavigation } from "@/shared/hooks/useSidePanelNavigation";
import { formatDateInZone, formatDateTimeInZone } from "@/shared/lib/dateTime";
import { parseSort } from "@/shared/lib/sort";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { FilterBar, type ChoiceFilter } from "@/shared/ui/FilterBar";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { DocumentIcon, FileIcon, ImageIcon } from "@/shared/ui/icons";
import { Page } from "@/shared/ui/Page";
import { Pagination } from "@/shared/ui/Pagination";
import { Surface } from "@/shared/ui/Surface";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { fetchReceivedDocuments, receivedDocumentSortFields, type ReceivedDocument, type ReceivedDocumentsQuery } from "../api/receivedDocuments";
import { ReceivedDocumentGroups } from "../components/documents/ReceivedDocumentGroups";
import { ReceivedDocumentPanel } from "../components/documents/ReceivedDocumentPanel";
import { ReceivedRangeFields } from "../components/ReceivedRangeFields";
import { receivedDocumentsKey, receivedDocumentForbidden, useReceivedDocumentList, useReceivedDocumentScope } from "../hooks/useReceivedDocuments";
import { hasReceivedDocumentFilters, isReceivedDocumentId, receivedDocumentDataColumns, receivedDocumentDatum, receivedDocumentKind, receivedDocumentSegments,
  receivedDocumentRowLabel, receivedDocumentsPath, receivedDocumentStateLabel, receivedDocumentStateVariant, searchDigitsMissing, type ReceivedDocumentChoice, type ReceivedDocumentsFilter } from "../receivedDocuments";
import { receivedRangeNames } from "../responses";

/**
 * «Documentos recibidos» (DOC5-A): a sheet like the responses', one document per row, with its panel in the place of the quick view
 * (D2). Only «Ver documentos recibidos» opens it, and a 403 takes it away. Each owner (user, menu language and permissions) starts
 * with its own filters.
 */
export function ReceivedDocumentsPage() {
  const scope = useReceivedDocumentScope();
  const { t } = useTranslation("formDocuments");
  if (!scope.allowed) return <ForbiddenPage title={t("title")} />;
  return <ReceivedDocuments key={scope.owner} />;
}

function ReceivedDocuments() {
  const { t, i18n } = useTranslation("formDocuments");
  const scope = useReceivedDocumentScope();
  const zone = scope.user?.timeZoneId ?? "UTC";
  const client = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const mobile = useMediaQuery("(width < 640px)");
  const presentation = useSystemPresentation();
  const pagination = usePagination(presentation.data?.defaultPageSize, true, "-receivedAtUtc");
  const matched = useMatch(receivedDocumentsPath + "/:documentId")?.params.documentId;
  const documentId = isReceivedDocumentId(matched) ? matched : undefined;
  // The private filters live here, never in the address: the page, its size, the order and the open document do.
  const [filter, setFilter] = useState<ReceivedDocumentsFilter>({});
  const [denied, setDenied] = useState(false);
  // The rows of one spreadsheet share the name of their link: each link is described by its «Fila 5».
  const rowLabels = useId();
  const searchValid = !filter.search || !searchDigitsMissing(filter.search);
  const query: ReceivedDocumentsQuery = {
    page: Number.isSafeInteger(pagination.page) && pagination.page > 0 ? pagination.page : 1,
    pageSize: Number.isSafeInteger(pagination.pageSize) && pagination.pageSize >= 1 && pagination.pageSize <= 100 ? pagination.pageSize : presentation.data?.defaultPageSize ?? 20,
    // Every column with a datum orders in the server (OT1-C); a field it does not order by is left out.
    sort: receivedDocumentSortFields.includes(parseSort(pagination.sort)?.field ?? "") ? pagination.sort : undefined,
    search: searchValid ? filter.search?.trim() || undefined : undefined, states: filter.states,
    definitionIds: filter.forms?.map(form => form.id), senderUserIds: filter.senders?.map(sender => sender.id),
    receivedFromUtc: filter.receivedFromUtc, receivedToUtc: filter.receivedToUtc,
  };
  const { list, data } = useReceivedDocumentList(query, pagination.ready && !denied);
  const root = receivedDocumentsKey(scope.owner);
  const forbidden = denied || receivedDocumentForbidden(list.error);
  if (forbidden && !denied) setDenied(true);
  useEffect(() => { if (denied) { void client.cancelQueries({ queryKey: root }); client.removeQueries({ queryKey: root }); } }, [denied, client, root]);
  const deny = useCallback(() => setDenied(true), []);
  const cooldown = useCountdown(0);
  const { restart } = cooldown;
  const feedbackId = `form-documents:list:${scope.owner}`;
  const { error: listError } = list;
  useEffect(() => {
    if (!listError) { dismissNotification(feedbackId); return; }
    const failure = errorFeedback(listError);
    if (["forbidden", "session", "cancelled"].includes(failure.kind)) return;
    if (failure.kind === "wait") restart(Math.min(86400, Math.max(1, failure.retryAfterSeconds ?? 60)));
    notify({ id: feedbackId, kind: "error", message: readErrorMessage(listError, t) });
  }, [listError, feedbackId, t, restart]);
  useEffect(() => () => dismissNotification(feedbackId), [feedbackId]);

  // Closing the panel gives the focus back to its row, or to the page.
  const container = useRef<HTMLDivElement | null>(null);
  const lastDocument = useRef<string | undefined>(documentId);
  useLayoutEffect(() => {
    if (documentId) lastDocument.current = documentId;
    else if (lastDocument.current) { (container.current?.querySelector<HTMLElement>(`[data-document-id="${lastDocument.current}"]`) ?? container.current)?.focus(); lastDocument.current = undefined; }
  }, [documentId]);
  const search = new URLSearchParams(params); search.delete("tab");
  const documentPath = (id: string) => `${receivedDocumentsPath}/${id}${search.size ? "?" + search : ""}`;
  const close = () => navigate({ pathname: receivedDocumentsPath, search: search.toString() });
  const items = data?.items ?? [];
  const index = items.findIndex(item => item.id === documentId);
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : 1;
  const motion = useSidePanelNavigation({
    contextKey: JSON.stringify([scope.owner, documentId, query]), ids: items.map(item => item.id), index, page: data?.page ?? query.page, disabled: !data || list.isPlaceholderData,
    loadPage: async page => {
      const next = { ...query, page };
      const result = await client.fetchQuery({ queryKey: [...root, "list", next], queryFn: ({ signal }) => fetchReceivedDocuments(next, signal), gcTime: 0, meta: { errorOwner: "local" } });
      return { ids: result.items.map(item => item.id), totalCount: result.totalCount };
    },
    onNavigate: (id, page) => {
      const next = new URLSearchParams(search); if (page === 1) next.delete("page"); else next.set("page", String(page));
      navigate({ pathname: `${receivedDocumentsPath}/${id}`, search: next.toString() }, { replace: true });
    },
  });
  if (forbidden) return <ForbiddenPage title={t("title")} />;

  const apply = (next: ReceivedDocumentsFilter) => { setFilter(next); pagination.setPage(1); };
  const date = (value: string) => formatDateTimeInZone(value, i18n.language, zone);
  const dataColumns = receivedDocumentDataColumns(items);
  // Each column's id is the server's field to order by (OT1-C).
  const columns: Column<ReceivedDocument>[] = [
    // The document: its kind and its name, which opens it. A row of a spreadsheet (VC1-A) is its spreadsheet with its «Fila 5» in grey
    // below it, the exception A of one datum per column.
    { id: "document", header: t("columns.document"), sortable: true, sortKind: "text", cell: item => {
      const kind = receivedDocumentKind(item.file.mediaType);
      const Icon = kind === "photo" ? ImageIcon : kind === "file" ? FileIcon : DocumentIcon;
      const row = item.row ? receivedDocumentRowLabel(item.row) : null;
      const label = row ? `${rowLabels}-${item.id}` : undefined;
      return <div className="flex min-w-40 max-w-64 items-start gap-2">
        <Icon className="mt-0.5 size-4 shrink-0 text-[var(--color-content-muted)]" />
        <div className="min-w-0"><Link data-document-id={item.id} to={documentPath(item.id)} aria-describedby={label} className="break-words font-medium text-[var(--color-brand-700)] underline">{item.file.name}</Link>
          {row ? <p id={label} className="break-words text-[var(--color-content-muted)]">{t(row.key, row.values)}</p> : null}</div>
      </div>;
    } },
    { id: "receivedAtUtc", header: t("columns.received"), sortable: true, sortKind: "date", cell: item => <time dateTime={item.receivedAtUtc}>{date(item.receivedAtUtc)}</time> },
    { id: "sender", header: t("columns.sender"), sortable: true, sortKind: "text", cell: item => item.sender.displayName ?? t("unknownPerson") },
    { id: "form", header: t("columns.form"), sortable: true, sortKind: "text", cell: item => item.form?.name ?? "—" },
    // One datum read per column (UD): each question the page's documents bring, by its name. They do not order: they are kept encrypted.
    ...dataColumns.map(label => ({ sortable: false as const, id: "datum:" + label, header: label, cell: (item: ReceivedDocument) => receivedDocumentDatum(item, label) ?? "—" })),
    { id: "state", header: t("columns.state"), sortable: true, sortKind: "state", cell: item => { const label = receivedDocumentStateLabel(item); return <Badge variant={receivedDocumentStateVariant(label)}>{t("states." + label)}</Badge>; } },
    // When a discarded or unclassified one is deleted, in its own column and only when the page has one.
    ...items.some(item => item.deleteAfterUtc) ? [{ id: "deleteAfterUtc", header: t("columns.deletes"), sortable: true as const, sortKind: "date" as const,
      cell: (item: ReceivedDocument) => item.deleteAfterUtc ? <time dateTime={item.deleteAfterUtc}>{formatDateInZone(item.deleteAfterUtc, i18n.language, zone)}</time> : "—" }] : [],
    { id: "record", header: t("columns.record"), sortable: true, sortKind: "text", cell: item => item.record
      ? scope.readsResponses && item.form ? <Link to={`/formularios/${item.form.definitionId}/respuestas/${item.record.recordId}`} className="font-medium text-[var(--color-brand-700)] underline">{item.record.number}</Link> : item.record.number
      : "—" },
  ];
  const filtered = hasReceivedDocumentFilters(filter);
  // The form and the person, with the options the page brings (DOC5-A); a chosen one that another filter leaves out keeps its name.
  const choice = (key: "forms" | "senders", label: string, offered: readonly ReceivedDocumentChoice[], truncated: boolean): ChoiceFilter => {
    const chosen = filter[key] ?? [];
    return { key, label, any: t("filterAll"), several: true, loading: !data && !list.isError, countText: truncated ? t("facetsTruncated") : undefined,
      options: offered.map(({ id, name }) => ({ id, label: name })), selectedOptions: chosen.map(({ id, name }) => ({ id, label: name })), value: chosen.map(item => item.id),
      onChange: ids => apply({ ...filter, [key]: ids.map(id => [...offered, ...chosen].find(item => item.id === id)).filter(item => item !== undefined) }) };
  };
  const waitReason = cooldown.isRunning ? t("wait", { count: cooldown.seconds }) : null;
  const refreshing = list.isPlaceholderData || list.isError && list.isFetching;
  // The order seen: the chosen one or, without one, the usual one, the last received first.
  const sort = query.sort ?? "-receivedAtUtc";

  return <div ref={container} tabIndex={-1} className="relative h-full min-h-0 outline-none">
    <div inert={mobile && !!documentId} className="h-full overflow-y-auto"><Page title={t("title")} help={data ? t("help") + " " + t("helpRetention", { days: data.discardedRetentionDays }) : t("help")}>
      <FilterBar onClear={() => apply({})} sort={{ columns, value: sort, onChange: pagination.setSort }}
        search={{ value: filter.search ?? "", onChange: text => apply({ ...filter, search: text || undefined }), label: t("search"), maxLength: 64, error: searchValid ? undefined : t("searchDigits") }}
        filters={[
          { key: "state", label: t("segments.label"), any: t("segments.all"), pinned: true, several: true, value: filter.states ?? [],
            options: receivedDocumentSegments.map(key => ({ id: key, label: t("segments." + key) })), onChange: ids => apply({ ...filter, states: receivedDocumentSegments.filter(key => ids.includes(key)) }) },
          choice("forms", t("columns.form"), data?.facets.forms.map(form => ({ id: form.definitionId, name: form.name })) ?? [], !!data?.facets.formsTruncated),
          choice("senders", t("columns.sender"), data?.facets.senders.map(person => ({ id: person.userId, name: person.displayName ?? t("unknownPerson") })) ?? [], !!data?.facets.sendersTruncated),
          { key: "received", label: t("received"), any: t("common:filterBar.anyDate"), names: receivedRangeNames(filter.receivedFromUtc, filter.receivedToUtc, zone, t, i18n.language),
            onClear: () => apply({ ...filter, receivedFromUtc: undefined, receivedToUtc: undefined }),
            fields: <ReceivedRangeFields fromUtc={filter.receivedFromUtc} toUtc={filter.receivedToUtc} zone={zone} labels={{ from: t("receivedFrom"), to: t("receivedTo"), inverted: t("invalidRange") }}
              onApply={(receivedFromUtc, receivedToUtc) => apply({ ...filter, receivedFromUtc, receivedToUtc })} /> },
        ]} />
      {/* DOC6: the similar documents no form takes, above the sheet, for whoever can build a form from them. */}
      {scope.buildsForms && data ? <ReceivedDocumentGroups groups={data.groups} /> : null}
      <Surface>
        <DataTable columns={columns} rows={items} rowKey={item => item.id} selectedRowKey={documentId} onRowClick={item => navigate(documentPath(item.id))}
          isLoading={list.isPending && !data} refreshing={refreshing} hasData={!!data} error={list.error ? t("loadFailed") : undefined}
          onRetry={() => void list.refetch()} retryReason={waitReason} sort={sort} onSortChange={pagination.toggleSort}
          emptyTitle={t(filtered ? "noMatches" : "empty")}
          emptyAction={filtered ? <Button type="button" variant="outline" onClick={() => apply({})}>{t("clear")}</Button> : undefined} />
        {data ? <Pagination page={data.page} pageSize={data.pageSize} totalCount={data.totalCount} totalPages={totalPages} hasPrevious={data.page > 1}
          hasNext={data.page < totalPages} onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} /> : null}
      </Surface>
    </Page></div>
    {documentId ? <ReceivedDocumentPanel key={scope.owner} documentId={documentId} onDenied={deny} navigation={{
      selectionId: documentId, previous: index > 0 || index === 0 && (data?.page ?? 1) > 1, next: index >= 0 && (index < items.length - 1 || (data?.page ?? 1) < totalPages),
      busy: motion.busy, position: index >= 0 && data ? (data.page - 1) * data.pageSize + index + 1 : undefined, count: index >= 0 ? data?.totalCount : undefined,
      onMove: direction => { void motion.move(direction); }, onClose: close, error: motion.error, onRetry: motion.error ? motion.retry : undefined,
    }} /> : null}
  </div>;
}
