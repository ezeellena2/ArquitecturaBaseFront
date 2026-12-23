import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSystemPresentation } from "@/shared/api/presentation";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar, type ListFilter } from "@/shared/ui/FilterBar";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import type { ResponseRow } from "../api/responses";
import type { useResponseRouteQuery } from "../hooks/useResponseRouteQuery";
import { useResponseFeedback, useResponseScope } from "../hooks/useResponseQueries";
import { normalizeResponseQuery, replaceResponseCondition, responseAppliedFilters, responseStates, type ResponseColumn, type ResponseFilter } from "../responses";
import { ReceivedRangeFields } from "./ReceivedRangeFields";
import { ResponseFacetControl } from "./ResponseFacetControl";

const decimal = /^[-+]?\d+([.,]\d+)?$/;
const canonicalDecimal = (value: string) => value.trim().replace(",", ".");
type Names = Readonly<Record<string, string>>;

/**
 * What is typed in a filter applies a moment after the last key, or on leaving it («Listo»), and only when it is valid, so the sheet does
 * not read again with every letter. A change from outside (a chip, «Quitar», «Limpiar todo») replaces what is written.
 */
function TypedFilter({ label, value, type = "text", number = false, maxLength, onCommit }: {
  label: string; value: string; type?: "text" | "date"; number?: boolean; maxLength?: number; onCommit: (value: string) => void;
}) {
  const { t } = useTranslation("forms");
  const same = (left: string, right: string) => number ? canonicalDecimal(left) === canonicalDecimal(right) : left === right;
  const [text, setText] = useState(value);
  const [applied, setApplied] = useState(value);
  if (!same(value, applied)) { setApplied(value); setText(value); }
  const wrong = number && text.trim() !== "" && !decimal.test(text.trim());
  const pending = !wrong && !same(text, applied);
  const commit = useRef<(() => void) | null>(null);
  useEffect(() => { commit.current = pending ? () => { setApplied(text); onCommit(text); } : null; });
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => commit.current?.(), 400);
    return () => window.clearTimeout(timer);
  }, [pending, text]);
  useEffect(() => () => commit.current?.(), []);
  return <FormField label={label} error={wrong ? t("responses.invalidNumber") : undefined}>
    <Input type={type} inputMode={number ? "decimal" : undefined} maxLength={maxLength} value={text} onChange={event => setText(event.target.value)}/>
  </FormField>;
}

/**
 * The filters of the sheet, which «Respuestas» and «Tablero» share in memory (DOC7-A): the search when the form has long texts, the
 * channel and the state in sight, and in «Filtros» (PL1-A) Recibida, each question in the form's order, Cargó and Versión. A photo, a
 * document or a location (UB4-A) has nothing to filter. What each tab adjusts goes at the end: «Columnas» and the order, or the period
 * (`trailing`).
 */
