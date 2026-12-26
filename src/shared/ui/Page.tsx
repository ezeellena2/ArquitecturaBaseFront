import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { setDocumentScreenTitle } from "@/shared/lib/documentTitle";
import { cn } from "@/shared/lib/utils";
import { Link } from "react-router";
import { ChevronLeftIcon } from "./icons";
import { ActionTooltip } from "./ActionTooltip";
import { InfoTip } from "./InfoTip";
import { Skeleton } from "./skeleton";

/// El caparazón de una pantalla: el encabezado y el contenido, en ese orden.
///
/// Es un solo componente y no un `PageHeader` suelto a propósito. El encabezado tiene que llegar a los bordes
/// y el contenido no, así que el padding dejó de estar en `<main>` — y un padding que cada pantalla tiene que
/// acordarse de poner es exactamente el tipo de criterio que el fundamento visual existe para evitar. Acá no
/// hay forma de dibujar una pantalla sin su encabezado ni de olvidarse el margen del contenido.
///
/// El título comparte la línea con las acciones, sobre el tono suave del encabezado de pantalla de Jade. Si no
/// entran juntos (con el menú y el panel de Administración abiertos, o con una acción de más, como Revisar tras
/// un conflicto), las acciones bajan de renglón y siguen al borde derecho: el título no se recorta por ellas.
/// No lleva ícono de sección: el título y el menú ya dicen dónde estás.
///
/// Queda adherido arriba: en un listado largo, el título y la acción primaria no se van de pantalla.
/// No tiene estado expandido ni descripción (fundamento visual, "Encabezados").
///
/// Una pantalla hija (el rol en `/roles/{id}`) pasa `backTo`: delante del título va el enlace para volver a
/// la sección de la que cuelga. Y `status` es el estado del objeto que acompaña al título sin ser parte de él
/// ("Activo", "Dado de baja"): va al lado del `h1` y no adentro, para que el nombre de la pantalla no cambie
/// con el estado. No muestra "Cambios sin guardar" ni números de revisión: Guardar habilitado ya dice que hay
/// cambios, y las revisiones quedan en los historiales.
export function Page({
  title,
  backTo,
  status,
  statusInlineOnMobile = false,
  actions,
  fullWidthActionsOnMobile = false,
  help,
  children,
  viewport = false,
  loading = false,
}: {
  /// Con `loading` es el nombre que oye el lector (un único `h1`); a la vista, un bloque de carga ocupa el lugar del título.
  title: string;
  /// La banda ya está con su alto mientras llega el módulo o los datos de la pantalla (tablero ES2).
  loading?: boolean;
  backTo?: { to: string; label: string };
  status?: ReactNode;
  statusInlineOnMobile?: boolean;
  actions?: ReactNode;
  fullWidthActionsOnMobile?: boolean;
  /// Sólo cuando la pantalla entera necesita una aclaración que no es obvia: va en la (i) junto al título (tablero LC3).
  help?: string;
  children: ReactNode;
  viewport?: boolean;
}): ReactNode {
  const { t } = useTranslation();
  // ME5: the tab says the screen and the installation («Usuarios · Mi empresa»).
  useEffect(() => setDocumentScreenTitle(title), [title]);
  const content = (
    <>
      {/* `main` lleva `scroll-pt-14` para que un control enfocado no quede tapado por esta banda, y el navegador también
          lo aplica a los controles de la banda, que siempre están a la vista: llegar a uno con Tab movía el contenido.
          Mientras es adherida, sus controles compensan ese margen con el mismo valor en negativo. */}
      <header className="sticky top-0 z-20 flex min-h-12 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-[var(--color-border)] bg-[var(--color-page-header)] px-5 py-2 sm:py-1.5 sm:**:-scroll-mt-14 max-sm:static">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1 sm:flex-nowrap max-sm:basis-full">
          {/* Con el dedo responde en 44 × 44, aunque dibuja 24 (AB-87). */}
          {backTo ? (
            <ActionTooltip label={backTo.label}>
            <Link
              to={backTo.to}
              aria-label={backTo.label}
              className="relative inline-flex size-6 shrink-0 translate-y-0.75 items-center justify-center rounded-[var(--radius-control)] text-[var(--color-content-muted)] transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-content)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-500)]"
            >
              <ChevronLeftIcon className="size-3.5" />
            </Link>
            </ActionTooltip>
          ) : null}
          {loading ? (
            <>
              <h1 className="sr-only">{title}</h1>
              <Skeleton aria-hidden="true" className="h-6 w-40" />
            </>
          ) : (
            <h1 className="min-w-0 truncate text-2xl font-semibold tracking-normal text-[var(--color-content)] max-sm:whitespace-normal max-sm:break-words">{title}</h1>
          )}
          {help ? <span className="inline-flex shrink-0 self-center"><InfoTip text={help} label={t("actions.moreInfo", { label: title })} /></span> : null}
          {status ? <span className={cn("flex shrink-0 items-center gap-2", statusInlineOnMobile ? "max-sm:contents" : "max-sm:basis-full")}>{status}</span> : null}
        </span>
        {/* `*:relative`: si bajan de renglón, cada control queda sobre la zona del dedo de la flecha y responde en todo su alto. No va
            en el `span`: su espacio vacío también le ganaría a la flecha (AB-87). */}
        {actions ? <span className={cn("ml-auto flex *:relative max-w-full shrink-0 flex-wrap items-center justify-end gap-2 max-sm:w-full",
          fullWidthActionsOnMobile && "max-sm:grid max-sm:grid-cols-2 max-sm:[&>:only-child]:col-span-2 max-sm:[&>:first-child:nth-last-child(3)]:col-span-2 max-sm:[&_[data-slot=button]]:min-h-11 max-sm:[&_[data-slot=button]]:w-full")}>{actions}</span> : null}
      </header>

      <div className={viewport ? "flex min-h-0 flex-1 flex-col px-5 py-4" : "px-5 py-4"}>{children}</div>
    </>
  );
  return viewport ? <div className="flex h-full min-h-0 flex-col">{content}</div> : content;
}
