import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEntryColumns } from "./useEntryColumns";

function Zone({ layout }: { layout: "page" | "panel" }) {
  const { measured, columns } = useEntryColumns(layout);
  return <div ref={measured} data-testid="zone">{columns}</div>;
}

it("measures page columns in rem, keeps a single panel column and disconnects on unmount", () => {
  const root = document.documentElement;
  const initialFontSize = root.style.fontSize;
  const disconnect = vi.fn();
  const observe = vi.fn();
  let resize!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe = observe;
    disconnect = disconnect;
  });
  try {
    root.style.fontSize = "16px";
    const view = render(<Zone layout="page" />);
    const zone = view.getByTestId("zone");
    expect(observe).toHaveBeenCalledWith(zone);
    let width = 800;
    Object.defineProperty(zone, "clientWidth", { get: () => width });
    act(resize);
    expect(zone).toHaveTextContent("3");
    root.style.fontSize = "20px";
    act(resize);
    expect(zone).toHaveTextContent("2");
    width = 400;
    act(resize);
    expect(zone).toHaveTextContent("1");
    view.rerender(<Zone layout="panel" />);
    width = 1200;
    act(resize);
    expect(zone).toHaveTextContent("1");
    disconnect.mockClear();
    view.unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  } finally {
    root.style.fontSize = initialFontSize;
    vi.unstubAllGlobals();
  }
});
