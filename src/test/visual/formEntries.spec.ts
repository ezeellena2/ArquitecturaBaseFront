import { expect, test, type Page } from "@playwright/test";
import { responseFormId } from "../responseFixtures";
import { formEntryFixtureIds } from "./formEntryFixtures";

// Evidence of loading from the app (CW1-B to CW6-A), without goldens: each capture is compared with its board.
const open = (page: Page, screen: string, scenario: string, language: string) =>
  page.goto("/src/test/visual/index.html?screen=" + encodeURIComponent(screen) + "&scenario=" + scenario + "&lang=" + language);
const routePath = (page: Page) => page.evaluate(() => (window as unknown as { visualRouterLocation: { pathname: string } }).visualRouterLocation.pathname);

async function assertNoPageScroll(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
}

async function photo(page: Page, name: string, fill: string) {
  const base64 = await page.evaluate(async color => {
    const canvas = new OffscreenCanvas(320, 240);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#dfe8d9"; context.fillRect(0, 0, 320, 240);
    context.fillStyle = color; context.fillRect(60, 50, 200, 140);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 })).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, fill);
  return { name, mimeType: "image/jpeg", buffer: Buffer.from(base64, "base64") };
}

/** The send travels by XMLHttpRequest, outside the fetch double: the scene answers it here, after a moment of progress. */
async function answerSend(page: Page, number: string) {
  const sends: string[] = [];
  await page.route(url => url.pathname.startsWith("/api/forms/entries/"), async route => {
    if (route.request().method() !== "POST") return route.fallback();
    sends.push(route.request().url());
    await new Promise(resolve => setTimeout(resolve, 400));
    await route.fulfill({ json: { recordId: "0199a0c0-0000-7000-8000-000000000690", number, state: "Received", submittedAtUtc: "2026-10-30T13:52:00Z" } });
  });
  return sends;
}

const questionsPerRow = (page: Page) => page.locator("[data-entry-row]").evaluateAll(rows => rows.map(row => row.children.length));

async function assertControlsInsideRows(page: Page) {
  const outside = await page.locator("[data-entry-row]").evaluateAll(rows => rows.flatMap(row => {
    const bounds = row.getBoundingClientRect();
    return [...row.querySelectorAll("input:not([type=file]), textarea, select, button")].filter(control => control.getBoundingClientRect().right > bounds.right + 1)
      .map(control => control.getAttribute("aria-label") ?? control.id);
  }));
  expect(outside).toEqual([]);
}

/** What the breadcrumbs show: the displayed items, none squeezed to nothing, and the leaf whole inside the bar. */
async function shownCrumbs(page: Page, language: string) {
  return page.getByRole("navigation", { name: language === "en" ? "Breadcrumb" : "Migas de pan", exact: true }).locator("ol").evaluate(list => {
    const shown = [...list.children].filter(item => item.checkVisibility());
    const leaf = list.querySelector('[aria-current="page"]')!;
    return {
      items: shown.map(item => item.textContent!.trim()),
      squeezed: shown.filter(item => item.getBoundingClientRect().width < 1).length,
      leafCut: leaf.getBoundingClientRect().right > list.getBoundingClientRect().right + 1 || leaf.scrollWidth > leaf.clientWidth + 1,
    };
  });
}

/** A catalog question is the only piece to choose (DS1-A): a button named by its label and what it says, on the computer and the phone. */
const catalogField = (page: Page, label: string) => page.getByRole("button", { name: new RegExp("^" + label + " ") });

