import { renderHook, act, render } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { MemoryRouter, RouterProvider, createMemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { useQueryUpdate } from "./useQueryUpdate";
import { useFilters } from "./useFilters";
import { usePagination } from "./usePagination";

const claves = ["isActive", "role", "createdWithinDays"] as const;

function wrapperFor(url: string) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  };
}

/// Los filtros y el paginado escriben en la misma query string: se prueban juntos, porque el riesgo real es
/// que uno pise lo del otro.
function renderFilters(url: string) {
  return renderHook(
    () => ({ filters: useFilters(claves), pagination: usePagination(), location: useLocation() }),
    { wrapper: wrapperFor(url) },
  );
}

describe("useFilters", () => {
  it("reads the filters from the URL", () => {
    const { result } = renderFilters("/usuarios?isActive=false&role=Admin&page=3");

    expect(result.current.filters.values.isActive).toBe("false");
    expect(result.current.filters.values.role).toBe("Admin");
    expect(result.current.filters.values.createdWithinDays).toBeUndefined();
    expect(result.current.filters.active).toEqual(["isActive", "role"]);
  });

  it("writes a filter to the URL and leaves the ones that are not set out of it", () => {
    const { result } = renderFilters("/usuarios");

    act(() => result.current.filters.setFilter("role", "Admin"));

    expect(result.current.location.search).toBe("?role=Admin");
  });

  it("takes a filter out of the URL instead of writing it empty", () => {
    const { result } = renderFilters("/usuarios?role=Admin");

    act(() => result.current.filters.setFilter("role", undefined));

    expect(result.current.location.search).toBe("");
  });

  it("goes back to the first page when a filter changes", () => {
    // Si no, se puede quedar parada en una página que con el filtro nuevo ya no existe, y el listado se ve
    // vacío por un motivo que no tiene nada que ver con el filtro.
    const { result } = renderFilters("/usuarios?page=3");

    act(() => result.current.filters.setFilter("isActive", "true"));

    expect(result.current.pagination.page).toBe(1);
    expect(result.current.location.search).toBe("?isActive=true");
  });

  it("clears every filter and the search, and keeps the sort", () => {
    // El orden no es un filtro: no cambia qué filas hay, solo en qué orden. Limpiar los filtros no tiene
    // por qué devolver la tabla al orden por omisión.
    const { result } = renderFilters("/usuarios?isActive=false&role=Admin&search=ana&sort=-email&page=2");

    act(() => result.current.filters.clear());

    expect(result.current.filters.active).toEqual([]);
    expect(result.current.pagination.search).toBeUndefined();
    expect(result.current.pagination.page).toBe(1);
    expect(result.current.pagination.sort).toBe("-email");
  });

  // Un filtro que acepta varias opciones repite su parámetro, como lo lee el backend.
  describe("with a filter that accepts several values", () => {
    const renderSeveral = (url: string) => renderHook(
      () => ({ filters: useFilters(claves, ["role"]), pagination: usePagination(), location: useLocation() }), { wrapper: wrapperFor(url) });

    it("reads each value once and an empty list when it is not set", () => {
      const { result } = renderSeveral("/usuarios?role=Admin&isActive=true&role=User&role=Admin&role=");

      expect(result.current.filters.values).toEqual({ isActive: "true", role: ["Admin", "User"], createdWithinDays: undefined });
      expect(result.current.filters.active).toEqual(["isActive", "role"]);
      expect(renderSeveral("/usuarios").result.current.filters.values.role).toEqual([]);
      expect(renderSeveral("/usuarios?role=").result.current.filters.active).toEqual([]);
    });

    it("writes one parameter per value, goes back to the first page and takes them all out when none is left", () => {
      const { result } = renderSeveral("/usuarios?page=3&sort=-email&role=Compras");

      act(() => result.current.filters.setFilter("role", ["Admin", "Depósito y logística"]));
      expect(new URLSearchParams(result.current.location.search).getAll("role")).toEqual(["Admin", "Depósito y logística"]);
      expect(result.current.pagination.page).toBe(1);

      act(() => result.current.filters.setFilter("role", []));
      expect(result.current.location.search).toBe("?sort=-email");
    });

    it("clears them with the rest", () => {
      const { result } = renderSeveral("/usuarios?role=Admin&role=User&search=ana&isActive=true");

      act(() => result.current.filters.clear());

      expect(result.current.location.search).toBe("");
    });
  });

  // La pantalla se redibuja en una transición: con un listado pesado tarda, y el clic siguiente llega con las funciones del
  // render anterior. Parte igual de lo que ya se pidió, así elegir dos filtros seguidos no pierde el primero (AB-447).
  it("builds on what was already asked while the screen has not been drawn again", async () => {
    const drawn: ReturnType<typeof useFilters<(typeof claves)[number]>>[] = [];
    function Screen() {
      const filters = useFilters(claves);
      useEffect(() => { drawn.push(filters); }, [filters]);
      return null;
    }
    const router = createMemoryRouter([{ path: "*", element: <Screen /> }], { initialEntries: ["/usuarios?search=ana&page=3"] });
    render(<RouterProvider router={router} />);

    await act(async () => {
      drawn[0]!.setFilter("isActive", "true");
      await new Promise(resolve => setTimeout(resolve));
      expect(drawn).toHaveLength(1);
      drawn[0]!.setFilter("role", "Admin");
      await new Promise(resolve => setTimeout(resolve));
    });

    expect(router.state.location.search).toBe("?search=ana&isActive=true&role=Admin");
    expect(drawn.at(-1)!.active).toEqual(["isActive", "role"]);
  });

  it("does not accumulate two changes made in the same tick: the second overwrites the first", () => {
    // Queda escrito porque es lo contrario de lo que uno supondría al ver `setParams((previous) => …)`:
    // `previous` es la query string confirmada, no la que dejó pendiente la llamada anterior. De ahí que
    // todo lo que tiene que viajar junto vaya en una sola llamada (el filtro y el reset de página, por
    // ejemplo). Si algún día react-router cambia esto, que se entere este test y no una pantalla.
    const { result } = renderFilters("/usuarios");

    act(() => {
      result.current.filters.setFilter("role", "Admin");
      result.current.filters.setFilter("isActive", "true");
    });

    expect(result.current.filters.active).toEqual(["isActive"]);
  });
});

