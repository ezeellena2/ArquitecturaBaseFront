import { expect, test, type Page } from "@playwright/test";

// Soporte (SO1, SO2, SO3 and SO5, boards chosen on 2026-11-29, and SO7-A, chosen on 2026-12-02, docs/design/soporte.md): «Mis
// pedidos» and «De todos» with their states and the dot of what is new, «Actualizar», the open request, the dialog «Nuevo pedido»
// and what happens on sending, in es/en at 1440, 390 and 320. The clock stays on 2026-12-01.
const words = {
  es: { title: "Soporte", menu: "Menú de Ana Pérez", newRequest: "Nuevo pedido", dialog: "Nuevo pedido al soporte", subject: "Título",
    what: "Qué pasó", send: "Enviar", cancel: "Cancelar", attach: "Adjuntar", requests: "Pedidos", emptyMine: "Todavía no le pediste nada al soporte",
    noMatches: "Ningún pedido coincide", loadFailed: "No pudimos cargar los pedidos", forbidden: "No tenés permiso",
    required: "Completá este dato.", sending: "Enviando…", sent: "Enviamos el pedido SOP-132.", wait: "Hiciste demasiados pedidos seguidos.",
    removeType: "Quitar el filtro Tipo", refresh: "Actualizar", refreshing: "Actualizando…", hasNews: "Con novedades",
    jiraDown: "No pudimos consultar al soporte: lo que ves puede no estar al día." },
  en: { title: "Support", menu: "Ana Pérez's menu", newRequest: "New request", dialog: "New request to the support", subject: "Title",
    what: "What happened", send: "Send", cancel: "Cancel", attach: "Attach", requests: "Requests", emptyMine: "You have not asked the support for anything yet",
    noMatches: "No request matches", loadFailed: "We could not load the requests", forbidden: "You don't have permission",
    required: "Fill in this field.", sending: "Sending…", sent: "We sent the request SOP-132.", wait: "You made too many requests in a row.",
    removeType: "Remove the Type filter", refresh: "Refresh", refreshing: "Refreshing…", hasNews: "With news",
    jiraDown: "We could not reach support: what you see may not be up to date." },
} as const;
type Language = keyof typeof words;
/// The scenes where the question to Jira of the opening never ends, or where there is no band: the others wait for it, so the
/// capture has «Actualizar» on and the list read again.
const unsettled = new Set(["helpdesk-loading", "helpdesk-denied", "helpdesk-refreshing"]);

