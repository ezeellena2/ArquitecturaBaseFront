import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useElementVisibility } from "@/shared/hooks/useElementVisibility";
import { useResponseFacet } from "../hooks/useResponseQueries";
import type { ResponseQuery } from "../responses";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Picker } from "@/shared/ui/Picker";
import { ApiError } from "@/shared/api/ApiError";

/** With more options than these the list searches in the server (DS1-A). */
const SEARCH_FROM = 10;
interface FacetOption { id: string; label: string }

/**
 * The filter of a question with options, of Cargó or of Versión in «Filtros» (boards PL2-A, DS1-A and AB-447): the only piece to choose
 * several, without counts, whose marks apply one by one: it keeps the responses with any of them. With more than ten options the search
 * goes inside the list and searches among all of them in the server, twenty at a time with «Mostrar N más». What is chosen goes with its
 * names, for the owner to remember.
 */
export function ResponseFacetControl({ formId, filter, dimension, fieldId, label, selected, names, onReadError, onChange }: {
  formId: string;
  filter: ResponseQuery | null;
  dimension: string;
  fieldId?: string;
  label: string;
  selected: readonly string[];
  /** The names of the chosen ones, which a catalog question's column does not have: the owner remembers them when they are chosen. */
  names: Readonly<Record<string, string>>;
  onReadError?: (key: string, error: unknown) => void;
  onChange: (ids: readonly string[], names: Readonly<Record<string, string>>) => void;
}) {
  const { t } = useTranslation("forms");
  const { ref: visibilityRef, visible } = useElementVisibility<HTMLDivElement>();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(""), [settled, setSettled] = useState("");
  useEffect(() => { const timer = setTimeout(() => setSettled(search.trim()), 300); return () => clearTimeout(timer); }, [search]);
  // «Mostrar … más» reads the next page and keeps the ones already in sight; another search starts again from the first. The
  // server keeps every option of the responses, ordered by its name, whatever the other filters, so the pages already read stay.
  const [more, setMore] = useState<{ search: string; page: number; earlier: readonly FacetOption[] }>({ search: "", page: 1, earlier: [] });
  const pages = more.search === settled ? more : { search: settled, page: 1, earlier: [] };
  const needsNames = visible && selected.some(id => names[id] === undefined);
  const query = useResponseFacet(formId, filter, dimension, fieldId, pages.page, settled, open || needsNames, !onReadError);
  useEffect(() => { onReadError?.(`${dimension}:${fieldId ?? ""}`, query.error); }, [onReadError, dimension, fieldId, query.error]);
  // Whether it has many options is known from the first page without a search, and kept while searching.
  const [many, setMany] = useState(false);
  if (settled === "" && pages.page === 1 && query.data && !query.isPlaceholderData && (query.data.totalCount > SEARCH_FROM) !== many)
    setMany(query.data.totalCount > SEARCH_FROM);
  // SP2 (2026-11-24): a 403 answers in the place of the filter, with the embedded empty state.
  if (query.error instanceof ApiError && query.error.status === 403)
    return <EmptyState embedded title={t("common:errors.forbidden.title")} />;
  const text = (option: FacetOption) => dimension === "version" ? t("responses.versionLabel", { version: option.label })
    : dimension === "actor" && !option.label ? t("responses.unknownPerson") : option.label;
  const loaded = query.data ? [...pages.earlier, ...query.data.items.filter(item => !pages.earlier.some(earlier => earlier.id === item.id))] : pages.earlier;
  const searching = search.trim() !== settled || pages.page === 1 && query.isPlaceholderData && query.isFetching;
  const failed = query.isError && !query.data;
  // A cut or a 429 is retried, after the wait of the 429 as the reason of the disabled Reintentar (`DisabledReason`).
  const retry = failed && query.error instanceof ApiError && (query.error.isNetworkError || query.error.status === 429);
  const loadingMore = pages.page > 1 && query.isPlaceholderData && query.isFetching;
  const read = Object.fromEntries(loaded.map(option => [option.id, text(option)]));
  return <div ref={visibilityRef}>
    <Picker multiple label={label} placeholder={t("responses.all")} value={selected} onOpenChange={setOpen}
      options={!query.data || searching || failed ? [] : loaded.map(option => ({ id: option.id, label: read[option.id] }))}
      selectedOptions={selected.map(id => ({ id, label: names[id] ?? read[id] ?? "…" }))}
      {...many ? { search, onSearchChange: setSearch, total: query.data?.totalCount } : {}}
      loading={!failed && (!query.data || searching)} failed={failed} onRetry={retry ? () => query.retry() : undefined}
      retryReason={query.cooldown.isRunning ? t("wait", { count: query.cooldown.seconds }) : null}
      onLoadMore={!searching && query.data?.hasNext ? () => setMore({ search: settled, page: pages.page + 1, earlier: loaded }) : undefined}
      loadingMore={loadingMore} pageSize={query.data ? Math.min(query.data.pageSize, query.data.totalCount - loaded.length) : undefined}
      onChange={ids => onChange(ids, Object.fromEntries(ids.filter(id => read[id] !== undefined).map(id => [id, read[id]])))}/>
  </div>;
}
