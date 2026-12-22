import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { ItemIconDialog } from "./ItemIconDialog";

const id = "0199a0c0-0000-7000-8000-0000000000a1";

async function open(icon: string | null) {
  const onSaved = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(<ItemIconDialog kind="definitions" id={id} name="Hoja de ruta" icon={icon} onSaved={onSaved} onClose={onClose} />);
  const dialog = await screen.findByRole("dialog", { name: "Ícono de «Hoja de ruta»" });
  await within(dialog).findByRole("radiogroup", { name: "Íconos", hidden: true });
  return { dialog, onSaved, onClose };
}

// IW1-B (2026-12-22): the emoji of a form or a catalog saves at once, with the one that was read.
describe("ItemIconDialog", () => {
  it("saves what is chosen with the one it read and says so", async () => {
    const sent: unknown[] = [];
    server.use(http.put(`/api/forms/definitions/${id}/icon`, async ({ request }) => { sent.push(await request.json()); return HttpResponse.json({ icon: "📦" }); }));
    const { dialog, onSaved, onClose } = await open(null);
    await userEvent.click(within(dialog).getByRole("radio", { name: "paquete", hidden: true }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent).toEqual([{ expectedIcon: null, icon: "📦" }]);
    expect(onSaved).toHaveBeenCalledWith("📦");
    expect(await screen.findByText("Cambiamos el ícono de «Hoja de ruta».")).toBeInTheDocument();
  });

  it("leaves it without an icon with «Quitar ícono»", async () => {
    const sent: unknown[] = [];
    server.use(http.put(`/api/forms/definitions/${id}/icon`, async ({ request }) => { sent.push(await request.json()); return HttpResponse.json({ icon: null }); }));
    const { dialog, onSaved, onClose } = await open("📦");
    await userEvent.click(within(dialog).getByRole("button", { name: "Quitar ícono" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent).toEqual([{ expectedIcon: "📦", icon: null }]);
    expect(onSaved).toHaveBeenCalledWith(null);
  });

  it("keeps what is marked and offers to read again when someone changed it in between", async () => {
    server.use(http.put(`/api/forms/definitions/${id}/icon`, () =>
      HttpResponse.json({ code: "Forms.Icon.Changed", detail: "El ícono cambió. Volvé a leerlo." }, { status: 409 })));
    const { dialog, onClose } = await open("📦");
    await userEvent.click(within(dialog).getByRole("radio", { name: "martillo", hidden: true }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Elegir" }));
    expect(await screen.findByText("El ícono cambió. Volvé a leerlo.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Volver a leer", hidden: true })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "martillo", hidden: true })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
  });
});
