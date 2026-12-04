import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { Button } from "@/shared/ui/button";
import { SidePanelFrame } from "./SidePanelFrame";

const navigation = { previous: true, next: true, onMove: vi.fn(), onClose: vi.fn() };
// The owner names the panel and what failed when moving could not read its list.
const texts = { label: "Detalle de la respuesta", failedLabel: "No se pudo cargar la respuesta" };
const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const phone = () => vi.spyOn(globalThis, "matchMedia").mockImplementation(query => ({ matches: query === "(width < 640px)", media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));

afterEach(() => vi.restoreAllMocks());

// The panel actions go at the right edge of its header, in the title row before ↑ ↓ ×, not in a row of their own under the subtitle.
it("puts the panel actions in the title row, before the navigation and above the subtitle", () => {
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" subtitle="Registrar visita · Versión 2" navigation={navigation}
    actions={<><Button size="sm">Abrir en pantalla completa</Button><Button size="sm">Abrir conversación</Button></>}>
    <p>Respuesta</p>
  </SidePanelFrame>);
  const title = screen.getByRole("heading", { name: "VIS-000001" });
  const open = screen.getByRole("button", { name: "Abrir en pantalla completa" });
  const chat = screen.getByRole("button", { name: "Abrir conversación" });
  const previous = screen.getByRole("button", { name: "Anterior" });
  const subtitle = screen.getByText("Registrar visita · Versión 2");
  expect(precedes(title, open)).toBe(true);
  expect(precedes(open, chat)).toBe(true);
  expect(precedes(chat, previous)).toBe(true);
  expect(precedes(open, subtitle)).toBe(true);
});

// The keyboard shortcuts are not written at the foot (decision of 2026-10-31): they are in the tooltips of ↑ ↓ ×.
it("keeps only the position at the foot, in a panel named by its owner", () => {
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, position: 1, count: 2 }}><p>Respuesta</p></SidePanelFrame>);
  expect(screen.getByRole("region", { name: "Detalle de la respuesta" })).toContainElement(screen.getByText("1 de 2"));
  expect(screen.getByText("1 de 2")).toBeVisible();
});

it.each([["Anterior", "Anterior (↑)"], ["Siguiente", "Siguiente (↓)"], ["Cerrar", "Cerrar (Esc)"]])("tells the shortcut of %s in its tooltip", async (name, tooltip) => {
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, position: 1, count: 2 }}><p>Respuesta</p></SidePanelFrame>);
  await userEvent.hover(screen.getByRole("button", { name }));
  expect(await screen.findByRole("tooltip")).toHaveTextContent(tooltip);
});

// «Por aprobar» says where a task is in the words of its list.
it("says the position in the words of its list", () => {
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, position: 1, count: 2, positionLabel: "1 de 2 por aprobar" }}><p>Respuesta</p></SidePanelFrame>);
  expect(screen.getByText("1 de 2 por aprobar")).toBeVisible();
  expect(screen.queryByText("1 de 2")).not.toBeInTheDocument();
});

// While it reads another item, the panel says it is loading and dims what it still shows, out of reach.
it("shows it is loading and dims the previous item while it reads another one", () => {
  const view = renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, busy: true }}><p>Respuesta anterior</p></SidePanelFrame>);
  expect(screen.getByRole("status")).toHaveTextContent("Cargando…");
  expect(screen.getByText("Respuesta anterior").closest("[inert]")).not.toBeNull();
  view.rerender(<SidePanelFrame {...texts} title="VIS-000002" navigation={navigation}><p>Respuesta nueva</p></SidePanelFrame>);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.getByText("Respuesta nueva").closest("[inert]")).toBeNull();
});

it("says what failed and Reintentando… on its retry while the list is read again", () => {
  const onRetry = vi.fn();
  const view = renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, error: new Error("network"), onRetry }}><p>Respuesta</p></SidePanelFrame>);
  expect(screen.getByText("No se pudo cargar la respuesta")).toBeVisible();
  expect(screen.getByRole("button", { name: "Reintentar" })).toBeEnabled();
  view.rerender(<SidePanelFrame {...texts} title="VIS-000001" navigation={{ ...navigation, error: new Error("network"), onRetry, retrying: true }}><p>Respuesta</p></SidePanelFrame>);
  expect(screen.getByRole("button", { name: "Reintentando…" })).toHaveAttribute("aria-busy", "true");
});

// DOC5-A: a region that scrolls with the keyboard, such as a photo brought closer, keeps ↑ ↓ for itself; Escape still closes.
it("leaves the arrows to a region that scrolls with the keyboard, and closes with Escape from it", async () => {
  const onMove = vi.fn(), onClose = vi.fn();
  renderWithProviders(<SidePanelFrame {...texts} title="comprobante.jpg" navigation={{ ...navigation, onMove, onClose }}>
    <div role="region" tabIndex={0} aria-label="Foto comprobante.jpg">Foto</div>
  </SidePanelFrame>);
  screen.getByRole("region", { name: "Foto comprobante.jpg" }).focus();
  await userEvent.keyboard("{ArrowDown}{ArrowUp}");
  expect(onMove).not.toHaveBeenCalled();
  await userEvent.keyboard("{Escape}");
  expect(onClose).toHaveBeenCalledTimes(1);
});

// On a phone the panel takes the screen (SO8): ↑ ↓ × are touched in 44 px and its left edge, the edge of the screen, has no line.
it("measures ↑ ↓ × at 44 px and leaves the edge of the screen without a line on a phone", () => {
  phone();
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={navigation}><p>Respuesta</p></SidePanelFrame>);
  const panel = screen.getByRole("dialog", { name: "Detalle de la respuesta" });
  for (const name of ["Anterior", "Siguiente", "Cerrar"]) expect(within(panel).getByRole("button", { name })).toHaveClass("size-11");
  expect(panel).toHaveClass("border-l-0");
});

// On a computer nothing changes: ↑ ↓ × keep the size of an icon and the panel its line against the list.
it("keeps the icon size and the line against the list on a computer", () => {
  renderWithProviders(<SidePanelFrame {...texts} title="VIS-000001" navigation={navigation}><p>Respuesta</p></SidePanelFrame>);
  for (const name of ["Anterior", "Siguiente", "Cerrar"]) expect(screen.getByRole("button", { name })).toHaveClass("size-7.5");
  expect(screen.getByRole("region", { name: "Detalle de la respuesta" })).toHaveClass("border-l");
});

it("places navigationActions right before ↑ ↓ × separated by a divider", () => {
  renderWithProviders(
    <SidePanelFrame {...texts} title="SOP-99" navigation={navigation} navigationActions={<Button size="icon" aria-label="Borrar el pedido">x</Button>}>
      <p>Pedido</p>
    </SidePanelFrame>,
  );
  const trash = screen.getByRole("button", { name: "Borrar el pedido" });
  const previous = screen.getByRole("button", { name: "Anterior" });
  expect(precedes(trash, previous)).toBe(true);
});

it("hides ↑ ↓ and the position when the open item is unlisted (SO41)", () => {
  renderWithProviders(
    <SidePanelFrame {...texts} title="SOP-101" navigation={{ ...navigation, unlisted: true }}>
      <p>Pedido de compañero</p>
    </SidePanelFrame>,
  );
  expect(screen.queryByRole("button", { name: "Anterior" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Siguiente" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cerrar" })).toBeVisible();
});
