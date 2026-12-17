import { test, expect } from "@playwright/test";

for (const language of ["es", "en"] as const) {
  for (const width of [1440, 390, 320]) {
    test(`OpenRouter public model search ${language} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-empty`);
      await page.getByRole("button", { name: language === "es" ? /^Proveedor / : /^Provider / }).click();
      await page.getByRole("option", { name: "OpenRouter", exact: true }).click();
      const model = page.getByRole("button", { name: language === "es" ? /^Modelo / : /^Model / });
      await model.click();
      await page.getByRole("combobox").fill("vendor/model-47");
      await expect(page.getByRole("option")).toHaveCount(6);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`ai-openrouter-${language}-${width}.png`, { fullPage: true });
      await page.getByRole("option", { name: "Fictional model 474", exact: true }).click();
      await expect(model).toHaveText(/Fictional model 474/);
      await expect(page.getByLabel(language === "es" ? "Clave de API" : "API key", { exact: true })).toHaveValue("");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
    test(`AI quota ${language} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-normal`);
      await expect(page.getByRole("heading", { name: language === "es" ? "Inteligencia artificial" : "Artificial intelligence", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const limits = page.getByRole("region", { name: language === "es" ? "Límites de uso" : "Usage limits" });
      const quota = limits.getByRole("spinbutton");
      await expect(quota).toHaveValue("17");
      await quota.fill("23");
      await quota.blur();
      await expect(limits).toHaveScreenshot(`ai-quota-${language}-${width}.png`);
      const save = page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true });
      await save.click();
      await expect(save).toBeDisabled();
      await expect(quota).toHaveValue("23");
      await limits.getByRole("button", { name: language === "es" ? /Restaurar/ : /Restore/ }).click();
      await save.click();
      await expect(save).toBeDisabled();
      await expect(quota).toHaveValue("17");
    });
    test(`AI configuration ${language} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-normal`);
      await expect(page.getByRole("heading", { name: language === "es" ? "Inteligencia artificial" : "Artificial intelligence", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // A model of the list is chosen in the Picker (DS1-A): its name and, in grey, its identifier; on the phone the list takes the screen.
      const modelLabel = language === "es" ? "Modelo" : "Model";
      const model = page.getByRole("button", { name: new RegExp(`^${modelLabel} `) });
      const chooseModel = async (name: string) => {
        await model.click();
        await page.getByRole("listbox", { name: modelLabel, exact: true }).getByRole("option", { name, exact: true }).click();
      };
      await expect(model).toHaveAccessibleName(`${modelLabel} Fictional model`);
      await chooseModel("Fictional next model");
      await expect(model).toHaveAccessibleName(`${modelLabel} Fictional next model`);
      await expect(page.getByText(language === "es" ? "95% de ahorro" : "95% savings", { exact: true })).toBeVisible();
      await expect(page.getByText(language === "es" ? "USD 0,0011" : "USD 0.0011", { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`ai-comparison-${language}-${width}.png`, { fullPage: true });
      await chooseModel("Fictional model");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`ai-${language}-${width}.png`, { fullPage: true });
      await page.getByRole("button", { name: language === "es" ? "Reemplazar clave" : "Replace key", exact: true }).click();
      const key = page.getByLabel(language === "es" ? "Nueva clave de API" : "New API key", { exact: true });
      await expect(key).toHaveAttribute("type", "password");
      await expect(key).toHaveValue("");
      await expect(key).toHaveAttribute("autocomplete", "new-password");
      await key.fill("fictional-private-key");
      // PM1-B (ADR 0046): the check uses the saved configuration, so with changes it waits for Save, with its reason.
      const check = page.getByRole("button", { name: language === "es" ? "Probar" : "Check", exact: true });
      await expect(check).toHaveAttribute("aria-disabled", "true");
      await page.getByRole("button", { name: language === "es" ? "Cargar modelos" : "Load models", exact: true }).click();
      await expect(model).toBeVisible();
      await model.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true }).click();
      await expect(key).toHaveCount(0);
      await expect(model).toHaveAccessibleName(`${modelLabel} Fictional next model`);
      await check.click();
      await expect(page.getByRole("button", { name: language === "es" ? "Probar de nuevo" : "Check again", exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: language === "es" ? "Prueba de la conexión" : "Connection check" })).toHaveScreenshot(`ai-check-${language}-${width}.png`);
    });
  }
  test(`AI empty connection does not prefill model or key ${language}`, async ({ page }) => {
    await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-empty`);
    const model = page.getByRole("textbox", { name: language === "es" ? "Modelo" : "Model", exact: true });
    const key = page.getByLabel(language === "es" ? "Clave de API" : "API key", { exact: true });
    await expect(model).toHaveValue("");
    await expect(key).toHaveValue("");
    await expect(key).toHaveAttribute("autocomplete", "new-password");
    await expect(page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: language === "es" ? "Probar" : "Check", exact: true })).toHaveAttribute("aria-disabled", "true");
  });
  // PM1-B: a compatible service with its URL and a check that failed at the tool call, explained beside its steps.
  for (const width of [1440, 390]) {
    test(`AI compatible service with a failed check ${language} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-compatible`);
      await expect(page.getByRole("textbox", { name: language === "es" ? "Dirección del servicio" : "Service address", exact: true })).toHaveValue("https://llm.example.com/v1");
      await expect(page.getByRole("alert").filter({ hasText: language === "es" ? "puede que no admita herramientas" : "it may not support tools" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`ai-compatible-${language}-${width}.png`, { fullPage: true });
    });
  }
  test(`AI uncertain save and read only ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-uncertain`);
    await page.getByRole("button", { name: language === "es" ? "Ingresar modelo manualmente" : "Enter model manually", exact: true }).click();
    const model = page.getByRole("textbox", { name: language === "es" ? "Modelo" : "Model", exact: true });
    await model.fill("fictional-next-model");
    await page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true }).click();
    await page.getByRole("button", { name: language === "es" ? "Consultar guardado" : "Check save", exact: true }).click();
    await expect(page.getByRole("button", { name: language === "es" ? "Guardar cambios" : "Save changes", exact: true })).toBeDisabled();
    await page.goto(`/src/test/visual/index.html?screen=/configuracion/ia&lang=${language}&scenario=ai-read`);
    await expect(model).toBeDisabled();
    await expect(page.getByRole("button", { name: language === "es" ? "Probar" : "Check", exact: true })).toHaveCount(0);
  });
}
