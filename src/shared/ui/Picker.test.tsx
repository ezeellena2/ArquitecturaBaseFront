import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";
import { FormField } from "./FormField";
import { Picker, type PickerOption } from "./Picker";
import { renderWithProviders } from "@/test/utils/renderWithProviders";

const roles: PickerOption[] = [
  { id: "admin", label: "Admin" },
  { id: "administrative", label: "Administrativo" },
  { id: "no-chats", label: "Asistente sin chats", description: "Configura el asistente de WhatsApp sin ver los chats." },
  { id: "branch", label: "Encargado de sucursal", description: "Carga los formularios desde la sucursal." },
  { id: "help", label: "Mesa de ayuda", description: "Da de alta y edita cuentas, sin tocar los roles." },
  { id: "user", label: "User" },
];

// Twelve: more than ten, so the list brings its search.
const places: PickerOption[] = ["BARRIO NORTE", "BELGRANO", "BOEDO", "CABALLITO", "COLEGIALES", "CONSTITUCIÓN", "FLORES", "LINIERS",
  "MONSERRAT", "PALERMO", "RECOLETA", "VILLA URQUIZA"].map(label => ({ id: label.toLowerCase(), label }));

function Roles({ initial = [], max, disabled = false }: { initial?: string[]; max?: number; disabled?: boolean }) {
  const [value, setValue] = useState<string[]>(initial);
  return <>
    <FormField label="Roles"><Picker label="Roles" multiple options={roles} value={value} onChange={setValue} placeholder="Sin roles" max={max} disabled={disabled}/></FormField>
    <button type="button">Después</button>
  </>;
}

function Place({ initial = null, options = places, first }: { initial?: string | null; options?: PickerOption[]; first?: PickerOption }) {
  const [value, setValue] = useState<string | null>(initial);
  return <>
    <FormField label="Sucursal asignada"><Picker label="Sucursal asignada" options={options} value={value} onChange={setValue} placeholder="Sin sucursal asignada" first={first}/></FormField>
    <button type="button">Después</button>
  </>;
}

// A choice that its owner asks to confirm before applying it, as the catalog of a question does.
function AskedPlace() {
  const [value, setValue] = useState<string | null>("boedo");
  const [asked, setAsked] = useState<string | null>(null);
  return <>
    <FormField label="Sucursal asignada"><Picker label="Sucursal asignada" options={places} value={value} onChange={setAsked}/></FormField>
    <ConfirmDialog open={asked !== null} onOpenChange={open => { if (!open) setAsked(null); }} title="¿Cambiar la sucursal?" confirmLabel="Cambiar"
      onConfirm={() => { setValue(asked); setAsked(null); }}/>
  </>;
}

async function cancelsTheConfirmation() {
  renderWithProviders(<AskedPlace/>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Sucursal asignada BOEDO" }));
  await user.click(await screen.findByRole("option", { name: "BELGRANO" }));
  await screen.findByRole("dialog", { name: "¿Cambiar la sucursal?" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "¿Cambiar la sucursal?" })).not.toBeInTheDocument());
  // The list was closed and the focus back on its button before the owner asked: the confirmation gives it back there.
  await waitFor(() => expect(screen.getByRole("button", { name: "Sucursal asignada BOEDO" })).toHaveFocus());
}

// A choice that shows a field with the focus on it, as «Pegar desde Excel» shows its grid (IM3-A).
function Origin() {
  const [value, setValue] = useState<string | null>("file");
  return <>
    <FormField label="Desde"><Picker label="Desde" options={[{ id: "file", label: "Subir un archivo" }, { id: "paste", label: "Pegar desde Excel" }]}
      value={value} onChange={setValue}/></FormField>
    {value === "paste" ? <input aria-label="Pegar filas" autoFocus/> : null}
  </>;
}

