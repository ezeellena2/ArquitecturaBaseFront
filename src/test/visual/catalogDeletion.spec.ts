import { expect, test, type Locator, type Page } from "@playwright/test";
import { visualCatalogId } from "./catalogFixtures";

async function assertContained(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  await expect(page.getByText(/Algo salió mal|Something went wrong/)).toHaveCount(0);
}

async function openActionsMenu(page: Page, english: boolean) {
  const trigger = page.getByRole("button", { name: english ? "Catalog actions" : "Acciones del catálogo", exact: true });
  await trigger.focus();
  await trigger.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  return { trigger, menu };
}

async function clickCenter(page: Page, target: Locator) {
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

for (const language of ["es", "en"] as const) for (const width of [1440, 390, 320]) {
  test(`BC1-A catalog deletion scenes ${language} ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const english = language === "en";
    const catalogName = english ? "Customers" : "Clientes";
    const deleteLabel = english ? "Delete" : "Borrar";
    const deleteNamed = english ? "Delete Customers" : "Borrar Clientes";
    const dialogTitle = english ? "Delete “Customers”?" : "¿Borrar «Clientes»?";
    const confirmLabel = english ? "Delete catalog" : "Borrar catálogo";
    const inUseReason = english
      ? "It can't be deleted: “Customer visit” uses it (2 versions and 14 responses). You can deactivate it."
      : "No se puede borrar: lo usa «Visita a clientes» (2 versiones y 14 respuestas). Podés darlo de baja.";
    const raceMessage = english
      ? "It can no longer be deleted: “Visit request” started using it in the meantime. You can deactivate it."
      : "Ya no se puede borrar: mientras tanto lo empezó a usar «Pedido de visita». Podés darlo de baja.";

    const enter = async (screen: string, scenario: string) => {
      await page.goto("/src/test/visual/index.html?" + new URLSearchParams({ screen, lang: language, scenario }));
      await page.getByRole("heading", {
        level: 1,
        name: screen === "/catalogos" ? (english ? "Catalogs" : "Catálogos") : catalogName,
        exact: true,
      }).waitFor();
      await page.evaluate(() => document.fonts.ready);
    };

    // 1 & 2 · Editor unused: «Borrar» in ⋮ and confirmation dialog «¿Borrar «Clientes»?»
    await enter("/catalogos/" + visualCatalogId, "catalogs-delete-unused");
    {
      const { trigger, menu } = await openActionsMenu(page, english);
      const item = menu.getByRole("menuitem", { name: deleteLabel, exact: true });
      await expect(item).toHaveAttribute("data-variant", "destructive");
      await expect(menu.getByRole("separator")).toHaveCount(1);
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-1-menu.png"), fullPage: true });

      await item.click();
      const dialog = page.getByRole("dialog", { name: dialogTitle, exact: true });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(
        english
          ? "It will be deleted with its 3 options. No form, response, rule, other catalog or person data has used it. This cannot be undone."
          : "Se borra con sus 3 opciones. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
        { exact: true },
      )).toBeVisible();
      await expect(dialog.getByRole("button", { name: confirmLabel, exact: true })).toBeEnabled();
      if (width < 640) {
        const bounds = (await dialog.boundingBox())!;
        expect(bounds).toMatchObject({ x: 0, y: 0, width, height: 900 });
      }
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-2-confirm.png"), fullPage: true });
      await dialog.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }

    // 3 · Editor in use: «Borrar» disabled with tooltip reason
    await enter("/catalogos/" + visualCatalogId, "catalogs-delete-in-use");
    {
      const { menu } = await openActionsMenu(page, english);
      const item = menu.getByRole("menuitem", { name: deleteLabel, exact: true });
      await expect(item).toHaveAttribute("aria-disabled", "true");
      await clickCenter(page, item);
      await expect(page.getByRole("tooltip")).toHaveText(inUseReason);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-3-menu-in-use.png"), fullPage: true });
      await page.keyboard.press("Escape");
    }

    // 4 · Editor race: 409 InUse inside the open dialog in red, «Borrar catálogo» disabled
    await enter("/catalogos/" + visualCatalogId, "catalogs-delete-race");
    {
      const { menu } = await openActionsMenu(page, english);
      await menu.getByRole("menuitem", { name: deleteLabel, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: dialogTitle, exact: true });
      await dialog.getByRole("button", { name: confirmLabel, exact: true }).click();
      await expect(dialog.getByRole("alert")).toHaveText(raceMessage);
      await expect(dialog.getByRole("button", { name: confirmLabel, exact: true })).toBeDisabled();
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-4-dialog-409.png"), fullPage: true });
      await dialog.getByRole("button", { name: english ? "Cancel" : "Cancelar", exact: true }).click();
      await expect(dialog).toHaveCount(0);
    }

    // 6 · List in use: trash icon disabled with tooltip reason
    await enter("/catalogos", "catalogs-delete-in-use");
    {
      const area = page.locator('[data-slot="table-container"]');
      await area.evaluate(node => { node.scrollLeft = node.scrollWidth; });
      const trash = page.getByRole("button", { name: deleteNamed, exact: true });
      await expect(trash).toHaveAttribute("aria-disabled", "true");
      await clickCenter(page, trash);
      await expect(page.getByRole("tooltip")).toHaveText(inUseReason);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-6-list-in-use.png"), fullPage: true });
    }

    // 5 · List unused: trash icon with «Borrar» tooltip, and deleting removes the row with toast
    await enter("/catalogos", "catalogs-delete-unused");
    {
      const area = page.locator('[data-slot="table-container"]');
      await area.evaluate(node => { node.scrollLeft = node.scrollWidth; });
      const trash = page.getByRole("button", { name: deleteNamed, exact: true });
      await expect(trash).toBeEnabled();
      await trash.hover();
      await expect(page.getByRole("tooltip")).toHaveText(deleteLabel);
      await assertContained(page, width);
      await page.screenshot({ path: info.outputPath("bc1a-5-list-unused.png"), fullPage: true });

      await trash.click();
      const dialog = page.getByRole("dialog", { name: dialogTitle, exact: true });
      await dialog.getByRole("button", { name: confirmLabel, exact: true }).click();
      await expect(page.getByText(
        english ? "We deleted the “Customers” catalog." : "Borramos el catálogo «Clientes».",
        { exact: true },
      )).toBeVisible();
      await expect(page.getByText(english ? "No catalogs yet." : "Todavía no hay catálogos.", { exact: true })).toBeVisible();
    }
  });
}
