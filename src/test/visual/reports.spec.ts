import { expect, test, type Page } from "@playwright/test";
import { expectNoSideScroll } from "./chartGeometry";

// The screen of any report and «Exportar» (ADR 0055, XP1-A and XP2-A), with the invented sales of the backend's test report. Evidence
// es/en at 1440, 390 and 320 px, without golden: the captures go to test-results to compare them with the chosen boards.
const words = {
  es: { title: "Ventas", exporting: "Exportando…", action: "Exportar", dialog: "Exportar ventas", toPdf: "Exportar a PDF", toExcel: "Exportar a Excel", cancel: "Cancelar", share: "Compartir",
    file: "Archivo", rows: "Filas", perArticle: /^Una por artículo/, content: "Contenido de la vista previa", loading: "Armando la vista previa…", failed: "No pudimos armar la vista previa.", retry: "Reintentar",
    image: "Página 1 de Ventas", second: "Página 2 de 3", next: "Página siguiente", zoomIn: "Acercar", byCustomer: "Ventas por cliente ($)", none: "No hay ventas para exportar.",
    tooMany: "Podés exportar hasta 10.000 ventas. Acotá los filtros para continuar.", wait: /^Esperá \d+ segundos para volver a exportar\.$/ },
  en: { title: "Sales", exporting: "Exporting…", action: "Export", dialog: "Export sales", toPdf: "Export to PDF", toExcel: "Export to Excel", cancel: "Cancel", share: "Share",
    file: "File", rows: "Rows", perArticle: /^One per item/, content: "Preview content", loading: "Preparing the preview…", failed: "We could not prepare the preview.", retry: "Retry",
    image: "Page 1 of Sales", second: "Page 2 of 3", next: "Next page", zoomIn: "Zoom in", byCustomer: "Sales by customer ($)", none: "There are no sales to export.",
    tooMany: "You can export up to 10,000 sales. Narrow the filters to continue.", wait: /^Wait \d+ seconds to export again\.$/ },
} as const;
type Language = keyof typeof words;

