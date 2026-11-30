import { describe, expect, it } from "vitest";
import { summarizeChoices } from "./summarizeChoices";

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
