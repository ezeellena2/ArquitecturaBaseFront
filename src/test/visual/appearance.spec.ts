import { expect, test } from "@playwright/test";

for (const language of ["es", "en"]) {
  for (const width of [1440, 390, 320]) {
    test(`appearance fits and saves at ${width}px in ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/src/test/visual/index.html?screen=/configuracion/apariencia&lang=${language}`);
      const input = page.getByLabel(language === "es" ? "Botones y enlaces" : "Buttons and links", { exact: true });
      await expect(input).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await expect(page).toHaveScreenshot(`appearance-${language}-${width}.png`, { fullPage: true });
      await input.fill("#335f85");
      expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("");
      await page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true }).click();
      await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("#335f85");
      await page.getByRole("button", { name: language === "es" ? "Restaurar los iniciales" : "Restore the initial ones" }).click();
      await expect(input).toHaveValue("#285a3d");
      const preview = page.getByRole("region", { name: language === "es" ? "Vista previa" : "Preview" });
      await expect(preview.getByRole("button", { name: language === "es" ? "Nuevo usuario" : "New user" })).toHaveCSS("background-color", "rgb(40, 90, 61)");
      await page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true }).click();
      await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--primary"))).toBe("");
    });
  }
}

test("custom colors keep dark row identities and light action groups readable", async ({ page }) => {
  await page.goto("/src/test/visual/index.html?screen=/usuarios&scenario=dark-palette");
  const row = page.getByRole("row").nth(2);
  await expect(row).toBeVisible();
  const identity = row.locator("span.truncate").first();
  expect(await identity.evaluate(element => getComputedStyle(element).color)).toBe("rgb(255, 255, 255)");
  expect(await row.evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(0, 0, 0)");
  const action = row.getByRole("button", { name: /Editar/ });
  expect(await action.evaluate(element => getComputedStyle(element).color)).toBe("rgb(72, 89, 77)");
  await action.focus();
  await expect(page.getByRole("tooltip")).toBeVisible();
  expect(await page.getByRole("tooltip").evaluate(element => getComputedStyle(element).color)).toBe("rgb(255, 255, 255)");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Guardar", exact: true })).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "Agregar número", exact: true })).toBeVisible();
  expect(await dialog.evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(255, 255, 255)");
  await expect(page).toHaveScreenshot("appearance-dark-table.png", { fullPage: true });
});

// ME1-A, ME3-B and ME4: the shell of an installation with its logo, its accent on the current item and its font; the sign-in with
// the logo. A generic brand: the product never carries a client's.
for (const width of [1440, 390]) {
  test(`a brand puts its logo, its accent and its font on the shell at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/src/test/visual/index.html?screen=/usuarios&scenario=brand-logo&lang=es");
    await expect(page.getByRole("heading", { level: 1, name: "Usuarios" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (width >= 1024) await expect(page.getByRole("link", { name: "Marca Demo, ir al inicio" })).toBeVisible();
    await expect.poll(() => page.title()).toBe("Usuarios · Marca Demo");
    if (width >= 1024) {
      const current = page.getByRole("button", { name: "Administración", exact: true });
      await expect(current).toHaveCSS("color", "rgb(232, 163, 61)");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page).toHaveScreenshot(`brand-users-${width}.png`, { fullPage: true });
  });
}

// ME10: the own pieces of a brand open their groups, say «Propio» and paint the panel and the secondary button of the shell.
test("own pieces open their groups and paint the shell", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/src/test/visual/index.html?screen=/configuracion/apariencia&scenario=brand-logo&lang=es");
  await expect(page.getByRole("button", { name: "Ocultar Menú y panel" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: "Mostrar Campos y filtros" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("row", { name: /Fondo del panel/ })).toContainText("Propio");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--color-subnav-surface"))).toBe("#FBF9F4");
  const preview = page.getByRole("region", { name: "Vista previa" });
  await expect(preview.getByRole("button", { name: "Exportar" })).toHaveCSS("background-color", "rgb(246, 242, 233)");
  await expect(page.getByRole("region", { name: "Colores por pieza" })).toHaveScreenshot("appearance-pieces.png");
  await expect(preview).toHaveScreenshot("appearance-pieces-preview.png");
});
