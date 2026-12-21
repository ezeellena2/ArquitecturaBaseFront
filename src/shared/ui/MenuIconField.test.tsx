import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { FormField } from "./FormField";
import { MenuIconField } from "./MenuIconField";
import type { MenuIconName } from "./menuIcons";

function Icon({ initial = "truck", onChange = vi.fn() }: { initial?: MenuIconName; onChange?: (value: MenuIconName) => void }) {
  const [value, setValue] = useState<MenuIconName>(initial);
  return <FormField label="Ícono" error={undefined}><MenuIconField value={value} onChange={next => { setValue(next); onChange(next); }} /></FormField>;
}

async function openIcons() {
  await userEvent.click(screen.getByRole("button", { name: /^Cambiar ícono/ }));
  return screen.findByRole("dialog", { name: "Elegir ícono" });
}

// The whole search at once: each key would draw the two hundred icons again.
async function searchFor(dialog: HTMLElement, text: string) {
  const search = within(dialog).getByRole("searchbox", { name: "Buscar ícono" });
  await userEvent.clear(search);
  await userEvent.click(search);
  await userEvent.paste(text);
}

// `hidden: true` skips the check that each one is visible, which in jsdom takes seconds over two hundred icons.
const icon = (dialog: HTMLElement, name: string) => within(dialog).getByRole("radio", { name, hidden: true });
const queryIcon = (dialog: HTMLElement, name: string) => within(dialog).queryByRole("radio", { name, hidden: true });
const allIcons = (dialog: HTMLElement) => within(dialog).getAllByRole("radio", { hidden: true });

async function closed() {
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Elegir ícono" })).not.toBeInTheDocument());
}

// IC1-C and IC2-A (2026-12-21): the icon of a menu, large with its name, and «Elegir ícono» with the search, the trades and the
// icons with their names.
describe("MenuIconField", () => {
  it("shows the chosen icon with its name and opens «Elegir ícono» with it marked and the search ready", async () => {
    renderWithProviders(<Icon />);
    expect(await screen.findByText("Camión")).toBeInTheDocument();
    const dialog = await openIcons();
    expect(within(dialog).getByRole("searchbox", { name: "Buscar ícono" })).toHaveFocus();
    expect(icon(dialog, "Camión")).toBeChecked();
    expect(allIcons(dialog)).toHaveLength(204);
    expect(within(dialog).getByRole("button", { name: "Todos 204" })).toHaveAttribute("aria-pressed", "true");
  });

  it("finds an icon by its name without accents, first, and by the words that find it", async () => {
    renderWithProviders(<Icon />);
    const dialog = await openIcons();
    await searchFor(dialog, "camion");
    expect(allIcons(dialog)[0]).toHaveAccessibleName("Camión");
    await searchFor(dialog, "factura");
    expect(icon(dialog, "Recibo")).toBeInTheDocument();
    expect(queryIcon(dialog, "Camión")).not.toBeInTheDocument();
  });

  it("finds an icon by a word of its trade and by its name in the other language", async () => {
    renderWithProviders(<Icon />);
    const dialog = await openIcons();
    await searchFor(dialog, "vaca");
    expect(allIcons(dialog).map(radio => radio.textContent)).toEqual(["Carne"]);
    await searchFor(dialog, "rain");
    expect(icon(dialog, "Lluvia")).toBeInTheDocument();
  });

  it("shows one trade with how many of it answer the search, and says when none does", async () => {
    renderWithProviders(<Icon />);
    const dialog = await openIcons();
    await userEvent.click(within(dialog).getByRole("button", { name: "Campo y clima 37" }));
    expect(icon(dialog, "Tractor")).toBeInTheDocument();
    expect(queryIcon(dialog, "Camión")).not.toBeInTheDocument();
    await searchFor(dialog, "reparto");
    expect(within(dialog).getByRole("button", { name: "Logística 1" })).toBeInTheDocument();
    expect(within(dialog).getByRole("status")).toHaveTextContent("No hay íconos con «reparto» en Campo y clima.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Todos 1" }));
    expect(icon(dialog, "Camión")).toBeInTheDocument();
  });

  it("takes the marked icon with «Elegir» and gives the focus back to its button", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Icon onChange={onChange} />);
    const dialog = await openIcons();
    await userEvent.click(icon(dialog, "Tractor"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    await closed();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("tractor");
    expect(screen.getByRole("button", { name: "Cambiar ícono (Tractor)" })).toHaveFocus();
  });

  it("takes an icon with a double click", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Icon onChange={onChange} />);
    const dialog = await openIcons();
    await userEvent.dblClick(icon(dialog, "Lluvia"));
    await closed();
    expect(onChange).toHaveBeenCalledExactlyOnceWith("cloud-rain");
  });

  it("changes nothing with «Cancelar» and opens again with the chosen icon marked", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Icon onChange={onChange} />);
    let dialog = await openIcons();
    await userEvent.click(icon(dialog, "Tractor"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await closed();
    dialog = await openIcons();
    expect(icon(dialog, "Camión")).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("changes nothing with Escape or with «Elegir» on the same icon", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Icon onChange={onChange} />);
    await openIcons();
    await userEvent.keyboard("{Escape}");
    await closed();
    const dialog = await openIcons();
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    await closed();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cambiar ícono (Camión)" })).toHaveFocus();
  });
});
