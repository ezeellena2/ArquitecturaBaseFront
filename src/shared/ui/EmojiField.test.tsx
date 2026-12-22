import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { EmojiDialog } from "./EmojiDialog";
import { EmojiField } from "./EmojiField";
import { FormField } from "./FormField";

function Field({ onChange = vi.fn() }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("🚜");
  return <FormField label="Ícono" error={undefined}><EmojiField value={value} onChange={next => { setValue(next); onChange(next); }} /></FormField>;
}

async function openIcons() {
  await userEvent.click(await screen.findByRole("button", { name: /^Cambiar ícono/ }));
  const dialog = await screen.findByRole("dialog", { name: "Elegir ícono" });
  await within(dialog).findByRole("radiogroup", { name: "Íconos", hidden: true });
  return dialog;
}
async function searchFor(dialog: HTMLElement, text: string) {
  const search = within(dialog).getByRole("searchbox", { name: "Buscar ícono" });
  await userEvent.clear(search);
  await userEvent.click(search);
  await userEvent.paste(text);
}
// `hidden: true` skips the check that each one is visible, which in jsdom takes seconds over hundreds of icons.
const icon = (dialog: HTMLElement, name: string) => within(dialog).getByRole("radio", { name, hidden: true });
const names = (dialog: HTMLElement) => within(dialog).queryAllByRole("radio", { hidden: true }).map(radio => radio.getAttribute("value"));
const closed = () => waitFor(() => expect(screen.queryByRole("dialog", { name: "Elegir ícono" })).not.toBeInTheDocument());

describe("EmojiField", () => {
  it("opens «Elegir ícono» in the group of the chosen emoji, with it marked and the search ready", async () => {
    renderWithProviders(<Field />);
    const dialog = await openIcons();
    expect(within(dialog).getByRole("searchbox", { name: "Buscar ícono" })).toHaveFocus();
    expect(icon(dialog, "tractor")).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "Viajes y lugares" })).toHaveAttribute("aria-pressed", "true");
    expect(names(dialog)).not.toContain("🐄");
    expect(within(dialog).queryByRole("button", { name: "Quitar ícono" })).not.toBeInTheDocument();
  });

  it("searches in every group without accents, by name first", async () => {
    renderWithProviders(<Field />);
    const dialog = await openIcons();
    await searchFor(dialog, "camion");
    await waitFor(() => expect(names(dialog)[0]).toBe("🚚"));
    await searchFor(dialog, "lluvia");
    await waitFor(() => expect(names(dialog)).toEqual(expect.arrayContaining(["🌧️", "☔"])));
  });

  it("says when nothing answers, and choosing a group leaves the search", async () => {
    renderWithProviders(<Field />);
    const dialog = await openIcons();
    await searchFor(dialog, "xqx");
    expect(await within(dialog).findByText("No hay íconos con «xqx».")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Animales y naturaleza" }));
    expect(within(dialog).getByRole("searchbox", { name: "Buscar ícono" })).toHaveValue("");
    await waitFor(() => expect(names(dialog)).toContain("🐄"));
  });

  it("takes the marked emoji with «Elegir», gives the focus back, and takes one with a double click", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Field onChange={onChange} />);
    let dialog = await openIcons();
    await userEvent.click(icon(dialog, "camión de reparto"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    await closed();
    expect(onChange).toHaveBeenLastCalledWith("🚚");
    expect(screen.getByRole("button", { name: "Cambiar ícono (🚚)" })).toHaveFocus();
    dialog = await openIcons();
    await userEvent.dblClick(icon(dialog, "tractor"));
    await closed();
    expect(onChange).toHaveBeenLastCalledWith("🚜");
  });

  it("changes nothing with «Cancelar», Escape or «Elegir» on the same emoji", async () => {
    const onChange = vi.fn();
    renderWithProviders(<Field onChange={onChange} />);
    let dialog = await openIcons();
    await userEvent.click(icon(dialog, "camión de reparto"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await closed();
    await openIcons();
    await userEvent.keyboard("{Escape}");
    await closed();
    dialog = await openIcons();
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    await closed();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("EmojiDialog without an emoji", () => {
  it("starts in the objects with none marked and offers no «Quitar ícono»", async () => {
    renderWithProviders(<EmojiDialog value={null} onChoose={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    const dialog = await screen.findByRole("dialog", { name: "Elegir ícono" });
    await within(dialog).findByRole("radiogroup", { name: "Íconos", hidden: true });
    expect(within(dialog).getByRole("button", { name: "Objetos" })).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByRole("button", { name: "Elegir" })).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: "Quitar ícono" })).not.toBeInTheDocument();
  });
});
