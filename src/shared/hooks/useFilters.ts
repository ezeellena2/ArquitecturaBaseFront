import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { useQueryUpdate } from "./useQueryUpdate";

/// Lo elegido en un filtro: en uno que acepta varias opciones (`M`), la lista, vacía si no está puesto; en los demás, el
/// valor o `undefined`. Son cadenas porque vienen de la URL: quien necesite un booleano o un número lo convierte, que es el
/// único lugar donde se sabe qué significa.
type FilterValue<K extends string, M extends string> = K extends M ? readonly string[] : string | undefined;

export interface Filters<K extends string, M extends K = never> {
  readonly values: { readonly [F in K]: FilterValue<F, M> };
  /// Los que están puestos, en el orden en que se declararon. Es lo que cuentan los chips y el contador.
  readonly active: readonly K[];
  readonly setFilter: <F extends K>(key: F, value: FilterValue<F, M>) => void;
  /// Saca los filtros y la búsqueda, y deja el orden: el orden no cambia qué filas hay, solo en qué orden.
  readonly clear: () => void;
}

/// Los filtros de un listado viven en la URL, igual que la página y la búsqueda (`usePagination`): así el
/// listado filtrado se puede compartir y el botón atrás funciona. Los de `several` aceptan varias opciones y repiten su
/// parámetro; un enlace con una sola sigue valiendo.
///
/// Cambiar un filtro vuelve a la página 1 por el mismo camino que ya usa el cambio de búsqueda. Sin eso, se
/// puede quedar parada en una página que con el filtro nuevo ya no existe, y el listado se ve vacío por un
/// motivo que no tiene nada que ver con lo que se filtró.
export function useFilters<K extends string, M extends K = never>(keys: readonly K[], several: readonly M[] = []): Filters<K, M> {
  const [params] = useSearchParams();
  const update = useQueryUpdate();

  // `params.toString()` en las dependencias y no `params`: es un objeto nuevo en cada render, así que el memo
  // no serviría de nada.
  const search = params.toString();

  const values = useMemo(
    () => {
      const read = new URLSearchParams(search);
      const isSeveral = (key: K) => (several as readonly K[]).includes(key);

      return Object.fromEntries(
        // El backend rechaza un valor repetido o vacío: de un enlace escrito a mano queda uno de cada uno.
        keys.map((key) => [key, isSeveral(key) ? [...new Set(read.getAll(key).filter(Boolean))] : read.get(key) ?? undefined]),
      ) as Filters<K, M>["values"];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `keys` y `several` son constantes del módulo que lo usa.
    [search],
  );

  const active = useMemo(
    () => keys.filter((key) => {
      const value: string | readonly string[] | undefined = values[key];

      return typeof value === "object" ? value.length > 0 : value !== undefined;
    }),
    [keys, values],
  );

  const setFilter = useCallback(
    <F extends K>(key: F, value: FilterValue<F, M>) => update({ [key]: value, page: undefined }),
    [update],
  );

  const clear = useCallback(
    () => update({ ...Object.fromEntries(keys.map((key) => [key, undefined])), search: undefined, page: undefined }),
    [keys, update],
  );

  return useMemo(() => ({ values, active, setFilter, clear }), [values, active, setFilter, clear]);
}
