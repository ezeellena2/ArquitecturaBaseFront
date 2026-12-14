import { useId, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { InfoTip } from "./InfoTip";

interface SurfaceProps {
  title?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  headingLevel?: 2 | 3;
  titleVariant?: "section" | "record";
  padded?: boolean;
  status?: ReactNode;
  actions?: ReactNode;
  fullWidthActionsOnMobile?: boolean;
  /// La explicación de la sección entera: en la (i) junto al título, nunca como un párrafo arriba del contenido.
  help?: string;
  children: ReactNode;
}

// La caja y su banda se definen acá: las features solo deciden el contenido.
// Una banda crece con el texto; un título largo no queda recortado en móvil.
// Las acciones van al borde derecho de la banda, a la altura del título; si no entran, bajan de renglón y siguen a la derecha.
export function Surface({ title, titleRef, headingLevel = 2, titleVariant = "section", padded = false, status, actions, fullWidthActionsOnMobile = false, help, children }: SurfaceProps) {
  const { t } = useTranslation();
  const id = useId();
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const heading = <Heading id={id} ref={titleRef} tabIndex={titleRef ? -1 : undefined}
    className={cn("font-semibold text-[var(--color-surface-header-foreground)] outline-none",
      titleVariant === "record" ? "min-w-0 break-words text-sm" : "text-[length:var(--text-caption)] tracking-[0.06em] uppercase")}>{title}</Heading>;
  return (
    <section aria-labelledby={title ? id : undefined} data-slot="surface" className="flex min-w-0 shrink-0 flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-panel-border)] bg-[var(--color-surface)]">
      {title ? (
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-surface-header-border)] bg-[var(--color-surface-header)] px-4 py-2">
          {help || status ? <span className={cn("flex items-center gap-1", status && "min-w-0 flex-wrap gap-x-2")}>
            {heading}
            {status}
            {help ? <span className="-my-1 inline-flex"><InfoTip text={help} label={typeof title === "string" ? t("actions.moreInfo", { label: title }) : t("actions.moreInfoPlain")} /></span> : null}
          </span> : heading}
          {actions ? <div className={cn("ml-auto flex flex-wrap items-center justify-end gap-2",
            fullWidthActionsOnMobile && "max-sm:w-full max-sm:*:flex-1 max-sm:[&_[data-slot=button]]:min-h-11")}>{actions}</div> : null}
        </div>
      ) : null}
      {padded ? <div data-slot="surface-body" className="flex flex-col gap-4 p-4">{children}</div> : children}
    </section>
  );
}
