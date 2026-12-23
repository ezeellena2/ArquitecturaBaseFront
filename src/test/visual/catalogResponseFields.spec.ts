import { expect, test } from "@playwright/test";
import { responseFormId } from "../responseFixtures";
import { leaveFilters } from "./filters";
import type { createResponseVisualFixtures } from "./responseFixtures";
import { expectCodesWhole, expectColumnLines, expectRightAligned } from "./tableColumns";

// Chosen CE5 through real routes; transport is synthetic and does not qualify Meta or persistence.
for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("CE5 captured catalog fields and visible export " + language + " " + width, async ({ page }, info) => {
    const label = (es: string, en: string) => language === "es" ? es : en;
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/src/test/visual/index.html?" + new URLSearchParams({ screen: "/formularios/" + responseFormId + "/respuestas", scenario: "responses-catalog-fields", lang: language }));
    await expect(page.getByRole("heading", { name: label("Pedir repuesto", "Request a spare part"), level: 1, exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (width < 768) {
      const navigation = page.getByRole("button", { name: label("Menú de navegación", "Navigation menu"), exact: true });
      if (await navigation.getAttribute("aria-expanded") === "true") await navigation.click();
    }
    const question = label("Proveedores a consultar", "Suppliers to contact");
    const zone = label("Zona", "Zone");
    const table = page.getByRole("table");
    await expect(table.getByRole("columnheader", { name: question + " · CUIT", exact: true })).toBeVisible();
    await expect(table.getByRole("columnheader", { name: question + " · " + zone, exact: true })).toHaveCount(0);
    await expect(table.getByText("30-71234567-8, 30-65432109-7", { exact: true })).toBeVisible();
    await expect(table.getByText(label("30, Contado", "30, Cash"), { exact: true })).toBeVisible();
    const extraHeader = table.getByRole("columnheader", { name: question + " · CUIT", exact: true });
    await expect(extraHeader.getByRole("button")).toHaveCount(0);
    // 2026-11-02: a code is not split at its hyphens. With a short header the column is as narrow as the code allows; here
    // the cell is narrowed by hand to show that each CUIT stays on one line while the list still wraps at its spaces.
    const cuit = table.getByRole("cell", { name: "30-71234567-8, 30-65432109-7", exact: true });
    await cuit.evaluate(node => { (node.firstElementChild as HTMLElement).style.maxWidth = "4rem"; });
    await expectCodesWhole(cuit);
    await cuit.evaluate(node => { (node.firstElementChild as HTMLElement).style.maxWidth = ""; });
    // A, 2026-11-02: the sheet draws a line between every two columns and puts its numbers to the right, a catalog's too.
    await expectColumnLines(table);
    for (const numeric of [table.getByRole("columnheader", { name: label("Importe", "Amount"), exact: true }),
      table.getByRole("columnheader", { name: question + " · " + label("Plazo de pago", "Payment terms"), exact: true }),
      table.getByRole("cell", { name: label("30, Contado", "30, Cash"), exact: true })]) await expectRightAligned(numeric);
    const tableContainer = page.locator('[data-slot="table-container"]').first();
    const box = (await tableContainer.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    if (width < 640) expect(await tableContainer.evaluate(node => node.scrollWidth)).toBeGreaterThan(await tableContainer.evaluate(node => node.clientWidth));
    await extraHeader.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("ce5-default-data-fields.png"), fullPage: true });

    // Zona, a filter field, starts hidden; showing it and hiding the question keeps one hidden.
    // DS1-A: «Columnas» is the only piece to choose several; each subcolumn says its question in grey and each mark applies at once.
    // On the phone it is a row of «Filtros y orden» (FV2-A).
    const phone = width < 640;
    const columns = page.getByRole("button", { name: phone ? label("Filtros y orden", "Filters and order") : label("Columnas · 1 oculta", "Columns · 1 hidden"), exact: true });
    await columns.focus(); await columns.press("Enter");
    if (phone) await page.getByRole("button", { name: new RegExp("^" + label("Columnas", "Columns") + " ") }).click();
    const list = page.getByRole("listbox", { name: label("Columnas", "Columns"), exact: true });
    await expect(list.getByRole("option", { name: zone + " · " + label("filtro", "filter"), exact: true })).toHaveAccessibleDescription(question);
    await list.getByRole("option", { name: zone + " · " + label("filtro", "filter"), exact: true }).click();
    await list.getByRole("option", { name: question, exact: true }).click();
    await leaveFilters(page);
    await expect(columns).toBeFocused();
    await expect(table.getByRole("columnheader", { name: question, exact: true })).toHaveCount(0);
    await expect(table.getByRole("columnheader", { name: question + " · " + zone, exact: true })).toBeVisible();
    await expect(table.getByText(label("Centro, Centro", "Center, Center"), { exact: true })).toBeVisible();
    await table.getByRole("columnheader", { name: question + " · " + zone, exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("ce5-filter-field-visible.png"), fullPage: true });
    const exportButton = page.getByRole("button", { name: label("Exportar a Excel", "Export to Excel"), exact: true });
    await exportButton.click();
    const dialog = page.getByRole("dialog", { name: label("Exportar respuestas a Excel", "Export responses to Excel"), exact: true });
    // «Columnas» is the only piece to choose (2026-11-22); its list goes outside the dialog.
    await dialog.getByRole("button", { name: new RegExp(label("^Columnas ", "^Columns ")) }).click();
    await page.getByRole("listbox", { name: label("Columnas", "Columns"), exact: true }).getByRole("option", { name: new RegExp(label("^Solo las visibles", "^Visible only")) }).click();
    const download = page.waitForEvent("download");
    await dialog.getByRole("button", { name: label("Exportar a Excel", "Export to Excel"), exact: true }).click();
    expect((await download).suggestedFilename()).toBe("E2.xlsx");
    await expect.poll(async () => page.evaluate(() => (globalThis as typeof globalThis & { responseFixtures: ReturnType<typeof createResponseVisualFixtures> }).responseFixtures.exports.length)).toBe(1);
    const exported = await page.evaluate(() => (globalThis as typeof globalThis & { responseFixtures: ReturnType<typeof createResponseVisualFixtures> }).responseFixtures.exports[0]);
    expect(exported).toMatchObject({ catalogFields: [
      { questionId: "0199a0c0-0000-7000-8000-000000000034", fieldId: "0199a0c0-0000-7000-8000-000000000301" },
      { questionId: "0199a0c0-0000-7000-8000-000000000034", fieldId: "0199a0c0-0000-7000-8000-000000000302" },
      { questionId: "0199a0c0-0000-7000-8000-000000000034", fieldId: "0199a0c0-0000-7000-8000-000000000303" },
    ] });
    expect((exported as { columns: string[] }).columns).not.toContain("0199a0c0-0000-7000-8000-000000000034");
    await tableContainer.evaluate(node => { node.scrollLeft = 0; });
    await page.getByRole("link", { name: "TEST-000002", exact: true }).click();
    const detail = page.getByRole("region", { name: label(width < 640 ? "Datos" : "Detalle de la respuesta", width < 640 ? "Data" : "Response details"), exact: true });
    // VF1-A: each datum of the options chosen is a field of its own, «Pregunta · Dato», by comma in the order of the options, and
    // the field that filters the list is not repeated.
    await expect(detail.getByRole("textbox", { name: question + " · CUIT", exact: true })).toHaveValue("30-71234567-8, 30-65432109-7");
    await expect(detail.getByRole("textbox", { name: question + " · " + zone, exact: true })).toHaveCount(0);
    await expect(detail.getByRole("textbox", { name: question + " · " + label("Plazo de pago", "Payment terms"), exact: true })).toHaveValue(label("30, Contado", "30, Cash"));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await page.screenshot({ path: info.outputPath("ce5-captured-detail.png"), fullPage: true });
  });
}
