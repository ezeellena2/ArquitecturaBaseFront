import { useCallback, useContext } from "react";
import { UNSAFE_DataRouterContext, useLocation, useNavigate, useSearchParams } from "react-router";

/// Escribe en la query string. `undefined`, `""` y una lista vacía borran el parámetro en vez de escribirlo vacío: un valor
/// por omisión no va en la URL, así el enlace que se comparte dice solo lo que se eligió. Una lista repite el parámetro, uno
/// por valor (`role=Admin&role=User`), como la leen el backend y `URLSearchParams.getAll`.
///
/// Va con `replace: true` para no llenar el historial: escribiendo en el buscador, cada tecla sería una
/// entrada y el botón atrás tardaría veinte clics en salir del listado.
///
/// Vive aparte porque lo usan `usePagination` y `useFilters`, y la query string es una sola.
///
/// **Parte de la dirección del router, no de la del último render.** El router avisa en una transición: con un listado
/// pesado la pantalla tarda en redibujarse y el clic siguiente llega con las funciones viejas. Si partiera de lo dibujado,
/// elegir dos filtros seguidos perdería el primero (AB-447). `UNSAFE_DataRouterContext` es la única forma de leer esa
/// dirección desde un componente; `useFilters.test.tsx` avisa si una versión nueva la cambia. Un router sin datos
/// (`MemoryRouter`) no la tiene, y ahí la confirmada es la dibujada.
///
/// **Dos llamadas en el mismo tick no se acumulan**: el router completa la navegación recién después, así que la segunda pisa
/// a la primera. Está comprobado, no supuesto. Por eso todo lo que tiene que viajar junto va en **una sola** llamada:
/// `setFilter` manda el filtro y el `page: undefined` en el mismo objeto, y `clear` manda todas las claves de una.
export function useQueryUpdate() {
  const [params, setParams] = useSearchParams();
  const router = useContext(UNSAFE_DataRouterContext)?.router;
  const navigate = useNavigate();
  const { state } = useLocation();

  return useCallback(
    (
      changes: Record<string, string | readonly string[] | undefined>,
      options?: { replace?: boolean; pathname?: string },
    ) => {
      const next = new URLSearchParams(router ? router.state.location.search : params);

      for (const [key, value] of Object.entries(changes)) {
        const [first, ...rest] = (typeof value === "string" ? [value] : value ?? []).filter((item) => item !== "");

        if (first === undefined) {
          next.delete(key);
        } else {
          next.set(key, first);
          rest.forEach((item) => next.append(key, item));
        }
      }

      if (options?.pathname) {
        void navigate({ pathname: options.pathname, search: next.toString() }, { replace: options.replace ?? true, state });
      } else {
        setParams(next, { replace: options?.replace ?? true, state });
      }
    },
    [setParams, router, navigate, params, state],
  );
}
