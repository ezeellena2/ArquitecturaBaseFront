import { describe, expect, it } from "vitest";
import { shortChoices, shortMost, summarizeChoices } from "./summarizeChoices";

describe("summarizeChoices", () => {
  const fits = (text: string) => text.length <= 20;
  const more = (count: number) => `y ${count} más`;

  it("names all the chosen ones when they fit", () => {
    expect(summarizeChoices(["Instalación", "Retiro"], fits, more)).toEqual({ names: "Instalación, Retiro", more: null });
  });

  it("names as many as fit and says how many more", () => {
    expect(summarizeChoices(["Instalación", "Reparación", "Retiro"], fits, more)).toEqual({ names: "Instalación", more: "y 2 más" });
  });

  it("keeps the first name even when it does not fit", () => {
    expect(summarizeChoices(["Una opción con un nombre largo", "Otra"], fits, more)).toEqual({ names: "Una opción con un nombre largo", more: "y 1 más" });
    expect(summarizeChoices(["Una opción con un nombre largo"], fits, more)).toEqual({ names: "Una opción con un nombre largo", more: null });
  });
});

// The combo and the chip of a filter (AB-447): they never grow with what is chosen.
describe("shortChoices", () => {
  const more = (count: number) => `y ${count} más`;
  const roles = ["Compras", "Consulta", "Depósito", "Encargado de sucursal", "Ventas"];

  it("names up to three, and with more the first two and how many more", () => {
    expect(shortChoices(roles.slice(0, 1), more)).toBe("Compras");
    expect(shortChoices(roles.slice(0, 3), more)).toBe("Compras, Consulta, Depósito");
    expect(shortChoices(roles, more)).toBe("Compras, Consulta y 3 más");
    expect(shortChoices([], more)).toBe("");
  });

  it("names up to two on the phone, and with more the first one", () => {
    expect(shortChoices(roles.slice(0, 2), more, true)).toBe("Compras, Consulta");
    expect(shortChoices(roles, more, true)).toBe("Compras y 4 más");
  });

  it("says one name when the short form does not fit", () => {
    expect(summarizeChoices(["Una empresa con nombre largo", "Otra empresa con nombre largo", "Una más", "La última"], text => text.length < 40, more, shortMost(4)))
      .toEqual({ names: "Una empresa con nombre largo", more: "y 3 más" });
  });
});
