import { expect, test } from "@playwright/test";
import { responseFormId, responseRecordId } from "../responseFixtures";
import { leaveFilters, openFilters } from "./filters";

const root = `/formularios/${responseFormId}/respuestas`;
// Board RG4-A with UD4: the block in the sheet says how many items («3 ítems»), «Filtros» by any item, the quick view (D2)
// and the full page (DC1).
for (const language of ["es", "en"] as const)
  for (const width of [1440, 390, 320]) {
    test(`block of rows in the sheet, filters and the full page ${language} at ${width}px`, async ({ page }) => {
      const en = language === "en";
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/src/test/visual/index.html?screen=${root}&scenario=responses-rows&lang=${language}`);
      await expect(page.getByRole("link", { name: en ? /^\d+ items?$/ : /^\d+ ítems?$/ }).first()).toBeAttached();
      await expect(page.getByText("LAVANDINA 5 L, DETERGENTE 750 ML, RESMA A4 75 G")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page).toHaveScreenshot(`responses-rows-sheet-${language}-${width}.png`, { fullPage: true });

      const filters = await openFilters(page);
      await filters.getByRole("button", { name: en ? /^Quantity/ : /^Cantidad/ }).click();
      await expect(page.getByText(en ? "In any item of Items" : "En algún ítem de Artículos")).toBeVisible();
      await expect(page).toHaveScreenshot(`responses-rows-filters-${language}-${width}.png`);
      await leaveFilters(page);

      await page.goto(`/src/test/visual/index.html?screen=${root}/${responseRecordId}/completa&scenario=responses-rows&lang=${language}`);
      // VF1-A: the block reads as in the load, its table on a computer and a box per item on the phone, without actions.
      await expect(width < 640 ? page.getByRole("heading", { name: en ? "Item 3" : "Ítem 3", exact: true })
        : page.getByRole("region", { name: en ? "Items" : "Artículos", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page).toHaveScreenshot(`responses-rows-full-${language}-${width}.png`, { fullPage: true });
    });
  }
