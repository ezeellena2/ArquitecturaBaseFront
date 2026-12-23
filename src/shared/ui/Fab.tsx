import type { Ref } from "react";
import { Link } from "react-router";
import { Button } from "./button";
import { PlusIcon } from "./icons";

/// Crear o agregar en un listado, en el celular (2026-12-07): el + redondo abajo a la derecha. Va después del listado: deja
/// lugar para no tapar lo último. Con `to` es un enlace, donde crear es otra pantalla.
export function Fab({ label, ref, ...action }: { label: string; ref?: Ref<HTMLButtonElement> } & (
  { onClick: () => void; to?: never } | { to: string; onClick?: never })) {
  const className = "fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 size-14 rounded-full p-0 shadow-md sm:hidden";
  return (
    <>
      <div className="h-18 sm:hidden" />
      {action.to === undefined ? (
        <Button ref={ref} type="button" data-slot="fab" aria-label={label} onClick={action.onClick} className={className}>
          <PlusIcon className="size-6" />
        </Button>
      ) : (
        <Button ref={ref} asChild data-slot="fab" className={className}>
          <Link to={action.to} aria-label={label}><PlusIcon className="size-6" /></Link>
        </Button>
      )}
    </>
  );
}