async function choose(page: Page, label: string, option: string) {
  await catalogField(page, label).click();
  await page.getByRole("listbox", { name: label }).getByRole("option").filter({ hasText: option }).first().click();
}

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("CW2-A to CW5 loading a visit " + language + " " + width, async ({ page }) => {
    const es = language === "es";
    const phone = width < 640;
    const branch = es ? "Sucursal" : "Branch";
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/formularios/" + formEntryFixtureIds.visit + "/cargar", "entries", language);
    await expect(page.getByRole("heading", { name: es ? "Nueva respuesta" : "New response", level: 1 })).toBeVisible();
    await expect(page.getByText(es ? "Solo las sucursales de tu zona, activas este año." : "Only the branches of your zone, active this year.")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await assertNoPageScroll(page, width);
    // CW16: the rows are built with the columns in use, so every visible row has its line. AR1-A: what has a single value
    // takes one column, so the branch, the service and the equipment fill a row. Since 2026-11-22 the service and the several tasks are the
    // only piece to choose, a column each; the tasks stay alone because the notes take the whole row.
    expect(await questionsPerRow(page)).toEqual(phone ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : [3, 3, 1, 1, 1]);
    await assertControlsInsideRows(page);
    await expect(catalogField(page, es ? "Tareas realizadas" : "Tasks done")).toBeVisible();
    // The response hangs from its form; with a header as narrow as a phone's, the breadcrumbs keep only the form and the leaf.
    const visit = es ? "Visita" : "Visit";
    const leaf = es ? "Nueva respuesta" : "New response";
    await expect.poll(() => shownCrumbs(page, language)).toEqual({ items: phone ? [visit, "/", leaf]
      : [es ? "Inicio" : "Home", "/", es ? "Gestión de formularios" : "Form management", "/", es ? "Formularios" : "Forms", "/", visit, "/", leaf], squeezed: 0, leafCut: false });
    await page.screenshot({ path: "test-results/form-entry-page-" + language + "-" + width + ".png", fullPage: true });

    const send = page.getByRole("button", { name: es ? "Enviar" : "Send", exact: true });
    await send.click();
    await expect(page.getByText(es ? "Elegí una opción." : "Choose an option.").first()).toBeVisible();
    await expect(catalogField(page, branch)).toBeFocused();
    await page.screenshot({ path: "test-results/form-entry-errors-" + language + "-" + width + ".png", fullPage: true });

    // CW3: the list is searched in the server, twenty at a time (R5); on the phone it opens full screen.
    // The list is the piece's popover on the computer and a dialog on the full screen of the phone.
    await catalogField(page, branch).click();
    const list = page.getByRole("dialog");
    await expect(list.getByText(es ? "58 opciones" : "58 options")).toBeVisible();
    await expect(list.getByRole("button", { name: es ? "Mostrar 20 más" : "Show 20 more" })).toBeVisible();
    await page.screenshot({ path: "test-results/form-entry-catalog-" + language + "-" + width + ".png" });
    await list.getByRole("option").filter({ hasText: es ? "Sucursal 2" : "Branch 2" }).first().click();
    await expect(list).toHaveCount(0);
    await choose(page, es ? "Servicio" : "Service", es ? "Instalación" : "Installation");
    await choose(page, es ? "Equipo" : "Equipment", "AC-2300");
    await page.getByLabel(es ? "Consumo" : "Consumption").fill(es ? "72,5" : "72.5");
    await page.getByLabel(es ? "Superficie" : "Surface").fill("120");
    await page.getByLabel(es ? "Fecha de la visita" : "Visit date").fill("2026-10-29");

    // CW4: the photos travel with the send; on the phone the camera comes first.
    if (phone) await expect(page.getByRole("button", { name: es ? "Tomar foto" : "Take a photo" })).toBeVisible();
    await page.locator('input[type="file"]:not([capture])').setInputFiles([await photo(page, "IMG_2231.jpg", "#285943"), await photo(page, "IMG_2232.jpg", "#7a5c2e")]);
    await expect(page.getByRole("img", { name: "IMG_2232.jpg" })).toBeVisible();
    await expect(page.getByText(es ? "2 de 3" : "2 of 3")).toBeVisible();
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-photos-" + language + "-" + width + ".png", fullPage: true });

    // CW5: the button says the progress, then what was sent.
    const sends = await answerSend(page, "VIS-000013");
    await send.click();
    await expect(page.getByRole("button", { name: es ? /^Enviando…/ : /^Sending…/ })).toBeVisible();
    await page.screenshot({ path: "test-results/form-entry-sending-" + language + "-" + width + ".png" });
    await expect(page.getByRole("heading", { name: "VIS-000013", level: 1 })).toBeVisible();
    await expect(page.getByText(es ? "Enviada" : "Sent", { exact: true })).toBeVisible();
    await expect(page.getByText(es ? "Recibida" : "Received", { exact: true })).toBeVisible();
    expect(sends).toHaveLength(1);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-sent-" + language + "-" + width + ".png", fullPage: true });
  });
}

