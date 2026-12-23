import type { ReactNode } from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { Column } from "./DataTable";
import { FilterBar, type ListFilter } from "./FilterBar";
import { FormField } from "./FormField";
import { Input } from "./input";
import { Picker } from "./Picker";
import { renderWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("@/auth/AuthProvider", () => ({ AppAuthProvider: ({ children }: { children: ReactNode }) => children }));

const roles = ["Administración", "Compras", "Consulta", "Depósito", "Ventas"];
const columns: Column<object>[] = [
  { id: "email", header: "Correo", sortable: true, sortKind: "text", cell: () => null },
  { id: "createdAtUtc", header: "Creado", sortable: true, sortKind: "date", cell: () => null },
];

/** A listing with the bar: a status of one option, roles of several, what shows (a view), a date and an own list. */
function Listing({ initial = {}, kinds = ["status", "role", "created"], changes }: {
  initial?: { status?: string[]; role?: string[]; scope?: string[]; created?: string[]; state?: string[]; day?: string; city?: string[]; search?: string };
  kinds?: readonly string[]; changes?: string[];
}) {
  const [chosen, setChosen] = useState({ status: [] as string[], role: [] as string[], scope: [] as string[], created: [] as string[], state: [] as string[], day: "", city: [] as string[], search: "", ...initial });
  const [sort, setSort] = useState("-createdAtUtc");
  const set = (key: string) => (value: string[]) => { changes?.push(`${key}=${value.join("+")}`); setChosen(previous => ({ ...previous, [key]: value })); };
  const options = (labels: readonly string[]) => labels.map(label => ({ id: label, label }));
  const all: ListFilter[] = [
    { key: "status", label: "Estado", any: "Todos", pinned: true, options: [{ id: "true", label: "Activos" }, { id: "false", label: "Inactivos" }], value: chosen.status, onChange: set("status") },
    { key: "role", label: "Rol", any: "Cualquier rol", pinned: true, several: true, options: options(roles), value: chosen.role, onChange: set("role") },
    { key: "state", label: "Publicación", usual: "Vigentes", pinned: true, options: options(["Vigentes", "Dados de baja"]), value: chosen.state, onChange: set("state") },
    { key: "scope", label: "Pedidos", usual: "Míos", view: true, pinned: true, options: options(["Míos", "De todos"]), value: chosen.scope, onChange: set("scope") },
    { key: "created", label: "Creado", any: "Cualquier fecha", options: options(["Últimos 7 días", "Últimos 30 días"]), value: chosen.created, onChange: set("created") },
    { key: "day", label: "Recibida", any: "Cualquier fecha", names: chosen.day ? [chosen.day] : [], onClear: () => setChosen(previous => ({ ...previous, day: "" })),
      fields: <FormField label="Desde"><Input value={chosen.day} onChange={event => setChosen(previous => ({ ...previous, day: event.target.value }))}/></FormField> },
    { key: "city", label: "Ciudad", group: "Entrega", names: chosen.city, onClear: () => set("city")([]),
      picker: <Picker label="Ciudad" multiple placeholder="Todas" options={options(["Rosario", "Funes"])} value={chosen.city} onChange={set("city")}/> },
  ];
  return <>
    <FilterBar search={{ value: chosen.search, onChange: value => setChosen(previous => ({ ...previous, search: value })), label: "Buscar por correo" }}
      filters={kinds.map(kind => all.find(filter => filter.key === kind)!)}
      onClear={() => { changes?.push("clear"); setChosen(previous => ({ ...previous, status: [], role: [], created: [], state: [], day: "", city: [], search: "" })); }}
      sort={{ columns, value: sort, onChange: setSort }}/>
    <p data-testid="sort">{sort}</p>
  </>;
}

const chips = () => screen.queryAllByRole("button", { name: /^Quitar el filtro/ }).map(button => button.parentElement!.textContent!.replace(/×$/, ""));

describe("FilterBar", () => {
  it("says each filter in its button and what is applied with its name, in the order of the list", async () => {
    renderWithProviders(<Listing initial={{ status: ["true"], role: ["Ventas", "Compras"], created: ["Últimos 7 días"] }}/>);

    expect(screen.getByRole("button", { name: "Estado Activos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rol Compras, Ventas" })).toBeInTheDocument();
    expect(chips()).toEqual(["Estado: Activos", "Rol: Compras, Ventas", "Creado: Últimos 7 días"]);
  });

  it("never grows with what is chosen: the first two and how many more", () => {
    renderWithProviders(<Listing initial={{ role: roles }}/>);

    expect(chips()).toEqual(["Rol: Administración, Compras y 3 más"]);
  });

  it("applies each mark of a list of several and leaves it open, and takes the filter away without any", async () => {
    const changes: string[] = [];
    renderWithProviders(<Listing changes={changes}/>);

    await userEvent.click(screen.getByRole("button", { name: "Rol Cualquier rol" }));
    // Several have no «Cualquier rol» among them: it is enough to unmark.
    expect((await screen.findAllByRole("option")).map(option => option.textContent)).toEqual(roles);
    await userEvent.click(screen.getByRole("option", { name: "Ventas" }));
    await userEvent.click(screen.getByRole("option", { name: "Compras" }));
    await userEvent.click(screen.getByRole("option", { name: "Ventas" }));
    await userEvent.click(screen.getByRole("option", { name: "Compras" }));

    expect(changes).toEqual(["role=Ventas", "role=Ventas+Compras", "role=Compras", "role="]);
    expect(chips()).toEqual([]);
  });

  it("opens the list of a single filter more from «Más filtros», and several from «Filtros»", async () => {
    const { unmount } = renderWithProviders(<Listing initial={{ created: ["Últimos 7 días"] }}/>);
    await userEvent.click(screen.getByRole("button", { name: "Más filtros 1" }));
    expect(await screen.findByRole("option", { name: "Últimos 30 días" })).toBeInTheDocument();
    unmount();

    renderWithProviders(<Listing kinds={["status", "created", "day", "city"]} initial={{ day: "01/12/2026" }}/>);
    await userEvent.click(screen.getByRole("button", { name: "Filtros 1" }));
    const panel = within(await screen.findByRole("dialog", { name: "Filtros" }));
    expect(panel.getAllByRole("button").filter(button => button.closest("ul")).map(button => button.textContent)).toEqual(["Creado", "Recibida con filtro", "Ciudad"]);
  });

  it("does not count what a list always shows by default nor what it only shows, and keeps the latter when it is cleared", async () => {
    const changes: string[] = [];
    renderWithProviders(<Listing kinds={["state", "scope"]} initial={{ state: ["Vigentes"], scope: ["De todos"] }} changes={changes}/>);
    expect(chips()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Limpiar todo" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Publicación Vigentes" }));
    await userEvent.click(await screen.findByRole("option", { name: "Dados de baja" }));
    expect(chips()).toEqual(["Publicación: Dados de baja"]);
    await userEvent.click(screen.getByRole("button", { name: "Limpiar todo" }));

    expect(changes).toEqual(["state=Dados de baja", "clear"]);
    expect(screen.getByRole("button", { name: "Pedidos De todos" })).toBeInTheDocument();
  });

  it("does not ask again for the option it already has", async () => {
    const changes: string[] = [];
    renderWithProviders(<Listing initial={{ status: ["true"] }} changes={changes}/>);

    await userEvent.click(screen.getByRole("button", { name: "Estado Activos" }));
    await userEvent.click(await screen.findByRole("option", { name: "Activos" }));

    expect(changes).toEqual([]);
  });

  it("leaves the focus on the next one when it takes one away, and on the bar after the last", async () => {
    renderWithProviders(<Listing initial={{ status: ["true"], role: ["Ventas"] }}/>);

    await userEvent.click(screen.getByRole("button", { name: "Quitar el filtro Estado" }));
    expect(screen.getByRole("button", { name: "Quitar el filtro Rol" })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Quitar el filtro Rol" }));
    expect(screen.getByRole("searchbox", { name: "Buscar por correo" })).toHaveFocus();
  });

  describe("on the phone", () => {
    let media: MockInstance;
    beforeEach(() => {
      media = vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as MediaQueryList);
    });
    afterEach(() => media.mockRestore());
    const openSheet = async (name = "Filtros y orden") => {
      await userEvent.click(screen.getByRole("button", { name }));
      return within(await screen.findByRole("dialog", { name: "Filtros y orden" }));
    };

    it("piles nothing up: the search, one button that says how many are applied and, in one row, what is applied", () => {
      renderWithProviders(<Listing initial={{ status: ["true"], role: roles, created: ["Últimos 7 días"] }}/>);

      expect(screen.getAllByRole("button").map(button => button.getAttribute("aria-label") ?? button.textContent)).toEqual(
        ["Filtros y orden, 3 aplicados", "Quitar el filtro Estado", "Quitar el filtro Rol", "Quitar el filtro Creado", "Limpiar todo"]);
      // What the bar has in sight on a computer says only what is chosen; the rest, also its name.
      expect(chips()).toEqual(["Activos", "Administración y 4 más", "Creado: Últimos 7 días"]);
    });

    it("has a row per filter with what is chosen, and the order after them", async () => {
      renderWithProviders(<Listing kinds={["status", "role", "scope", "created", "day", "city"]} initial={{ role: ["Ventas", "Compras"], scope: ["De todos"], day: "01/12/2026" }}/>);

      const sheet = await openSheet("Filtros y orden, 2 aplicados");

      expect(sheet.getAllByRole("button").map(button => button.getAttribute("aria-label") ?? button.getAttribute("aria-labelledby")?.split(" ").map(id => document.getElementById(id)!.textContent).join(": ")
        ?? button.textContent)).toEqual(["Cerrar", "Estado: Todos", "Rol: Compras, Ventas", "Pedidos: De todos", "Creado: Cualquier fecha", "Recibida: 01/12/2026", "Ciudad: Todas",
        "Ordenar por: Creado, más reciente primero", "Limpiar todo", "Listo"]);
      expect(sheet.getByText("Entrega")).toBeInTheDocument();
    });

    it("applies each mark at once over the rows, goes back to them with «‹» and leaves everything with «Listo»", async () => {
      const changes: string[] = [];
      renderWithProviders(<Listing changes={changes}/>);
      const sheet = await openSheet();

      await userEvent.click(sheet.getByRole("button", { name: "Rol Cualquier rol" }));
      let step = within(await screen.findByRole("dialog", { name: "Rol" }));
      expect(step.queryByRole("button", { name: "Quitar" })).not.toBeInTheDocument();
      await userEvent.click(step.getByRole("option", { name: "Compras" }));
      await userEvent.click(step.getByRole("option", { name: "Ventas" }));
      expect(changes).toEqual(["role=Compras", "role=Compras+Ventas"]);

      await userEvent.click(step.getByRole("button", { name: "Volver a los filtros" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Rol" })).not.toBeInTheDocument());
      await waitFor(() => expect(sheet.getByRole("button", { name: "Rol Compras, Ventas" })).toHaveFocus());

      await userEvent.click(sheet.getByRole("button", { name: "Rol Compras, Ventas" }));
      step = within(await screen.findByRole("dialog", { name: "Rol" }));
      await userEvent.click(step.getByRole("button", { name: "Quitar" }));
      expect(changes.at(-1)).toBe("role=");
      expect(step.getByRole("option", { name: "Compras" })).toHaveAttribute("aria-selected", "false");
      await userEvent.click(step.getByRole("option", { name: "Depósito" }));
      await userEvent.click(step.getByRole("button", { name: "Listo" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("button", { name: "Filtros y orden, 1 aplicado" })).toHaveFocus());
      expect(chips()).toEqual(["Depósito"]);
    });

    it("goes back to the rows after choosing one, and with Escape, and leaves everything with the ×", async () => {
      renderWithProviders(<Listing/>);
      const sheet = await openSheet();

      await userEvent.click(sheet.getByRole("button", { name: "Estado Todos" }));
      await userEvent.click(within(await screen.findByRole("dialog", { name: "Estado" })).getByRole("option", { name: "Inactivos" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Estado" })).not.toBeInTheDocument());
      await waitFor(() => expect(sheet.getByRole("button", { name: "Estado Inactivos" })).toHaveFocus());

      await userEvent.click(sheet.getByRole("button", { name: "Creado Cualquier fecha" }));
      await screen.findByRole("dialog", { name: "Creado" });
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Creado" })).not.toBeInTheDocument());

      await userEvent.click(sheet.getByRole("button", { name: "Creado Cualquier fecha" }));
      await userEvent.click(within(await screen.findByRole("dialog", { name: "Creado" })).getByRole("button", { name: "Cerrar" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("button", { name: "Filtros y orden, 1 aplicado" })).toHaveFocus());
    });

    it("opens the fields of a filter that is not a list, and orders", async () => {
      renderWithProviders(<Listing kinds={["status", "day"]}/>);
      const sheet = await openSheet();

      await userEvent.click(sheet.getByRole("button", { name: "Recibida: Cualquier fecha" }));
      await userEvent.type(within(await screen.findByRole("dialog", { name: "Recibida" })).getByRole("textbox", { name: "Desde" }), "01/12");
      await userEvent.click(screen.getByRole("button", { name: "Volver a los filtros" }));
      await waitFor(() => expect(sheet.getByRole("button", { name: "Recibida: 01/12" })).toHaveFocus());

      await userEvent.click(sheet.getByRole("button", { name: "Ordenar por: Creado, más reciente primero" }));
      const order = within(await screen.findByRole("dialog", { name: "Ordenar por" }));
      await userEvent.click(order.getByRole("radio", { name: "Correo" }));
      expect(screen.getByTestId("sort")).toHaveTextContent("email");
      await userEvent.click(order.getByRole("button", { name: "Listo" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("says outside the sheet also what it only shows, without counting it, and brings it back to the usual", async () => {
      const changes: string[] = [];
      renderWithProviders(<Listing kinds={["scope", "status"]} initial={{ scope: ["De todos"] }} changes={changes}/>);

      expect(screen.getByRole("button", { name: "Filtros y orden" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Limpiar todo" })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Quitar el filtro Pedidos" }));

      expect(changes).toEqual(["scope="]);
      expect(screen.getByRole("button", { name: "Filtros y orden" })).toHaveFocus();
    });

    it("clears everything from the row and from the sheet", async () => {
      const changes: string[] = [];
      renderWithProviders(<Listing initial={{ status: ["true"], role: ["Ventas"] }} changes={changes}/>);

      await userEvent.click((await openSheet("Filtros y orden, 2 aplicados")).getByRole("button", { name: "Limpiar todo" }));
      expect(changes).toEqual(["clear"]);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(chips()).toEqual([]);
    });

    it("orders with its own button next to the search when there is nothing to filter", async () => {
      renderWithProviders(<Listing kinds={[]}/>);

      await userEvent.click(screen.getByRole("button", { name: "Ordenar por: Creado, más reciente primero" }));
      const order = within(await screen.findByRole("dialog", { name: "Ordenar por" }));
      await userEvent.click(order.getByRole("radio", { name: "De la más antigua a la más reciente" }));
      expect(screen.getByTestId("sort")).toHaveTextContent("createdAtUtc");
      await userEvent.click(order.getByRole("button", { name: "Listo" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Ordenar por: Creado, más antigua primero" })).toHaveFocus());
    });
  });
});
