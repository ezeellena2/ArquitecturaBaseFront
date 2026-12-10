
import { useTranslation } from "react-i18next";
import type { Filters } from "@/shared/hooks/useFilters";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";
import { FilterChip } from "@/shared/ui/FilterChip";
import { Picker } from "@/shared/ui/Picker";
import { SearchInput } from "@/shared/ui/SearchInput";
import { SortMenu } from "@/shared/ui/SortMenu";
import { Surface } from "@/shared/ui/Surface";
import type { ExternalDatabase } from "../api/externalDatabases";
import { databaseRowActions, type ListActions } from "../columns";

const statuses = ["active", "paused", "failed"] as const;

export function ExternalDatabaseFilters({ filters, search, onSearchChange, columns, sort, onSortChange, phone }: {
  filters: Filters<"status">;
  search: string;
  onSearchChange: (value: string) => void;
  columns: Column<ExternalDatabase>[];
  sort: string;
  onSortChange: (value: string) => void;
  phone: boolean;
}) {
  const { t } = useTranslation("externalDatabases");
  const narrow = useMediaQuery("(width < 360px)");
  const status = filters.values.status;
  const selectedStatus = statuses.find(value => value === status);
  const statusLabel = selectedStatus ? t(`filters.${selectedStatus}`) : status;

  return (
    <FilterBar className="max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
      <div className="grid items-center gap-2 max-sm:grid-cols-2 sm:flex sm:flex-wrap">
        <div className="min-w-0 max-sm:col-span-2 sm:w-80 sm:max-w-full">
          <SearchInput value={search} onChange={onSearchChange} label={t("search")} maxLength={100} withIcon size={phone ? "touch" : "default"} />
        </div>
        <Picker trigger="button" size={phone ? "touch" : "default"} label={t("filters.label")}
          first={{ id: "", label: t("filters.all"), short: narrow ? t("filters.allShort") : undefined }}
          options={statuses.map(id => ({ id, label: t(`filters.${id}`), short: phone && id === "failed" ? t("filters.failedShort") : undefined }))}
          value={status ?? ""} onChange={value => { if (value !== (status ?? "")) filters.setFilter("status", value || undefined); }}
          className="max-sm:w-full max-sm:min-w-0 max-sm:justify-between"
        />
        {statusLabel ? (
          <div className="flex flex-wrap items-center gap-2 max-sm:order-last max-sm:col-span-2">
            <FilterChip removeLabel={t("filters.remove", { status: statusLabel })} onRemove={() => filters.setFilter("status", undefined)}>
              {statusLabel}
            </FilterChip>
            <Button type="button" variant="muted-link" size="inline" onClick={filters.clear}>{t("filters.clearAll")}</Button>
          </div>
        ) : search ? (
          <Button type="button" variant="muted-link" size="inline" className="justify-self-start max-sm:order-last max-sm:col-span-2"
            onClick={filters.clear}>{t("filters.clearAll")}</Button>
        ) : null}
        <SortMenu columns={columns} sort={sort} onSortChange={onSortChange} compactOnPhone />
      </div>
    </FilterBar>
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
