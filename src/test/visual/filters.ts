import { expect, type Locator, type Page } from "@playwright/test";

const phone = (page: Page) => page.viewportSize()!.width < 640;

/** What can be filtered (AB-447): on a computer, the panel «Filtros» (PL1-A); on the phone, the rows of «Filtros y orden» (FV2-A). */
export async function openFilters(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: phone(page) ? /^(Filtros|Filters)( y orden| and order)?(,|$)/ : /^(Filtros|Filters)( \d+)?$/ }).click();
  const filters = page.getByRole("dialog", { name: /^(Filtros|Filters)/ });
  await expect(filters).toBeVisible();
  return filters;
}

/** The list of a filter that is in sight on a computer, which on the phone is one of the rows. */
export async function openFilter(page: Page, name: string): Promise<Locator> {
  const bar = phone(page) ? await openFilters(page) : page.locator('[data-slot="filter-bar"]').filter({ visible: true });
  await bar.getByRole("button", { name: new RegExp(`^${name} `) }).click();
  const list = page.getByRole("listbox", { name, exact: true });
  await expect(list).toBeVisible();
  return list;
}

/** Leaves the filters with what was chosen, which was applied at once: «Listo» on the phone, Escape for each thing open on a computer. */
export async function leaveFilters(page: Page): Promise<void> {
  const open = page.locator('[role="listbox"], [role="dialog"]').filter({ visible: true });
  if (phone(page)) await page.getByRole("button", { name: /^(Listo|Done)$/ }).click();
  else for (let left = await open.count(); left > 0; left--) await page.keyboard.press("Escape");
  await expect(open).toHaveCount(0);
}

/** What is applied, as its chip says it: with its ×, «Estado: Activos ×». */
export const appliedFilter = (page: Page, name: string): Locator =>
  page.getByRole("button", { name: new RegExp(`^(Quitar el filtro ${name}|Remove the ${name} filter)$`) }).locator("..");
