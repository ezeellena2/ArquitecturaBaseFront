import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import type { ResponseCell } from "../responses";
import { ResponseValue } from "./ResponseValue";
vi.mock("react-oidc-context", async () => ({ ...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "test" } }) }));
// The photos never arrive: what is checked is the line under the photo, not its bytes.
vi.mock("@/shared/api/formFiles", async () => ({ ...await vi.importActual<typeof import("@/shared/api/formFiles")>("@/shared/api/formFiles"),
  readFormFile: vi.fn(() => new Promise<Blob>(() => {})) }));

// Nothing goes under the value (VF3, R2-A, 2026-11-22): the option reads alone, without its detail or its catalog under it; the
// detail and the data of an option are rows or columns of their own, which its container draws.
it.each([false, true])("reads the captured option alone, without its detail or catalog under it (detail: %s)", async detail => {
  const cell: ResponseCell = { fieldId: "branch", type: "choice", state: "Answered", value: {
    choiceId: "historic-option", valueType: "Decimal", value: "9007199254740993.0123", label: "Sucursal histórica", detail: "Detalle capturado", catalogName: "Catálogo histórico",
  } };
  await act(async () => { renderWithProviders(<ResponseValue cell={cell} actor="reader" recordId="record" label="Sucursal" detail={detail} detailLink="/formularios/form/respuestas/record" onForbidden={() => undefined} onError={() => undefined}/>); });
  expect(screen.getByText("Sucursal histórica", { exact: true })).toBeVisible();
  expect(screen.queryByText("Detalle capturado", { exact: true })).not.toBeInTheDocument();
  // The question already names the catalog: neither the sheet nor the detail repeats it (board TL1-A).
  expect(screen.queryByText("Catálogo histórico", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText(/9007199254740993|9\.007\.199/)).not.toBeInTheDocument();
});



it.each([false, true])("shows every historical multi-choice label without numeric values or file controls (detail: %s)", async detail => {
  const cell: ResponseCell = { fieldId: "faults", type: "multiChoice", state: "Answered", value: [
    { choiceId: "noise", label: "Ruido", detail: "Capturado primero", catalogName: "Fallas anteriores", valueType: "Decimal", value: "9007199254740993.0123" },
    { choiceId: "cold", label: "Frío", detail: "Capturado segundo" },
  ] };
  await act(async () => { renderWithProviders(<ResponseValue cell={cell} actor="reader" recordId="record" label="Fallas" detail={detail}
    detailLink="/formularios/form/respuestas/record" onForbidden={() => undefined} onError={() => undefined}/>); });
  expect(screen.getByText("Ruido, Frío", { exact: true })).toBeVisible();
  expect(screen.queryByText("Capturado primero", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText(/9007199254740993|9\.007\.199/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Descargar|Ver foto/ })).not.toBeInTheDocument();
});

it("keeps a code of a multiple choice whole in the sheet, whose labels still wrap at their spaces", async () => {
  const cell: ResponseCell = { fieldId: "suppliers", type: "multiChoice", state: "Answered", value: [
    { choiceId: "north", label: "30-71458236-9" }, { choiceId: "south", label: "Repuestos Sur" },
  ] };
  let view!: ReturnType<typeof renderWithProviders>;
  await act(async () => { view = renderWithProviders(<ResponseValue cell={cell} actor="reader" recordId="record" label="Proveedores"
    detailLink="/formularios/form/respuestas/record" onForbidden={() => undefined} onError={() => undefined}/>); });
  expect(view.container).toHaveTextContent("30-71458236-9, Repuestos Sur");
  expect(Array.from(view.container.querySelectorAll(".whitespace-nowrap"), node => node.textContent)).toEqual(["30-71458236-9,"]);
});

it("says how many documents there are in the sheet, without their formats, which show when they open (UD4)", async () => {
  const file = (n: number, contentType: string) => ({ fileId: "0199a0c0-0000-7000-8000-00000000098" + n, fieldId: "remitos", name: "remito-" + n, contentType, size: 2048, hasThumbnail: false });
  const cell: ResponseCell = { fieldId: "remitos", type: "document", state: "Answered", value: [file(1, "application/pdf"), file(2, "image/jpeg")] };
  await act(async () => { renderWithProviders(<MemoryRouter><ResponseValue cell={cell} actor="reader" recordId="record" label="Remitos"
    detailLink="/formularios/form/respuestas/record" onForbidden={() => undefined} onError={() => undefined}/></MemoryRouter>); });
  expect(screen.getByRole("link", { name: "2 documentos" })).toHaveAttribute("href", "/formularios/form/respuestas/record");
  expect(screen.queryByText(/PDF|JPG/)).not.toBeInTheDocument();
});

it("shows decimal and date answers with the shared format", async () => {
  const cells: ResponseCell[] = [{ fieldId: "amount", type: "decimal", state: "Answered", value: "1500.5" }, { fieldId: "visit", type: "date", state: "Answered", value: "2027-03-15" }];
  await act(async () => { renderWithProviders(<>{cells.map(cell => <ResponseValue key={cell.fieldId} cell={cell} actor="reader" recordId="record" label={cell.fieldId} detailLink="" onForbidden={() => undefined} onError={() => undefined}/>)}</>); });
  expect(screen.getByText("1.500,5", { exact: true })).toBeVisible();
  expect(screen.getByText("15/03/2027", { exact: true })).toBeVisible();
});

it.each(["choice", "multiChoice"] as const)("leaves the sealed extra fields of a %s to its container, never under the value", async type => {
  const choice = { choiceId: "historic", label: "Proveedor histórico", fields: [{ fieldId: "tax", label: "CUIT histórico", type: "text" as const, role: "data" as const, value: "30-71234567-8" }, { fieldId: "zone", label: "Zona histórica", type: "catalog" as const, role: "filter" as const, value: "private-option-id", text: "Centro de entonces" }, { fieldId: "days", label: "Plazo", type: "integer" as const, role: "data" as const, value: "900719925474099123" }] };
  const cell: ResponseCell = { fieldId: "supplier", type, state: "Answered", value: type === "choice" ? choice : [choice] };
  await act(async () => { renderWithProviders(<ResponseValue cell={cell} actor="reader" recordId="record" label="Proveedor" detail detailLink="" onForbidden={() => undefined} onError={() => undefined}/>); });
  expect(screen.getByText("Proveedor histórico")).toBeInTheDocument();
  expect(screen.queryByText("CUIT histórico")).not.toBeInTheDocument(); expect(screen.queryByText("30-71234567-8")).not.toBeInTheDocument();
});

// The photo of the sheet opens the viewer with when the response arrived, in the grey line of its size, as in the chat; whoever
// draws the cell writes the date (`date`). Without one, the line says only the size.
it.each([
  ["09/11/2026, 14:00", "86 KB · 09/11/2026, 14:00"],
  [undefined, "86 KB"],
])("opens the photo of the sheet with its size and the date of the response (date: %s)", async (date, line) => {
  const cell: ResponseCell = { fieldId: "delivery", type: "photo", state: "Answered", value: [
    { fileId: "0199a0c0-0000-7000-8000-000000000070", name: "entrega.jpg", contentType: "image/jpeg", size: 88064, hasThumbnail: true }] };
  await act(async () => { renderWithProviders(<ResponseValue cell={cell} actor="reader" recordId="record" label="Foto de la entrega" date={date}
    detailLink="" onForbidden={() => undefined} onError={() => undefined}/>); });

  await userEvent.click(screen.getByRole("button", { name: /entrega\.jpg/ }));

  const dialog = await screen.findByRole("dialog", { name: "Foto de la entrega" });
  expect(within(dialog).getByText(line, { exact: true })).toBeInTheDocument();
});
