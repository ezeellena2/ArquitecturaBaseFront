import { expect, test, type Page } from "@playwright/test";
import { fixtureFormId } from "./formFixtures";

// Evidence of «Por WhatsApp, se completa» (CC1-A), without goldens: each capture is compared with the board CC1 of the separate
// canvas (docs/design/carga-conversacional.md).
type Language = "es" | "en";
const text = (language: Language, es: string, en: string) => language === "es" ? es : en;
const noPageScroll = async (page: Page, width: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

async function open(page: Page, language: Language, width: number, scenario: string) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/src/test/visual/index.html?" + new URLSearchParams({ screen: "/formularios/" + fixtureFormId, scenario, lang: language }));
  await page.evaluate(() => document.fonts.ready);
  if (width < 768) {
    const menu = page.getByRole("button", { name: text(language, "Menú de navegación", "Navigation menu"), exact: true });
    if (await menu.getAttribute("aria-expanded") === "true") await menu.click();
  }
  return page.getByRole("group", { name: text(language, "Por WhatsApp, se completa", "On WhatsApp, it is completed"), exact: true });
}
const publish = (page: Page, language: Language, form: boolean) => page.getByRole("button", { name: form ? text(language, "Publicar en WhatsApp", "Publish on WhatsApp") : text(language, "Publicar", "Publish"), exact: true });

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("CC1-A the two ways of WhatsApp with what does not load by chatting " + language + " " + width, async ({ page }) => {
    const group = await open(page, language, width, "forms-conversation");
    await expect(group.getByRole("checkbox")).toHaveCount(2);
    await expect(group.getByRole("status")).toBeVisible();
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-editor-" + language + "-" + width + ".png", fullPage: true });
    await publish(page, language, true).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(text(language, "En la app y por WhatsApp", "In the app and on WhatsApp"), { exact: true })).toBeVisible();
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-publish-both-" + language + "-" + width + ".png", fullPage: true });
  });

  test("CC1-A the conversation alone, published at once " + language + " " + width, async ({ page }) => {
    const group = await open(page, language, width, "forms-conversation-only");
    await expect(group.getByRole("checkbox", { checked: true })).toHaveCount(1);
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-only-" + language + "-" + width + ".png", fullPage: true });
    await publish(page, language, false).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(text(language, "Se publica enseguida: la conversación no espera a Meta.", "It publishes at once: chatting does not wait for Meta."), { exact: true })).toBeVisible();
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-publish-only-" + language + "-" + width + ".png", fullPage: true });
  });

  test("CC1-A with neither checked, saving asks for at least one " + language + " " + width, async ({ page }) => {
    const group = await open(page, language, width, "forms-conversation-only");
    // The label covers its box (CheckboxField), so the click goes to the label.
    await group.getByText(text(language, "Conversando con el asistente", "Chatting with the assistant"), { exact: true }).click();
    await page.getByRole("button", { name: text(language, "Guardar borrador", "Save draft"), exact: true }).click();
    await expect(group.getByRole("alert")).toHaveText(text(language, "Marcá al menos una.", "Check at least one."));
    await noPageScroll(page, width);
    await page.screenshot({ path: "test-results/cc1-none-" + language + "-" + width + ".png", fullPage: true });
  });
}
