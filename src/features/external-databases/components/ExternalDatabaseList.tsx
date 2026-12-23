
import { useTranslation } from "react-i18next";
import type { Filters } from "@/shared/hooks/useFilters";
import { DataList } from "@/shared/ui/DataList";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";
import { Surface } from "@/shared/ui/Surface";
import type { ExternalDatabase } from "../api/externalDatabases";
import { databaseRowActions, type ListActions } from "../columns";

const statuses = ["active", "paused", "failed"] as const;

export function ExternalDatabaseFilters({ filters, search, onSearchChange, columns, sort, onSortChange }: {
  filters: Filters<"status">;
  search: string;
  onSearchChange: (value: string) => void;
  columns: Column<ExternalDatabase>[];
  sort: string;
  onSortChange: (value: string) => void;
}) {
  const { t } = useTranslation("externalDatabases");
  const status = statuses.find(value => value === filters.values.status);

  return (
    <FilterBar
      search={{ value: search, onChange: onSearchChange, label: t("search"), maxLength: 100, icon: true }}
      onClear={filters.clear}
      filters={[{
        key: "status", label: t("filters.label"), any: t("filters.all"), pinned: true, value: status ? [status] : [],
        options: statuses.map(id => ({ id, label: t(`filters.${id}`) })), onChange: ([id]) => filters.setFilter("status", id),
      }]}
      sort={{ columns, value: sort, onChange: onSortChange }}
    />
  );
}

export function ExternalDatabaseCards({ rows, columns, actions, refreshing }: {
  rows: readonly ExternalDatabase[];
  columns: Column<ExternalDatabase>[];
  actions?: ListActions;
  refreshing: boolean;
}) {
  const { t } = useTranslation("externalDatabases");
  return (
    <div className="grid gap-4">
      {rows.map(row => (
        <div key={row.id} inert={refreshing || undefined}>
          <Surface title={row.name} titleVariant="record" actions={actions ? databaseRowActions(row, t, actions, true) : undefined}>
            <DataList flush refreshing={refreshing} items={columns.filter(column => column.id !== "name" && column.id !== "actions")
              .map(column => ({ key: column.id, label: column.header, value: column.cell(row) }))} />
          </Surface>
        </div>
      ))}
    </div>
  );
}
