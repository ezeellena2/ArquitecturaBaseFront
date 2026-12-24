import { expect, test, type Page } from "@playwright/test";
import { mcpExampleId } from "../fixtures/mcp";

const copy = {
  es: {
    list: "Conexiones MCP", name: "Informes", add: "Agregar conexión", authentication: "Autenticación",
    bearer: "Token Bearer", header: "Encabezado personalizado", headerName: "Nombre del encabezado", headerValue: "Valor del encabezado",
    actions: "Acciones", more: "Más acciones de la conexión", edit: "Editar conexión",
    discover: "Descubrir herramientas", discovering: "Descubriendo…", timeout: "Venció el tiempo de espera de 10 segundos.",
    retry: "Reintentar", quota: "Ya hay 4 herramientas activas", activate: "Configurar y habilitar list_reports",
    review: "Revisar el cambio de count_reports", enable: "Habilitar", approve: "Aprobar y habilitar",
    description: "Descripción para el asistente", draft: "Muestra los informes públicos por período.",
    conflict: "Otro administrador cambió esta herramienta", removed: "Quitado", loading: "Cargando…",
    empty: "Todavía no hay conexiones MCP", undiscovered: "Todavía no se descubrieron herramientas",
    loadError: "No pudimos cargar las conexiones", denied: "No tenés permiso", absent: "No encontramos esta página", crumbs: "Migas de pan",
  },
  en: {
    list: "MCP connections", name: "Reports", add: "Add connection", authentication: "Authentication",
    bearer: "Bearer token", header: "Custom header", headerName: "Header name", headerValue: "Header value",
    actions: "Actions", more: "More connection actions", edit: "Edit connection",
    discover: "Discover tools", discovering: "Discovering…", timeout: "The 10-second timeout expired.",
    retry: "Retry", quota: "There are already 4 active tools", activate: "Configure and enable list_reports",
    review: "Review change to count_reports", enable: "Enable", approve: "Approve and enable",
    description: "Description for the assistant", draft: "Shows the public reports for the given period.",
    conflict: "Another administrator changed this tool", removed: "Removed", loading: "Loading…",
    empty: "No MCP connections yet", undiscovered: "No tools discovered yet",
    loadError: "Could not load the connections", denied: "You don't have permission", absent: "We couldn't find this page", crumbs: "Breadcrumb",
  },
} as const;
type Language = keyof typeof copy;