async function keepsTheFocusWhereTheChoiceTookIt() {
  renderWithProviders(<Origin/>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Desde Subir un archivo" }));
  await user.click(await screen.findByRole("option", { name: "Pegar desde Excel" }));
  const field = await screen.findByRole("textbox", { name: "Pegar filas" });
  await waitFor(() => expect(field).toHaveFocus());
  // Radix gives the focus back a moment after the list leaves the page: it stays in the field that the choice showed.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
  expect(field).toHaveFocus();
}

async function openList(name: RegExp) {
  const user = userEvent.setup();
  const trigger = screen.getByRole("button", { name });
  await act(async () => { trigger.focus(); });
  await user.keyboard("{Enter}");
  return { user, list: await screen.findByRole("listbox") };
}

const closed = () => waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());

describe("Picker", () => {
  it("says the chosen option in the closed field, with the label in its name", async () => {
    await act(async () => { renderWithProviders(<Place initial="colegiales"/>); });

    const trigger = screen.getByRole("button", { name: "Sucursal asignada COLEGIALES" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("says what it says while nothing is chosen", async () => {
    await act(async () => { renderWithProviders(<Roles/>); });

    expect(screen.getByRole("button", { name: "Roles Sin roles" })).toHaveTextContent("Sin roles");
  });

  it("says several chosen options in the order of the list, separated by commas", async () => {
    await act(async () => { renderWithProviders(<Roles initial={["user", "branch"]}/>); });

    expect(screen.getByRole("button", { name: "Roles Encargado de sucursal, User" })).toBeInTheDocument();
  });

  it("opens with Enter on the chosen one and gives the focus back when Escape closes it", async () => {
    renderWithProviders(<Place options={places.slice(0, 5)} initial="boedo"/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    expect(list).toHaveAccessibleName("Sucursal asignada");
    expect(list).toHaveFocus();
    const chosen = within(list).getByRole("option", { name: "BOEDO" });
    expect(chosen).toHaveAttribute("aria-selected", "true");
    expect(list).toHaveAttribute("aria-activedescendant", chosen.id);

    await user.keyboard("{Escape}");
    await closed();
    await waitFor(() => expect(screen.getByRole("button", { name: "Sucursal asignada BOEDO" })).toHaveFocus());
  });

  it("chooses one with the arrows and Enter, and closes", async () => {
    renderWithProviders(<Place options={places.slice(0, 5)} initial="boedo"/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    await user.keyboard("{ArrowDown}");
    expect(list).toHaveAttribute("aria-activedescendant", within(list).getByRole("option", { name: "CABALLITO" }).id);
    await user.keyboard("{Enter}");

    await closed();
    expect(screen.getByRole("button", { name: "Sucursal asignada CABALLITO" })).toBeInTheDocument();
  });

  it("opens with the down arrow on the closed field", async () => {
    renderWithProviders(<Roles/>);
    const user = userEvent.setup();
    await act(async () => { screen.getByRole("button", { name: /^Roles/ }).focus(); });

    await user.keyboard("{ArrowDown}");

    expect(await screen.findByRole("listbox", { name: "Roles" })).toBeInTheDocument();
  });

  it("keeps a list of several open while Enter and Space mark and unmark", async () => {
    renderWithProviders(<Roles initial={["user"]}/>);
    const { user, list } = await openList(/^Roles/);

    expect(list).toHaveAttribute("aria-multiselectable", "true");
    // It starts on the first chosen one.
    expect(list).toHaveAttribute("aria-activedescendant", within(list).getByRole("option", { name: "User" }).id);
    await user.keyboard("{Enter}");
    expect(within(list).getByRole("option", { name: "User" })).toHaveAttribute("aria-selected", "false");
    await user.keyboard("{Home} ");
    expect(within(list).getByRole("option", { name: "Admin" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await closed();
    expect(screen.getByRole("button", { name: "Roles Admin" })).toBeInTheDocument();
  });

  // The owner may take a moment to follow, such as the address of a listing, which redraws the whole screen (AB-447).
  it("remembers its marks while it is open, so a quick second choice does not lose the first", async () => {
    const asked: string[][] = [];
    renderWithProviders(<Picker label="Rol" trigger="button" multiple options={roles} value={[]} onChange={ids => asked.push(ids)} placeholder="Cualquier rol"/>);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Rol Cualquier rol" }));
    await user.click(await screen.findByRole("option", { name: "Admin" }));
    await user.click(screen.getByRole("option", { name: "User" }));

    expect(asked).toEqual([["admin"], ["admin", "user"]]);
    expect(screen.getByRole("option", { name: "Admin" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("option", { name: "Admin" }));
    expect(asked.at(-1)).toEqual(["user"]);
  });

  it("takes what its owner answers over its marks while it is open", async () => {
    function Capped() {
      const [value, setValue] = useState<string[]>([]);
      return <Picker label="Rol" multiple options={roles} value={value} onChange={ids => setValue(ids.slice(-1))} placeholder="Sin roles"/>;
    }
    renderWithProviders(<Capped/>);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Rol Sin roles" }));
    await user.click(await screen.findByRole("option", { name: "Admin" }));
    await user.click(screen.getByRole("option", { name: "User" }));

    expect(screen.getByRole("option", { name: "Admin" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("option", { name: "User" })).toHaveAttribute("aria-selected", "true");
  });

  // jsdom does not lay out: each letter counts as seven pixels, and the button of a bar takes up to 240.
  it.each([
    [["admin", "administrative", "no-chats", "branch", "help", "user"], "Admin, Administrativo y 4 más"],
    [["admin", "help", "user"], "Admin, Mesa de ayuda, User"],
    [["no-chats", "branch", "help"], "Asistente sin chats y 2 más"],
  ])("says in the button of a bar up to three, or the first two and how many more, and never cuts the rest (%#)", (value, text) => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) { return new DOMRect(0, 0, (this.textContent ?? "").length * 7, 20); });
    renderWithProviders(<Picker label="Rol" trigger="button" multiple options={roles} value={value} onChange={() => {}} placeholder="Cualquier rol"/>);

    // The reader hears them all.
    const names = roles.filter(role => value.includes(role.id)).map(role => role.label).join(", ");
    const button = screen.getByRole("button", { name: "Rol " + names });
    expect([...button.querySelectorAll('[aria-hidden="true"]')].map(part => part.textContent).join("")).toBe(text);
    vi.mocked(Element.prototype.getBoundingClientRect).mockRestore();
  });

  it("reads the grey line of an option as its description", async () => {
    renderWithProviders(<Roles/>);
    const { list } = await openList(/^Roles/);

    expect(within(list).getByRole("option", { name: "Encargado de sucursal" })).toHaveAccessibleDescription("Carga los formularios desde la sucursal.");
  });

  it("closes with Tab and goes on to the next field", async () => {
    renderWithProviders(<Roles/>);
    const { user } = await openList(/^Roles/);

    await user.keyboard("{Tab}");

    await closed();
    await waitFor(() => expect(screen.getByRole("button", { name: "Después" })).toHaveFocus());
  });

  it("goes to the first option that starts with the typed letter when it has no search", async () => {
    renderWithProviders(<Roles/>);
    const { user, list } = await openList(/^Roles/);

    await user.keyboard("m");

    expect(list).toHaveAttribute("aria-activedescendant", within(list).getByRole("option", { name: "Mesa de ayuda" }).id);
  });

  it("brings its search with more than ten options, with the focus on it, and finds without accents", async () => {
    renderWithProviders(<Place/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    expect(screen.getByRole("combobox", { name: "Buscar en Sucursal asignada" })).toHaveFocus();
    expect(screen.getByText("12 opciones")).toBeInTheDocument();
    await user.keyboard("constitucion");

    expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["CONSTITUCIÓN"]);
    expect(screen.getByText("1 de 12")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    await closed();
    expect(screen.getByRole("button", { name: "Sucursal asignada CONSTITUCIÓN" })).toBeInTheDocument();
  });

  it("takes the focus to the search when it arrives after the list opened", async () => {
    const view = renderWithProviders(<Place options={places.slice(0, 3)}/>);
    const { list } = await openList(/^Sucursal asignada/);
    expect(list).toHaveFocus();

    view.rerender(<Place options={places}/>);

    expect(screen.getByRole("combobox", { name: "Buscar en Sucursal asignada" })).toHaveFocus();
  });

  it("puts first the names that start with the search, and last what only the grey line answers", async () => {
    const zones = [{ id: "boise", label: "Boise", description: "hora de las Montañas Rocosas" }, { id: "la-paz", label: "La Paz", description: "hora de Bolivia" },
      { id: "monterrey", label: "Monterrey", description: "hora central" }, { id: "montevideo", label: "Montevideo", description: "hora de Uruguay" },
      ...places.slice(0, 8)];
    renderWithProviders(<Place options={zones}/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    await user.keyboard("mont");

    expect(within(list).getAllByRole("option").map(option => option.querySelector('[id$="-label"]')?.textContent)).toEqual(["Monterrey", "Montevideo", "Boise"]);
  });

  it("puts the first option apart and leaves it out while searching", async () => {
    renderWithProviders(<Place first={{ id: "", label: "Sin sucursal asignada" }} initial=""/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    const options = within(list).getAllByRole("option");
    expect(options[0]).toHaveAccessibleName("Sin sucursal asignada");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAccessibleName("BARRIO NORTE");
    await user.keyboard("norte");

    expect(within(list).queryByRole("option", { name: "Sin sucursal asignada" })).not.toBeInTheDocument();
  });

  it("does not choose an option that is off and says its reason", async () => {
    renderWithProviders(<Place options={[{ id: "a", label: "Alta" }, { id: "b", label: "Baja", disabledReason: "Ya está dada de baja." }]}/>);
    const { user, list } = await openList(/^Sucursal asignada/);

    const off = within(list).getByRole("option", { name: "Baja" });
    expect(off).toHaveAttribute("aria-disabled", "true");
    expect(off).toHaveAccessibleDescription("Ya está dada de baja.");
    expect(within(off).getByText("· Ya está dada de baja.")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(off).toHaveAttribute("aria-selected", "false");
  });

  it("leaves the search to its owner and says how the list comes from the server", async () => {
    const onSearchChange = vi.fn(), onRetry = vi.fn();
    const view = renderWithProviders(<FormField label="Persona"><Picker label="Persona" options={[]} value={null} onChange={vi.fn()} search="" onSearchChange={onSearchChange} loading/></FormField>);
    const { user } = await openList(/^Persona/);

    expect(screen.getByRole("status", { name: "Buscando…" })).toBeInTheDocument();
    await user.keyboard("j");
    expect(onSearchChange).toHaveBeenLastCalledWith("j");

    view.rerender(<FormField label="Persona"><Picker label="Persona" options={[]} value={null} onChange={vi.fn()} search="jz" onSearchChange={onSearchChange}/></FormField>);
    expect(await screen.findByText("Ninguna opción coincide con «jz».")).toBeInTheDocument();

    view.rerender(<FormField label="Persona"><Picker label="Persona" options={[]} value={null} onChange={vi.fn()} search="jz" onSearchChange={onSearchChange} failed onRetry={onRetry}/></FormField>);
    expect(await screen.findByText("No se pudieron traer las opciones.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("offers «Reintentar» only when there is a retry, off with its reason while it waits", async () => {
    const onRetry = vi.fn();
    const failed = (retry: { onRetry?: () => void; retryReason?: string | null }) =>
      <FormField label="Persona"><Picker label="Persona" options={[]} value={null} onChange={vi.fn()} search="" onSearchChange={vi.fn()} failed {...retry}/></FormField>;
    const view = renderWithProviders(failed({}));
    const { user } = await openList(/^Persona/);

    expect(screen.getByText("No se pudieron traer las opciones.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();

    view.rerender(failed({ onRetry, retryReason: "Esperá 12 segundos." }));
    const retry = await screen.findByRole("button", { name: "Reintentar" });
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).toHaveAccessibleDescription(/Esperá 12 segundos\./);

    view.rerender(failed({ onRetry, retryReason: null }));
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("asks the server for more with its button and with the down arrow at the end", async () => {
    const onLoadMore = vi.fn();
    renderWithProviders(<FormField label="Persona"><Picker label="Persona" options={places.slice(0, 3)} total={120} value={null} onChange={vi.fn()} search="" onSearchChange={vi.fn()} onLoadMore={onLoadMore}/></FormField>);
    const { user } = await openList(/^Persona/);

    expect(screen.getByText("120 opciones")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Mostrar 50 más" }));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    // The click leaves the focus in the search, so what is typed next still searches.
    expect(screen.getByRole("combobox", { name: "Buscar en Persona" })).toHaveFocus();
  });

  it("says the count in the words of its owner, which name the answer the list depends on", async () => {
    const view = renderWithProviders(<FormField label="Sucursal"><Picker label="Sucursal" options={places.slice(0, 2)} total={2} countText="2 opciones de Almacén La Esquina" value={null}
      onChange={vi.fn()} search="" onSearchChange={vi.fn()}/></FormField>);
    await openList(/^Sucursal/);

    expect(screen.getByRole("status")).toHaveTextContent(/^2 opciones de Almacén La Esquina$/);

    view.rerender(<FormField label="Sucursal"><Picker label="Sucursal" options={[]} total={2} countText="2 opciones de Almacén La Esquina" value={null} onChange={vi.fn()} search=""
      onSearchChange={vi.fn()} loading/></FormField>);
    expect(screen.queryByText("2 opciones de Almacén La Esquina")).not.toBeInTheDocument();
  });

  it("says the words of its owner also in a short list without its search, such as one the server cut", async () => {
    renderWithProviders(<FormField label="Mandó"><Picker label="Mandó" options={places.slice(0, 3)} countText="Se muestran los 100 con más documentos." value={null}
      onChange={vi.fn()}/></FormField>);
    await openList(/^Mandó/);

    expect(screen.queryByRole("combobox", { name: "Buscar en Mandó" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^Se muestran los 100 con más documentos\.$/);
  });

  it("is named by the label of its field when that label says more than the name, such as the mark of a datum", () => {
    renderWithProviders(<FormField label={<>Sucursal <span>Revisá</span></>}>
      <Picker id="sucursal" label="Sucursal" labelledBy="sucursal-label" options={places.slice(0, 2)} value={places[0].id} onChange={vi.fn()}/>
    </FormField>);

    expect(screen.getByRole("button", { name: `Sucursal Revisá ${places[0].label}` })).toBeInTheDocument();
  });

  it("does not count the options of the server when there are none, under the first option: the list already says so", async () => {
    renderWithProviders(<FormField label="Zona"><Picker label="Zona" options={[]} total={0} value={null} onChange={vi.fn()} search="" onSearchChange={vi.fn()}
      first={{ id: "", label: "Sin zona" }}/></FormField>);
    await openList(/^Zona/);

    expect(screen.getByText("No hay opciones.")).toBeInTheDocument();
    expect(screen.queryByText("0 opciones")).not.toBeInTheDocument();
  });

  it("says it is searching or that it failed under the first option and the chosen one from another page", async () => {
    const onRetry = vi.fn();
    const zone = (state: { loading?: boolean; failed?: boolean }) => <FormField label="Zona">
      <Picker label="Zona" options={[]} value="norte" onChange={vi.fn()} search="" onSearchChange={vi.fn()} first={{ id: "", label: "Sin zona" }}
        selectedOptions={[{ id: "norte", label: "Norte" }]} onRetry={onRetry} {...state}/>
    </FormField>;
    const view = renderWithProviders(zone({ loading: true }));
    const { user, list } = await openList(/^Zona/);

    expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(["Sin zona", "Norte"]);
    expect(screen.getByRole("status", { name: "Buscando…" })).toBeInTheDocument();

    view.rerender(zone({ failed: true }));
    expect(await screen.findByText("No se pudieron traer las opciones.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("puts first the chosen ones that came from another page", async () => {
    renderWithProviders(<FormField label="Sucursales"><Picker label="Sucursales" multiple options={places.slice(0, 3)} selectedOptions={[{ id: "villa urquiza", label: "VILLA URQUIZA" }]} value={["villa urquiza"]}
      onChange={vi.fn()} search="" onSearchChange={vi.fn()} total={12}/></FormField>);

    expect(screen.getByRole("button", { name: "Sucursales VILLA URQUIZA" })).toBeInTheDocument();
    const { list } = await openList(/^Sucursales/);
    const options = within(list).getAllByRole("option");
    expect(options[0]).toHaveAccessibleName("VILLA URQUIZA");
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(options[1]).toHaveAccessibleName("BARRIO NORTE");
  });

  it("says up to how many and turns the rest off once they are reached", async () => {
    renderWithProviders(<Roles initial={["admin"]} max={2}/>);
    const { user, list } = await openList(/^Roles/);

    expect(screen.getByText("Hasta 2")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(screen.getByText("Elegiste 2 de 2")).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: "User" })).toHaveAttribute("aria-disabled", "true");
    expect(within(list).getByRole("option", { name: "Administrativo" })).toHaveAttribute("aria-selected", "true");
  });

  it("does not open while it is off", async () => {
    renderWithProviders(<Roles disabled/>);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: /^Roles/ });

    await user.click(trigger);
    await act(async () => { trigger.focus(); });
    await user.keyboard("{Enter}{ArrowDown}");

    expect(trigger).toBeDisabled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("opens the same list from the button of a listing bar", async () => {
    function RoleFilter() {
      const [value, setValue] = useState<string | null>("");
      return <Picker label="Rol" trigger="button" first={{ id: "", label: "Cualquier rol" }} options={roles} value={value} onChange={setValue}/>;
    }
    renderWithProviders(<RoleFilter/>);

    expect(screen.getByRole("button", { name: "Rol Cualquier rol" })).toHaveTextContent("Cualquier rol");
    const { user, list } = await openList(/^Rol/);
    expect(within(list).getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}{Enter}");

    await closed();
    expect(screen.getByRole("button", { name: "Rol Admin" })).toBeInTheDocument();
  });

  it("puts the marks of its owner on its button, such as the one an editor finds it by", () => {
    renderWithProviders(<Picker label="Catálogo" options={places.slice(0, 2)} value={null} onChange={vi.fn()} data-question-control="catalog"/>);

    expect(screen.getByRole("button", { name: /^Catálogo/ })).toHaveAttribute("data-question-control", "catalog");
  });

  it("shows the short text of the chosen one and gives the reader its whole name", async () => {
    await act(async () => {
      renderWithProviders(<Picker label="País" options={[{ id: "AR", label: "Argentina, +54", short: "AR +54" }, { id: "UY", label: "Uruguay, +598", short: "UY +598" }]}
        value="AR" onChange={vi.fn()}/>);
    });

    const trigger = screen.getByRole("button", { name: "País Argentina, +54" });
    expect(within(trigger).getByText("AR +54")).toBeInTheDocument();
  });

  it("names the button of a bar by what it says and puts the label on top of its list when the button says something else", async () => {
    renderWithProviders(<Picker label="Creado" trigger="button" triggerLabel="Más filtros" titled first={{ id: "", label: "Cualquier fecha" }}
      options={[{ id: "7", label: "Últimos 7 días" }]} value="" onChange={vi.fn()}/>);

    const { list } = await openList(/^Más filtros$/);

    expect(list).toHaveAccessibleName("Creado");
    expect(screen.getByText("Creado")).toBeInTheDocument();
  });

  it("indents an option under the one it belongs to, such as a subfolder under its folder", async () => {
    renderWithProviders(<FormField label="Carpeta"><Picker label="Carpeta" options={[{ id: "delivery", label: "Repartos" }, { id: "north", label: "Norte", depth: 1 }]}
      value={null} onChange={vi.fn()}/></FormField>);
    const { list } = await openList(/^Carpeta/);

    expect(within(list).getByRole("option", { name: "Repartos" }).style.paddingLeft).toBe("");
    expect(within(list).getByRole("option", { name: "Norte" }).style.paddingLeft).toBe("2rem");
  });

  it("names a subfolder with the folder it goes in, for the reader only (O57)", async () => {
    renderWithProviders(<FormField label="Carpeta"><Picker label="Carpeta" options={[{ id: "delivery", label: "Repartos" },
      { id: "north", label: "Norte", depth: 1, ownerLabel: "en Repartos" }]} value={null} onChange={vi.fn()}/></FormField>);
    const { list } = await openList(/^Carpeta/);

    const north = within(list).getByRole("option", { name: "Norte, en Repartos" });
    // The screen shows only its name, indented.
    expect(north).toHaveTextContent(/^Norte$/);
    expect(within(list).getByRole("option", { name: "Repartos" })).toBeInTheDocument();
  });

  it("does not repeat on top of the list what the button of a bar already says", async () => {
    renderWithProviders(<Picker label="Columnas" trigger="button" triggerLabel="Columnas" multiple options={[{ id: "sucursal", label: "Sucursal" }]} value={[]}
      onChange={vi.fn()}/>);

    const { list } = await openList(/^Columnas$/);

    expect(list).toHaveAccessibleName("Columnas");
    expect(screen.getAllByText("Columnas")).toHaveLength(1);
  });

  it("gives the focus back to its button when a confirmation that its choice opens is cancelled", cancelsTheConfirmation);

  it("leaves the focus in the field that its choice shows", keepsTheFocusWhereTheChoiceTookIt);

  describe("on the phone", () => {
    let media: MockInstance;
    beforeEach(() => {
      media = vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as MediaQueryList);
    });
    afterEach(() => media.mockRestore());

    it("takes the whole screen and applies several with «Listo»", async () => {
      renderWithProviders(<Roles initial={["user"]}/>);
      const user = userEvent.setup();

      await user.click(screen.getByRole("button", { name: /^Roles/ }));
      const dialog = await screen.findByRole("dialog", { name: "Roles" });
      await user.click(within(dialog).getByRole("option", { name: "Admin" }));
      expect(within(dialog).getByRole("option", { name: "Admin" })).toHaveAttribute("aria-selected", "true");
      await user.click(within(dialog).getByRole("button", { name: "Listo (2)" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      // The screen closes and the focus goes back to the button that opened it, as on a computer.
      await waitFor(() => expect(screen.getByRole("button", { name: "Roles Admin, User" })).toHaveFocus());
    });

    it("leaves the focus on its button when the × closes it without choosing", async () => {
      renderWithProviders(<Roles initial={["user"]}/>);
      const user = userEvent.setup();

      await user.click(screen.getByRole("button", { name: /^Roles/ }));
      const dialog = await screen.findByRole("dialog", { name: "Roles" });
      await user.click(within(dialog).getByRole("option", { name: "Admin" }));
      await user.click(within(dialog).getByRole("button", { name: "Cerrar la lista" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("button", { name: "Roles User" })).toHaveFocus());
    });

    it("chooses one with a touch and closes", async () => {
      renderWithProviders(<Place/>);
      const user = userEvent.setup();

      await user.click(screen.getByRole("button", { name: /^Sucursal asignada/ }));
      const dialog = await screen.findByRole("dialog", { name: "Sucursal asignada" });
      expect(within(dialog).getByRole("combobox", { name: "Buscar en Sucursal asignada" })).toHaveFocus();
      await user.click(within(dialog).getByRole("option", { name: "BELGRANO" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(screen.getByRole("button", { name: "Sucursal asignada BELGRANO" })).toHaveFocus());
    });

    it("gives the focus back to its button when a confirmation that its choice opens is cancelled", cancelsTheConfirmation);

    it("leaves the focus in the field that its choice shows", keepsTheFocusWhereTheChoiceTookIt);
  });
});
