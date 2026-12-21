import { describe, expect, it } from "vitest";
import enCommon from "@/locales/en/common.json";
import esCommon from "@/locales/es/common.json";
import { isMenuIconName, menuIconGroups, menuIconNames, menuIcons, menuIconsOf } from "./menuIcons";

// IC2-A (2026-12-21): the icons of a menu are the server's list (BusinessFormFolder.MenuIcons), in its order, by trade.
describe("the icons of a menu", () => {
  it("keep the twelve of CM1 first and in their order, so a new folder starts with the same first free icon", () => {
    expect(menuIconNames.slice(0, 12)).toEqual(["folder", "truck", "package", "receipt", "users", "calendar", "clipboard", "chart", "wrench", "store", "leaf", "file"]);
    expect(menuIconNames).toHaveLength(204);
  });

  it("have distinct names the server can keep, each drawn and in exactly one trade", () => {
    expect(new Set(menuIconNames).size).toBe(menuIconNames.length);
    for (const name of menuIconNames) {
      expect(name).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(name.length).toBeLessThanOrEqual(16);
      expect(menuIcons[name]).toBeTypeOf("function");
      expect(isMenuIconName(name)).toBe(true);
    }
    expect(menuIconGroups.flatMap(group => menuIconsOf(group)).toSorted()).toEqual([...menuIconNames].toSorted());
    expect(menuIconsOf("farm")).toContain("tractor");
    expect(isMenuIconName("rocket")).toBe(false);
  });

  it("have a name and the words that find them in both languages, and so do their trades", () => {
    for (const common of [esCommon, enCommon]) {
      expect(Object.keys(common.menuIcons).toSorted()).toEqual([...menuIconNames].toSorted());
      expect(Object.keys(common.menuIconWords).toSorted()).toEqual([...menuIconNames].toSorted());
      expect(Object.keys(common.menuIconGroups).toSorted()).toEqual(["all", ...menuIconGroups].toSorted());
    }
    expect(new Set(Object.values(esCommon.menuIcons)).size).toBe(menuIconNames.length);
    expect(new Set(Object.values(enCommon.menuIcons)).size).toBe(menuIconNames.length);
  });
});
