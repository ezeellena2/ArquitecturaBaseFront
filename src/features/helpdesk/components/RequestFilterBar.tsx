import { useTranslation } from "react-i18next";
import type { Filters } from "@/shared/hooks/useFilters";
import { Button } from "@/shared/ui/button";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";
import { FilterChip } from "@/shared/ui/FilterChip";
import { Picker } from "@/shared/ui/Picker";
import { SearchInput } from "@/shared/ui/SearchInput";
import { SortMenu } from "@/shared/ui/SortMenu";
import type { HelpdeskRequestFilterKey, HelpdeskRequestListItem } from "../api/helpdesk";

interface Props {
  filters: Filters<HelpdeskRequestFilterKey>;
  search: string;
  onSearchChange: (search: string) => void;
  /// «Míos» or «De todos», only for whoever can read the requests of the company.
  scope?: { readonly value: "mine" | "all"; readonly onChange: (scope: "mine" | "all") => void };
  columns: readonly Column<HelpdeskRequestListItem>[];
  /// The order in sight: the chosen one or, without one, the usual one.
  sort: string;
  onSortChange: (sort: string) => void;
}

/// The bar of SO1: «Buscar en títulos», «Tipo», «Estado» (the five states of SO7-A, in the order of the column), the scope and,
/// last and apart, «Ordenar por», with the filters set as
/// chips below it and «Limpiar todo», which keeps the order and the scope. Each filter is the only piece to choose with the button
/// of the bar (DS1-A), without counts (FO1-A).
export function RequestFilterBar({ filters, search, onSearchChange, scope, columns, sort, onSortChange }: Props) {
  const { t } = useTranslation("helpdesk");
  const { values, active, setFilter, clear } = filters;
  // Choosing the one it has changes nothing: it would go back to page 1.
  const choose = (key: HelpdeskRequestFilterKey, value: string) => { if (value !== (values[key] ?? "")) setFilter(key, value || undefined); };
  const optionLabel = { type: (value: string) => t("types." + value), state: (value: string) => t("states." + value) };

  return (
    <FilterBar className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-80 max-w-full">
          <SearchInput value={search} onChange={onSearchChange} label={t("filters.search")} />
        </div>
        <Picker trigger="button" label={t("filters.type")} first={{ id: "", label: t("filters.allTypes") }}
          options={(["problem", "improvement"] as const).map(type => ({ id: type, label: t("types." + type) }))}
          value={values.type ?? ""} onChange={type => choose("type", type)} />
        <Picker trigger="button" label={t("filters.state")} first={{ id: "", label: t("filters.allStates") }}
          options={(["sending", "received", "inProgress", "resolved", "failed", "deleted"] as const).map(state => ({ id: state, label: t("states." + state) }))}
          value={values.state ?? ""} onChange={state => choose("state", state)} />
        {scope ? <Picker trigger="button" label={t("filters.scope")}
          options={[{ id: "mine", label: t("filters.mine") }, { id: "all", label: t("filters.everyone") }]}
          value={scope.value} onChange={next => { if (next !== scope.value) scope.onChange(next === "all" ? "all" : "mine"); }} /> : null}
        <SortMenu columns={columns} sort={sort} onSortChange={onSortChange} />
      </div>
      {active.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-3">
          {active.map(key => (
            <FilterChip key={key} removeLabel={t("filters.remove", { name: t("filters." + key) })} onRemove={() => setFilter(key, undefined)}>
              <span>
                <span className="opacity-70">{t("filters." + key)}:</span>{" "}
                <strong className="font-semibold">{optionLabel[key](values[key] ?? "")}</strong>
              </span>
            </FilterChip>
          ))}
          <Button type="button" variant="muted-link" size="inline" onClick={clear}>{t("filters.clearAll")}</Button>
        </div>
      ) : null}
    </FilterBar>
  );
}
