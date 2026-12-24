import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { OtpInput } from "./OtpInput";

/// Un código que se escribe de verdad: las casillas muestran lo que quedó.
function Host({ initial = "" }: { readonly initial?: string }) {
  const [code, setCode] = useState(initial);

  return (
    <>
      <OtpInput length={6} value={code} onChange={setCode} label="Código" />
      <output>{code}</output>
    </>
  );
}

const typed = () => screen.getByRole("status").textContent;

describe("OtpInput", () => {
  it("lets the last digit be deleted and typed again", async () => {
    render(<Host />);

    await userEvent.click(screen.getByRole("textbox", { name: "Código 1" }));
    await userEvent.keyboard("123456{Backspace}");
    expect(typed()).toBe("12345");
    expect(screen.getByRole("textbox", { name: "Código 6" })).toHaveFocus();

    await userEvent.keyboard("7");
    expect(typed()).toBe("123457");
  });

  it("replaces the digit of a full box by the one typed over it, on either side of the cursor", async () => {
    render(<Host initial="123456" />);
    const box = screen.getByRole<HTMLInputElement>("textbox", { name: "Código 3" });

    await userEvent.type(box, "9");
    expect(typed()).toBe("129456");

    await userEvent.type(box, "7", { initialSelectionStart: 0, initialSelectionEnd: 0 });
    expect(typed()).toBe("127456");
  });

  it.each(["{Backspace}", "{Delete}"])("empties a box in the middle with %s and leaves the others in their place", async (key) => {
    render(<Host initial="123456" />);

    await userEvent.click(screen.getByRole("textbox", { name: "Código 3" }));
    await userEvent.keyboard(key);
    expect(screen.getAllByRole("textbox").map((box) => (box as HTMLInputElement).value)).toEqual(["1", "2", "", "4", "5", "6"]);

    await userEvent.keyboard("8");
    expect(typed()).toBe("128456");
  });

  // El teclado de un teléfono puede no avisar qué tecla se tocó: sólo llega la casilla vacía.
  it("empties the box when only the change arrives", () => {
    render(<Host initial="123456" />);

    fireEvent.change(screen.getByRole("textbox", { name: "Código 6" }), { target: { value: "" } });

    expect(typed()).toBe("12345");
  });

  it("spreads over the boxes a code that arrives whole in the first one", () => {
    render(<Host />);

    fireEvent.change(screen.getByRole("textbox", { name: "Código 1" }), { target: { value: "482913" } });

    expect(typed()).toBe("482913");
  });

  it("moves to the next box while typing and reports the code", async () => {
    const onChange = vi.fn();
    render(<OtpInput length={6} value="" onChange={onChange} label="Código" />);

    const boxes = screen.getAllByRole("textbox");
    await userEvent.type(boxes[0], "1");

    expect(onChange).toHaveBeenLastCalledWith("1");
    expect(boxes[1]).toHaveFocus();
  });

  it("fills every box when the code is pasted", async () => {
    const onChange = vi.fn();
    render(<OtpInput length={6} value="" onChange={onChange} label="Código" />);

    const boxes = screen.getAllByRole("textbox");
    boxes[0].focus();
    await userEvent.paste("482913");

    expect(onChange).toHaveBeenLastCalledWith("482913");
  });

  it("goes back with backspace on an empty box", async () => {
    const onChange = vi.fn();
    render(<OtpInput length={6} value="48" onChange={onChange} label="Código" />);

    const boxes = screen.getAllByRole("textbox");
    boxes[2].focus();
    await userEvent.keyboard("{Backspace}");

    expect(onChange).toHaveBeenLastCalledWith("4");
    expect(boxes[1]).toHaveFocus();
  });

  it("marks every box when the code is wrong", () => {
    const { rerender } = render(<OtpInput length={6} value="482915" onChange={vi.fn()} label="Código" invalid />);

    for (const box of screen.getAllByRole("textbox")) {
      expect(box).toHaveAttribute("aria-invalid", "true");
    }

    rerender(<OtpInput length={6} value="482915" onChange={vi.fn()} label="Código" />);

    for (const box of screen.getAllByRole("textbox")) {
      expect(box).not.toHaveAttribute("aria-invalid");
    }
  });

  it("focuses the first box when it is asked to, and only then", () => {
    const { unmount } = render(<OtpInput length={6} value="" onChange={vi.fn()} label="Código" autoFocus />);

    expect(screen.getAllByRole("textbox")[0]).toHaveFocus();

    unmount();
    render(<OtpInput length={6} value="" onChange={vi.fn()} label="Código" />);

    expect(document.body).toHaveFocus();
  });

  it("ignores anything that is not a digit", async () => {
    const onChange = vi.fn();
    render(<OtpInput length={6} value="" onChange={onChange} label="Código" />);

    await userEvent.type(screen.getAllByRole("textbox")[0], "a");

    expect(onChange).not.toHaveBeenCalled();
  });
});
