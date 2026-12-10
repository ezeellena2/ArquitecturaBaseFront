import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { calendarDateInZone } from "@/shared/lib/dateTime";
import { FilterPanel, type FilterPanelSection } from "@/shared/ui/FilterPanel";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { Picker } from "@/shared/ui/Picker";
import { normalizeResponseQuery, receivedDateBoundary, replaceResponseCondition, type ResponseColumn, type ResponseFilter, type ResponseQuery } from "../responses";
import { useResponseFeedback, useResponseScope } from "../hooks/useResponseQueries";
import { ResponseFacetControl } from "./ResponseFacetControl";

const decimal = /^[-+]?\d+([.,]\d+)?$/;
const canonicalDecimal = (value: string) => value.trim().replace(",", ".");
type Names = Readonly<Record<string, string>>;

/**
 * What is typed in a filter applies a moment after the last key and only when it is valid, so the sheet does not read again
 * with every letter. A change from outside (a chip, «Quitar», «Limpiar todo») replaces what is written.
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
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; });
  const pending = !wrong && !same(text, applied);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => { setApplied(text); commit.current(text); }, 400);
    return () => window.clearTimeout(timer);
  }, [pending, text]);
  return <FormField label={label} error={wrong ? t("responses.invalidNumber") : undefined}>
    <Input type={type} inputMode={number ? "decimal" : undefined} maxLength={maxLength} value={text} onChange={event => setText(event.target.value)}/>
  </FormField>;
}

/** «Recibida» from and to: both dates apply together, and an inverted range waits with its message. */
function ReceivedRange({ query, zone, onApply }: { query: ResponseQuery; zone: string; onApply: (fromUtc: string | undefined, toUtc: string | undefined) => void }) {
  const { t } = useTranslation("forms");
  const from = query.receivedFromUtc ? calendarDateInZone(query.receivedFromUtc, zone) : "";
  const to = query.receivedToUtc ? calendarDateInZone(new Date(Date.parse(query.receivedToUtc) - 1).toISOString(), zone) : "";
  const [range, setRange] = useState({ from, to, applied: from + "|" + to });
  if (range.applied !== from + "|" + to) setRange({ from, to, applied: from + "|" + to });
  const inverted = !!range.from && !!range.to && range.from > range.to;
  const change = (nextFrom: string, nextTo: string) => {
    setRange(previous => ({ ...previous, from: nextFrom, to: nextTo }));
    if (!nextFrom || !nextTo || nextFrom <= nextTo) onApply(receivedDateBoundary(nextFrom, zone), receivedDateBoundary(nextTo, zone, true));
  };
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    <FormField label={t("responses.receivedFrom")} error={inverted ? t("responses.invalidRange") : undefined}><Input type="date" value={range.from} onChange={event => change(event.target.value, range.to)}/></FormField>
    <FormField label={t("responses.receivedTo")}><Input type="date" value={range.to} onChange={event => change(range.from, event.target.value)}/></FormField>
  </div>;
}

/**
 * «Filtros» of the sheet (board PL1-A): Recibida, each question in the form's order, Cargó and Versión. Each change applies at
 * once, as in «Columnas»: there is no draft, «Ver N respuestas» nor Cancelar, and the sheet shows it reads again. A question with
 * options, Cargó and Versión are a combo where one is chosen (PL2-A), whose name goes with the change for the owner to remember
 * (`names`): a catalog question's column does not have it. A photo, a document or a location (UB4-A) has nothing to filter since
 * «Respuesta» left. With `quick`, the search (when the form has long texts), the channel and the state come first, for the
 * dashboard on the phone, whose filters stay behind this one button (DOC7-A).
 */