/// Soporte in a scenario; `address` follows `/soporte`: the open request (`/<id>`) and the query string.
async function open(page: Page, language: Language, width: number, scenario = "helpdesk", address = "") {
  await page.clock.setFixedTime(new Date("2026-12-01T15:00:00Z"));
  await page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/soporte" + address)}&scenario=${scenario}&lang=${language}`);
  await page.getByRole("button", { name: words[language].menu, exact: true }).waitFor({ state: "visible" });
  await expect(page.getByRole("heading", { level: 1, name: words[language].title })).toBeVisible();
  if (!unsettled.has(scenario)) await expect(page.getByRole("button", { name: words[language].refresh, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/// A screenshot of the size the backend takes, drawn in the page: a band of the app and a box of color.
async function capture(page: Page, name: string, fill: string) {
  const base64 = await page.evaluate(async color => {
    const canvas = new OffscreenCanvas(320, 200);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f4f6f0"; context.fillRect(0, 0, 320, 200);
    context.fillStyle = "#24352b"; context.fillRect(0, 0, 320, 28);
    context.fillStyle = color; context.fillRect(40, 60, 240, 100);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, fill);
  return { name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

async function openDialog(page: Page, language: Language) {
  // The band's, which goes first.
  await page.getByRole("button", { name: words[language].newRequest, exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: words[language].dialog });
  await expect(dialog.getByLabel(words[language].subject, { exact: true })).toBeVisible();
  return dialog;
}

async function fill(page: Page, language: Language) {
  const dialog = page.getByRole("dialog", { name: words[language].dialog });
  await dialog.getByLabel(words[language].subject, { exact: true }).fill(language === "es" ? "El Excel de respuestas sale sin la columna de fotos" : "The responses spreadsheet comes without the photos column");
  await dialog.getByLabel(words[language].what, { exact: true }).fill(language === "es"
    ? "Bajo el Excel de «Visita» y la columna de fotos viene vacía, aunque las respuestas tienen fotos."
    : "I download the spreadsheet of «Visit» and the photos column is empty, although the responses have photos.");
  await page.locator('[role="dialog"] input[type="file"]').setInputFiles([await capture(page, "planilla.png", "#285a3d"), await capture(page, "respuesta.png", "#7a5c2e")]);
  await expect(dialog.getByRole("img", { name: "respuesta.png" })).toBeVisible();
  return dialog;
}

for (const language of ["es", "en"] as const) {
  const text = words[language];
  for (const width of [1440, 390, 320]) {
    test(`«Mis pedidos» in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      const table = page.getByRole("table");
      await expect(table.getByRole("cell", { name: "SOP-127" }).or(table.getByText("SOP-104"))).toBeVisible();
      // The dot of what is new, with its name for the reader, in the first column (SO7-A).
      await expect(table.getByRole("img", { name: text.hasNews })).toHaveCount(2);
      // The page never scrolls sideways; on the phone the table does, inside its box (SO5).
      expect(await fitsWidth(page)).toBe(true);
      if (width < 640) {
        const box = page.getByRole("region", { name: text.requests });
        expect(await box.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
      }
      await expect(page).toHaveScreenshot(`helpdesk-${language}-${width}.png`, { fullPage: true });
    });

    test(`the dialog «Nuevo pedido» with screenshots in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      await openDialog(page, language);
      const dialog = await fill(page, language);
      expect(await fitsWidth(page)).toBe(true);
      if (width < 640) {
        // Full screen, with Cancelar and Enviar at the foot and of the same width (SO5).
        const cancel = (await dialog.getByRole("button", { name: text.cancel, exact: true }).boundingBox())!;
        const send = (await dialog.getByRole("button", { name: text.send, exact: true }).boundingBox())!;
        expect(Math.abs(cancel.width - send.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(cancel.y - send.y)).toBeLessThanOrEqual(1);
        expect(cancel.y + cancel.height).toBeGreaterThan(900 - 80);
      }
      await expect(page).toHaveScreenshot(`helpdesk-dialog-${language}-${width}.png`);
    });
  }

  test(`«De todos» with filters and chips in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "helpdesk-all", "?scope=all&type=problem");
    await expect(page.getByRole("button", { name: text.removeType, exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Juan Gómez" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-all-filtered-${language}-1440.png`, { fullPage: true });
  });

  test(`«Actualizar», Jira without an answer and the open request in ${language}`, async ({ page }) => {
    // While Jira answers, «Actualizar» is off with its ring and the list kept is already in sight (SO7-A).
    await open(page, language, 1440, "helpdesk-refreshing");
    await expect(page.getByRole("button", { name: text.refreshing, exact: true })).toBeDisabled();
    await expect(page.getByRole("cell", { name: "SOP-104" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-refreshing-${language}-1440.png`, { fullPage: true });

    // Jira does not answer: the list stays as it was and the notice says so, with its code.
    await open(page, language, 1440, "helpdesk-jira-down");
    await expect(page.getByText(text.jiraDown)).toBeVisible();
    await expect(page.getByRole("cell", { name: "SOP-104" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-jira-down-${language}-1440.png`, { fullPage: true });

    // A request open: its row stays marked; its panel (SO6-A) is not there yet.
    await open(page, language, 1440, "helpdesk", "/0199c0de-0000-7000-8000-000000000004");
    await expect(page.getByRole("row", { selected: true })).toContainText("SOP-104");
    await expect(page).toHaveScreenshot(`helpdesk-open-${language}-1440.png`, { fullPage: true });
  });

  test(`the states of the list in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "helpdesk-loading");
    await expect(page.getByRole("status").filter({ hasText: language === "es" ? "Cargando" : "Loading" }).first()).toBeAttached();
    await expect(page).toHaveScreenshot(`helpdesk-loading-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-empty");
    await expect(page.getByRole("heading", { name: text.emptyMine })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-empty-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-all", "?scope=all&search=zzz");
    await expect(page.getByRole("heading", { name: text.noMatches })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-no-matches-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-error");
    await expect(page.getByRole("heading", { name: text.loadFailed })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-error-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-wait");
    await expect(page.getByRole("heading", { name: text.loadFailed })).toBeVisible();
    await expect(page.getByRole("button", { name: language === "es" ? "Reintentar" : "Retry", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveScreenshot(`helpdesk-wait-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-denied");
    await expect(page.getByRole("heading", { name: text.forbidden })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-denied-${language}-1440.png`, { fullPage: true });
  });

  test(`what happens on sending in ${language}`, async ({ page }) => {
    await open(page, language, 1440);
    // Sending, with what was written in sight.
    let answer: (status: number, body: unknown) => void = () => {};
    await page.route(url => url.pathname === "/api/helpdesk/requests", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const { status, body } = await new Promise<{ status: number; body: unknown }>(resolve => { answer = (status, body) => resolve({ status, body }); });
      await route.fulfill({ status, json: body });
    });
    let dialog = await openDialog(page, language);
    await dialog.getByRole("button", { name: text.send, exact: true }).click();
    await expect(dialog.getByText(text.required).first()).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-dialog-errors-${language}-1440.png`);
    await fill(page, language);
    await dialog.getByRole("button", { name: text.send, exact: true }).click();
    await expect(dialog.getByRole("button", { name: text.sending })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-dialog-sending-${language}-1440.png`);
    // Too many requests: «Enviar» waits, with the notice of the server.
    answer(429, { title: "Too many", status: 429, code: "Helpdesk.Request.TooMany", detail: text.wait, retryAfter: 600 });
    await expect(page.getByText(text.wait)).toBeVisible();
    await expect(dialog.getByRole("button", { name: text.send, exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveScreenshot(`helpdesk-dialog-wait-${language}-1440.png`);

    // Without the permission any more: the body of the dialog says so.
    await open(page, language, 1440);
    dialog = await openDialog(page, language);
    await fill(page, language);
    await dialog.getByRole("button", { name: text.send, exact: true }).click();
    answer(403, { title: "Forbidden", status: 403, code: "Authorization.Forbidden" });
    await expect(dialog.getByRole("heading", { name: text.forbidden })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-dialog-forbidden-${language}-1440.png`);

    // Saved, and Jira answered in time: the dialog closes with the number in the notice.
    await open(page, language, 1440);
    dialog = await openDialog(page, language);
    await fill(page, language);
    await dialog.getByRole("button", { name: text.send, exact: true }).click();
    answer(202, { id: "0199c0de-0000-7000-8000-000000000007", ticketKey: "SOP-132", type: "problem", title: "x", createdAtUtc: "2026-12-01T15:00:00Z", state: "received" });
    await expect(page.getByText(text.sent)).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
}
