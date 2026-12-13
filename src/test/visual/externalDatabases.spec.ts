
import { expect, test, type Page } from "@playwright/test";

const words = {
  es: { title: "Bases externas", add: "Agregar base externa", main: "Casa central", north: "Sucursal Norte", archive: "Histórico",
    name: "Nombre", code: "Código", port: "Puerto", password: "Contraseña", certificate: "Nombre del certificado",
    tls: "Modo TLS", pinned: "Fijar el certificado del servidor", save: "Guardar", cancel: "Cancelar", delete: "Eliminar",
    editNorth: "Editar Sucursal Norte", deleteArchive: "¿Eliminar Histórico?", deleteArchiveAction: "Eliminar Histórico",
    pauseMain: "Pausar Casa central",
    testMain: "Probar conexión de Casa central", testNorth: "Probar conexión de Sucursal Norte",
    testSuccess: "Casa central respondió en 42 ms", testFailure: "Sucursal Norte no quedó lista", closeNotice: "Cerrar aviso",
    conflict: "Otro administrador cambió Sucursal Norte", portError: "Usá un puerto entre 14330 y 14399.",
    passwordError: "Ingresá una contraseña para el nuevo destino SQL.",
    certificateFile: "Certificado del servidor (.cer, .crt o .pem)", certificateDrop: "Arrastrá el certificado (.cer) o",
    certificateNew: "Nuevo", certificatePassword: "Ingresá la contraseña: cambió el certificado.",
    mismatch: "Certificado distinto", host: "Host",
    loading: "Cargando…", empty: "Todavía no hay bases externas", filtered: "Ninguna base coincide con la búsqueda y un filtro",
    clear: "Limpiar filtros", failed: "No pudimos cargar las bases externas", retry: "Reintentar",
    denied: "No tenés permiso", absent: "No encontramos esta página", search: "Buscar por nombre, código o base",
    status: "Estado", allShort: "Todos", sort: "Ordenar por", actions: "Acciones",
  },
  en: { title: "External databases", add: "Add external database", main: "Main office", north: "North office", archive: "Archive",
    name: "Name", code: "Code", port: "Port", password: "Password", certificate: "Certificate name",
    tls: "TLS mode", pinned: "Pin the server certificate", save: "Save", cancel: "Cancel", delete: "Delete",
    editNorth: "Edit North office", deleteArchive: "Delete Archive?", deleteArchiveAction: "Delete Archive",
    pauseMain: "Pause Main office",
    testMain: "Test Main office connection", testNorth: "Test North office connection",
    testSuccess: "Main office responded in 42 ms", testFailure: "North office isn't ready", closeNotice: "Close notification",
    conflict: "Another administrator changed North office", portError: "Use a port from 14330 to 14399.",
    passwordError: "Enter a password for the new SQL destination.",
    certificateFile: "Server certificate (.cer, .crt or .pem)", certificateDrop: "Drag the certificate (.cer) or",
    certificateNew: "New", certificatePassword: "Enter the password: the certificate changed.",
    mismatch: "Different certificate", host: "Host",
    loading: "Loading…", empty: "There are no external databases yet", filtered: "No database matches the search and filter",
    clear: "Clear filters", failed: "We couldn't load external databases", retry: "Retry",
    denied: "You don't have permission", absent: "We couldn't find this page", search: "Search by name, code or database",
    status: "Status", allShort: "All", sort: "Sort by", actions: "Actions",
  },
} as const;

