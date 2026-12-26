import { useId, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { Link, type To } from "react-router";
import { cn } from "@/shared/lib/utils";
import { ActionTooltip } from "./ActionTooltip";

interface RowActionBase {
  /// Texto corto del tooltip: "Roles", "Desactivar", "Eliminar".
  label: string;
  /// Nombre accesible completo, con el dato de la fila: "Eliminar a ana@ejemplo.com". Sin el dato, veinte
  /// filas dan veinte botones llamados igual y no hay forma de apretar el de una persona en concreto.
  accessibleName: string;
  /// Stable across pending, tooltip changes and changes in the accessible name.
  controlId?: string;
  icon: ComponentType<{ className?: string }>;
  /// Lo que no se puede deshacer. Va última del grupo y se tiñe de rojo solo al interactuar: un ícono rojo
  /// permanente grita en un listado de veinte filas.
  destructive?: boolean;
  /// Sin permiso no se dibuja. No se deja deshabilitada: un botón deshabilitado no recibe foco, así que con
  /// teclado no hay forma de llegar a saber por qué está apagado.
  hidden?: boolean;
}

/// Una acción en el lugar: un botón. Se apaga un momento mientras otra fila guarda (`disabled`) y cambia su
/// dibujo por el aro mientras trabaja la suya (`pending`, LC1-A).
interface RowButtonAction extends RowActionBase {
  onSelect: () => void;
  to?: undefined;
  disabled?: boolean;
  /// Por qué está apagada (MA1-A, BC1-A): queda en el Tab con `aria-disabled` y muestra el motivo en su tooltip.
  disabledReason?: string | null;
  pending?: boolean;
}

/// Ir a otro lado: un enlace de verdad, que se abre en otra pestaña con Ctrl o con la rueda. `onSelect` corre
/// además, antes de navegar (lo que la pantalla recuerda para devolver el foco al volver).
interface RowLinkAction extends RowActionBase {
  to: To;
  state?: unknown;
  onSelect?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export type RowAction = RowButtonAction | RowLinkAction;

/// Sin `border-*`: el separador lo pone el `divide-x` del grupo, que Tailwind 4 genera con `:where()`, de
/// especificidad cero. Cualquier borde del botón le gana, y con el `border-0` que tuvo hasta el 2026-09-23 el
/// grupo se dibujaba sin separadores. El borde en cero ya lo pone el preflight, en una capa que sí pierde.
const boton =
  "group/act relative inline-flex h-7 w-8 items-center justify-center bg-transparent text-[var(--color-content-muted)] transition-colors cursor-pointer " +
  "hover:bg-[var(--color-brand-50)] hover:text-[var(--color-brand-700)] " +
  "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-brand-500)] " +
  "disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-[var(--color-content-muted)] " +
  "aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-[var(--color-content-muted)]";

const peligro = "hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)]";

/// Mientras trabaja no se atenúa (LC1-A): el aro ya dice que está ocupado.
const trabajando = "disabled:opacity-100";
const tactil = "h-11 w-11";

/// Con el dedo el dibujo queda igual y crece la zona que responde (AB-87, 2026-12-26). De alto, 35: 4 px arriba
/// y 3 abajo, porque con 4 la última fila podía salir de la tabla y hacerla desplazar. Es casi todo el alto de una fila de 36;
/// en las más altas no llega a los bordes. De ancho, 12 px hacia afuera en las puntas: 44, o 56 si el ícono es uno solo.
/// Entra en el relleno de la celda, así que no pisa otra fila ni otro control.
/// Con el mouse no crece: el botón se marcaría con el puntero afuera.
const zonaDelDedo =
  "pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-top-1 pointer-coarse:after:-bottom-0.75 " +
  "pointer-coarse:first:after:-left-3 pointer-coarse:last:after:-right-3";

/// Grupo segmentado: un solo borde alrededor y separadores entre los botones. Uno solo para todas las
/// acciones, incluida la destructiva: separarla en una caja aparte fue una idea propia que el tablero no
/// tiene, y en una fila de 44 px se lee como dos controles distintos en vez de uno.
/// Recorta para redondear el fondo que toma un botón con el mouse encima; con el dedo no lo hay, y recortaría su zona.
const grupo = "inline-flex overflow-hidden pointer-coarse:overflow-visible rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] divide-x divide-[var(--color-border)] [--color-content:var(--foreground)] [--color-content-muted:var(--muted-foreground)]";

function BotonFila({ accion, touch }: { accion: RowButtonAction; touch: boolean }) {
  const reasonId = useId();
  const Icono = accion.icon;
  const disabledReason = !accion.pending && accion.disabledReason ? accion.disabledReason : null;
  const clases = cn(boton, touch ? tactil : zonaDelDedo, accion.destructive && !disabledReason ? peligro : undefined, accion.pending ? trabajando : undefined);
  const dibujo = (
    <span aria-hidden="true" className="inline-flex">
      <Icono className="size-4.5" />
    </span>
  );
  return (
    <ActionTooltip informative={!!disabledReason} label={disabledReason ?? accion.label}>
      <button
        type="button"
        id={accion.controlId}
        aria-label={accion.accessibleName}
        aria-busy={accion.pending || undefined}
        aria-disabled={disabledReason ? true : undefined}
        aria-describedby={disabledReason ? reasonId : undefined}
        disabled={disabledReason ? false : accion.disabled || accion.pending}
        onClick={disabledReason ? event => event.preventDefault() : accion.onSelect}
        className={clases}
      >
        {accion.pending
          ? <span data-slot="button-spinner" aria-hidden="true" className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
          : dibujo}
        {disabledReason ? <span id={reasonId} hidden>{disabledReason}</span> : null}
      </button>
    </ActionTooltip>
  );
}

function Grupo({ acciones, touch }: { acciones: RowAction[]; touch: boolean }) {
  return (
    <span className={grupo}>
      {acciones.map((accion, posicion) => {
        // La key es el lugar en el grupo, no el nombre accesible. El nombre lleva el dato de la fila, y ese dato
        // cambia con lo que hacen las acciones (agregarle el correo a quien solo tenía número, activar a quien
        // estaba inactivo). Con el nombre de key, React tiraba el botón y montaba otro, y el foco que un diálogo le
        // devolvía al que lo abrió iba a parar a un nodo que ya no estaba: a <body>. El orden de las acciones es
        // fijo por construcción, así que el lugar identifica a cada una.
        if (accion.to !== undefined) {
          const Icono = accion.icon;
          return (
            <ActionTooltip key={posicion} label={accion.label}>
              <Link id={accion.controlId} to={accion.to} state={accion.state} aria-label={accion.accessibleName} onClick={accion.onSelect} className={cn(boton, touch ? tactil : zonaDelDedo, accion.destructive ? peligro : undefined)}>
                <span aria-hidden="true" className="inline-flex">
                  <Icono className="size-4.5" />
                </span>
              </Link>
            </ActionTooltip>
          );
        }

        return <BotonFila key={posicion} accion={accion} touch={touch} />;
      })}
    </span>
  );
}

/// Las acciones de una fila (sección "Íconos y acciones" del fundamento visual): ícono, tooltip al pasar por
/// encima o al llegar con el teclado, y nombre accesible con el dato de la fila. Una fila de tabla no lleva
/// botones con texto: todo lo que se hace con ella va acá, como ícono.
///
/// El orden lo decide este componente, no quien lo usa: las inocuas primero y la destructiva última. Que sea
/// por construcción es lo que hace que la memoria muscular sirva en todas las pantallas.
export function RowActions({ actions, size = "default" }: { actions: RowAction[]; size?: "default" | "touch" }): ReactNode {
  const visibles = actions.filter((accion) => !accion.hidden);

  if (visibles.length === 0) {
    // Sin esto, la columna dejaría un borde flotando en las filas donde no hay nada que hacer.
    return null;
  }

  return (
    <span className="inline-flex justify-end">
      <Grupo touch={size === "touch"} acciones={[...visibles.filter((accion) => !accion.destructive), ...visibles.filter((accion) => accion.destructive)]} />
    </span>
  );
}
