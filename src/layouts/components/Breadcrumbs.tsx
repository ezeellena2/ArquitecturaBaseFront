import { useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Link, useLocation } from "react-router";
import { branchOf, isFormsPath, navigationLinks, parentLinkOf, withoutTrailingSlash } from "../navigation";
import { FolderMenuNavigationContext, isEntryScreen, type FolderMenuEntry } from "../folderMenuNavigation";
import { ownMenus, ReportMenuNavigationContext } from "../reportMenuNavigation";
import { useCurrentBreadcrumbLeaf, useCurrentBreadcrumbParent } from "@/shared/hooks/useBreadcrumbLeaf";
import { rememberScreen } from "@/shared/lib/supportContext";

/// Pantallas que no están en el menú lateral pero igual tienen migas propias: al perfil se entra desde el
/// menú del usuario. La clave del texto es la misma que usa ese menú, para que los dos digan lo mismo.
const extraLabelKeys: Record<string, string> = { "/perfil": "layout.userMenu.profile" };

const linkClassName = "text-[var(--color-content-muted)] hover:text-[var(--color-content)] hover:underline";

function findActiveLabelKey(pathname: string): string | undefined {
  return navigationLinks.find((entry) => entry.to === pathname)?.labelKey ?? extraLabelKeys[pathname];
}

/// The screen being shown, by the name its breadcrumbs give it, for a request to the support (AB-163): the one opened before
/// Soporte travels with it. Its query goes too, only in memory, as the way back from «Reportar el problema» (AB-262). It draws nothing.
function CurrentScreen({ name }: { name: string }) {
  const location = useLocation();
  const pathname = withoutTrailingSlash(location.pathname);
  const { search } = location;
  useEffect(() => rememberScreen(name, pathname + search), [name, pathname, search]);
  return null;
}

function Separator({ className = "" }: { className?: string }) {
  return (
    <li aria-hidden="true" className={"text-[var(--color-content-muted)] " + className}>
      /
    </li>
  );
}

/// Migas de pan de la barra superior (sección 7.2): "Inicio" siempre, y la página activa al lado si no es el
/// tablero. Si la página vive en un grupo desplegable del menú, el grupo va en el medio: es el único lugar,
/// junto con el menú, donde se lee a qué conjunto pertenece la pantalla. El grupo no es un enlace porque no
/// tiene ruta: agrupar en el menú no anida URLs.
///
/// Una ruta hija (`/roles/abc`) no está en el menú: la pantalla de la que cuelga va como enlace, que es el
/// camino de vuelta, y el último nivel lo pone la pantalla con `useBreadcrumbLeaf`, porque solo ella sabe
/// cómo se llama lo que muestra. Hasta que lo pone, el enlace queda último y sin `aria-current`: la página
/// actual no es el listado. Un reporte (ADR 0055) va debajo del menú de su área, con el nombre que tiene ahí (RM1-C); si el menú no lo
/// trae, lo nombra su pantalla.
export function Breadcrumbs() {
  const { t, i18n } = useTranslation();
  // Sin la barra del final, como la lee el router: `/roles/` es el listado.
  const pathname = withoutTrailingSlash(useLocation().pathname);
  const leaf = useCurrentBreadcrumbLeaf();
  const parent = useCurrentBreadcrumbParent();
  const folderMenu = useContext(FolderMenuNavigationContext);
  const reportMenu = useContext(ReportMenuNavigationContext);
  const menuEntry = folderMenu?.entry ?? null;
  // A form opened from a folder of the menu is named by that folder (CM1): «Repartos / Hoja de ruta».
  if (isEntryScreen(pathname, menuEntry)) return <MenuEntryBreadcrumbs entry={menuEntry} />;
  const pdfPath = /^\/formularios\/([^/]+)\/pdf$/.exec(pathname);
  if (pdfPath) return <PdfBreadcrumbs formId={pdfPath[1]} leaf={leaf} parent={parent} />;
  // The full view of a response hangs from its form's sheet (DC1), also while it is corrected there (VF1-A).
  const responsePath = /^\/formularios\/([^/]+)\/respuestas(?:\/([^/]+)(\/completa)?)?$/.exec(pathname);
  if (responsePath) return <ResponseBreadcrumbs formId={responsePath[1]} detail={!!responsePath[3]} leaf={leaf} parent={parent} />;
  const entryPath = /^\/formularios\/([^/]+)\/cargar$/.exec(pathname);
  if (entryPath) return <EntryBreadcrumbs formId={entryPath[1]} leaf={leaf} parent={parent} />;
  const activeLabelKey = pathname === "/" ? undefined : findActiveLabelKey(pathname);
  const parentLink = activeLabelKey ? undefined : parentLinkOf(pathname);
  const branchLabelKey = activeLabelKey || parentLink ? (isFormsPath(pathname) ? "navigation.forms" : branchOf(pathname)?.labelKey) : undefined;
  const report = ownMenus(folderMenu?.content?.menus ?? [], reportMenu?.areas ?? [], i18n.language)
    .flatMap(menu => menu.reports.map(({ label, to }) => ({ menu: menu.label, label, to }))).find(({ to }) => to === pathname);
  const branchLabel = branchLabelKey ? t(branchLabelKey) : report?.menu;
  // En una ruta del menú, la hoja se ignora: si quedó puesta, no le agrega un nivel a una pantalla que no
  // es hija de nadie.
  const currentLabel = activeLabelKey ? t(activeLabelKey) : report?.label ?? leaf;
  const homeLabel = t("navigation.dashboard");
  const compactTrail = parentLink?.compactChildTrail && !!currentLabel;
  const ancestorClassName = compactTrail ? "max-sm:hidden" : "";

  if (!currentLabel && !parentLink) {
    return (
      <nav aria-label={t("layout.breadcrumbs.label")} className="min-w-0">
        <CurrentScreen name={homeLabel} />
        <ol className="flex min-w-0 items-center gap-1.5 truncate text-sm">
          <li aria-current="page" className="truncate font-medium text-[var(--color-content)]">
            {homeLabel}
          </li>
        </ol>
      </nav>
    );
  }

  return (
    <nav aria-label={t("layout.breadcrumbs.label")} className="min-w-0">
      {/* Until a child screen sets its leaf, it is named by the screen it hangs from. */}
      <CurrentScreen name={currentLabel ?? t(parentLink?.labelKey ?? "navigation.dashboard")} />
      <ol className="flex min-w-0 items-center gap-1.5 truncate text-sm">
        {compactTrail ? <>
          <li aria-hidden="true" className="sm:hidden">…</li>
          <Separator className="sm:hidden" />
        </> : null}
        <li className={"truncate " + ancestorClassName}>
          <Link to="/" className={linkClassName}>
            {homeLabel}
          </Link>
        </li>
        <Separator className={ancestorClassName} />
        {branchLabel ? (
          <>
            <li className={"truncate text-[var(--color-content-muted)] " + ancestorClassName}>{branchLabel}</li>
            <Separator className={ancestorClassName} />
          </>
        ) : null}
        {parentLink ? (
          <>
            <li className="truncate">
              <Link to={parentLink.to} className={linkClassName}>
                {t(parentLink.labelKey)}
              </Link>
            </li>
            {currentLabel ? <Separator /> : null}
          </>
        ) : null}
        {currentLabel ? (
          <li aria-current="page" className="truncate font-medium text-[var(--color-content)]">
            {currentLabel}
          </li>
        ) : null}
      </ol>
    </nav>
  );
}

