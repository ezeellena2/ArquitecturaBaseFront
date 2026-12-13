import { server } from "./server";

// Un id en la ruta no cambia la ruta: /api/forms/catalogs/0199… y /api/forms/catalogs/0198… cuentan juntas.
const guid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

type RequestStart = { request: Request };

/**
 * R2, pedidos constantes (paso 16 de la revisión integral del 12/12): cuenta los pedidos que llegan a MSW, por método y
 * ruta, desde que se llama hasta `stop()`. Una pantalla con 15 elementos repetidos hace los mismos pedidos que con 2; un
 * `GET` por elemento suma uno por cada uno y la comparación falla.
 */
export function recordRequests() {
  const counts = new Map<string, number>();
  const listener = ({ request }: RequestStart) => {
    const route = `${request.method} ${new URL(request.url).pathname.replace(guid, "{id}")}`;
    counts.set(route, (counts.get(route) ?? 0) + 1);
  };
  server.events.on("request:start", listener);

  return {
    /** Los pedidos de cada ruta, ordenados por ruta. */
    byRoute: () => Object.fromEntries([...counts].sort(([left], [right]) => left.localeCompare(right))),
    stop: () => server.events.removeListener("request:start", listener),
  };
}