// RS1-A (2026-12-24): a report with tabs, with the invented collections of the backend's other test report. Compared with its board, form A.
const tabbed = {
  es: { title: "Cobranzas", tabs: ["A cobrar", "Por cliente", "Cajas", "Recibos sin cargar (3)"], boxes: "Cajas", last: "missing", total: "Vencido $", months: "A cobrar por mes de vencimiento ($)", customers: "A cobrar por cliente ($)",
    names: ["Vencido", "Más adelante", "Sin fecha"], customer: "Taller Demo", record: "Factura F-2004 Vencido", what: "Factura", inside: "Recibos (6)", noData: "Sin dato", gone: "Este registro ya no está en la lista.", empty: "No hay facturas a cobrar.",
    refreshing: "Actualizando…", retry: "Reintentar", action: "Exportar" },
  en: { title: "Collections", tabs: ["To collect", "By customer", "Cash boxes", "Receipts not entered (3)"], boxes: "Cash boxes", last: "missing", total: "Overdue $", months: "To collect by due month ($)", customers: "To collect by customer ($)",
    names: ["Overdue", "Later", "No date"], customer: "Taller Demo", record: "Invoice F-2004 Overdue", what: "Invoice", inside: "Receipts (6)", noData: "No data", gone: "This record is no longer in the list.", empty: "There are no invoices to collect.",
    refreshing: "Refreshing…", retry: "Retry", action: "Export" },
} as const;
async function openTabbed(page: Page, language: Language, width: number, { scenario = "report", query = "" } = {}) {
  await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent(`/reportes/test-collections${query}`)}&scenario=${scenario}&lang=${language}`);
  // Behind an opened record, the title of the screen is out of reach.
  await expect(page.getByRole("heading", { level: 1, name: tabbed[language].title, includeHidden: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function open(page: Page, language: Language, width: number, scenario = "report") {
  await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=/reportes/test-sales&scenario=${scenario}&lang=${language}`);
  await expect(page.getByRole("heading", { level: 1, name: words[language].title })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function openDialog(page: Page, language: Language, width: number, scenario?: string) {
  await open(page, language, width, scenario);
  await page.getByRole("button", { name: words[language].action, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: words[language].dialog });
  await expect(dialog).toBeVisible();
  return dialog;
}
const evidence = (name: string) => ({ path: `test-results/reports/${name}.png` });
const height = async (locator: ReturnType<Page["getByRole"]>) => Math.round((await locator.boundingBox())!.height);

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  const text = words[language];
  test(`a report and its export ${language} at ${width}px`, async ({ page }) => {
    // The browsers of the phones hand files to another app; the one of the tests does not.
    await page.addInitScript(() => { Object.assign(navigator, { canShare: () => true, share: async () => {} }); });
    await open(page, language, width);
    const bars = page.getByRole("list", { name: text.byCustomer });
    await expect(bars.getByRole("listitem")).toHaveCount(8);
    // Every bar starts and ends at the same place, however long its number is.
    const tracks = await bars.locator("li [aria-hidden]").evaluateAll(items => items.map(item => { const { left, right } = item.getBoundingClientRect(); return `${Math.round(left)} ${Math.round(right)}`; }));
    expect(new Set(tracks).size, tracks.join(" | ")).toBe(1);
    await expectNoSideScroll(bars);
    await page.screenshot({ ...evidence(`screen-${language}-${width}`), fullPage: true });

    const exporting = page.getByRole("button", { name: text.action, exact: true });
    await exporting.click();
    const dialog = page.getByRole("dialog", { name: text.dialog });
    const sheet = dialog.getByRole("img", { name: text.image });
    await expect(sheet).toBeVisible();
    const content = dialog.getByRole("region", { name: text.content });
    // At 100% the sheet is whole in the width of its box; bigger, it scrolls inside it and never moves the dialog.
    expect(await content.evaluate(box => box.scrollWidth - box.clientWidth)).toBe(0);
    await page.screenshot(evidence(`dialog-pdf-${language}-${width}`));
    const before = (await dialog.boundingBox())!;
    await dialog.getByRole("button", { name: text.zoomIn }).click();
    expect(await content.evaluate(box => box.scrollWidth - box.clientWidth)).toBeGreaterThan(50);
    expect(await dialog.boundingBox()).toEqual(before);
    await dialog.getByRole("button", { name: text.next }).click();
    await expect(dialog.getByText(text.second)).toBeVisible();

    // On the phone every control is 44 px high; the PDF is shared or downloaded, and the Excel is only downloaded.
    if (width < 640) {
      for (const name of [text.share, text.toPdf, text.next, text.zoomIn]) expect(await height(dialog.getByRole("button", { name, exact: true })), name).toBeGreaterThanOrEqual(44);
    } else await expect(dialog.getByRole("button", { name: text.share })).toHaveCount(0);
    await dialog.getByRole("button", { name: new RegExp(`^${text.file} `) }).click();
    await page.getByRole("option", { name: "Excel" }).click();
    const rows = content.getByRole("table");
    await expect(rows.getByRole("columnheader")).toHaveCount(9);
    expect(await dialog.boundingBox()).toEqual(before);
    await page.screenshot(evidence(`dialog-excel-${language}-${width}`));
    await dialog.getByRole("button", { name: new RegExp(`^${text.rows} `) }).click();
    await page.getByRole("option", { name: text.perArticle }).click();
    await expect(rows.getByRole("columnheader")).not.toHaveCount(9);
    await page.screenshot(evidence(`dialog-excel-rows-${language}-${width}`));
    await expect(dialog.getByRole("button", { name: text.cancel })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(exporting).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
}

for (const [language, width] of [["es", 1440], ["en", 390]] as const) {
  const text = words[language];
  test(`the states of the export ${language} at ${width}px`, async ({ page }) => {
    // The box of the preview keeps its height while the sheet arrives, when it fails and when there is none.
    let dialog = await openDialog(page, language, width);
    await expect(dialog.getByRole("img", { name: text.image })).toBeVisible();
    const box = (await dialog.boundingBox())!;

    dialog = await openDialog(page, language, width, "report-preview-loading");
    await expect(dialog.getByRole("status").filter({ hasText: text.loading })).toBeVisible();
    expect(await dialog.boundingBox()).toEqual(box);
    await page.screenshot(evidence(`dialog-loading-${language}-${width}`));

    dialog = await openDialog(page, language, width, "report-preview-failed");
    await expect(dialog.getByText(text.failed)).toBeVisible();
    await expect(dialog.getByRole("button", { name: text.retry })).toBeVisible();
    expect(await dialog.boundingBox()).toEqual(box);
    await page.screenshot(evidence(`dialog-failed-${language}-${width}`));

    dialog = await openDialog(page, language, width, "report-many");
    await expect(dialog.getByRole("region", { name: text.content }).getByText(text.tooMany)).toBeVisible();
    await expect(dialog.getByRole("button", { name: text.toPdf })).toHaveAttribute("aria-disabled", "true");
    expect(await dialog.boundingBox()).toEqual(box);
    await page.screenshot(evidence(`dialog-many-${language}-${width}`));

    dialog = await openDialog(page, language, width, "report-exporting");
    await dialog.getByRole("button", { name: text.toPdf }).click();
    await expect(dialog.getByRole("button", { name: text.exporting })).toBeVisible();
    await page.screenshot(evidence(`dialog-exporting-${language}-${width}`));

    dialog = await openDialog(page, language, width, "report-wait");
    await dialog.getByRole("button", { name: text.toPdf }).click();
    await expect(dialog.getByRole("button", { name: text.toPdf })).toHaveAccessibleDescription(text.wait);
  });

  test(`a report that arrives, fails, is empty or cannot be exported ${language} at ${width}px`, async ({ page }) => {
    for (const scenario of ["report-loading", "report-failed", "report-readonly"]) {
      await open(page, language, width, scenario);
      if (scenario === "report-readonly") await expect(page.getByRole("button", { name: text.action, exact: true })).toHaveCount(0);
      if (scenario === "report-failed") await expect(page.getByRole("button", { name: text.retry })).toBeVisible();
      await page.screenshot({ ...evidence(`${scenario}-${language}-${width}`), fullPage: true });
    }
    await open(page, language, width, "report-empty");
    const exporting = page.getByRole("button", { name: text.action, exact: true });
    await expect(exporting).toHaveAccessibleDescription(text.none);
    // A tap on what is off says why.
    const { x, y, width: wide, height: tall } = (await exporting.boundingBox())!;
    await page.mouse.move(x + wide / 2, y + tall / 2);
    await expect(page.getByRole("tooltip", { name: text.none })).toBeVisible();
    await page.screenshot({ ...evidence(`report-empty-${language}-${width}`), fullPage: true });
  });
}

for (const language of ["es", "en"] as const) for (const width of [1440, 1280, 390, 320]) {
  const text = tabbed[language], phone = width < 640;
  test(`a report with tabs ${language} at ${width}px`, async ({ page }) => {
    await openTabbed(page, language, width);
    const months = page.getByRole("list", { name: text.months }), customers = page.getByRole("list", { name: text.customers });
    await expect(page.getByRole("tab")).toHaveText([...text.tabs]);
    for (const part of [page.getByRole("tablist"), months, customers]) await expectNoSideScroll(part);
    // What is not a date always has its name, and no name touches the one beside it.
    const named = await months.locator("xpath=following-sibling::div[1]").evaluate(axis => [...axis.children].filter(item => item.getClientRects().length > 0).map(item => {
      // Word by word: a name of two can take two lines.
      const text = document.createTreeWalker(item, NodeFilter.SHOW_TEXT).nextNode()!, words = [...text.textContent!.matchAll(/\S+/g)].map(({ index, 0: word }) => {
        const range = document.createRange(); range.setStart(text, index); range.setEnd(text, index + word.length); return range.getBoundingClientRect();
      });
      return { name: item.textContent!, left: Math.min(...words.map(word => word.left)), right: Math.max(...words.map(word => word.right)) };
    }));
    expect(named.map(({ name }) => name)).toEqual(expect.arrayContaining([...text.names]));
    for (const [index, { name, left }] of named.slice(1).entries()) expect(left - named[index]!.right, `${named[index]!.name} | ${name}`).toBeGreaterThan(2);
    if (!phone) {
      expect(named).toHaveLength(8);
      // Side by side, a chart is as tall as the other and fills its card.
      const [bars, rows] = [(await months.boundingBox())!, (await customers.boundingBox())!];
      expect(bars.y + bars.height).toBeLessThanOrEqual(rows.y + rows.height + 1);
      expect(rows.y + rows.height - (bars.y + bars.height)).toBeLessThan(40);
    } else for (const row of await customers.getByRole("button").all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.screenshot({ ...evidence(`tabs-${language}-${width}`), fullPage: true });

    // Touching a total marks it at once, and the bars of the others stay in sight and dimmed to go to them.
    await page.getByRole("button", { name: text.total }).click();
    await expect(page.getByRole("button", { name: text.total, pressed: true })).toBeVisible();
    await customers.getByRole("button", { name: text.customer }).click();
    await expect(customers.getByRole("button", { pressed: true })).toHaveCount(1);
    expect(await customers.locator("[data-dimmed]").count()).toBeGreaterThan(1);
    await expect(customers.getByRole("button", { name: text.customer })).toBeFocused();
    await page.screenshot({ ...evidence(`tabs-chosen-${language}-${width}`), fullPage: true });

    // A record opens on itself, whole, and gives the focus back to its row.
    const first = page.getByRole("link", { name: "F-2004" });
    await first.click();
    const dialog = page.getByRole("dialog", { name: text.record });
    await expect(dialog.getByRole("heading", { name: text.inside })).toBeVisible();
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    if (phone) expect(await dialog.evaluate(box => [box.clientWidth, box.clientHeight])).toEqual([width - 2, 842]);
    await page.screenshot(evidence(`tabs-record-${language}-${width}`));
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(first).toBeFocused();

    await page.getByRole("tab", { name: text.boxes }).click();
    await expect(page.getByText(text.noData)).toHaveCount(4);
    await expect(page.getByRole("tab", { name: text.boxes })).toBeInViewport({ ratio: 0.99 });
    await expectNoSideScroll(page.getByRole("tablist"));
    await page.screenshot({ ...evidence(`tabs-boxes-${language}-${width}`), fullPage: true });

    // The address opens any of them, and it is in sight although they do not all fit.
    await openTabbed(page, language, width, { query: `?tab=${text.last}` });
    await expect(page.getByRole("tab", { selected: true })).toHaveText(text.tabs[3]);
    await expect(page.getByRole("tab", { selected: true })).toBeInViewport({ ratio: 0.99 });
  });
}

for (const [language, width] of [["es", 1440], ["en", 390]] as const) {
  const text = tabbed[language];
  test(`the states of a report with tabs ${language} at ${width}px`, async ({ page }) => {
    // The cards keep their place while they arrive: with their titles, and as tall as what comes, within a line.
    await openTabbed(page, language, width);
    const charts = () => page.getByRole("region", { name: text.customers }).first().boundingBox();
    const arrived = (await charts())!;
    await openTabbed(page, language, width, { scenario: "report-loading" });
    await expect(page.getByRole("button", { name: text.refreshing })).toBeDisabled();
    const arriving = (await charts())!;
    if (width === 1440) expect(Math.abs(arriving.height - arrived.height)).toBeLessThan(40);
    await page.screenshot({ ...evidence(`tabs-loading-${language}-${width}`), fullPage: true });

    await openTabbed(page, language, width, { scenario: "report-failed" });
    await expect(page.getByRole("button", { name: text.retry })).toBeVisible();
    await page.screenshot({ ...evidence(`tabs-failed-${language}-${width}`), fullPage: true });

    await openTabbed(page, language, width, { scenario: "report-empty" });
    await expect(page.getByText(text.empty)).toBeVisible();
    await expect(page.getByRole("list", { name: text.months })).toHaveCount(0);
    await page.screenshot({ ...evidence(`tabs-empty-${language}-${width}`), fullPage: true });

    await openTabbed(page, language, width, { scenario: "report-readonly" });
    await expect(page.getByRole("button", { name: text.action, exact: true })).toHaveCount(0);

    await openTabbed(page, language, width, { scenario: "report-record-loading", query: "?record=F-2004" });
    await expect(page.getByRole("dialog", { name: text.what }).getByRole("status")).toBeVisible();
    await page.screenshot(evidence(`tabs-record-loading-${language}-${width}`));

    await openTabbed(page, language, width, { scenario: "report-record-gone", query: "?record=F-2004" });
    await expect(page.getByRole("dialog", { name: text.what }).getByText(text.gone)).toBeVisible();
    await page.screenshot(evidence(`tabs-record-gone-${language}-${width}`));
  });
}
