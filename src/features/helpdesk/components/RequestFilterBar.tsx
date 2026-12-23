import { useTranslation } from "react-i18next";
import type { Filters } from "@/shared/hooks/useFilters";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";
import type { HelpdeskRequestFilterKey, HelpdeskRequestListItem, HelpdeskRequestSeveralFilterKey } from "../api/helpdesk";

interface Props {
  filters: Filters<HelpdeskRequestFilterKey, HelpdeskRequestSeveralFilterKey>;
  search: string;
  onSearchChange: (search: string) => void;
  /// «Míos» or «De todos», only for whoever can read the requests of the company.
  scope?: { readonly value: "mine" | "all"; readonly onChange: (scope: "mine" | "all") => void };
  columns: readonly Column<HelpdeskRequestListItem>[];
  /// The order in sight: the chosen one or, without one, the usual one.
  sort: string;
  onSortChange: (sort: string) => void;
}

/// The bar of SO1: «Buscar en títulos», «Tipo», «Estado» (the states of SO7-A in the order of the column, any of the chosen ones), the
/// scope, which is a view and not a filter, and «Ordenar por».
export function RequestFilterBar({ filters, search, onSearchChange, scope, columns, sort, onSortChange }: Props) {
  const { t } = useTranslation("helpdesk");
  const { values, setFilter, clear } = filters;

  return (
    <FilterBar
      search={{ value: search, onChange: onSearchChange, label: t("filters.search") }}
      onClear={clear}
      sort={{ columns, value: sort, onChange: onSortChange }}
      filters={[
        {
          key: "type", label: t("filters.type"), any: t("filters.allTypes"), pinned: true,
          options: (["problem", "improvement"] as const).map(type => ({ id: type, label: t("types." + type) })),
          value: values.type === undefined ? [] : [values.type], onChange: ([type]) => setFilter("type", type),
        },
        {
          key: "state", label: t("filters.state"), any: t("filters.allStates"), pinned: true, several: true,
          options: (["sending", "received", "inProgress", "resolved", "failed", "deleted"] as const).map(state => ({ id: state, label: t("states." + state) })),
          value: values.state, onChange: states => setFilter("state", states),
        },
        ...(scope ? [{
          key: "scope", label: t("filters.scope"), usual: "mine", view: true, pinned: true,
          options: [{ id: "mine", label: t("filters.mine") }, { id: "all", label: t("filters.everyone") }],
          value: [scope.value], onChange: ([next]: string[]) => scope.onChange(next === "all" ? "all" : "mine"),
        }] : []),
      ]}
    />
  );
}