/** «Nueva respuesta» hangs from its form's sheet, which whoever loads can open: with only «Completar formularios», their own (CW6-C). */
function EntryBreadcrumbs({ formId, leaf, parent }: { formId: string; leaf?: string; parent?: string }) {
  return <ResponseBreadcrumbs formId={formId} detail leaf={leaf} parent={parent} />;
}

function ResponseBreadcrumbs({ formId, detail, leaf, parent }: { formId: string; detail: boolean; leaf?: string; parent?: string }) {
  const { t } = useTranslation();
  // Under 40 rem of bar (the phone, or a tablet with a menu panel open) only the form and the leaf; the bar decides, not the screen.
  const ancestorClassName = detail ? "hidden @min-[40rem]:block" : "";
  return <nav aria-label={t("layout.breadcrumbs.label")} className="min-w-0"><CurrentScreen name={leaf ?? t("navigation.responses")}/><ol className="flex min-w-0 items-center gap-1.5 truncate text-sm">
    <li className={ancestorClassName}><Link to="/" className={linkClassName}>{t("navigation.dashboard")}</Link></li><Separator className={ancestorClassName}/>
    <li className={"truncate text-[var(--color-content-muted)] " + ancestorClassName}>{t("navigation.forms")}</li><Separator className={ancestorClassName}/>
    <li className={ancestorClassName}><Link to="/formularios" className={linkClassName}>{t("navigation.formOverview")}</Link></li><Separator className={ancestorClassName}/>
    {detail ? <><li className="min-w-0 truncate"><Link to={"/formularios/" + formId + "/respuestas"} className={linkClassName}>{parent ?? t("navigation.responses")}</Link></li><Separator/></> : null}
    <li aria-current="page" className={"truncate font-medium" + (detail ? " shrink-0" : "")}>{leaf ?? t("navigation.responses")}</li>
  </ol></nav>;
}

function PdfBreadcrumbs({ formId, leaf, parent }: { formId: string; leaf?: string; parent?: string }) {
  const { t } = useTranslation(["common", "forms"]);
  const { data: user } = useCurrentUser();
  const canReadTemplate = user?.permissions.includes("formtemplates.read");
  return <nav aria-label={t("layout.breadcrumbs.label")} className="min-w-0">
    <CurrentScreen name={leaf ?? t("forms:pdf.title")}/>
    <ol className="flex min-w-0 items-center gap-1.5 truncate text-sm">
      <li><Link to="/" className={linkClassName}>{t("navigation.dashboard")}</Link></li>
      {parent ? <><Separator/><li className="truncate">{canReadTemplate ? <Link to={"/formularios/" + formId} className={linkClassName}>{parent}</Link> : parent}</li></> : null}
      <Separator/><li aria-current="page" className="truncate font-medium text-[var(--color-content)]">{leaf ?? t("forms:pdf.title")}</li>
    </ol>
  </nav>;
}

function MenuEntryBreadcrumbs({ entry }: { entry: FolderMenuEntry }) {
  const { t } = useTranslation();
  return <nav aria-label={t("layout.breadcrumbs.label")} className="min-w-0"><CurrentScreen name={entry.formLabel}/><ol className="flex min-w-0 items-center gap-1.5 truncate text-sm">
    <li><Link to="/" className={linkClassName}>{t("navigation.dashboard")}</Link></li><Separator/>
    <li className="truncate text-[var(--color-content-muted)]">{entry.menuLabel}</li><Separator/>
    <li aria-current="page" className="truncate font-medium text-[var(--color-content)]">{entry.formLabel}</li>
  </ol></nav>;
}
