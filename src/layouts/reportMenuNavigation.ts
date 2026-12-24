import { createContext } from "react";
import type { FolderMenuSection } from "./folderMenuNavigation";

/// The reports in the side menu (RM1-C, 2026-12-23): the ones the account can see, each in the menu of its area. The shell draws
/// them without knowing any: `app` reads them and hands them over here.
export interface ReportMenuLink { readonly label: string; readonly to: string }
/// `icon` is its emoji. Every report has its area: there is no menu «Reportes», because people look for their work and not for a kind of screen.
export interface ReportMenuArea { readonly label: string; readonly icon: string; readonly links: readonly ReportMenuLink[] }
export interface ReportMenuNavigation {
  readonly areas: readonly ReportMenuArea[];
  readonly pending: boolean;
  readonly failed: boolean;
  readonly retry: () => void;
}
export const ReportMenuNavigationContext = createContext<ReportMenuNavigation | null>(null);

export const isReportPath = (pathname: string) => /^\/reportes\/[^/]+$/.test(pathname);

/// A menu of the company in the side menu: a folder of forms (CM1), an area of reports, or both when they are called the same.
export interface OwnMenu {
  readonly label: string;
  readonly icon: string;
  readonly folder: FolderMenuSection | null;
  readonly reports: readonly ReportMenuLink[];
}

/// The folders in the order of the server, with each area in its place by name. An area called like a folder, whatever its
/// capitals and accents, is that same menu: whoever works in Depósito has a single «Depósito».
export function ownMenus(folders: readonly FolderMenuSection[], areas: readonly ReportMenuArea[], language: string): OwnMenu[] {
  const names = new Intl.Collator(language, { sensitivity: "base" });
  const menus: OwnMenu[] = folders.map(folder => ({ label: folder.label, icon: folder.icon, folder, reports: [] }));
  for (const area of areas) {
    const same = menus.findIndex(menu => names.compare(menu.label, area.label) === 0);
    const next = menus.findIndex(menu => names.compare(menu.label, area.label) > 0);
    if (same >= 0) menus[same] = { ...menus[same]!, reports: area.links };
    else menus.splice(next < 0 ? menus.length : next, 0, { label: area.label, icon: area.icon, folder: null, reports: area.links });
  }
  return menus;
}
