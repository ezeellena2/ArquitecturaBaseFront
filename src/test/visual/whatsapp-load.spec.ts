import { expect, test, type Page } from "@playwright/test";
import { expectNoSideScroll } from "./chartGeometry";

// CC8-A (AB-338) in the operator's chat (`chatLoadFixtures`): the strip above the thread while the assistant attends and while a person
// does (with the tap that was only marked), «Ver la carga», the confirmation of «Descartar la carga» and the saved response on the tap
// that confirmed it. es/en at 1440, 390 and 320 px, without side scroll, with golden like the other scenes of the chat.
const words = {
  es: { history: "Historial de mensajes", inCourse: "Carga en curso: Reporte de incidencia", paused: "Carga en pausa: Reporte de incidencia", view: "Ver la carga",
    discard: "Descartar la carga", dialog: "Carga en curso · Reporte de incidencia", note: "Sólo la persona puede confirmarla. Descartarla no le manda nada.",
    ignored: "La carga está en pausa: no se guardó", saved: "Queda por aprobar", open: "Ver respuesta", photo: "Fotos" },
  en: { history: "Message history", inCourse: "Entry in progress: Incident report", paused: "Entry on hold: Incident report", view: "View entry",
    discard: "Discard entry", dialog: "Entry in progress · Incident report", note: "Only the person can confirm it. Discarding it sends them nothing.",
    ignored: "The entry is on hold: nothing was saved", saved: "Waiting for approval", open: "View response", photo: "Photos" },
} as const;
async function open(page: Page, language: "es" | "en", width: number, conversation: string) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.install({ time: new Date("2026-12-13T19:00:00Z") });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/whatsapp/chat?conversacion=" + conversation)}&scenario=chat-load&lang=${language}`);
  await expect(page.getByLabel(words[language].history, { exact: true }).getByRole("article").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
for (const language of ["es", "en"] as const)
  for (const width of [1440, 390, 320]) {
    const w = words[language];
    test(`chat load in course ${language} ${width}`, async ({ page }) => {
      await open(page, language, width, "chat-ana");
      const strip = page.getByRole("status").filter({ hasText: w.inCourse });
      await expect(strip).toBeVisible();
      await expect(strip.getByRole("button", { name: w.view, exact: true })).toBeVisible();
      await expect(strip.getByRole("button", { name: w.discard, exact: true })).toHaveCount(0);
      await expectNoSideScroll(strip);
      await expect(page).toHaveScreenshot(`whatsapp-load-course-${language}-${width}.png`, { fullPage: true });
    });
    test(`chat load paused ${language} ${width}`, async ({ page }) => {
      await open(page, language, width, "chat-juan");
      const strip = page.getByRole("status").filter({ hasText: w.paused });
      await expect(strip).toBeVisible();
      await expect(page.getByText(w.ignored, { exact: true })).toBeVisible();
      await expectNoSideScroll(strip);
      await expect(page).toHaveScreenshot(`whatsapp-load-paused-${language}-${width}.png`, { fullPage: true });
      const view = strip.getByRole("button", { name: w.view, exact: true });
      await view.click();
      const dialog = page.getByRole("dialog", { name: w.dialog, exact: true });
      await expect(dialog.getByText(w.photo, { exact: true })).toBeVisible();
      await expect(dialog.getByText(w.note, { exact: true })).toBeVisible();
      await expectNoSideScroll(dialog);
      await expect(page).toHaveScreenshot(`whatsapp-load-view-${language}-${width}.png`, { fullPage: true });
      await page.keyboard.press("Escape");
      await expect(view).toBeFocused();
      await strip.getByRole("button", { name: w.discard, exact: true }).click();
      const confirm = page.getByRole("dialog", { name: w.discard, exact: true });
      await expect(confirm).toBeVisible();
      await expectNoSideScroll(confirm);
      await expect(page).toHaveScreenshot(`whatsapp-load-discard-${language}-${width}.png`, { fullPage: true });
    });
    test(`chat load saved ${language} ${width}`, async ({ page }) => {
      await open(page, language, width, "chat-marta");
      await expect(page.getByText(w.saved, { exact: true })).toBeVisible();
      const link = page.getByRole("link", { name: w.open, exact: true });
      await expect(link).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: w.inCourse })).toHaveCount(0);
      await link.evaluate(node => node.scrollIntoView({ block: "center" }));
      await expect(page).toHaveScreenshot(`whatsapp-load-saved-${language}-${width}.png`, { fullPage: true });
    });
  }
