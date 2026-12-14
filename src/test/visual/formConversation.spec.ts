import { expect, test, type Page } from "@playwright/test";
import { fixtureFormId } from "./formFixtures";

// Evidence of «Por WhatsApp, se completa» (CC1-A), without goldens: each capture is compared with the board CC1 of the separate
// canvas (docs/design/carga-conversacional.md).
type Language = "es" | "en";
const text = (language: Language, es: string, en: string) => language === "es" ? es : en;
const noPageScroll = async (page: Page, width: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("CC1-A the two ways of WhatsApp with what does not load by chatting " + language + " " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/src/test/visual/index.html?" + new URLSearchParams({ screen: "/formularios/" + fixtureFormId, scenario: "forms-conversation", lang: language }));
    await page.evaluate(() => document.fonts.ready);
    if (width < 768) {
      const menu = page.getByRole("button", { name: text(language, "Menú de navegación", "Navigation menu"), exact: true });
      if (await menu.getAttribute("aria-expanded") === "true") await menu.click();
    }
    const group = page.getByRole("group", { name: text(language, "Por WhatsApp, se completa", "On WhatsApp, it is completed"), exact: true });
    await expect(group.getByRole("checkbox")).toHaveCount(2);
    await expect(group.getByRole("status")).toBeVisible();
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-editor-" + language + "-" + width + ".png", fullPage: true });
  });
}
