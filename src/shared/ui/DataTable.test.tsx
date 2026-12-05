import type { ReactNode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type Column } from "./DataTable";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "./icons";
import { renderWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("@/auth/AuthProvider", () => ({ AppAuthProvider: ({ children }: { children: ReactNode }) => children }));

interface Row {
  id: string;
  email: string;
}

const columns: Column<Row>[] = [
  { id: "email", header: "Email", cell: (row) => row.email, sortable: true, sortKind: "text" },
];

const rows: Row[] = [
  { id: "1", email: "ana@example.com" },
  { id: "2", email: "beto@example.com" },
];

describe("DataTable", () => {
  it("makes a wide table's scroll a named region reachable with the keyboard, and none without a name", () => {
    const { unmount } = renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} scrollLabel="People" />);
    expect(screen.getByRole("region", { name: "People" })).toHaveAttribute("tabindex", "0");
    unmount();

    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />);
    expect(screen.getByRole("table").parentElement).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("table").parentElement).not.toHaveAttribute("role");
  });

  it("keeps the last rows visible after a refresh fails", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} error="Refresh failed" />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Refresh failed" })).not.toBeInTheDocument();
  });

  it("preserves a successfully loaded empty list when refreshing fails", () => {
    renderWithProviders(<DataTable columns={columns} rows={[]} hasData rowKey={(row) => row.id} error="Refresh failed" emptyTitle="No users" />);

    expect(screen.getByRole("heading", { name: "No users" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Refresh failed" })).not.toBeInTheDocument();
  });

  it("renders the rows", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />);

    expect(screen.getAllByRole("row")).toHaveLength(3); // encabezado + 2 filas
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
  });

  it("marks the selected identity after rows are reordered without changing row semantics", () => {
    const view = renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} selectedRowKey="2" />);

    const selected = screen.getByRole("row", { name: "beto@example.com" });
    expect(selected).toHaveAttribute("data-state", "selected");
    expect(selected).toHaveAttribute("aria-selected", "true");
    expect(selected).not.toHaveAttribute("tabindex");
    expect(screen.getByRole("row", { name: "ana@example.com" })).toHaveAttribute("aria-selected", "false");
    view.rerender(<DataTable columns={columns} rows={[...rows].reverse()} rowKey={row => row.id} selectedRowKey="2" />);
    expect(screen.getByRole("row", { name: "beto@example.com" })).toHaveAttribute("data-state", "selected");
    expect(screen.getAllByRole("row", { selected: true })).toHaveLength(1);
  });

  it("paints the open row with the brand tint, not the gray of an alternate row", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} selectedRowKey="2" />);

    // OE1-A (2026-11-03): el gris de la fila abierta era casi el de una fila alternada. La barra de 3 px al inicio la
    // pone `index.css`, junto a las líneas entre columnas; la prueba con navegador la mide.
    expect(screen.getByRole("row", { name: "beto@example.com" })).toHaveClass("data-[state=selected]:bg-[var(--color-brand-50)]");
    expect(screen.getByRole("row", { name: "beto@example.com" })).not.toHaveClass("data-[state=selected]:bg-muted");
  });

  it("gives the rows 44 px to touch only when its owner asks for them on the phone (SO43)", () => {
    const view = renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} size="touch" />);

    // The browser measures them in the scenes; here, that the size reaches every row of the body and not the header.
    for (const email of ["ana@example.com", "beto@example.com"]) expect(screen.getByRole("row", { name: email })).toHaveClass("h-11");
    expect(screen.getByRole("row", { name: "Email" })).not.toHaveClass("h-11");
    view.rerender(<DataTable columns={columns} rows={rows} rowKey={row => row.id} />);
    expect(screen.getByRole("row", { name: "ana@example.com" })).not.toHaveClass("h-11");
  });

  it("keeps existing rows unselected and outside the tab order when no row options are supplied", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} />);

    for (const row of screen.getAllByRole("row")) {
      expect(row).not.toHaveAttribute("aria-selected");
      expect(row).not.toHaveAttribute("data-state");
      expect(row).not.toHaveAttribute("tabindex");
    }
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("opens a row from nested plain cell content while its owner retains selection", async () => {
    const opened = vi.fn();
    const nestedColumns: Column<Row>[] = [{ ...columns[0], cell: row => <span><strong>{row.email}</strong></span> }];
    renderWithProviders(<DataTable columns={nestedColumns} rows={rows} rowKey={row => row.id} selectedRowKey="1" onRowClick={opened} />);

    await userEvent.click(screen.getByText("beto@example.com"));
    expect(opened).toHaveBeenCalledExactlyOnceWith(rows[1]);
    expect(screen.getByRole("row", { name: "ana@example.com" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("row", { name: "beto@example.com" })).toHaveAttribute("aria-selected", "false");
  });

  it.each([
    ["link", <a key="link" href="#record"><span>Open record</span></a>],
    ["button", <button key="button" type="button"><span>Open record</span></button>],
    ["input", <input key="input" aria-label="Select record" type="checkbox" />],
    ["select", <select key="select" aria-label="Record state"><option>Open</option></select>],
    ["textarea", <textarea key="textarea" aria-label="Record note" defaultValue="Keep this note" />],
    ["button role", <div key="button role" role="button" tabIndex={0}><span>Open record</span></div>],
    ["checkbox role", <div key="checkbox role" role="checkbox" aria-checked="false" tabIndex={0}><span>Select record</span></div>],
    ["combobox role", <div key="combobox role" role="combobox" aria-expanded="false" tabIndex={0}><span>Record state</span></div>],
    ["menuitem role", <div key="menuitem role" role="menuitem" tabIndex={0}><span>Record action</span></div>],
    ["editable content", <div key="editable content" contentEditable suppressContentEditableWarning><span>Record note</span></div>],
  ])("does not open the row when its %s cell control is clicked", async (_name, control) => {
    const opened = vi.fn();
    const interactiveColumns: Column<Row>[] = [columns[0], { sortable: false, id: "control", header: "Control", cell: () => control }];
    renderWithProviders(<DataTable columns={interactiveColumns} rows={rows.slice(0, 1)} rowKey={row => row.id} onRowClick={opened} />);
    const cell = within(screen.getByRole("row", { name: /ana@example.com/ })).getAllByRole("cell")[1];
    const element = cell.firstElementChild!;

    await userEvent.click(element.querySelector("span") ?? element);
    expect(opened).not.toHaveBeenCalled();
  });

  it.each([["link", "{Enter}"], ["button", "{Enter}"], ["button", " "]] as const)("preserves %s keyboard activation with %s without opening its row", async (control, key) => {
    const user = userEvent.setup();
    const activated = vi.fn();
    const opened = vi.fn();
    const interactiveColumns: Column<Row>[] = [{ sortable: false, id: "number", header: "Number", cell: () => control === "link" ? <a href="#record" onClick={activated}>Open record</a> : <button type="button" onClick={activated}>Open record</button> }];
    renderWithProviders(<DataTable columns={interactiveColumns} rows={rows.slice(0, 1)} rowKey={row => row.id} onRowClick={opened} />);

    await user.tab();
    expect(screen.getByRole(control, { name: "Open record" })).toHaveFocus();
    await user.keyboard(key);
    expect(activated).toHaveBeenCalledOnce();
    expect(opened).not.toHaveBeenCalled();
    expect(screen.getByRole("row", { name: "Open record" })).not.toHaveAttribute("tabindex");
  });

  it("leaves an already prevented plain cell click with its original owner", async () => {
    const opened = vi.fn();
    const preventedColumns: Column<Row>[] = [{ ...columns[0], cell: row => <span onClick={event => event.preventDefault()}>{row.email}</span> }];
    renderWithProviders(<DataTable columns={preventedColumns} rows={rows} rowKey={row => row.id} onRowClick={opened} />);

    await userEvent.click(screen.getByText("ana@example.com"));
    expect(opened).not.toHaveBeenCalled();
  });

  it.each([
    { name: "Control", ctrlKey: true },
    { name: "Meta", metaKey: true },
    { name: "Shift", shiftKey: true },
    { name: "Alt", altKey: true },
    { name: "middle button", button: 1 },
    { name: "secondary button", button: 2 },
  ])("does not open a row for a click using $name", modifier => {
    const opened = vi.fn();
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={row => row.id} onRowClick={opened} />);

    fireEvent.click(screen.getByRole("cell", { name: "ana@example.com" }), modifier);
    expect(opened).not.toHaveBeenCalled();
  });

  it("asks to sort by a sortable column", async () => {
    const onSortChange = vi.fn();
    renderWithProviders(
      <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} sort="email" onSortChange={onSortChange} />,
    );

    const header = screen.getByRole("columnheader", { name: /email/i });
    expect(header).toHaveAttribute("aria-sort", "ascending");

    await userEvent.click(screen.getByRole("button", { name: /email/i }));
    expect(onSortChange).toHaveBeenCalledWith("email", "text");
  });

  // OT1-C (2026-11-22): the arrow says which column orders and in which direction; the other columns that order show the
  // double arrow only under the mouse or the keyboard focus, and one that does not order stays as it is.
  const drawing = (Icon: typeof ArrowUpIcon) => render(<Icon />).container.querySelector("svg")!.innerHTML;
  interface Counted extends Row { count: number; note: string }
  const counted: Column<Counted>[] = [
    { id: "email", header: "Email", sortable: true, sortKind: "text", cell: (row) => row.email },
    { id: "count", header: "Count", sortable: true, sortKind: "number", numeric: true, cell: (row) => row.count },
    { id: "note", header: "Note", sortable: false, cell: (row) => row.note },
  ];
  const countedRows: Counted[] = [{ ...rows[0]!, count: 3, note: "-" }];

  it("marks the column that orders with its arrow after the title, in the brand color, and keeps aria-sort", () => {
    renderWithProviders(<DataTable columns={counted} rows={countedRows} rowKey={(row) => row.id} sort="-email" onSortChange={vi.fn()} />);

    const header = screen.getByRole("columnheader", { name: "Email" });
    expect(header).toHaveAttribute("aria-sort", "descending");
    const [title, arrow] = [...within(header).getByRole("button", { name: "Email" }).children];
    expect(title).toHaveTextContent(/^Email$/);
    expect(arrow!.innerHTML).toBe(drawing(ArrowDownIcon));
    expect(arrow).toHaveClass("text-[var(--color-brand-600)]");
  });

  it("shows the double arrow only in the other columns that order, and nothing in one that does not", () => {
    renderWithProviders(<DataTable columns={counted} rows={countedRows} rowKey={(row) => row.id} sort="email" onSortChange={vi.fn()} />);

    expect(within(screen.getByRole("columnheader", { name: "Email" })).getByRole("button").lastElementChild!.innerHTML).toBe(drawing(ArrowUpIcon));
    const hint = within(screen.getByRole("columnheader", { name: "Count" })).getByRole("button").firstElementChild!;
    expect(hint.innerHTML).toBe(drawing(ChevronsUpDownIcon));
    expect(hint).toHaveClass("opacity-0", "group-hover/sort:opacity-60", "group-focus-visible/sort:opacity-60");
    expect(screen.getByRole("columnheader", { name: "Count" })).toHaveAttribute("aria-sort", "none");
    const note = screen.getByRole("columnheader", { name: "Note" });
    expect(within(note).queryByRole("button")).not.toBeInTheDocument();
    expect(note.querySelector("svg")).toBeNull();
    expect(note).not.toHaveAttribute("aria-sort");
  });

  it("puts the arrow before the title in a column of numbers, which stays aligned with its figures", async () => {
    const onSortChange = vi.fn();
    renderWithProviders(<DataTable columns={counted} rows={countedRows} rowKey={(row) => row.id} sort="-count" onSortChange={onSortChange} />);

    const button = within(screen.getByRole("columnheader", { name: "Count" })).getByRole("button", { name: "Count" });
    const [arrow, title] = [...button.children];
    expect(arrow!.innerHTML).toBe(drawing(ArrowDownIcon));
    expect(title).toHaveTextContent(/^Count$/);
    expect(screen.getByRole("columnheader", { name: "Count" })).toHaveClass("text-right");
    await userEvent.click(button);
    expect(onSortChange).toHaveBeenCalledWith("count", "number");
  });

  it("keeps the title of an icon column only for the screen reader, with nothing in sight (SO7-A)", () => {
    const marked: Column<Row>[] = [
      { id: "mark", header: "News", headerHidden: true, sortable: false, cell: () => <span role="img" aria-label="With news" /> },
      ...columns,
    ];
    renderWithProviders(<DataTable columns={marked} rows={rows} rowKey={(row) => row.id} sort="email" onSortChange={vi.fn()} />);

    const header = screen.getByRole("columnheader", { name: "News" });
    expect(header).not.toHaveAttribute("aria-sort");
    expect(within(header).queryByRole("button")).not.toBeInTheDocument();
    // Out of sight but read: the common class of what only the screen reader hears.
    expect(within(header).getByText("News")).toHaveClass("sr-only");
    expect(within(screen.getByRole("columnheader", { name: "Email" })).getByText("Email")).not.toHaveClass("sr-only");
  });

  it("leaves the headers as plain text without someone to change the order", () => {
    renderWithProviders(<DataTable columns={counted} rows={countedRows} rowKey={(row) => row.id} sort="email" />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the loading state", () => {
    renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={(row) => row.id} isLoading />);

    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("keeps the header while the first load reserves the room of the rows (ES1-A)", () => {
    const { container } = renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={(row) => row.id} isLoading />);

    // El encabezado y el aro dentro de la tabla: al llegar las filas el listado no cambia de alto. Mientras tanto no
    // es una tabla de datos para el lector de pantalla.
    const table = container.querySelector("table") as HTMLElement;
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    for (const column of columns) expect(within(table).getByText(column.header)).toBeInTheDocument();
    expect(within(table).getByRole("status")).toBeInTheDocument();
  });

  it("shows the empty state", () => {
    renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={(row) => row.id} emptyTitle="No hay usuarios" />);

    expect(screen.getByRole("heading", { name: "No hay usuarios" })).toBeInTheDocument();
  });

  it("shows the error state with a retry action", async () => {
    const onRetry = vi.fn();
    renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={(row) => row.id} error="Algo salió mal" onRetry={onRetry} />);

    await userEvent.click(screen.getByRole("button", { name: /reintentar/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("keeps the previous rows dimmed and out of reach while it reads again", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} refreshing />);
    const table = screen.getByRole("table");
    expect(table.closest('[data-slot="table-container"]')).toHaveAttribute("aria-busy", "true");
    expect(within(table).getAllByRole("rowgroup")[1]).toHaveAttribute("inert");
    expect(document.querySelector('[data-slot="table-refreshing"]')).not.toBeNull();
  });

  it("shows nothing extra once the rows arrived", () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />);
    const table = screen.getByRole("table");
    expect(table.closest('[data-slot="table-container"]')).not.toHaveAttribute("aria-busy");
    expect(within(table).getAllByRole("rowgroup")[1]).not.toHaveAttribute("inert");
  });

  it("aligns a column of numbers to the right, its sortable header included", () => {
    const measured: Column<Row & { meters: string }>[] = [...columns, { id: "meters", header: "Metros", numeric: true, sortable: true, sortKind: "number", cell: (row) => row.meters }];
    renderWithProviders(<DataTable columns={measured} rows={[{ ...rows[0]!, meters: "12,5" }]} rowKey={(row) => row.id} onSortChange={vi.fn()} />);
    expect(screen.getByRole("columnheader", { name: "Metros" })).toHaveClass("text-right");
    expect(screen.getByRole("cell", { name: "12,5" })).toHaveClass("text-right");
    expect(screen.getByRole("columnheader", { name: "Email" })).not.toHaveClass("text-right");
    expect(screen.getByRole("cell", { name: "ana@example.com" })).not.toHaveClass("text-right");
  });
});
