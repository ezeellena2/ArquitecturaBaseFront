import { expect, test } from "@playwright/test";

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test("automatic form messages and record privacy " + language + " at " + width, async ({ page }) => {
    const en = language === "en";
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/src/test/visual/index.html?screen=/whatsapp/chat&scenario=forms-chat-actions&lang=" + language);
    await page.getByRole("button", { name: "Juan Gómez", exact: true }).click();
    const history = page.getByLabel(en ? "Message history" : "Historial de mensajes");
    const receipt = history.getByText(en ? "VIS-000024 was approved. Here is your receipt."
      : "Se aprobó VIS-000024. Acá tenés tu comprobante.", { exact: true });
    const actions = history.getByText(en ? "Form action" : "Acción del formulario", { exact: true });
    await expect(receipt).toBeVisible();
    await expect(actions).toHaveCount(4);
    await expect(history.getByText(en ? "Automatic ·" : "Automático ·", { exact: true })).toHaveCount(4);
    await expect(page.getByRole("button", { name: en ? "Use this text in the draft" : "Usar este texto en el borrador", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: en ? "I checked WhatsApp" : "Ya revisé el WhatsApp", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: "test-results/form-actions-" + language + "-" + width + ".png", fullPage: true });
    await page.evaluate(() => {
      const { chatFormsFixture, emitVisualLiveNotice } = window as unknown as {
        chatFormsFixture: { contact: { id: string }; revokeValues: () => void };
        emitVisualLiveNotice: (type: string, id: string) => void;
      };
      chatFormsFixture.revokeValues();
      emitVisualLiveNotice("whatsapp.chat", chatFormsFixture.contact.id);
    });
    await expect(receipt).toHaveCount(0);
    await expect(actions).toHaveCount(4);
  });
}