async function open(page: Page, language: Language, scenario = "mcp-default", detail = false, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  const screen = encodeURIComponent("/configuracion/mcp" + (detail ? "/" + mcpExampleId : ""));
  await page.goto(`/src/test/visual/index.html?screen=${screen}&scenario=${scenario}&lang=${language}`);
  await expect(page.getByRole("heading", { level: 1, name: scenario === "mcp-absent" ? copy[language].absent
    : detail && scenario !== "mcp-denied" ? copy[language].name : copy[language].list })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

function capture(page: Page, scene: string, language: Language, width = 1440) {
  return expect(page).toHaveScreenshot(`mcp-${scene}-${language}-${width}.png`);
}

for (const language of ["es", "en"] as const) {
  const label = copy[language];
  for (const width of [1440, 390, 320]) {
    test(`MC1 connects list and detail in ${language} at ${width}`, async ({ page }) => {
      await open(page, language, "mcp-default", false, width);
      const main = page.getByRole("main");
      const name = main.getByRole("link", { name: label.name, exact: true });
      await expect(name).toBeVisible();
      if (width < 640) await expect(main.getByRole("button", { name: label.add })).toHaveAttribute("data-slot", "fab");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await capture(page, "list", language, width);
      await name.click();
      await expect(main.getByRole("heading", { name: label.name, level: 1 })).toBeVisible();
      const crumbs = page.getByRole("navigation", { name: label.crumbs });
      await expect(crumbs.getByRole("link", { name: label.list })).toBeVisible();
      if (width < 640) {
        await expect(crumbs.getByText("…", { exact: true })).toBeVisible();
        const discover = (await main.getByRole("button", { name: label.discover }).boundingBox())!;
        const more = (await main.getByRole("button", { name: label.more }).boundingBox())!;
        expect(discover.height).toBe(44);
        expect(more.width).toBe(44);
        expect(discover.y).toBe(more.y);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await capture(page, "detail", language, width);
    });
  }

  test(`MC2 shows the connection menu and live quota reason in ${language}`, async ({ page }) => {
    await open(page, language, "mcp-quota", true);
    const menu = page.getByRole("button", { name: label.more });
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: label.edit })).toBeVisible();
    await capture(page, "menu", language);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    const enable = page.getByRole("button", { name: label.activate, exact: true });
    await expect(enable).toHaveAttribute("aria-disabled", "true");
    await enable.focus();
    await expect(page.getByRole("tooltip").filter({ hasText: label.quota })).toBeVisible();
    await capture(page, "quota", language);
  });

  test(`MC3 uses the authentication picker and reveals the header fields in ${language}`, async ({ page }) => {
    await open(page, language);
    await page.getByRole("button", { name: label.add, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: label.add });
    const authentication = dialog.getByRole("button", { name: new RegExp("^" + label.authentication) });
    const options = page.getByRole("listbox", { name: label.authentication });
    await authentication.click();
    await options.getByRole("option", { name: label.bearer, exact: true }).click();
    await authentication.click();
    const option = options.getByRole("option", { name: label.header, exact: true });
    await expect(option).toBeVisible();
    await capture(page, "authentication", language);
    await option.click();
    await expect(dialog.getByRole("textbox", { name: label.headerName, exact: true })).toBeVisible();
    await expect(dialog.getByLabel(label.headerValue).and(page.locator("input"))).toHaveValue("");
    await capture(page, "add", language);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: label.add, exact: true })).toBeFocused();
  });

  test(`MC4 shows changed parameters and preserves the draft after a conflict in ${language}`, async ({ page }) => {
    await open(page, language, "mcp-conflict", true);
    await page.getByRole("button", { name: label.review, exact: true }).click();
    const review = page.getByRole("dialog");
    await expect(review.getByText(label.removed, { exact: true })).toBeVisible();
    await expect(review.getByRole("button", { name: label.approve, exact: true })).toBeEnabled();
    await capture(page, "review", language);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: label.activate, exact: true }).click();
    const enable = page.getByRole("dialog");
    const description = enable.getByRole("textbox", { name: label.description, exact: true });
    await expect(description).not.toHaveValue("");
    await expect(enable.getByRole("button", { name: label.enable, exact: true })).toBeEnabled();
    await capture(page, "enable", language);
    await description.fill(label.draft);
    await enable.getByRole("button", { name: label.enable, exact: true }).click();
    await expect(page.getByText(label.conflict, { exact: true })).toBeVisible();
    await expect(description).toHaveValue(label.draft);
    await capture(page, "conflict", language);
    await enable.getByRole("button", { name: label.enable, exact: true }).click();
    await expect(enable).toHaveCount(0);
  });

  test(`MC5 shows discovery progress and a timeout recovery in ${language}`, async ({ page }) => {
    await open(page, language, "mcp-discovery", true);
    await expect(page.getByText(label.undiscovered, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: label.discover, exact: true }).click();
    await expect(page.getByRole("button", { name: label.discovering, exact: true })).toHaveAttribute("aria-busy", "true");
    await capture(page, "discovering", language);
    await page.evaluate(() => window.dispatchEvent(new Event("test:mcp:release-discovery")));
    await expect(page.getByText(label.timeout, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: label.retry, exact: true })).toBeVisible();
    await capture(page, "timeout", language);
  });

  test(`MC6 shows loading, empty, error and access states in ${language}`, async ({ page }) => {
    await open(page, language, "mcp-loading");
    await expect(page.getByRole("status", { name: label.loading })).toBeVisible();
    await capture(page, "loading", language);
    await page.evaluate(() => window.dispatchEvent(new Event("test:mcp:release-list")));
    await expect(page.getByRole("main").getByRole("link", { name: label.name, exact: true })).toBeVisible();
    await open(page, language, "mcp-empty");
    await expect(page.getByText(label.empty, { exact: true })).toBeVisible();
    await capture(page, "empty", language);
    await open(page, language, "mcp-error");
    await expect(page.getByRole("heading", { name: label.loadError, exact: true })).toBeVisible();
    await capture(page, "error", language);
    await page.getByRole("button", { name: label.retry, exact: true }).click();
    await expect(page.getByRole("main").getByRole("link", { name: label.name, exact: true })).toBeVisible();
    await open(page, language, "mcp-read", true);
    await expect(page.getByRole("columnheader", { name: label.actions, exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: label.discover, exact: true })).toHaveCount(0);
    await capture(page, "read", language);
    await open(page, language, "mcp-denied");
    await expect(page.getByText(label.denied, { exact: true })).toBeVisible();
    await capture(page, "denied", language);
    await open(page, language, "mcp-absent");
    await expect(page.getByRole("link", { name: label.list, exact: true })).toHaveCount(0);
  });
}
