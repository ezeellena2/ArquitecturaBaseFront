import { expect, test } from "@playwright/test";

const labels = {
  es: { heading: "Tareas automáticas", task: "Actualización de catálogos de formularios", edit: "Editar", mode: "Modo Automático", frequency: "Frecuencia Horario original", run: "Ejecutar ahora", close: "Cerrar" },
  en: { heading: "Scheduled tasks", task: "Form catalog refresh", edit: "Edit", mode: "Mode Automatic", frequency: "Frequency Original schedule", run: "Run now", close: "Close" },
} as const;

for (const language of ["es", "en"] as const) {
  for (const width of [1440, 390, 320]) {
    test("the compact job list and editor follow the visual system at " + width + "px in " + language, async ({ page }, testInfo) => {
      const names = labels[language];
      await page.setViewportSize({ width, height: 900 });
      const parameters = new URLSearchParams({ screen: "/configuracion/tareas-automaticas", lang: language });
      await page.goto("/src/test/visual/index.html?" + parameters);
      await expect(page.getByRole("heading", { name: names.heading, exact: true })).toBeVisible();
      await expect(page.getByRole("row")).toHaveCount(12);
      await expect(page.getByRole("button", { name: names.run, exact: true })).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: testInfo.outputPath("tareas-listado-" + language + "-" + width + ".png") });
      const edit = page.getByRole("button", { name: names.edit + " " + names.task, exact: true });
      await edit.click();
      const dialog = page.getByRole("dialog", { name: names.task, exact: true });
      await expect(dialog.getByRole("button", { name: names.mode, exact: true })).toBeVisible();
      await expect(dialog.getByRole("button", { name: names.frequency, exact: true })).toBeVisible();
      await expect(dialog.getByRole("button", { name: names.run, exact: true })).toBeEnabled();
      const bounds = await dialog.boundingBox();
      expect(bounds).not.toBeNull();
      if (width < 640) expect(Math.abs(bounds!.width - width)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath("tareas-dialogo-" + language + "-" + width + ".png") });
      await dialog.getByRole("button", { name: names.close, exact: true }).click();
      await expect(edit).toBeFocused();
    });
  }
}