for (const language of ["es", "en"] as const) {
  test("CW16 rows of two columns on a tablet " + language, async ({ page }) => {
    const es = language === "es";
    await page.setViewportSize({ width: 768, height: 1024 });
    await open(page, "/formularios/" + formEntryFixtureIds.visit + "/cargar", "entries", language);
    await expect(page.getByRole("heading", { name: es ? "Nueva respuesta" : "New response", level: 1 })).toBeVisible();
    await expect(page.getByText(es ? "Solo las sucursales de tu zona, activas este año." : "Only the branches of your zone, active this year.")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await assertNoPageScroll(page, 768);
    // With the forms panel open the zone is as narrow as a phone: one question per row and nothing out of its row.
    expect(await questionsPerRow(page)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1]);
    await assertControlsInsideRows(page);
    // The header is too: the breadcrumbs keep only the form and the leaf, with nothing empty or cut.
    const short = { items: [es ? "Visita" : "Visit", "/", es ? "Nueva respuesta" : "New response"], squeezed: 0, leafCut: false };
    await expect.poll(() => shownCrumbs(page, language)).toEqual(short);
    await page.screenshot({ path: "test-results/form-entry-page-" + language + "-768.png", fullPage: true });
    // Closing the panel leaves room for two: each question of a single value takes one, so they go in pairs (AR1-A); the
    // several tasks too, alone in their row before the notes.
    await page.getByRole("button", { name: es ? "Cerrar el panel Formularios" : "Close the Forms panel", exact: true }).click();
    await expect.poll(() => questionsPerRow(page)).toEqual([2, 2, 2, 1, 1, 1]);
    await assertControlsInsideRows(page);
    // The header is still under the phone's 40 rem, where the whole trail cuts the form's name.
    expect(await shownCrumbs(page, language)).toEqual(short);
    await page.screenshot({ path: "test-results/form-entry-page-" + language + "-768-two-columns.png", fullPage: true });
  });
}

