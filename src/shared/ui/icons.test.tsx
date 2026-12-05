import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import * as icons from "./icons";

type Icono = (props: { className?: string }) => ReactElement;

const todos = Object.entries(icons).filter(
  (entrada): entrada is [string, Icono] => typeof entrada[1] === "function",
);

// ▶, el punto rojo de «Grabando» y el cuadrado de «Detener» son rellenos a propósito: así los dibujan los tableros de
// Soporte (SO30-B, SO31-A y SO32), como los botones de cualquier reproductor. Con el trazo del set serían contornos
// huecos, y un punto hueco no se lee como «grabando».
const rellenos: readonly Icono[] = [icons.PlayIcon, icons.RecordDotIcon, icons.StopIcon];
const conTrazo = todos.filter(([, Icono]) => !rellenos.includes(Icono));
const conRelleno = todos.filter(([, Icono]) => rellenos.includes(Icono));

describe("el set de íconos", () => {
  it("exporta más de uno", () => {
    // Si el archivo dejara de exportar componentes, los `it.each` de abajo no correrían y el archivo pasaría
    // en verde sin haber probado nada.
    expect(todos.length).toBeGreaterThan(10);
  });

  it.each(todos)("%s se oculta del lector de pantalla", (_nombre, Icono) => {
    // El fundamento visual: el SVG es decorativo y el nombre accesible lo pone el control que lo contiene.
    // Un ícono que se etiquete a sí mismo hace que el botón se anuncie dos veces.
    const { container } = render(<Icono />);
    const svg = container.querySelector("svg");

    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it.each(todos)("%s dibuja algo", (_nombre, Icono) => {
    // Un `d` con un typo no rompe nada: el SVG renderiza vacío y el botón queda en blanco. Esto lo atrapa.
    const { container } = render(<Icono />);

    expect(container.querySelectorAll("svg > *").length).toBeGreaterThan(0);
  });

  it.each(conTrazo)("%s usa el trazo del set", (_nombre, Icono) => {
    const { container } = render(<Icono />);

    // Un ícono con otro trazo se nota al lado de los demás, y es lo primero que se cuela cuando alguien copia
    // uno de otra librería.
    expect(container.querySelector("svg")).toHaveAttribute("stroke-width", "1.75");
  });

  it.each(conRelleno)("%s es un relleno, sin trazo", (_nombre, Icono) => {
    const { container } = render(<Icono />);

    // La figura es su relleno: un trazo encima la engordaría y volvería a mezclar grosores con los demás.
    expect(container.querySelector('[stroke], [stroke-width], [fill="none"]')).toBeNull();
  });
});
