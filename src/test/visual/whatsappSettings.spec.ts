import { expect, test, type Page } from "@playwright/test";

// Configuración › WhatsApp (RC3-A, board confirmed on 2026-11-22): the three values in es/en at 1440, 390 and 320; the list of the
// countries with a new one and the notice of its cost, on the desktop and on the phone; and the comparison after another
// administrator saved first.
const words = {
  es: { title: "WhatsApp", countries: "Países que reciben códigos", search: "Buscar en Países que reciben códigos", brazil: "Brasil", done: "Listo (3)",
    cost: "Los códigos a números de Brasil se pagan con la tarifa de Meta para ese país.", days: "Conservar el contenido de los mensajes", save: "Guardar cambios",
    review: "Revisar valores actuales", comparison: "Revisar cambios", menu: "Menú de Ana Pérez", forms: "Formularios enviados",
    discard: "Descartar", connection: "Conexión", connected: "Conectado", unconfigured: "Sin configurar", degraded: "Con problemas",
    check: "Volver a comprobar", checking: "Comprobando…", retry: "Reintentar", wait: /Podés volver a comprobar en \d+ segundos\./,
    tokenExpired: "Meta lo rechazó: venció el 05/12/2026", templateMissing: "No está en Meta",
    phoneRow: "Número conectado", webhookRow: "Webhook en Meta", phoneIssue: "El número no está disponible en Meta.",
    webhookIssue: "Falta configurar el webhook de esta app en Meta.",
    unavailable: "No pudimos consultar a Meta", previous: "Seguís viendo la comprobación anterior.", loading: "Cargando la conexión…",
    initialError: "No pudimos comprobar la conexión", initialNotice: "No pudimos leer la conexión", forbidden: /No tenés permiso/ },
  en: { title: "WhatsApp", countries: "Countries that receive codes", search: "Search in Countries that receive codes", brazil: "Brazil", done: "Done (3)",
    cost: "Codes to numbers of Brazil are paid at Meta's rate for that country.", days: "Keep the content of the messages", save: "Save changes",
    review: "Review current values", comparison: "Review changes", menu: "Ana Pérez's menu", forms: "Sent forms",
    discard: "Discard", connection: "Connection", connected: "Connected", unconfigured: "Not configured", degraded: "Has issues",
    check: "Check again", checking: "Checking…", retry: "Retry", wait: /You can check again in \d+ seconds\./,
    tokenExpired: "Meta rejected it: it expired on 12/05/2026", templateMissing: "Missing in Meta",
    phoneRow: "Connected number", webhookRow: "Webhook in Meta", phoneIssue: "The number is unavailable in Meta.",
    webhookIssue: "Set up this app's webhook in Meta.",
    unavailable: "We couldn't reach Meta", previous: "You're seeing the previous check.", loading: "Loading the connection…",
    initialError: "We couldn't check the connection", initialNotice: "We couldn't read the connection", forbidden: /You don't have permission/ },
} as const;

async function open(page: Page, language: "es" | "en", width: number, scenario = "whatsapp-settings") {
  await page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/configuracion/whatsapp")}&scenario=${scenario}&lang=${language}`);
  await page.getByRole("button", { name: words[language].menu, exact: true }).waitFor({ state: "visible" });
  await expect(page.getByRole("heading", { level: 1, name: words[language].title })).toBeVisible();
  if (scenario !== "whatsapp-settings-connection-forbidden") await expect(page.getByRole("spinbutton", { name: words[language].days })).toHaveValue("90");
  if (!["loading", "unconfigured", "degraded", "phone-and-webhook", "initial-error", "forbidden"].some(state => scenario === `whatsapp-settings-connection-${state}`)) {
    await expect(page.getByRole("region", { name: words[language].connection }).getByRole("status")).toHaveText(words[language].connected);
  }
  await page.evaluate(() => document.fonts.ready);
}
const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const releaseCheck = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("test:whatsapp-connection:release")));