async function open(page: Page, language: "es" | "en", scenario = "external-databases", width = 1440, search = "") {
  await page.setViewportSize({ width, height: 900 });
  const route = encodeURIComponent("/configuracion/bases-externas" + search);
  await page.goto(`/src/test/visual/index.html?screen=${route}&scenario=${scenario}&lang=${language}`);
  await expect(page.getByRole("heading", { level: 1, name: scenario === "external-databases-disabled" ? words[language].absent : words[language].title })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

function capture(page: Page, scene: string, language: string, width = 1440) {
  return expect(page).toHaveScreenshot(`external-databases-${scene}-${language}-${width}.png`);
}

for (const language of ["es", "en"] as const) {
  const copy = words[language];
  for (const width of [1440, 390, 320]) {
    test(`BE1 lists external databases in ${language} at ${width}`, async ({ page }) => {
      await open(page, language, "external-databases", width);
      const main = page.getByRole("main");
      await expect(main.getByText(copy.main, { exact: true })).toBeVisible();
      const add = main.getByRole("button", { name: copy.add, exact: true });
      if (width < 640) {
        await expect(add).toHaveAttribute("data-slot", "fab");
        const fab = (await add.boundingBox())!;
        expect(fab.width).toBe(56);
        expect(fab.height).toBe(56);
        expect(width - fab.x - fab.width).toBe(16);
        expect(900 - fab.y - fab.height).toBe(16);
        const testAction = (await main.getByRole("button", { name: copy.testMain, exact: true }).boundingBox())!;
        expect(testAction.width).toBe(44);
        expect(testAction.height).toBe(44);
        const search = (await main.getByRole("searchbox", { name: copy.search }).boundingBox())!;
        const statusControl = main.getByRole("button", { name: new RegExp("^" + copy.status + " ") });
        const status = (await statusControl.boundingBox())!;
        const sort = (await main.getByRole("button", { name: new RegExp("^" + copy.sort) }).boundingBox())!;
        expect(sort.y).toBe(status.y);
        expect(search.height).toBe(44);
        expect(status.height).toBe(44);
        expect(sort.height).toBe(44);
        expect(search.width).toBeGreaterThan(status.width);
        if (width === 320) await expect(statusControl.getByText(copy.allShort, { exact: true })).toBeVisible();
      } else {
        await expect(main.getByRole("columnheader", { name: copy.name, exact: true })).toHaveAttribute("aria-sort", "ascending");
        await expect(main.getByRole("columnheader")).toHaveCount(8);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await capture(page, "list", language, width);
      if (width === 390) {
        await main.getByRole("button", { name: copy.testMain, exact: true }).click();
        const notice = page.getByText(copy.testSuccess, { exact: true });
        await expect(notice).toBeVisible();
        const toast = (await notice.locator("xpath=ancestor::*[@data-sonner-toast]").boundingBox())!;
        const fab = (await add.boundingBox())!;
        expect(toast.y + toast.height).toBeLessThan(fab.y);
      }
      if (width === 320) {
        await add.click();
        const dialog = page.getByRole("dialog", { name: copy.add, exact: true });
        await expect(dialog.getByRole("textbox", { name: copy.name, exact: true })).toBeVisible();
        const fits = await dialog.evaluate(element => element.scrollWidth === element.clientWidth);
        expect(fits).toBe(true);
        await page.keyboard.press("Escape");
        await expect(add).toBeFocused();
      }
    });
  }

  test(`BE2 shows the test in progress, success and failure in ${language}`, async ({ page }) => {
    await open(page, language, "external-databases-check");
    const main = page.getByRole("button", { name: copy.testMain, exact: true });
    const north = page.getByRole("button", { name: copy.testNorth, exact: true });
    await main.click();
    await expect(main).toHaveAttribute("aria-busy", "true");
    await expect(north).toHaveAttribute("aria-disabled", "true");
    await capture(page, "testing", language);
    await page.evaluate(() => window.dispatchEvent(new Event("test:external-databases:release-test")));
    const success = page.getByText(copy.testSuccess);
    await expect(success).toBeVisible();
    await capture(page, "tested", language);
    await success.locator("xpath=ancestor::*[@data-sonner-toast]").getByRole("button", { name: copy.closeNotice }).click();
    await expect(success).toBeHidden();
    await north.click();
    await expect(north).toHaveAttribute("aria-busy", "true");
    await page.evaluate(() => window.dispatchEvent(new Event("test:external-databases:release-test")));
    await expect(page.getByText(copy.testFailure)).toBeVisible();
    await capture(page, "test-failed", language);
    await open(page, language, "external-databases-limited");
    await main.focus();
    await page.keyboard.press("Enter");
    await expect(main).toHaveAttribute("aria-disabled", "true");
    await expect(main).toBeFocused();
  });

  test(`BE3 opens add and preserves an edit after field error and conflict in ${language}`, async ({ page }) => {
    await open(page, language, "external-databases-conflict");
    const add = page.getByRole("button", { name: copy.add, exact: true });
    await add.focus();
    await page.keyboard.press("Enter");
    const adding = page.getByRole("dialog", { name: copy.add });
    await expect(adding.getByRole("textbox", { name: copy.name, exact: true })).toHaveValue("");
    await expect(adding.getByRole("textbox", { name: copy.certificate })).toBeVisible();
    await capture(page, "add", language);
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();

    await page.getByRole("button", { name: copy.editNorth, exact: true }).click();
    const editing = page.getByRole("dialog", { name: copy.editNorth, exact: true });
    const port = editing.getByRole("spinbutton", { name: copy.port, exact: true });
    const password = editing.getByLabel(copy.password);
    const save = editing.getByRole("button", { name: copy.save, exact: true });
    await expect(password).toHaveValue("");
    await expect(editing.getByRole("textbox", { name: copy.certificate })).toHaveCount(0);
    await port.fill("1433");
    await expect(password).toHaveAttribute("aria-required", "true");
    await save.click();
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(copy.passwordError);
    await password.fill("replacement-test-value");
    await save.click();
    await expect(page.getByText(copy.conflict)).toBeVisible();
    await expect(port).toHaveValue("1433");
    await capture(page, "conflict", language);
    await save.click();
    await expect(port).toHaveAccessibleDescription(copy.portError);
    await capture(page, "field-error", language);
  });

  test(`BE6-A uploads, shows, changes and checks the pinned server certificate in ${language}`, async ({ page }) => {
    await open(page, language, "external-databases-mismatch");
    await page.getByRole("button", { name: copy.add, exact: true }).click();
    const adding = page.getByRole("dialog", { name: copy.add });
    const host = adding.getByRole("textbox", { name: copy.host, exact: true });
    await host.fill("127.0.0.1");
    await adding.getByRole("button", { name: new RegExp("^" + copy.tls + " ") }).click();
    await page.getByRole("listbox", { name: copy.tls }).getByRole("option", { name: copy.pinned }).click();
    await expect(adding.getByText(copy.certificateDrop)).toBeVisible();
    await expect(adding.getByRole("textbox", { name: copy.certificate })).toHaveCount(0);
    await capture(page, "certificate-add", language);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: copy.editNorth, exact: true }).click();
    const editing = page.getByRole("dialog", { name: copy.editNorth, exact: true });
    await expect(editing.getByText("3F9A21C488D04E1BB7C9065D2A13F7E8C40B7BC2")).toBeVisible();
    await capture(page, "certificate-saved", language);
    await editing.getByLabel(copy.certificateFile).setInputFiles({ name: "sql-norte.cer", mimeType: "application/pkix-cert", buffer: Buffer.from([0x30, 0x82]) });
    await expect(editing.getByText("77C1E4093BA2D58F61C07A9E33B2D1F09C4A09AF")).toBeVisible();
    await expect(editing.getByText(copy.certificateNew, { exact: true })).toBeVisible();
    await editing.getByRole("button", { name: copy.save, exact: true }).click();
    const password = editing.getByLabel(copy.password);
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(copy.certificatePassword);
    await capture(page, "certificate-changed", language);
    await editing.getByRole("button", { name: copy.cancel, exact: true }).click();

    await page.getByRole("button", { name: copy.testNorth, exact: true }).click();
    await expect(page.getByText(copy.testFailure)).toBeVisible();
    await expect(page.getByRole("table").getByText(copy.mismatch, { exact: true })).toBeVisible();
    await capture(page, "certificate-mismatch", language);
  });

  test(`BE4 confirms deletion and checks read and module access in ${language}`, async ({ page }) => {
    await open(page, language);
    const remove = page.getByRole("button", { name: copy.deleteArchiveAction, exact: true });
    await remove.click();
    await expect(page.getByRole("dialog", { name: copy.deleteArchive, exact: true })).toBeVisible();
    await capture(page, "delete", language);
    await page.getByRole("dialog").getByRole("button", { name: copy.delete, exact: true }).click();
    await expect(page.getByText(copy.archive, { exact: true })).toHaveCount(0);
    await open(page, language, "external-databases-read");
    await expect(page.getByRole("main").getByText(copy.main, { exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: copy.actions })).toHaveCount(0);
    await expect(page.getByRole("button", { name: copy.add, exact: true })).toHaveCount(0);
    await capture(page, "read", language);

    await open(page, language, "external-databases-denied");
    await expect(page.getByText(copy.denied, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: copy.title, exact: true })).toHaveCount(0);
    await capture(page, "denied", language);
    await open(page, language, "external-databases-disabled");
    await expect(page.getByRole("link", { name: copy.title, exact: true })).toHaveCount(0);
  });

  test(`BE5 draws loading, empty, filtered and recovery states in ${language}`, async ({ page }) => {
    await open(page, language, "external-databases-loading");
    const loading = page.getByRole("status", { name: copy.loading });
    await expect(loading.locator("tbody tr")).toHaveCount(3);
    await capture(page, "loading", language);
    await open(page, language, "external-databases-empty");
    await expect(page.getByRole("heading", { name: copy.empty })).toBeVisible();
    await capture(page, "empty", language);
    await open(page, language, "external-databases-filtered", 1440, "?search=norte&status=failed");
    await expect(page.getByRole("heading", { name: copy.filtered })).toBeVisible();
    await capture(page, "filtered", language);
    await page.getByRole("button", { name: copy.clear, exact: true }).click();
    await expect(page.getByRole("main").getByText(copy.main, { exact: true })).toBeVisible();

    await open(page, language, "external-databases-error");
    await expect(page.getByRole("heading", { name: copy.failed })).toBeVisible();
    await capture(page, "error", language);
    await page.getByRole("button", { name: copy.retry, exact: true }).click();
    await expect(page.getByRole("main").getByText(copy.main, { exact: true })).toBeVisible();

    await open(page, language, "external-databases", 1440, "?status=active");
    const pause = page.getByRole("button", { name: copy.pauseMain, exact: true });
    await pause.focus();
    await page.keyboard.press("Enter");
    await expect(pause).toHaveCount(0);
    await expect(page.getByRole("button", { name: copy.add, exact: true })).toBeFocused();
  });
}
