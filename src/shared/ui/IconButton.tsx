import { useCallback, useLayoutEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";
import { ActionTooltip } from "./ActionTooltip";
import { DisabledReason } from "./DisabledReason";

/// Botón que solo muestra un ícono: el nombre accesible es obligatorio. Mientras su acción trabaja (`pending`), el
/// aro reemplaza al dibujo y el dueño pasa en `label` lo que hace («Descargando el PDF»). Apagado con `disabledLabel`,
/// conserva su nombre y el motivo es su tooltip y su descripción, como en `DisabledReason` (MA1-A).
///
/// Al apagarse o ponerse a trabajar cambia de elemento, y el foco que tenía se perdería en la página: pasa al elemento
/// nuevo, y vuelve al botón cuando se prende (AB-408). Si el foco ya estaba en otro lado, no lo toma.
export function IconButton({
  label,
  disabledLabel,
  pending = false,
  children,
  ref,
  onFocus,
  onBlur,
  ...props
}: Omit<ComponentProps<typeof Button>, "aria-label" | "title"> & { label: string; disabledLabel?: string }): ReactNode {
  const off = props.disabled || pending;
  const reason = props.disabled && !pending ? disabledLabel : undefined;
  const hadFocus = useRef(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const wrapper = useRef<HTMLSpanElement>(null);
  const setButton = useCallback((node: HTMLButtonElement | null) => {
    button.current = node;
    if (typeof ref === "function") return ref(node);
    if (ref) ref.current = node;
  }, [ref]);
  const inWrapper = off && !reason;
  useLayoutEffect(() => {
    if (hadFocus.current && document.activeElement === document.body) (inWrapper ? wrapper.current : button.current)?.focus();
  }, [inWrapper, reason]);
  const control = (
    <Button type="button" variant="ghost" size="icon" aria-label={label} pending={pending} {...props} ref={setButton}
      onFocus={event => { hadFocus.current = true; onFocus?.(event); }} onBlur={event => { hadFocus.current = false; onBlur?.(event); }}>
      {pending ? null : children}
    </Button>
  );
  if (reason) return <DisabledReason reason={reason}>{control}</DisabledReason>;
  return (
    <ActionTooltip label={label}>
      {inWrapper
        ? <span ref={wrapper} tabIndex={0} aria-label={label} className="inline-flex"
          onFocus={() => { hadFocus.current = true; }} onBlur={() => { hadFocus.current = false; }}>{control}</span>
        : control}
    </ActionTooltip>
  );
}
