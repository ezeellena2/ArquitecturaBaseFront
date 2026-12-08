import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrandLogo } from "./BrandLogo";

function loadAs(image: HTMLElement, width: number, height: number) {
  Object.defineProperty(image, "naturalWidth", { value: width });
  Object.defineProperty(image, "naturalHeight", { value: height });
  fireEvent.load(image);
}

// LG3-C: a square or tall logo (a shield, a seal) reads small at the height of the band, so the name goes beside it; a wide one
// usually carries the name already.
describe("BrandLogo", () => {
  it("puts the application name beside a logo that is not wide", () => {
    const { container } = render(<BrandLogo version="v1" name="Don Domingo Grupo" />);
    expect(screen.queryByText("Don Domingo Grupo")).not.toBeInTheDocument();

    loadAs(container.querySelector("img")!, 452, 373);

    expect(screen.getByText("Don Domingo Grupo")).toBeInTheDocument();
  });

  it("shows a wide logo alone", () => {
    const { container } = render(<BrandLogo version="v1" name="Marca Demo" />);

    loadAs(container.querySelector("img")!, 200, 56);

    expect(screen.queryByText("Marca Demo")).not.toBeInTheDocument();
  });
});