export function ResponseFilterBar({ formId, route, columns, loaded, versions, hasApproval, zone, sort, view, trailing }: {
  formId: string;
  route: Pick<ReturnType<typeof useResponseRouteQuery>, "query" | "names" | "setFilter">;
  columns: readonly ResponseColumn[];
  /** The sheet that names the questions and the versions arrived. */
  loaded: boolean;
  versions?: readonly { id: string; number: number }[];
  hasApproval: boolean;
  zone: string;
  sort?: { columns: readonly Column<ResponseRow>[]; value?: string; onChange: (sort: string) => void };
  view?: ReactNode;
  trailing?: ReactNode;
}) {
  const { t, i18n } = useTranslation(["forms", "formEntries", "common"]);
  const scope = useResponseScope();
  const { data: presentation } = useSystemPresentation();
  const { query, names, setFilter } = route;
  const [facetErrors, setFacetErrors] = useState<Record<string, unknown>>({});
  const onReadError = useCallback((key: string, error: unknown) => setFacetErrors(previous => previous[key] === error ? previous : { ...previous, [key]: error }), []);
  useResponseFeedback(Object.values(facetErrors).find(Boolean) ?? null, `responses:filters:${scope.owner}:${formId}`);

  const facet = { formId, filter: normalizeResponseQuery(query, columns) ?? query, onReadError };
  const conditions = query.conditions ?? [];
  const applied = new Map(responseAppliedFilters(query, columns, t, i18n.language, zone, versions, names).map(filter => [filter.key, filter.names]));
  const chosenIn = (key: string) => applied.get(key) ?? [];
  // Only what filters, without the page, the order or the tab of the address. The versions stay as they are unless they are given.
  const apply = (next: Partial<ResponseFilter>, versionIds?: readonly string[], chosen?: Names) => {
    const { states, enteredInApp, search, actorIds, receivedFromUtc, receivedToUtc, conditions } = { ...query, ...next };
    setFilter({ states, enteredInApp, search, actorIds, receivedFromUtc, receivedToUtc, conditions }, versionIds, chosen);
  };

  const question = (column: ResponseColumn): ListFilter => {
    const value = (operator: string) => conditions.find(item => item.fieldId === column.fieldId && item.operator === operator)?.values ?? [];
    const set = (operator: string, values: readonly string[], chosen?: Names) => apply({ conditions: replaceResponseCondition(conditions, column.fieldId, operator, values) }, undefined, chosen);
    const base = { key: column.fieldId, label: column.label };
    // Yes or no is one of two: both would be every response with an answer.
    if (column.type === "boolean")
      return { ...base, any: t("responses.all"), options: [{ id: "true", label: t("responses.yes") }, { id: "false", label: t("responses.no") }], value: value("in"), onChange: ids => set("in", ids) };
    const own = { ...base, names: chosenIn(column.fieldId), onClear: () => apply({ conditions: conditions.filter(item => item.fieldId !== column.fieldId) }) };
    if (column.type === "choice" || column.type === "multiChoice") {
      const operator = column.type === "multiChoice" ? "anyOf" : "in";
      return { ...own, picker: <ResponseFacetControl {...facet} dimension="choice" fieldId={column.fieldId} label={column.label} selected={value(operator)}
        names={{ ...names, ...Object.fromEntries(column.options.map(option => [option.id, option.label])) }} onChange={(ids, chosen) => set(operator, ids, chosen)}/> };
    }
    if (column.type === "decimal" || column.type === "date") {
      const number = column.type === "decimal";
      return { ...own, any: t(number ? "common:filterBar.any" : "common:filterBar.anyDate"), fields: <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(["gte", "lte"] as const).map(operator => <TypedFilter key={operator} label={t(operator === "gte" ? "responses.from" : "responses.to")} type={number ? "text" : "date"} number={number}
          value={value(operator)[0] ?? ""} onCommit={text => set(operator, text.trim() ? [number ? canonicalDecimal(text) : text] : [])}/>)}
      </div> };
    }
    return { ...own, any: t("common:filterBar.any"), fields: <TypedFilter label={t("responses.contains")} maxLength={600} value={value("contains")[0] ?? ""} onCommit={text => set("contains", text.trim() ? [text] : [])}/> };
  };

  const filters: ListFilter[] = [
    // «Canal» is one more quick filter (CW6-A): App or WhatsApp.
    ...(presentation?.installedFeatures?.includes("whatsapp") ? [{
      key: "channel", label: t("formEntries:sheet.channel"), any: t("formEntries:sheet.allChannels"), pinned: true,
      options: [{ id: "true", label: t("formEntries:sheet.channels.app") }, { id: "false", label: t("responses.whatsapp") }],
      value: query.enteredInApp == null ? [] : [String(query.enteredInApp)], onChange: ([id]: string[]) => apply({ enteredInApp: id === undefined ? undefined : id === "true" }),
    }] : []),
    // Voided responses only show with «Estado: Anulada» (CW11-A); the approval states, when the form asks for approval.
    {
      key: "state", label: t("approvals.state"), any: t("approvals.allStates"), pinned: true, several: true,
      options: responseStates.filter(state => hasApproval || state === "Voided").map(state => ({ id: state, label: t("approvals.states." + state) })),
      value: query.states ?? [], onChange: ids => apply({ states: responseStates.filter(state => ids.includes(state)) }),
    },
    {
      key: "received", label: t("responses.received"), any: t("common:filterBar.anyDate"), names: chosenIn("received"), onClear: () => apply({ receivedFromUtc: undefined, receivedToUtc: undefined }),
      fields: <ReceivedRangeFields fromUtc={query.receivedFromUtc} toUtc={query.receivedToUtc} zone={zone} onApply={(receivedFromUtc, receivedToUtc) => apply({ receivedFromUtc, receivedToUtc })}
        labels={{ from: t("responses.receivedFrom"), to: t("responses.receivedTo"), inverted: t("responses.invalidRange") }}/>,
    },
    // A block of rows is not filtered itself: its questions are, under its name, each by any item (RG4-A).
    ...columns.flatMap(column => (column.questions ?? [column]).filter(item => item.type !== "photo" && item.type !== "document" && item.type !== "location").map(item => ({
      ...question(item), ...column.questions && { group: column.label, note: t("responses.inSomeItem", { block: column.label }), aside: t("responses.inAnyItem", { block: column.label }) } }))),
    // Whoever only loads sees only what they loaded: «Cargó» would always be them (CW6-C).
    ...(scope.ownOnly ? [] : [{
      key: "actor", label: t("responses.actor"), separated: true, names: chosenIn("actor"), onClear: () => apply({ actorIds: [] }),
      picker: <ResponseFacetControl {...facet} dimension="actor" label={t("responses.actor")} selected={query.actorIds ?? []} names={names} onChange={(ids, chosen) => apply({ actorIds: ids }, undefined, chosen)}/>,
    }]),
    {
      key: "version", label: t("responses.version"), separated: scope.ownOnly, names: chosenIn("version"), onClear: () => apply({}, []),
      picker: <ResponseFacetControl {...facet} dimension="version" label={t("responses.version")} selected={query.versionIds ?? []} names={names} onChange={(ids, chosen) => apply({}, ids, chosen)}/>,
    },
  ];
  return <FilterBar filters={filters} onClear={() => setFilter({}, [])} sort={sort} view={view} trailing={trailing} panelDisabled={!loaded}
    search={!loaded || columns.some(column => column.type === "longText")
      ? { value: query.search ?? "", onChange: text => apply({ search: text || undefined }), label: t("responses.search"), maxLength: 100 } : undefined}/>;
}
