import { expect, test, type Page } from "@playwright/test";
import { appliedFilter, leaveFilters, openFilter, openFilters } from "./filters";

// AB-447 with the real route of Usuarios: the only bar of a listing. On a computer (FV1-A), a chip per filter that never grows with what is
// chosen; on the phone (FV2-A), one button next to the search, «Filtros y orden» over the whole screen and what is applied in one row that
// slides. Es/en at 1440, 390 and 320 px.
const copy = {
  es: { filters: "Filtros y orden", role: "Rol", status: "Estado", created: "Creado", anyRole: "Rol Cualquier rol", active: "Activos", search: "Buscar por correo, nombre o número",
    roles: ["Administrativo", "Compras", "Depósito y logística", "Encargado de sucursal", "User"], wide: "Rol: Administrativo, Compras y 3 más×", narrow: "Administrativo y 4 más×",
    row: "Rol Administrativo, Compras, Depósito y logística, Encargado de sucursal, User", more: "Más filtros", back: "Volver a los filtros", remove: "Quitar", clear: "Limpiar todo", done: "Listo", add: "Nuevo usuario" },
  en: { filters: "Filters and order", role: "Role", status: "Status", created: "Created", anyRole: "Role Any role", active: "Active", search: "Search by email, name or number",
    roles: ["Administrative", "Branch manager", "Help desk", "Purchasing", "User"], wide: "Role: Administrative, Branch manager and 3 more×", narrow: "Administrative and 4 more×",
    row: "Role Administrative, Branch manager, Help desk, Purchasing, User", more: "More filters", back: "Back to filters", remove: "Remove", clear: "Clear all", done: "Done", add: "New user" },
} as const;
type Lang = keyof typeof copy;

async function open(page: Page, lang: Lang, width: number, search = "") {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/usuarios" + search)}&scenario=users-filters&lang=${lang}`);
  await expect(page.getByRole("table").getByRole("row").nth(1)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const height = async (page: Page) => (await page.locator('[data-slot="filter-bar"]').boundingBox())!.height;
const noSideScroll = async (page: Page, width: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

for (const lang of ["es", "en"] as const) {
  const text = copy[lang];

  test(`a chip per filter that says the first two of many and does not grow in ${lang}`, async ({ page }) => {
    await open(page, lang, 1440);
    const roles = await openFilter(page, text.role);
    await roles.getByRole("option", { name: text.roles[1], exact: true }).click();
    await expect(appliedFilter(page, text.role).or(roles)).toBeVisible();
    for (const role of text.roles.filter((_, index) => index !== 1)) await roles.getByRole("option", { name: role, exact: true }).click();
    await expect(page).toHaveScreenshot(`filter-bar-list-${lang}-1440.png`);
    await leaveFilters(page);
    await (await openFilter(page, text.status)).getByRole("option", { name: text.active, exact: true }).click();
    await expect(appliedFilter(page, text.role)).toHaveText(text.wide);
    expect((await appliedFilter(page, text.role).boundingBox())!.height).toBeLessThanOrEqual(26);
    await noSideScroll(page, 1440);
    await expect(page).toHaveScreenshot(`filter-bar-applied-${lang}-1440.png`);
  });

  for (const width of [390, 320]) test(`one button next to the search, with the filters over the whole screen in ${lang} at ${width}px`, async ({ page }) => {
    await open(page, lang, width);
    const button = page.getByRole("button", { name: new RegExp("^" + text.filters) });
    const [searchBox, buttonBox] = [(await page.getByRole("searchbox", { name: text.search }).boundingBox())!, (await button.boundingBox())!];
    expect([buttonBox.width, buttonBox.height, searchBox.height]).toEqual([44, 44, 44]);
    expect(buttonBox.y).toBe(searchBox.y);
    await expect(page.getByRole("button", { name: text.add, exact: true })).toHaveAttribute("data-slot", "fab");
    await noSideScroll(page, width);
    await expect(page).toHaveScreenshot(`filter-bar-none-${lang}-${width}.png`);

    const sheet = await openFilters(page);
    await sheet.getByRole("button", { name: text.anyRole, exact: true }).click();
    const list = page.getByRole("dialog", { name: text.role, exact: true });
    for (const role of text.roles) await list.getByRole("option", { name: role, exact: true }).click();
    for (const option of await list.getByRole("option").all()) expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(list.getByRole("button", { name: text.remove, exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot(`filter-bar-list-${lang}-${width}.png`);

    await list.getByRole("button", { name: text.back, exact: true }).click();
    await expect(sheet.getByRole("button", { name: text.row, exact: true })).toBeFocused();
    await sheet.getByRole("button", { name: new RegExp(`^${text.status} `) }).click();
    await page.getByRole("option", { name: text.active, exact: true }).click();
    await expect(sheet.getByRole("button", { name: `${text.status} ${text.active}`, exact: true })).toBeFocused();
    await expect(sheet.getByRole("button", { name: text.clear, exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot(`filter-bar-sheet-${lang}-${width}.png`);
    await sheet.getByRole("button", { name: text.done, exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(button).toBeFocused();

    // What is applied stays in one row: the listing starts at the same height with five filters as with one.
    await expect(appliedFilter(page, text.role)).toHaveText(text.narrow);
    await noSideScroll(page, width);
    await expect(page).toHaveScreenshot(`filter-bar-applied-${lang}-${width}.png`);
    const withTwo = await height(page);
    await appliedFilter(page, text.role).getByRole("button").click();
    await expect(appliedFilter(page, text.role)).toHaveCount(0);
    expect(await height(page)).toBe(withTwo);
  });
}

// The router draws a listing again in a transition: with the processor busy, a touch arrives before the previous one is drawn, in the same
// filter and in another one. The touches go from inside the page: Playwright would wait for the screen between them.
for (const width of [1440, 390]) test(`keeps every quick choice with the processor slowed down at ${width}px`, async ({ page }) => {
  // Twenty times slower, it takes up to a minute on a computer that is running other tests.
  test.setTimeout(120_000);
  await open(page, "es", width, "?page=2");
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 20 });
  if (width < 640) await openFilters(page);
  await page.evaluate(async ({ phone, roles }) => {
    const turn = () => new Promise(resolve => setTimeout(resolve));
    const press = async (selector: string, text: string) => {
      const find = () => [...document.querySelectorAll<HTMLElement>(selector)].filter(element => element.textContent!.startsWith(text)).at(-1);
      while (!find()) await turn();
      find()!.click();
      await turn();
    };
    await press("button", "Rol");
    for (const role of roles) await press("[role=option]", role);
    if (phone) document.querySelector<HTMLElement>('[aria-label="Volver a los filtros"]')!.click();
    else document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await press("button", "Estado");
    await press("[role=option]", "Activos");
  }, { phone: width < 640, roles: ["Compras", "Mesa de ayuda", "User"] });
  await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await leaveFilters(page);
  await expect(appliedFilter(page, "Estado")).toBeVisible();
  await expect(appliedFilter(page, "Rol")).toHaveText(width < 640 ? "Compras y 2 más×" : "Rol: Compras, Mesa de ayuda, User×");
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(3);
});