for (const language of ["es", "en"] as const) for (const width of [1440, 390]) {
  test("CW2-A without the person's datum " + language + " " + width, async ({ page }) => {
    const es = language === "es";
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/formularios/" + formEntryFixtureIds.visit + "/cargar", "entries-missing-data", language);
    await expect(page.getByText(es ? "No podés enviar Visita: te falta el dato «Zona»."
      : "You cannot send Visit: your «Zone» is missing.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: es ? "Enviar" : "Send", exact: true })).toBeDisabled();
    await page.evaluate(() => document.fonts.ready);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-missing-data-" + language + "-" + width + ".png", fullPage: true });
  });
}

// Board AR2-A: the same box as the panel, before Cancelar and Enviar or, on the phone, at the fixed foot over Enviar. Checked,
// the form stays with the answers for the next one: the notice says the number and the focus goes back to the first question.
for (const language of ["es", "en"] as const) for (const width of [1440, 390]) {
  test("AR2-A keeps the answers for the next one on the page " + language + " " + width, async ({ page }) => {
    const es = language === "es";
    const branch = es ? "Sucursal" : "Branch";
    const keepLabel = es ? "Mantener las respuestas para la siguiente" : "Keep the answers for the next one";
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/formularios/" + formEntryFixtureIds.visit + "/cargar", "entries", language);
    await expect(page.getByRole("heading", { name: es ? "Nueva respuesta" : "New response", level: 1 })).toBeVisible();
    const keep = page.getByRole("checkbox", { name: keepLabel, exact: true });
    const send = page.getByRole("button", { name: es ? "Enviar" : "Send", exact: true });
    await expect(keep).toBeVisible();
    expect(await keep.evaluate((box, button) => !!(box.compareDocumentPosition(button!) & Node.DOCUMENT_POSITION_FOLLOWING), await send.elementHandle())).toBe(true);
    await choose(page, branch, es ? "Sucursal 2" : "Branch 2");
    await choose(page, es ? "Servicio" : "Service", es ? "Instalación" : "Installation");
    await choose(page, es ? "Equipo" : "Equipment", "AC-2300");
    await page.getByLabel(es ? "Consumo" : "Consumption").fill(es ? "72,5" : "72.5");
    await page.getByLabel(es ? "Superficie" : "Surface").fill("120");
    await page.getByLabel(es ? "Fecha de la visita" : "Visit date").fill("2026-10-29");
    // The label covers the checkbox row, as in CheckboxField.
    await page.getByText(keepLabel, { exact: true }).click();
    await expect(keep).toBeChecked();
    await page.evaluate(() => document.fonts.ready);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-keep-" + language + "-" + width + ".png" });
    const sends = await answerSend(page, "VIS-000014");
    await send.click();
    await expect(page.getByText(es ? "Se guardó VIS-000014" : "VIS-000014 was saved")).toBeVisible();
    await expect(page.getByRole("heading", { name: es ? "Nueva respuesta" : "New response", level: 1 })).toBeVisible();
    await expect(page.getByLabel(es ? "Consumo" : "Consumption")).toHaveValue(es ? "72,5" : "72.5");
    await expect(catalogField(page, branch)).toBeFocused();
    await expect(keep).toBeChecked();
    expect(sends).toHaveLength(1);
    await page.screenshot({ path: "test-results/form-entry-keep-saved-" + language + "-" + width + ".png" });
  });
}

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) for (const profile of ["create-only", "read-create"] as const) {
  test("CW1-B overview with «Cargar» " + profile + " " + language + " " + width, async ({ page }) => {
    const es = language === "es";
    const visit = es ? "Visita" : "Visit";
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/formularios", profile === "create-only" ? "entries-create-only" : "entries", language);
    await expect(page.getByRole("heading", { name: es ? "Formularios" : "Forms", level: 1, exact: true })).toBeVisible();
    const table = page.getByRole("table");
    // «Cargar» is an icon of the row, with its name in the tooltip and no text in the cell.
    const load = table.getByRole("link", { name: (es ? "Cargar " : "Load ") + visit, exact: true });
    await expect(load).toBeVisible();
    await expect(load).toHaveText("");
    await expect(table.getByRole("link", { name: visit, exact: true })).toBeVisible();
    if (profile === "create-only") {
      // Their own entries and the last one, and the name opens the sheet of their own (CW6-C, CW9).
      await expect(table.getByRole("columnheader", { name: es ? "Mis cargas" : "My entries", exact: true })).toBeVisible();
      await expect(table.getByRole("columnheader", { name: es ? "Mi última carga" : "My last entry", exact: true })).toBeVisible();
      // When their last entry arrived goes in its own column (UD1).
      await expect(table.getByRole("columnheader", { name: es ? "Recibida" : "Received", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: es ? /^Estado de los formularios / : /^Form status / })).toHaveCount(0);
    }
    await page.evaluate(() => document.fonts.ready);
    const area = page.locator('[data-slot="table-container"]');
    const bounds = (await area.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-overview-" + profile + "-" + language + "-" + width + ".png", fullPage: true });
    if (profile === "create-only") {
      if (width < 640) await area.evaluate(node => { node.scrollLeft = node.scrollWidth; });
      await load.click();
      await expect(page.getByRole("heading", { name: es ? "Nueva respuesta" : "New response", level: 1 })).toBeVisible();
      expect(await routePath(page)).toBe("/formularios/" + formEntryFixtureIds.visit + "/cargar");
    }
  });
}

for (const language of ["es", "en"] as const) {
  test("CW2-B loading next to the sheet " + language, async ({ page }) => {
    const es = language === "es";
    const amount = es ? "Importe" : "Amount";
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, "/formularios/" + responseFormId + "/respuestas", "responses-app", language);
    await expect(page.getByRole("link", { name: "TEST-000002", exact: true })).toBeVisible();
    await page.getByRole("button", { name: es ? "Agregar respuesta" : "Add response", exact: true }).click();
    const panel = page.getByRole("region", { name: es ? "Nueva respuesta de Informe de entregas" : "New response to Delivery report" });
    await expect(panel.getByLabel(amount)).toBeVisible();
    // Number and date stay narrow in the panel, as on the board (CW12): only the page's single column puts them across.
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    expect((await panel.getByLabel(amount).boundingBox())!.width).toBeLessThanOrEqual(37.5 / 4 * rem + 1);
    await expect(page.getByRole("link", { name: "TEST-000002", exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "test-results/form-entry-panel-" + language + "-1440.png" });
    await panel.getByRole("button", { name: es ? "Enviar" : "Send", exact: true }).click();
    await expect(panel.getByText(es ? "Completá esta respuesta." : "Fill in this answer.")).toBeVisible();
    await page.screenshot({ path: "test-results/form-entry-panel-errors-" + language + "-1440.png" });
    await panel.getByLabel(amount).fill("1250");
    // The label covers the checkbox row, as in CheckboxField.
    await panel.getByText(es ? "Mantener las respuestas para la siguiente" : "Keep the answers for the next one", { exact: true }).click();
    await expect(panel.getByRole("checkbox", { name: es ? "Mantener las respuestas para la siguiente" : "Keep the answers for the next one" })).toBeChecked();
    const sends = await answerSend(page, "TEST-000003");
    await panel.getByRole("button", { name: es ? "Enviar" : "Send", exact: true }).click();
    await expect(page.getByText(es ? "Se guardó TEST-000003" : "TEST-000003 was saved")).toBeVisible();
    await expect(page.getByText(es ? "Informe de entregas · Recibida" : "Delivery report · Received")).toBeVisible();
    expect(sends).toHaveLength(1);
    await expect(panel.getByLabel(amount)).toHaveValue("1250");
    await page.screenshot({ path: "test-results/form-entry-panel-saved-" + language + "-1440.png" });
  });
}

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("CW6-A sheet with the app channel " + language + " " + width, async ({ page }) => {
    const es = language === "es";
    const channel = es ? "Canal" : "Channel";
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/formularios/" + responseFormId + "/respuestas", "responses-app", language);
    await expect(page.getByRole("link", { name: "TEST-000002", exact: true })).toBeVisible();
    const table = page.getByRole("table", { includeHidden: true });
    await expect(table.getByRole("columnheader", { name: channel, exact: true })).toBeAttached();
    await expect(table.getByText("App", { exact: true })).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-sheet-" + language + "-" + width + ".png", fullPage: true });
    // DS1-A: «Canal» is the button of the bar of the only piece to choose, which opens its list (on the phone, on the whole screen).
    await page.getByRole("button", { name: channel + " " + (es ? "Todos los canales" : "All channels"), exact: true }).click();
    await page.getByRole("listbox", { name: channel, exact: true }).getByRole("option", { name: "App", exact: true }).click();
    await expect(page.getByRole("button", { name: (es ? "Quitar filtro: " : "Remove filter: ") + channel + ": App", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "TEST-000001", exact: true })).toHaveCount(0);
    await assertNoPageScroll(page, width);
    await page.screenshot({ path: "test-results/form-entry-sheet-app-" + language + "-" + width + ".png", fullPage: true });
    await page.getByRole("link", { name: "TEST-000002", exact: true }).click();
    // On the phone the full response keeps its activity folded, and each of its rows says the channel in its own column
    // (VF2-A); the quick view says it with who loaded it.
    const expand = page.getByRole("button", { name: es ? "Expandir actividad" : "Expand activity", exact: true });
    if (width < 640) {
      await expand.click();
      await expect(page.locator("[data-activity-row]").getByRole("definition").filter({ hasText: /^App$/ }).first()).toBeVisible();
    } else await expect(page.getByText(es ? /^En la app · / : /^In the app · /).first()).toBeVisible();
    await page.screenshot({ path: "test-results/form-entry-origin-" + language + "-" + width + ".png", fullPage: true });
  });
}