export function ResponseFiltersMenu({ formId, query, columns, zone, names = {}, disabled, onApply, quick }: {
  formId: string; query: ResponseQuery; columns: readonly ResponseColumn[]; zone: string; names?: Names; disabled?: boolean;
  onApply: (filter: ResponseFilter, versionIds: readonly string[], names?: Names) => void;
  quick?: { readonly search: boolean; readonly hasApproval: boolean; readonly whatsappInstalled: boolean };
}) {
  const { t } = useTranslation(["forms", "formEntries"]);
  const scope = useResponseScope();
  const [facetErrors, setFacetErrors] = useState<Record<string, unknown>>({});
  const onReadError = useCallback((key: string, error: unknown) => setFacetErrors(previous => previous[key] === error ? previous : { ...previous, [key]: error }), []);
  useResponseFeedback(Object.values(facetErrors).find(Boolean) ?? null, `responses:filters:${scope.owner}:${formId}`);
  const facetFilter = normalizeResponseQuery(query, columns) ?? query;
  const conditions = query.conditions ?? [];
  const apply = (next: Partial<ResponseQuery>, versionIds: readonly string[] = query.versionIds ?? [], chosen?: Names) => {
    const { state, enteredInApp, search, actorIds, receivedFromUtc, receivedToUtc, conditions } = { ...query, ...next };
    const filter = { state, enteredInApp, search, actorIds, receivedFromUtc, receivedToUtc, conditions };
    if (chosen) onApply(filter, versionIds, chosen);
    else onApply(filter, versionIds);
  };
  const named = (id: string | null, label: string | undefined) => id && label !== undefined ? { [id]: label } : undefined;
  const question = (column: ResponseColumn) => {
    const own = conditions.filter(item => item.fieldId === column.fieldId);
    const value = (operator: string) => own.find(item => item.operator === operator)?.values?.[0] ?? "";
    const set = (operator: string, values: readonly string[], chosen?: Names) => apply({ conditions: replaceResponseCondition(conditions, column.fieldId, operator, values) }, undefined, chosen);
    if (column.type === "choice" || column.type === "multiChoice" || column.type === "boolean") {
      const operator = column.type === "multiChoice" ? "anyOf" : "in";
      const selected = value(operator) || null;
      const selectedLabel = selected === null ? undefined : column.type === "boolean" ? (selected === "true" ? t("responses.yes") : t("responses.no"))
        : column.options.find(option => option.id === selected)?.label ?? names[selected];
      return <ResponseFacetControl formId={formId} filter={facetFilter} onReadError={onReadError} dimension="choice" fieldId={column.fieldId} label={column.label}
        selected={selected} selectedLabel={selectedLabel} onChange={(id, label) => set(operator, id ? [id] : [], named(id, label))}/>;
    }
    if (column.type === "decimal" || column.type === "date")
      return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{(["gte", "lte"] as const).map(operator => <TypedFilter key={operator} label={t(operator === "gte" ? "responses.from" : "responses.to")}
        type={column.type === "date" ? "date" : "text"} number={column.type === "decimal"} value={value(operator)}
        onCommit={text => set(operator, text.trim() ? [column.type === "decimal" ? canonicalDecimal(text) : text] : [])}/>)}</div>;
    return <TypedFilter label={t("responses.contains")} maxLength={600} value={value("contains")} onCommit={text => set("contains", text.trim() ? [text] : [])}/>;
  };
  const actor = query.actorIds?.[0] ?? null, version = query.versionIds?.[0] ?? null;
  const channel = query.enteredInApp == null ? "" : String(query.enteredInApp), state = query.state ?? "";
  // The quick filters of the bar, here when they cannot stay in sight (the dashboard on the phone).
  const quickSections: FilterPanelSection[] = quick ? [
    ...(quick.search ? [{ key: "search", label: t("responses.search"), applied: !!query.search, onClear: () => apply({ search: undefined }),
      content: <TypedFilter label={t("responses.contains")} maxLength={100} value={query.search ?? ""} onCommit={text => apply({ search: text.trim() ? text : undefined })}/> }] : []),
    // The same lists as in the bar, with the field of the only piece to choose (DS1-A): «Todos…» first and apart takes the filter out.
    ...(quick.whatsappInstalled ? [{ key: "channel", label: t("formEntries:sheet.channel"), applied: query.enteredInApp != null, onClear: () => apply({ enteredInApp: undefined }),
      content: <Picker label={t("formEntries:sheet.channel")} first={{ id: "", label: t("formEntries:sheet.allChannels") }}
        options={[{ id: "true", label: t("formEntries:sheet.channels.app") }, { id: "false", label: t("responses.whatsapp") }]}
        value={channel} onChange={id => { if (id !== channel) apply({ enteredInApp: id === "" ? undefined : id === "true" }); }}/> }] : []),
    { key: "state", label: t("approvals.state"), applied: !!query.state, onClear: () => apply({ state: undefined }),
      content: <Picker label={t("approvals.state")} first={{ id: "", label: t("approvals.allStates") }}
        options={([...quick.hasApproval ? ["Received", "PendingApproval", "Approved", "Rejected"] as const : [], "Voided"] as const).map(item => ({ id: item, label: t("approvals.states." + item) }))}
        value={state} onChange={id => { if (id !== state) apply({ state: (id || undefined) as ResponseQuery["state"] }); }}/> },
  ] : [];
  const sections: FilterPanelSection[] = [
    ...quickSections,
    { key: "received", label: t("responses.received"), separated: quickSections.length > 0, applied: !!query.receivedFromUtc || !!query.receivedToUtc,
      onClear: () => apply({ receivedFromUtc: undefined, receivedToUtc: undefined }),
      content: <ReceivedRange query={query} zone={zone} onApply={(receivedFromUtc, receivedToUtc) => apply({ receivedFromUtc, receivedToUtc })}/> },
    // A block of rows is not filtered itself: its questions are, under its name, each by any item (RG4-A).
    ...columns.flatMap(column => (column.questions ?? [column]).filter(item => item.type !== "photo" && item.type !== "document" && item.type !== "location").map(item => ({
      key: item.fieldId, label: item.label, applied: conditions.some(condition => condition.fieldId === item.fieldId),
      ...(column.questions ? { group: column.label, note: t("responses.inSomeItem", { block: column.label }) } : {}),
      onClear: () => apply({ conditions: conditions.filter(condition => condition.fieldId !== item.fieldId) }), content: question(item) }))),
    // Whoever only loads sees only what they loaded: «Cargó» would always be them (CW6-C).
    ...(scope.ownOnly ? [] : [{ key: "actor", label: t("responses.actor"), separated: true, applied: !!query.actorIds?.length, onClear: () => apply({ actorIds: [] }),
      content: <ResponseFacetControl formId={formId} filter={facetFilter} onReadError={onReadError} dimension="actor" label={t("responses.actor")}
        selected={actor} selectedLabel={actor ? names[actor] : undefined} onChange={(id, label) => apply({ actorIds: id ? [id] : [] }, undefined, named(id, label))}/> }]),
    { key: "version", label: t("responses.version"), separated: scope.ownOnly, applied: !!query.versionIds?.length, onClear: () => apply({}, []),
      content: <ResponseFacetControl formId={formId} filter={facetFilter} onReadError={onReadError} dimension="version" label={t("responses.version")}
        selected={version} selectedLabel={version ? names[version] : undefined} onChange={(id, label) => apply({}, id ? [id] : [], named(id, label))}/> },
  ];
  return <FilterPanel label={t("responses.filters")} sections={sections} disabled={disabled}/>;
}