it("navigates to a response while updating its page atomically and retaining safe query state",()=>{
 const {result}=renderHook(()=>({update:useQueryUpdate(),location:useLocation()}),{wrapper:wrapperFor("/formularios/a/respuestas?pageSize=20&columns=a")});
 act(()=>result.current.update({page:"2"},{pathname:"/formularios/a/respuestas/r",replace:false}));
 expect(result.current.location.pathname).toBe("/formularios/a/respuestas/r");
 expect(result.current.location.search).toContain("page=2");expect(result.current.location.search).toContain("columns=a");
});

it("preserves return context while fixing page size and navigating between response identities", () => {
  const state = { origin: "/formularios/respuestas" };
  function Wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[{ pathname: "/formularios/a/respuestas/r1", state }]}>{children}</MemoryRouter>;
  }
  const { result } = renderHook(() => ({ pagination: usePagination(20, true), update: useQueryUpdate(), location: useLocation() }), { wrapper: Wrapper });
  expect(result.current.location.search).toBe("?pageSize=20");
  expect(result.current.location.state).toEqual(state);
  act(() => result.current.update({ page: "2" }, { pathname: "/formularios/a/respuestas/r2", replace: false }));
  expect(result.current.location.pathname).toBe("/formularios/a/respuestas/r2");
  expect(result.current.location.search).toBe("?pageSize=20&page=2");
  expect(result.current.location.state).toEqual(state);
});
