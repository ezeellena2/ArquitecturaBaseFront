import { expect, it } from "vitest";
import type { FolderMenuSection } from "./folderMenuNavigation";
import { ownMenus, type ReportMenuArea } from "./reportMenuNavigation";

const folder = (label: string): FolderMenuSection => ({ id: label.toLowerCase(), label, icon: "📁", revision: 1, catalogCount: 0, links: [], groups: [] });
const area = (label: string, icon?: string): ReportMenuArea => ({ label, icon, links: [{ label: "Uno", to: `/reportes/${label.toLowerCase()}` }] });
const names = (folders: FolderMenuSection[], areas: ReportMenuArea[], language = "es") => ownMenus(folders, areas, language).map(menu => menu.label);

it("puts the areas among the folders by name and leaves the folders in the order of the server", () => {
  expect(names([folder("Compras"), folder("Repartos")], [area("Ventas"), area("Ábaco"), area("Depósito")])).toEqual(["Ábaco", "Compras", "Depósito", "Repartos", "Ventas"]);
  expect(names([folder("Repartos"), folder("Compras")], [])).toEqual(["Repartos", "Compras"]);
  expect(names([], [area("Ventas"), area("Caja")])).toEqual(["Caja", "Ventas"]);
});

it.each(["Depósito", "DEPOSITO", "depósito"])("is a single menu, the one of the folder, when both are called the same (%s)", label => {
  const [menu, ...others] = ownMenus([folder(label)], [area("Depósito", "📦")], "es");

  expect(others).toEqual([]);
  expect(menu).toEqual({ label, icon: "📁", folder: folder(label), reports: area("Depósito").links });
});

it("does not take one letter for another", () => {
  expect(names([folder("Caña")], [area("Cana")])).toEqual(["Cana", "Caña"]);
});
