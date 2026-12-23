import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { fetchUserFilterCounts, userFilterCountsQueryKey, type UserFilterKey, type UserListItem, type UserSeveralFilterKey } from "../api/users";
import { roleCatalogStaleTime } from "@/shared/api/roles";
import type { Filters } from "@/shared/hooks/useFilters";
import type { Column } from "@/shared/ui/DataTable";
import { FilterBar } from "@/shared/ui/FilterBar";

interface UsersFilterBarProps {
  filters: Filters<UserFilterKey, UserSeveralFilterKey>;
  search: string;
  onSearchChange: (value: string) => void;
  /** The columns of the table, for «Ordenar por» (OT1-C). */
  columns: readonly Column<UserListItem>[];
  /** The order in sight: the chosen one or, without one, the server's usual one. */
  sort: string;
  onSortChange: (sort: string) => void;
}

/// Los filtros del listado: el estado y el rol, que acepta varios (AB-447), a la vista, y desde cuándo en «Más filtros». Los
/// dibuja la barra común (`FilterBar`), también en el celular.
///
/// Los roles y los plazos de "Creado" salen de `/api/users/filter-counts`, que trae también cuántos traería cada
/// opción; esas cantidades no se muestran (FO1-A, 2026-11-03), así que se pide una vez, sin la búsqueda ni los
/// filtros, y no en cada búsqueda (N30).
export function UsersFilterBar({ filters, search, onSearchChange, columns, sort, onSortChange }: UsersFilterBarProps) {
  const { t } = useTranslation("users");
  const { values, setFilter, clear } = filters;

  // Desacoplada de `usersQueryKeyRoot`: cambiar usuarios no vuelve a pedirla; sólo las mutaciones de roles la invalidan.
  const countsQuery = useQuery({
    queryKey: userFilterCountsQueryKey(),
    queryFn: fetchUserFilterCounts,
    staleTime: roleCatalogStaleTime,
  });
  const counts = countsQuery.data;
  // While the options arrive, or if they failed, the open list says so: they are not missing.
  const optionsState = { loading: countsQuery.isPending, failed: countsQuery.isError, onRetry: () => void countsQuery.refetch() };
  const chosen = (value: string | undefined) => (value === undefined ? [] : [value]);

  return (
    <FilterBar
      search={{ value: search, onChange: onSearchChange, label: t("searchLabel") }}
      onClear={clear}
      sort={{ columns, value: sort, onChange: onSortChange }}
      filters={[
        {
          key: "isActive",
          // In plural: the filter picks a set, it does not label a row.
          label: t("filters.status.label"),
          any: t("filters.status.all"),
          pinned: true,
          options: [
            { id: "true", label: t("filters.status.active") },
            { id: "false", label: t("filters.status.inactive") },
          ],
          value: chosen(values.isActive),
          onChange: ([isActive]) => setFilter("isActive", isActive),
        },
        {
          key: "role",
          label: t("filters.role.label"),
          any: t("filters.role.any"),
          pinned: true,
          several: true,
          ...optionsState,
          options: (counts?.roles ?? []).map((name) => ({ id: name, label: name })),
          // The roles of the URL are named before the options arrive, and one that no longer exists keeps its name.
          selectedOptions: values.role.map((name) => ({ id: name, label: name })),
          value: values.role,
          onChange: (roles) => setFilter("role", roles),
        },
        {
          key: "createdWithinDays",
          label: t("columns.createdAtUtc"),
          any: t("filters.createdWithin.any"),
          ...optionsState,
          options: (counts?.createdWithin ?? []).map((days) => ({
            id: String(days),
            label: t("filters.createdWithin.option", { count: days }),
          })),
          selectedOptions: chosen(values.createdWithinDays).map((days) => ({ id: days, label: t("filters.createdWithin.option", { count: Number(days) }) })),
          value: chosen(values.createdWithinDays),
          onChange: ([days]) => setFilter("createdWithinDays", days),
        },
      ]}
    />
  );
}