for (const language of ["es", "en"] as const) {
  const text = words[language];
  for (const width of [1440, 390, 320]) {
    test(`WhatsApp settings in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      await expect(page.getByRole("button", { name: new RegExp("^" + text.countries) })).toBeVisible();
      const zone = page.getByRole("region", { name: text.connection });
      await expect(zone.locator("dl > div[data-slot=data-list-row]")).toHaveCount(11);
      if (width < 640) {
        const discard = (await page.getByRole("button", { name: text.discard, exact: true }).boundingBox())!;
        const save = (await page.getByRole("button", { name: text.save, exact: true }).boundingBox())!;
        const check = (await zone.getByRole("button", { name: text.check, exact: true }).boundingBox())!;
        const heading = (await zone.getByRole("heading", { name: text.connection }).boundingBox())!;
        expect(discard.height).toBe(44);
        expect(save.height).toBe(44);
        expect(check.height).toBe(44);
        expect(discard.width).toBeCloseTo(save.width, 0);
        expect(discard.y).toBe(save.y);
        expect(check.y).toBeGreaterThanOrEqual(heading.y + heading.height);
        const checkBand = (await zone.getByRole("heading", { name: text.connection }).locator("../..").boundingBox())!;
        expect(check.width).toBeCloseTo(checkBand.width - 32, 0);
      }
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`whatsapp-settings-${language}-${width}.png`, { fullPage: true });
    });
  }

  for (const width of [1440, 390]) {
    test(`a new country says its cost in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      await page.getByRole("button", { name: new RegExp("^" + text.countries) }).click();
      await page.getByRole("combobox", { name: text.search }).fill(text.brazil.slice(0, 3));
      await page.getByRole("option", { name: text.brazil, exact: true }).click();
      // On the phone the list takes the screen and the choice is applied with «Listo»; on the desktop, at once.
      if (width < 768) {
        await expect(page.getByRole("button", { name: text.done, exact: true })).toBeVisible();
        expect(await fitsWidth(page)).toBe(true);
        await expect(page).toHaveScreenshot(`whatsapp-settings-countries-${language}-${width}.png`);
        await page.getByRole("button", { name: text.done, exact: true }).click();
      }
      await expect(page.getByText(text.cost, { exact: true })).toBeVisible();
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`whatsapp-settings-country-cost-${language}-${width}.png`);
    });
  }

  test(`a conflict compares the values in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "whatsapp-settings-conflict");
    const days = page.getByRole("spinbutton", { name: text.days });
    await days.fill("30");
    await page.getByRole("button", { name: text.save, exact: true }).click();
    // The notice of the conflict has the same action: the one of the band is in the page.
    await page.getByRole("main").getByRole("button", { name: text.review, exact: true }).click();
    await expect(page.getByRole("region", { name: text.comparison })).toBeVisible();
    await expect(page).toHaveScreenshot(`whatsapp-settings-conflict-${language}-1440.png`, { fullPage: true });
  });

  for (const state of ["unconfigured", "degraded"] as const) {
    test(`WhatsApp connection is ${state} in ${language}`, async ({ page }) => {
      await open(page, language, 1440, `whatsapp-settings-connection-${state}`);
      const zone = page.getByRole("region", { name: text.connection });
      await expect(zone.getByRole("status")).toHaveText(text[state]);
      if (state === "degraded") {
        await expect(zone.getByText(text.tokenExpired, { exact: true })).toBeVisible();
        await expect(zone.getByText(text.templateMissing, { exact: true })).toBeVisible();
      }
      await expect(page).toHaveScreenshot(`whatsapp-settings-${state}-${language}-1440.png`, { fullPage: true });
    });
  }

  test(`WhatsApp connection shows confirmed phone and webhook problems in ${language} at 320px`, async ({ page }) => {
    await open(page, language, 320, "whatsapp-settings-connection-phone-and-webhook");
    const zone = page.getByRole("region", { name: text.connection });
    const forms = page.getByRole("region", { name: text.forms });
    await expect(zone.getByRole("status", { name: text.loading })).toBeVisible();
    const loadingY = (await forms.boundingBox())!.y;
    await releaseCheck(page);
    await expect(zone.getByRole("status")).toHaveText(text.degraded);
    const rows = zone.locator("[data-slot=data-list-row]");
    await expect(rows.filter({ has: page.getByText(text.phoneRow, { exact: true }) })).toContainText(text.phoneIssue);
    await expect(rows.filter({ has: page.getByText(text.webhookRow, { exact: true }) })).toContainText(text.webhookIssue);
    expect((await forms.boundingBox())!.y).toBeCloseTo(loadingY, 0);
    expect(await fitsWidth(page)).toBe(true);
    await expect(page).toHaveScreenshot(`whatsapp-settings-phone-and-webhook-${language}-320.png`, { fullPage: true });
  });

  test(`WhatsApp connection keeps its rows while checking and when Meta fails in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "whatsapp-settings-connection-refresh");
    const zone = page.getByRole("region", { name: text.connection });
    const number = zone.getByText("+54 9 351 555-0100");
    const check = zone.getByRole("button", { name: text.check, exact: true });
    const days = page.getByRole("spinbutton", { name: text.days });
    await days.fill("30");
    await check.focus();
    await page.keyboard.press("Enter");
    await expect(zone.getByRole("button", { name: text.checking })).toBeDisabled();
    await expect(zone.locator("dl")).toHaveAttribute("aria-busy", "true");
    await expect(number).toBeVisible();
    await expect(page).toHaveScreenshot(`whatsapp-settings-checking-${language}-1440.png`);
    await releaseCheck(page);
    await expect(page.getByText(text.unavailable, { exact: true })).toBeVisible();
    await expect(page.getByText(text.previous, { exact: true })).toBeVisible();
    await expect(number).toBeVisible();
    await expect(days).toHaveValue("30");
    await expect(page).toHaveScreenshot(`whatsapp-settings-meta-unavailable-${language}-1440.png`);
    await page.getByRole("button", { name: text.retry, exact: true }).click();
    await expect(check).toBeEnabled();
    await expect(page.getByText(text.unavailable, { exact: true })).toBeHidden();
  });

  test(`WhatsApp connection exposes a 429 reason to keyboard and pointer in ${language}`, async ({ page }, testInfo) => {
    await open(page, language, 320, "whatsapp-settings-connection-wait");
    const zone = page.getByRole("region", { name: text.connection });
    const check = zone.getByRole("button", { name: text.check, exact: true });
    await check.focus();
    await page.keyboard.press("Enter");
    await expect(check).toHaveAttribute("aria-disabled", "true");
    await expect(check).toHaveAccessibleDescription(text.wait);
    await check.focus();
    await expect(check).toBeFocused();
    const tooltip = page.getByRole("tooltip", { name: text.wait });
    await expect(tooltip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(check).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await check.locator("..").hover();
    await expect(tooltip).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`whatsapp-settings-wait-${language}-320.png`) });
  });

  for (const width of [1440, 390, 320]) {
    test(`WhatsApp connection reserves room for its eleven rows while loading in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width, "whatsapp-settings-connection-loading");
      const zone = page.getByRole("region", { name: text.connection });
      const forms = page.getByRole("region", { name: text.forms });
      await expect(zone.getByRole("status", { name: text.loading })).toBeVisible();
      await expect(zone.getByRole("button", { name: text.check, exact: true })).toBeDisabled();
      const rows = zone.locator("dl > div[data-slot=data-list-row]");
      await expect(rows).toHaveCount(11);
      const formerY = (await forms.boundingBox())!.y;
      const loadingHeights = await rows.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height));
      if (width === 1440) await expect(page).toHaveScreenshot(`whatsapp-settings-loading-${language}-1440.png`);
      await releaseCheck(page);
      await expect(zone.getByRole("status")).toHaveText(text.connected);
      expect(await rows.evaluateAll(elements => elements.map(element => element.getBoundingClientRect().height))).toEqual(loadingHeights);
      expect((await forms.boundingBox())!.y).toBeCloseTo(formerY, 0);
    });
  }

  test(`WhatsApp settings remain editable when the first check fails in ${language}`, async ({ page }) => {
    await open(page, language, 390, "whatsapp-settings-connection-initial-error");
    const zone = page.getByRole("region", { name: text.connection });
    await expect(zone.getByRole("heading", { name: text.initialError })).toBeVisible();
    await expect(page.getByText(text.initialNotice, { exact: true })).toBeVisible();
    await page.getByRole("spinbutton", { name: text.days }).fill("30");
    await expect(page.getByRole("button", { name: text.save, exact: true })).toBeEnabled();
    expect(await fitsWidth(page)).toBe(true);
    await page.evaluate(() => document.querySelector("main")?.scrollTo(0, 0));
    await expect(page).toHaveScreenshot(`whatsapp-settings-initial-error-${language}-390.png`);
    await zone.getByRole("button", { name: text.retry, exact: true }).click();
    await expect(zone.getByRole("status")).toHaveText(text.connected);
  });

  test(`WhatsApp settings need the management permission in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "whatsapp-settings-connection-forbidden");
    await expect(page.getByRole("heading", { name: text.forbidden })).toBeVisible();
    await expect(page.getByRole("region", { name: text.connection })).toHaveCount(0);
    await expect(page).toHaveScreenshot(`whatsapp-settings-forbidden-${language}-1440.png`);
  });
}
