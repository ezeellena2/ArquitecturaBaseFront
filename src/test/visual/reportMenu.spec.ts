import { expect, test, type Page } from "@playwright/test";

// RM1-C (2026-12-23): each report in the menu of its area, with the report of the example and more areas (`reportFixtures`, «report-menu*»):
// alone, together with the folder called the same, collapsed, while it is read and when it fails. Evidence es/en at 1440, 390 and
// 320 px, without golden: the captures go to test-results to compare them with the chosen board.
const texts = {
  es: { title: "Ventas", menu: "Navegación principal", drawer: "Menú de navegación", crumbs: "Migas de pan", collapse: "Contraer menú", area: "Comercial", others: "Reportes", shortages: "Faltantes", warehouse: "Depósito",
    menus: ["Comercial", "Compras", "Depósito", "Reportes"], reports: ["Cobranzas por vencer", "Comisiones", "Ventas"], together: ["Nota de pedido", "Visitas", "Cobranzas por vencer", "Comisiones", "Ventas", "Agregar formularios"],
    retry: "Reintentar", failed: "No pudimos cargar tu menú." },
  en: { title: "Sales", menu: "Main navigation", drawer: "Navigation menu", crumbs: "Breadcrumb", collapse: "Collapse menu", area: "Sales team", others: "Reports", shortages: "Shortages", warehouse: "Warehouse",
    menus: ["Purchases", "Reports", "Sales team", "Warehouse"], reports: ["Commissions", "Sales", "Upcoming collections"], together: ["Order", "Visits", "Commissions", "Sales", "Upcoming collections", "Add forms"],
    retry: "Retry", failed: "We couldn't load your menu." },
} as const;

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) test.describe(`the reports in the menu in ${language} at ${width}px`, () => {
  const text = texts[language], mobile = width < 768;
  test.use({ viewport: { width, height: mobile ? 844 : 900 }, hasTouch: mobile });

  async function open(page: Page, scenario: string) {
    await page.goto(`/src/test/visual/index.html?screen=/reportes/test-sales&scenario=${scenario}&lang=${language}`);
    await expect(page.getByRole("heading", { level: 1, name: text.title })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (mobile) {
      await page.getByRole("button", { name: text.drawer, exact: true }).click();
      await expect.poll(() => page.locator("aside").evaluate(element => element.getBoundingClientRect().left)).toBe(0);
    }
    return page.getByRole("navigation", { name: text.menu, exact: true });
  }
  const shot = async (page: Page, name: string) => {
    await page.waitForFunction(() => document.getAnimations().every(animation => !(animation instanceof CSSTransition) || animation.playState !== "running"));
    await page.screenshot({ path: `test-results/visual/report-menu-${name}-${language}-${width}.png` });
  };
  /// What an area has: its panel on the desktop, its group of the drawer on the phone.
  const contents = (page: Page, menu: ReturnType<Page["getByRole"]>) => mobile ? menu.locator("ul ul").filter({ hasText: text.title }) : page.getByRole("navigation", { name: text.area, exact: true });
  const names = (part: ReturnType<Page["getByRole"]>) => part.locator("a, button").evaluateAll(elements => elements.map(element => element.textContent!.replace(/^\p{Extended_Pictographic}\uFE0F?/u, "").trim()).filter(Boolean));

  test("each area is a menu by name, with the open report marked and named by the breadcrumbs", async ({ page }) => {
    const menu = await open(page, "report-menu");
    const area = contents(page, menu);

    await expect(area.getByRole("link", { name: text.title, exact: true })).toHaveAttribute("aria-current", "page");
    expect(await names(area)).toEqual([...text.reports]);
    const listed = await names(menu);
    expect(text.menus.map(name => listed.indexOf(name))).toEqual([...text.menus].map(name => listed.indexOf(name)).sort((a, b) => a - b));
    expect(text.menus.every(name => listed.includes(name))).toBe(true);
    await expect(page.getByRole("navigation", { name: text.crumbs, exact: true }).getByRole("listitem")).toHaveText([/./, text.area, text.title]);
    // Every name is whole in its row, and the screen does not scroll sideways.
    expect(await area.locator("a > span").evaluateAll(labels => labels.filter(label => label.scrollWidth > label.clientWidth + 1).map(label => label.textContent))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    await shot(page, "areas");

    await menu.getByRole("button", { name: text.warehouse, exact: true }).click();
    const opened = mobile ? menu : page.getByRole("navigation", { name: text.warehouse, exact: true });
    await expect(opened.getByRole("link", { name: text.shortages, exact: true })).toBeVisible();
    await expect(opened.getByRole("link", { name: text.title, exact: true })).toHaveCount(0);
  });

  test("with a folder called the same it is a single menu: its forms, its subfolders and the reports", async ({ page }) => {
    const menu = await open(page, "report-menu-folder");

    await expect(menu.getByRole("button", { name: text.area, exact: true })).toHaveCount(1);
    expect((await names(contents(page, menu))).filter(name => (text.together as readonly string[]).includes(name))).toEqual([...text.together]);
    await shot(page, "folder");
  });

  test("while it is read the screen is already in its place, and when it fails it says so", async ({ page }) => {
    const left = () => page.getByRole("heading", { level: 1 }).evaluate(title => Math.round(title.getBoundingClientRect().left));
    let menu = await open(page, "report-menu");
    const place = await left();

    menu = await open(page, "report-menu-loading");
    await expect(menu.getByRole("button", { name: text.area, exact: true })).toHaveCount(0);
    expect(await left()).toBe(place);
    await shot(page, "loading");

    menu = await open(page, "report-menu-failed");
    await expect(menu.getByText(text.failed)).toBeVisible();
    await expect(menu.getByRole("button", { name: text.retry })).toBeVisible();
    await shot(page, "failed");
  });

  if (!mobile) test("collapsed, each area keeps its icon and its name in the tooltip", async ({ page }) => {
    const menu = await open(page, "report-menu");
    await menu.getByRole("button", { name: text.collapse }).click();

    await menu.getByRole("button", { name: text.warehouse, exact: true }).hover();
    await expect(page.getByRole("tooltip", { name: text.warehouse })).toBeVisible();
    await shot(page, "collapsed");
  });
});
