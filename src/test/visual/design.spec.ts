import { expect, test, type Locator, type Page } from "@playwright/test";
import { mcpExampleId } from "../fixtures/mcp";
import { fixtureFormId } from "./formFixtures";
import { responseFullFixtureIds } from "./formResponseFullFixtures";
import { closingLine, expectColumnLines, expectRightAligned, expectWordsWhole } from "./tableColumns";

for (const language of ["es", "en"] as const) {
  for (const width of [1440, 390, 320]) {
    test(`administration menu by topic in ${language} at ${width}px`, async ({ page }) => {
      const es = language === "es";
      const mobile = width < 768;
      await page.setViewportSize({ width, height: 900 });
      await openScreen(page, "/configuracion", language, "administration-menu");
      const toggle = page.getByRole("button", { name: es ? "Menú de navegación" : "Navigation menu", exact: true });
      if (mobile) await toggle.click();
      const main = es ? "Navegación principal" : "Main navigation";
      const admin = es ? "Administración" : "Administration";
      const menu = page.getByRole("navigation", { name: mobile ? main : admin, exact: true });
      await expect(menu.getByRole("link", { name: "General", exact: true })).toHaveAttribute("aria-current", "page");
      for (const name of es ? ["IA y negocio", "Módulos", "Integraciones"] : ["AI and business", "Modules", "Integrations"]) {
        await menu.getByRole("button", { name, exact: true }).click();
      }
      const links = menu.locator('a[href^="/configuracion"]');
      await expect(links).toHaveCount(12);
      for (const link of await links.all()) await expectWordsWhole(link);
      await expectWordsWhole(menu.getByRole("button", { name: es ? "Configuración" : "Settings", exact: true }));
      // The desktop close button straddles the panel edge. Check the lists that actually contain the links.
      expect(await menu.getByRole("list").evaluateAll(lists => lists.every(list => list.scrollWidth <= list.clientWidth))).toBe(true);
      await page.mouse.move(0, 0);
      await expect(menu).toHaveScreenshot(`administration-menu-${language}-${width}.png`);
      await menu.getByRole("link", { name: es ? "Apariencia" : "Appearance", exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: es ? "Apariencia" : "Appearance" })).toBeVisible();
      if (mobile) {
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(menu).not.toBeInViewport();
      }
    });
  }
}

test("keyboard focus in the menu stays visible and distinct from the current page", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScreen(page, "/usuarios");
  const menu = page.getByRole("navigation", { name: "Administración" });
  const current = menu.getByRole("link", { name: "Usuarios", exact: true });
  const next = menu.getByRole("link", { name: "Roles y permisos", exact: true });
  await expect(current).toHaveAttribute("aria-current", "page");
  await current.focus();
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await expect(next).not.toHaveAttribute("aria-current", "page");
  const outline = await next.evaluate(element => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset };
  });
  expect(outline.style).toBe("solid");
  expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(2);
  expect(parseFloat(outline.offset)).toBeGreaterThan(0);
});

for (const width of [1440, 320]) {
  test(`an operational notice remains accessible above an open dialog at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openScreen(page, "/usuarios", "es", "dialog-error");
    await page.getByRole("button", { name: "Nuevo usuario", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Nuevo usuario", exact: true });
    const email = dialog.getByRole("textbox", { name: "Correo electrónico", exact: true });
    await email.fill("draft@example.test");
    await dialog.getByRole("button", { name: "Crear", exact: true }).click();
    const notice = page.locator("[data-sonner-toast]");
    await expect(notice).toHaveCount(1);
    await expect(notice).toContainText("No pudimos confirmar el resultado");
    await expect(email).toHaveValue("draft@example.test");
    expect(await notice.evaluate(element => element.closest('[aria-hidden="true"]') === null)).toBe(true);
    const close = notice.getByRole("button", { name: "Cerrar aviso", exact: true });
    await close.focus();
    await expect(close).toBeFocused();
    if (width === 320) await close.click();
    else await page.keyboard.press("Enter");
    await expect(notice).toHaveCount(0);
    await expect(dialog).toBeVisible();
    const geometry = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.width + 1);
  });
}

// AV1-A (2026-11-08): el aviso sigue blanco; el tipo se ve en un filo de 3 px a la izquierda y en el ícono, con los
// colores de estado de la app (la información, en el gris del texto secundario: el verde de la marca se confundiría con
// el de éxito). La cruz va dentro del aviso, a la derecha, y la letra es la de la app.
const noticeKinds = [
  { type: "success", color: "rgb(23, 107, 76)" },
  { type: "info", color: "rgb(72, 89, 77)" },
  { type: "warning", color: "rgb(134, 98, 26)" },
  { type: "error", color: "rgb(173, 52, 67)" },
] as const;

for (const width of [1440, 320]) {
  test(`each notice kind shows its color on the edge and the icon, with the close button inside on the right, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openScreen(page, "/catalogo", "es", "notices");
    const notices = page.locator("[data-sonner-toast]");
    await expect(notices).toHaveCount(4);
    // Con el puntero encima, sonner abre la pila y frena el tiempo de cada aviso.
    await notices.first().hover();
    await expect(notices.first()).toHaveAttribute("data-expanded", "true");
    for (const kind of noticeKinds) {
      const notice = page.locator(`[data-sonner-toast][data-type="${kind.type}"]`);
      const style = await notice.evaluate(element => ({
        shadow: getComputedStyle(element).boxShadow,
        icon: getComputedStyle(element.querySelector("[data-icon] svg")!).color,
        background: getComputedStyle(element).backgroundColor,
        font: getComputedStyle(element).fontFamily,
      }));
      expect(style.shadow).toContain(`${kind.color} 3px 0px 0px 0px inset`);
      expect(style.icon).toBe(kind.color);
      expect(style.background).toBe("rgb(255, 255, 255)");
      expect(style.font).toContain("Public Sans");
      const [box, close] = await Promise.all([
        notice.boundingBox(),
        notice.getByRole("button", { name: "Cerrar aviso", exact: true }).boundingBox(),
      ]);
      expect(close!.x + close!.width).toBeLessThanOrEqual(box!.x + box!.width);
      expect(close!.x).toBeGreaterThan(box!.x + box!.width / 2);
      expect(close!.y).toBeGreaterThanOrEqual(box!.y);
    }
    // Sonner muestra los tres avisos más nuevos; la captura recorta esos.
    const boxes = await page.locator('[data-sonner-toast][data-visible="true"]').evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON() as DOMRect));
    expect(boxes).toHaveLength(3);
    const top = Math.min(...boxes.map(box => box.top)) - 8;
    const left = Math.max(0, Math.min(...boxes.map(box => box.left)) - 8);
    const right = Math.min(width, Math.max(...boxes.map(box => box.right)) + 8);
    const bottom = Math.max(...boxes.map(box => box.bottom)) + 8;
    await expect(page).toHaveScreenshot(`notices-${width}.png`, { clip: { x: left, y: top, width: right - left, height: bottom - top } });
  });
}

for (const width of [1440, 320]) {
  // SO62-A: what no person wrote (the «Sistema» request of Soporte) goes grey on its side, apart from the green of a person on the
  // same side and the white of the other one.
  test(`a message in the neutral tone is grey on its side, apart from the green and the white, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openScreen(page, "/catalogo");
    const history = page.locator('.message-history[aria-label="Ejemplos de mensajes"]');
    const neutral = history.locator('.message-item[data-tone="neutral"]');
    await expect(neutral).toHaveCount(1);
    await expect(neutral).toHaveAttribute("data-direction", "outgoing");
    const fill = (item: Locator) => item.locator(".message-bubble").evaluate(node => getComputedStyle(node).backgroundColor);
    const grey = await fill(neutral);
    expect(grey).not.toBe(await fill(history.locator('.message-item[data-direction="outgoing"]:not([data-tone])').first()));
    expect(grey).not.toBe(await fill(history.locator('.message-item[data-direction="incoming"]').first()));
    // Its text is the one of the page, not the one of the chat, so it reads also under a dark chat (AB-262).
    const pageText = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-content)";
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    expect(await neutral.locator(".message-bubble").evaluate(node => getComputedStyle(node).color)).toBe(pageText);
    await neutral.scrollIntoViewIfNeeded();
    await expect(neutral).toHaveScreenshot(`message-neutral-${width}.png`);
  });
}

/// What answers around the centre of a control, measured every half pixel, next to what it draws.
function answeringArea(control: Locator) {
  return control.evaluate(element => {
    const box = element.getBoundingClientRect();
    const reach = (x: number, y: number) => {
      let distance = 0;
      const answers = () => document.elementFromPoint(box.x + box.width / 2 + x * (distance + 0.5), box.y + box.height / 2 + y * (distance + 0.5))?.closest("a, button") === element;
      while (distance < 60 && answers()) distance += 0.5;
      return distance;
    };
    const size = (width: number, height: number) => `${Math.round(width)} × ${Math.round(height)}`;
    return { drawing: size(box.width, box.height), area: size(reach(-1, 0) + reach(1, 0), reach(0, -1) + reach(0, 1)) };
  });
}

async function openScreen(page: Page, screen: string, language = "es", scenario?: string) {
  const parameters = new URLSearchParams({ screen, lang: language, ...(scenario ? { scenario } : {}) });
  await page.goto(`/src/test/visual/index.html?${parameters}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const screens = [
  { id: "users", path: "/usuarios", ready: "table" },
  { id: "roles", path: "/roles", ready: "table" },
  { id: "editor", path: "/roles/support", ready: "table" },
  // The registration went to the shared piece (DS1-A): the boxes of «Privacidad y retención» (RC1-A) say the form is there.
  { id: "settings", path: "/configuracion", ready: "spinbutton" },
  { id: "profile", path: "/perfil", ready: "textbox" },
  { id: "catalog", path: "/catalogo", ready: "table" },
] as const;

for (const width of [1440, 320]) {
  for (const screen of screens) {
    test(`${screen.id} at ${width}px uses the approved system`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openScreen(page, screen.path);
      await expect(page.getByRole(screen.ready).first()).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "es");
      const geometry = await page.evaluate(() => ({
        viewport: innerWidth, document: document.documentElement.scrollWidth,
        main: document.querySelector("main")?.getBoundingClientRect().width,
      }));
      expect(geometry.document).toBeLessThanOrEqual(geometry.viewport + 1);
      expect(geometry.main).toBeGreaterThan(0);
      await expect(page).toHaveScreenshot(`${screen.id}-${width}.png`, { fullPage: true });
    });
  }
}

test("English fits at 390px without changing control dimensions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScreen(page, "/catalogo", "en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const input = page.getByRole("textbox").first();
  const button = page.getByRole("button", { name: "Save", exact: true }).first();
  expect((await input.boundingBox())?.height).toBe(30);
  expect((await button.boundingBox())?.height).toBe(30);
  await expect(page).toHaveScreenshot("catalog-en-390.png", { fullPage: true });
});

test("surface actions stay on the right edge of their header when they wrap", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openScreen(page, "/catalogo");
  const surface = page.getByRole("region", { name: "Modales y tooltips", exact: true });
  const title = surface.getByRole("heading", { name: "Modales y tooltips", exact: true });
  const header = title.locator("..");
  const first = surface.getByRole("button", { name: "Abrir formulario", exact: true });
  const last = surface.getByRole("button", { name: "Exportar ejemplo", exact: true });
  await last.scrollIntoViewIfNeeded();
  const measure = async () => {
    const [band, heading, start, action] = await Promise.all([header.boundingBox(), title.boundingBox(), first.boundingBox(), last.boundingBox()]);
    return { right: band!.x + band!.width - (action!.x + action!.width), titleBottom: heading!.y + heading!.height,
      titleCenter: heading!.y + heading!.height / 2, firstTop: start!.y, actionTop: action!.y, actionCenter: action!.y + action!.height / 2 };
  };
  // A 320 las acciones bajan de renglón y no entran juntas en una fila: la última sigue al borde derecho, con el
  // mismo margen de 16 px que el título a la izquierda (lo resuelve justify-end).
  const narrow = await measure();
  expect(narrow.firstTop).toBeGreaterThanOrEqual(narrow.titleBottom);
  expect(narrow.actionTop).toBeGreaterThan(narrow.firstTop);
  expect(Math.abs(narrow.right - 16)).toBeLessThanOrEqual(1);
  // A 390 el bloque no entra al lado del título pero sí entero en su propia fila: queda al borde derecho y no a la
  // izquierda, donde lo dejaría justify-between (lo resuelve ml-auto).
  await page.setViewportSize({ width: 390, height: 900 });
  await last.scrollIntoViewIfNeeded();
  const whole = await measure();
  expect(whole.firstTop).toBeGreaterThanOrEqual(whole.titleBottom);
  expect(whole.actionTop).toBe(whole.firstTop);
  expect(Math.abs(whole.right - 16)).toBeLessThanOrEqual(1);
  // A 1440 entran en el renglón del título, al borde derecho y a su altura. En escritorio la escala es 75 %:
  // el margen de 1rem mide 12.
  await page.setViewportSize({ width: 1440, height: 900 });
  await last.scrollIntoViewIfNeeded();
  const wide = await measure();
  expect(Math.abs(wide.right - 12)).toBeLessThanOrEqual(1);
  expect(Math.abs(wide.actionCenter - wide.titleCenter)).toBeLessThanOrEqual(1);
});

test("listing and editor share actual header typography and row sizes", async ({ page }) => {
  // Escritorio a escala 75 %: cabecera de 11 px y 32 de alto, fila de 36, medidas sobre la raíz de 12.
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const screen of ["/usuarios", "/roles", "/roles/support"]) {
    await openScreen(page, screen);
    const heading = page.getByRole("columnheader").first();
    await expect(heading).toBeVisible();
    expect(await heading.evaluate(element => getComputedStyle(element).fontSize)).toBe("8.25px");
    expect((await heading.boundingBox())?.height).toBe(24);
    if (screen !== "/roles/support") {
      const row = page.getByRole("row").nth(1);
      expect((await row.boundingBox())?.height).toBe(27);
    }
  }
});

test("the header of a column that orders changes the order from anywhere in its cell", async ({ page }) => {
  // OT1-C: the title keeps the padding and height of any header, and the button's layer covers the whole cell.
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScreen(page, "/usuarios");
  const header = page.locator("th[aria-sort]").first();
  const before = await header.getAttribute("aria-sort");
  const box = (await header.boundingBox())!;
  await page.mouse.click(box.x + box.width - 3, box.y + 3);
  await expect(header).not.toHaveAttribute("aria-sort", before!);
});

test("table scrolling stays inside the table on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openScreen(page, "/roles");
  const table = page.getByRole("table");
  await expect(table).toBeVisible();
  const scroll = page.locator('[data-slot="table-container"]');
  expect(await scroll.evaluate(element => element.scrollWidth)).toBeGreaterThan(await scroll.evaluate(element => element.clientWidth));
  await scroll.evaluate(element => { element.scrollLeft = element.scrollWidth; });
  expect(await scroll.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  await expect(page.getByRole("columnheader", { name: "Acciones" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

// AB-87 (2026-12-26): with a finger the icons of a row and the way back keep their drawing, and what grows is the area that
// answers around it. With a mouse nothing grows. The area is measured point by point: Chromium moves a touch near a control
// to that control, so a tap would pass with any size.
for (const finger of [true, false]) {
  test.describe(finger ? "with a finger" : "with a mouse", () => {
    test.use({ hasTouch: finger });

    for (const width of [390, 320]) {
      test(`the icons of a row and the way back ${finger ? "answer around" : "answer only on"} their drawing at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await openScreen(page, "/usuarios");
        await page.locator('[data-slot="table-container"]').evaluate(element => { element.scrollLeft = element.scrollWidth; });
        const row = page.getByRole("row").nth(1);
        const icons = row.getByRole("button");
        await expect(icons).toHaveCount(3);
        const areas = await Promise.all((await icons.all()).map(answeringArea));
        expect(areas.map(area => area.drawing)).toEqual(Array(3).fill("32 × 28"));
        expect((await row.boundingBox())!.height).toBe(36);
        // At both ends, 44 wide; the one in the middle keeps its width. 35 tall in a row of 36, without entering the next one.
        expect(areas.map(area => area.area)).toEqual(finger ? ["44 × 35", "32 × 35", "44 × 35"] : Array(3).fill("32 × 28"));

        await openScreen(page, "/roles/support");
        const back = await answeringArea(page.getByRole("link", { name: "Volver a Roles y permisos", exact: true }));
        expect(back).toEqual({ drawing: "24 × 24", area: finger ? "44 × 44" : "24 × 24" });
      });
    }

    // When the actions of the header do not fit beside the title they go to the line below, where the area of the way back
    // reaches: what a button draws answers to that button, never to the way back.
    for (const { screen, scenario, width, action } of [
      { screen: `/configuracion/mcp/${mcpExampleId}`, scenario: "mcp-default", width: 430, action: "Descubrir herramientas" },
      { screen: `/configuracion/mcp/${mcpExampleId}`, scenario: "mcp-default", width: 600, action: "Descubrir herramientas" },
      { screen: `/formularios/${fixtureFormId}`, scenario: "forms-editor", width: 768, action: "Descartar" },
      { screen: `/formularios/${responseFullFixtureIds.form}/respuestas/${responseFullFixtureIds.first}/completa`, scenario: "responses-full", width: 768, action: "Abrir conversación" },
    ]) {
      test(`«${action}» on the line below answers in all its height at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await openScreen(page, screen, "es", scenario);
        const header = page.getByRole("main").locator("header").first();
        const control = header.getByRole("button", { name: action, exact: true }).or(header.getByRole("link", { name: action, exact: true }));
        await expect(control).toBeVisible();
        const back = header.locator("a").first();
        expect((await control.boundingBox())!.y).toBeGreaterThan((await back.boundingBox())!.y + 24);
        expect(await back.evaluate((arrow, button) => {
          const box = button!.getBoundingClientRect();
          const radius = parseFloat(getComputedStyle(button!).borderTopLeftRadius);
          // The tip of a rounded corner is not part of the drawing.
          const outside = (x: number, y: number) => Math.hypot(Math.max(0, radius - x + box.left, radius - box.right + x), Math.max(0, radius - y + box.top, radius - box.bottom + y)) > radius;
          let taken = 0;
          for (let x = box.left + 0.5; x < box.right; x++) {
            for (let y = box.top + 0.25; y < box.bottom; y += 0.5) if (!outside(x, y) && arrow.contains(document.elementFromPoint(x, y))) taken++;
          }
          return taken;
        }, await control.elementHandle())).toBe(0);
      });
    }

    // Rows taller than 36 px: the area of the last one stays inside the table, which would otherwise scroll up and down.
    for (const width of [768, 1024]) {
      test(`the tools of an MCP connection do not scroll up and down at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await openScreen(page, `/configuracion/mcp/${mcpExampleId}`, "es", "mcp-default");
        const table = page.locator('[data-slot="table-container"]').filter({ has: page.getByRole("button", { name: "Revisar el cambio de count_reports", exact: true }) });
        await expect(table).toBeVisible();
        expect(await table.evaluate(element => { element.scrollTop = 9; return element.scrollTop; })).toBe(0);
      });
    }
  });
}

// RO3-D (2026-11-19): the permissions of a role are the same folding list on a phone and on a desktop, one column,
// «Permiso», with a band per area and its permissions under it, named in full; on a phone each row is 44 px tall to
// touch, and nothing scrolls sideways.
test("the permissions of a role are the same folding list on a phone and on a desktop", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openScreen(page, "/roles/support");
  const table = page.getByRole("table", { name: "Permisos" });
  await expect(table.getByRole("rowgroup", { name: "Usuarios" })).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveText(["Permiso"]);
  const scroll = table.locator("xpath=..");
  expect(await scroll.evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(await scroll.evaluate(element => element.clientWidth));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // The name is the label of its checkbox, the whole row to touch. «Administrar usuarios» includes «Ver usuarios», which
  // stays checked and off.
  const permission = page.getByText("Administrar usuarios", { exact: true });
  expect(await permission.evaluate(element => element.tagName)).toBe("LABEL");
  expect((await permission.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await permission.click();
  await expect(page.getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Ver usuarios" })).toHaveAttribute("aria-disabled", "true");

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(table.getByRole("columnheader")).toHaveText(["Permiso"]);
  await expect(table.getByRole("rowgroup", { name: "Usuarios" })).toBeVisible();
  // The picked one is still picked: it is the same list, and the screen keeps what was chosen.
  await expect(page.getByRole("checkbox", { name: "Administrar usuarios" })).toBeChecked();
});

test("table bodies alternate colors while headers and hover keep their hierarchy", async ({ page }) => {
  for (const screen of ["/usuarios", "/roles"]) {
    await openScreen(page, screen);
    const rows = page.locator('[data-slot="table-body"] > tr');
    await expect(rows.first()).toBeVisible();
    await page.mouse.move(0, 0);
    const background = (index: number) => rows.nth(index).evaluate(element => getComputedStyle(element).backgroundColor);
    expect(await background(0)).toBe("rgb(255, 255, 255)");
    expect(await background(1)).toBe("rgb(244, 246, 240)");
    expect(await background(2)).toBe(await background(0));
    expect(await page.locator("thead tr").evaluate(element => getComputedStyle(element).backgroundColor)).toBe("rgb(223, 232, 217)");
    await rows.nth(1).hover();
    await expect.poll(() => background(1)).toBe("rgb(231, 237, 234)");
  }
});

test("every table draws a thin line between its columns and puts its numbers to the right", async ({ page }) => {
  // Lists too, chosen on 2026-11-02 after the sheets: Usuarios has no numbers and Roles counts its users.
  for (const screen of ["/usuarios", "/roles"]) {
    await openScreen(page, screen);
    await expect(page.locator('[data-slot="table-body"] > tr').first()).toBeVisible();
    await expectColumnLines(page.getByRole("table"));
  }
  const users = page.getByRole("columnheader", { name: "Usuarios", exact: true });
  await expectRightAligned(users);
  await expectRightAligned(page.locator('[data-slot="table-body"] > tr').first().locator("td").nth(await users.evaluate(node => (node as HTMLTableCellElement).cellIndex)));
});

test("a table closes with a line under its last row unless it touches the edge of its surface", async ({ page }) => {
  // 2026-11-02: over the pagination the last row draws its line; the permissions end at the surface's border, which closes them.
  await openScreen(page, "/usuarios");
  await expect(page.locator('[data-slot="table-body"] > tr').first()).toBeVisible();
  expect(await closingLine(page.getByRole("table"))).toBe("1px");
  await openScreen(page, "/roles/support");
  await expect(page.locator('[data-slot="table-body"] > tr').first()).toBeVisible();
  expect(await closingLine(page.getByRole("table"))).toBe("0px");
});

// RO3-D: the role is two zones, its fields and its permissions, with no bar of filters between them: no search or filters.
test("role fields and permissions have separate shared containers, with no bar of filters between them", async ({ page }) => {
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await openScreen(page, "/roles/support");
    const name = page.getByRole("textbox", { name: /^Nombre/ });
    await expect(name).toBeVisible();
    const fields = page.locator('[data-slot="surface"]').filter({ has: name });
    const permissions = page.locator('[data-slot="surface"]').filter({ has: page.getByRole("table") });
    await expect(fields).toHaveCount(1);
    await expect(permissions).toHaveCount(1);
    await expect(page.locator('[data-slot="filter-bar"]')).toHaveCount(0);
    expect(await fields.evaluate(element => getComputedStyle(element).borderTopWidth)).toBe("1px");
    expect((await permissions.boundingBox())!.y).toBeGreaterThan((await fields.boundingBox())!.y + (await fields.boundingBox())!.height);
  }
});

test("the sticky header preserves keyboard focus in a long editor", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await openScreen(page, "/roles/support", "es", "tall");
  await expect(page.getByRole("table")).toBeVisible();
  const main = page.getByRole("main");
  const header = main.locator("header");
  const before = (await header.boundingBox())!;
  await main.evaluate(element => { element.scrollTop = 350; });
  expect(await main.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox())?.y).toBe(before.y);
  const description = page.getByRole("textbox", { name: "Descripción" });
  await description.focus();
  await page.keyboard.press("Shift+Tab");
  const name = page.getByRole("textbox", { name: /^Nombre/ });
  await expect(name).toBeFocused();
  expect((await name.boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.y + (await header.boundingBox())!.height);
});

// The keys that move a page move `main`, which is the one that scrolls, also while the focus is in the menu or nowhere:
// the key hands the focus to the content and the browser moves it with that same key (AppLayout).
test("the keyboard moves the content of a long editor while the focus is in the menu or nowhere", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await openScreen(page, "/roles/support", "es", "tall");
  await expect(page.getByRole("table")).toBeVisible();
  const main = page.getByRole("main");
  const scrollTop = () => main.evaluate(element => element.scrollTop);
  // Just opened, as when arriving from the listing: nothing has the focus.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await page.keyboard.press("PageDown");
  await expect.poll(scrollTop).toBeGreaterThan(0);
  const link = page.getByRole("navigation", { name: "Administración" }).getByRole("link", { name: "Roles y permisos" });
  await link.focus();
  await page.keyboard.press("Home");
  await expect.poll(scrollTop).toBe(0);
  // A link does not use Space: as in any page, it moves the screen down.
  await link.focus();
  await page.keyboard.press("Space");
  await expect.poll(scrollTop).toBeGreaterThan(0);
  await expect(main).toBeFocused();
  // A field keeps its keys: End goes to the end of what it says, not to the end of the screen. The browser may still
  // move the screen a few pixels to show the caret.
  const description = page.getByRole("textbox", { name: "Descripción" });
  await description.focus();
  await page.keyboard.press("End");
  await expect(description).toBeFocused();
  expect(await scrollTop()).toBeLessThan(await main.evaluate(element => element.scrollHeight - element.clientHeight));
});

// The scroll padding of `main` keeps a focused control out from under the sticky band; a control of the band itself is
// always in sight, so reaching it with the keyboard does not move the content.
test("reaching a control of the sticky band with the keyboard does not move the content", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await openScreen(page, "/roles/support", "es", "tall");
  await expect(page.getByRole("table")).toBeVisible();
  const main = page.getByRole("main");
  const scrollTop = () => main.evaluate(element => element.scrollTop);
  await main.evaluate(element => { element.scrollTop = 400; });
  // The first control of the content, focused where it is: Shift+Tab goes from it to the last control of the band.
  await page.getByRole("textbox", { name: /^Nombre/ }).evaluate(element => (element as HTMLElement).focus({ preventScroll: true }));
  await page.keyboard.press("Shift+Tab");
  await expect(main.locator("header").getByRole("link", { name: "Cancelar" })).toBeFocused();
  expect(await scrollTop()).toBe(400);
  await page.keyboard.press("Shift+Tab");
  await expect(main.locator("header").getByRole("link", { name: "Volver a Roles y permisos" })).toBeFocused();
  expect(await scrollTop()).toBe(400);
});

test("filter menus and removable filters work with keyboard", async ({ page }) => {
  await openScreen(page, "/usuarios");
  // DS1-A: the filter keeps the button of the bar, named by the filter and what it says, and opens the list of the Picker.
  const trigger = page.getByRole("button", { name: "Rol Cualquier rol", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const list = page.getByRole("listbox", { name: "Rol", exact: true });
  await expect(list).toBeVisible();
  // It takes several (AB-447): «Cualquier rol» is not one of them, and marking one does not close the list.
  await expect(list.getByRole("option", { name: "Cualquier rol" })).toHaveCount(0);
  // FO1-A: each option is its name alone, without the count, and none is off.
  const admin = list.getByRole("option", { name: "Admin", exact: true });
  await expect(admin).not.toHaveAttribute("aria-disabled", "true");
  await admin.click();
  await expect(admin).toHaveAttribute("aria-selected", "true");
  await list.getByRole("option", { name: "User", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Rol Admin, User", exact: true })).toBeFocused();
  const remove = page.getByRole("button", { name: "Quitar el filtro Rol", exact: true });
  await expect(remove.locator("..")).toHaveText("Rol: Admin, User×");
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(remove).toHaveCount(0);
  // The one that left had the focus: it stays in the bar.
  await expect(page.getByRole("searchbox", { name: "Buscar por correo, nombre o número" })).toBeFocused();
});

test("settings revisit refreshes cached values after another administrator changes them", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openScreen(page, "/configuracion");
  const size = page.getByRole("button", { name: /^Filas por página / });
  await expect(size).toHaveAccessibleName("Filas por página 20");
  await page.getByRole("link", { name: "Inicio", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Inicio", exact: true, level: 1 })).toBeVisible();
  const status = await page.evaluate(async () => (await fetch("/api/settings", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ defaultPageSize: 50, expectedRevision: 1 }),
  })).status);
  expect(status).toBe(204);
  expect(await page.evaluate(async () => (await (await fetch("/api/settings")).json()).defaultPageSize)).toBe(50);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  const configuration = page.getByRole("button", { name: "Configuración", exact: true });
  if (await configuration.getAttribute("aria-expanded") !== "true") await configuration.click();
  await page.locator('a[href="/configuracion"]').click();
  await expect(size).toHaveAccessibleName("Filas por página 50");
  await expect(page.getByRole("button", { name: "Guardar cambios", exact: true })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("settings-fresh.png"), fullPage: true });
});

for (const width of [1440, 320]) {
  for (const language of ["es", "en"]) {
    test(`empty pagination at ${width}px omits the page counter in ${language}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await openScreen(page, "/usuarios", language, "empty");
      const english = language === "en";
      const pagination = page.getByRole("navigation", { name: english ? "Pagination" : "Paginado" });
      await expect(pagination).toBeVisible();
      await expect(pagination).toContainText(english ? "0–0 of 0" : "0–0 de 0");
      await expect(pagination.getByText(english ? /Page \d+ of \d+/ : /Página \d+ de \d+/)).toHaveCount(0);
      // Without rows there is no page to go to; the rows per page stay in reach, as when they were a select.
      for (const name of english ? ["Previous page", "Next page"] : ["Página anterior", "Página siguiente"]) await expect(pagination.getByRole("button", { name, exact: true })).toBeDisabled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await page.screenshot({ path: testInfo.outputPath("empty-pagination.png"), fullPage: true });
    });
  }
}

test("a user dialog fits a narrow screen and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openScreen(page, "/usuarios");
  const trigger = page.getByRole("button", { name: "Nuevo usuario", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.height).toBeLessThanOrEqual(740);
  await expect(dialog.getByRole("button", { name: "Crear", exact: true })).toBeVisible();
  await expect(page).toHaveScreenshot("user-dialog-320.png", { fullPage: true });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("a settings conflict uses the common comparison table", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openScreen(page, "/configuracion", "es", "conflict");
  await page.getByRole("button", { name: /^Filas por página / }).click();
  await page.getByRole("option", { name: "100", exact: true }).click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByRole("button", { name: "Revisar valores actuales", exact: true }).first().click();
  await expect(page.getByRole("table")).toBeVisible();
  // Only what differs, side by side (LR2-A): the rows per page and the time zone that the other person changed.
  await expect(page.getByRole("rowheader")).toHaveText(["Zona horaria predeterminada", "Filas por página"]);
  // Revisar está en la banda y la comparación, al final: la lectura lleva el foco a su título y la deja a la vista.
  const title = page.getByRole("heading", { level: 2, name: "Revisar cambios", exact: true });
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  // The time zone goes by its city, as in its list, and breaks only at its spaces, with whole words (2026-11-02).
  const zones = page.getByRole("cell", { name: "Buenos Aires", exact: true });
  await expect(zones).toHaveCount(1);
  for (const zone of await zones.all()) await expectWordsWhole(zone);
  await page.getByRole("table").scrollIntoViewIfNeeded();
  await expect(page).toHaveScreenshot("settings-review-320.png", { fullPage: true });
});

// Con el menú y el panel de Administración abiertos, Revisar, Descartar y Guardar no entran al lado del título: bajan de
// renglón, al borde derecho de la banda, y el título queda entero. A 800 px también se reparten en dos renglones.
for (const width of [1024, 800]) {
  test(`a settings conflict keeps the whole title with its actions on the right at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await openScreen(page, "/configuracion", "es", "conflict");
    await page.getByRole("button", { name: /^Filas por página / }).click();
    await page.getByRole("option", { name: "100", exact: true }).click();
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    const title = page.getByRole("heading", { level: 1, name: "Configuración", exact: true });
    const header = page.locator("header").filter({ has: title });
    await expect(header.getByRole("button", { name: "Revisar valores actuales", exact: true })).toBeVisible();
    const geometry = await header.evaluate(band => {
      const heading = band.querySelector("h1")!;
      const edge = band.getBoundingClientRect().right - parseFloat(getComputedStyle(band).paddingRight);
      const buttons = [...band.querySelectorAll("button")].map(button => button.getBoundingClientRect());
      return {
        cut: heading.scrollWidth > heading.clientWidth,
        inside: buttons.every(box => box.left >= band.getBoundingClientRect().left && box.right <= edge + 1),
        rightGap: Math.round(edge - Math.max(...buttons.map(box => box.right))),
        overflow: document.querySelector("main")!.scrollWidth > document.querySelector("main")!.clientWidth,
      };
    });
    expect(geometry).toEqual({ cut: false, inside: true, rightGap: 0, overflow: false });
    await page.screenshot({ path: testInfo.outputPath(`settings-conflict-header-${width}.png`) });
  });
}

for (const language of ["es", "en"]) {
  test(`unified settings preserves the draft when confirmation closes in ${language}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await openScreen(page, "/configuracion", language);
    const english = language === "en";
    // The language, the rows per page, the time zone and the registration go in the shared piece, which at 320 px takes
    // the screen (DS1-A, 2026-11-22); the time zone, with its search.
    const cultureLabel = english ? "Default language" : "Idioma predeterminado", otherLanguage = english ? "Spanish" : "Inglés";
    const culture = page.getByRole("button", { name: new RegExp("^" + cultureLabel + " ") });
    const zoneLabel = english ? "Default time zone" : "Zona horaria predeterminada";
    const sizeLabel = english ? "Rows per page" : "Filas por página";
    const size = page.getByRole("button", { name: new RegExp("^" + sizeLabel + " ") });
    // Regional preferences, lists, registration and (RC1-A) privacy and retention.
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(4);
    await culture.click();
    await page.getByRole("option", { name: otherLanguage, exact: true }).click();
    await page.getByRole("button", { name: zoneLabel }).click();
    await page.getByRole("combobox", { name: `${english ? "Search in" : "Buscar en"} ${zoneLabel}`, exact: true }).fill("UTC");
    await page.getByRole("option", { name: "UTC", exact: true }).click();
    await size.click();
    await page.getByRole("option", { name: "50", exact: true }).click();
    await page.getByRole("button", { name: new RegExp("^" + (english ? "Who can sign in" : "Quién puede entrar") + " ") }).click();
    await page.getByRole("option", { name: english ? "Open registration" : "Registro abierto", exact: true }).click();
    const save = page.getByRole("button", { name: english ? "Save changes" : "Guardar cambios", exact: true });
    await save.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await page.screenshot({ path: testInfo.outputPath("settings-confirmation.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(culture).toHaveAccessibleName(`${cultureLabel} ${otherLanguage}`);
    await expect(page.getByRole("button", { name: `${zoneLabel} UTC`, exact: true })).toBeVisible();
    await expect(size).toHaveAccessibleName(`${sizeLabel} 50`);
    await save.click();
    await dialog.getByRole("button", { name: english ? "Save changes" : "Guardar cambios", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(save).toBeDisabled();
    await expect(size).toHaveAccessibleName(`${sizeLabel} 50`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

test("public access uses the explicit larger variant", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScreen(page, "/login?returnUrl=%2Fconnect%2Fauthorize%3Fclient_id%3Dweb");
  await expect(page.getByRole("textbox", { name: /[Cc]orreo/ })).toBeVisible();
  expect((await page.getByRole("textbox", { name: /[Cc]orreo/ }).boundingBox())?.height).toBeGreaterThanOrEqual(46);
  await expect(page).toHaveScreenshot("login-390.png", { fullPage: true });
});

for (const language of ["es", "en"]) {
  test(`shared selection, tooltips and dialogs work with keyboard in ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await openScreen(page, "/catalogo", language);
    const english = language === "en";
    // The only piece to choose (DS1-A): at 320 px its list takes the screen, and several apply with «Listo (N)».
    const single = page.getByRole("button", { name: english ? "Role User" : "Rol User", exact: true });
    await single.scrollIntoViewIfNeeded();
    await single.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("option", { name: "Admin", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    const multiple = page.getByRole("button", { name: "Roles User", exact: true });
    await multiple.scrollIntoViewIfNeeded();
    await multiple.focus();
    await page.keyboard.press("Enter");
    const admin = page.getByRole("option", { name: "Admin", exact: true });
    await expect(admin).toBeVisible();
    await admin.click();
    await expect(admin).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: english ? "Done (2)" : "Listo (2)", exact: true }).click();
    await expect(page.getByRole("button", { name: "Roles Admin, User", exact: true })).toBeVisible();
    // The registration chooses in the same piece: the arrows walk its list and Enter chooses and gives the focus back.
    const registration = page.getByRole("button", { name: english ? "Account registration Invitation only" : "Registro de cuentas Solo por invitación", exact: true });
    await registration.scrollIntoViewIfNeeded();
    await registration.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("option", { name: english ? "Open registration" : "Registro abierto", exact: true })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: english ? "Account registration Open registration" : "Registro de cuentas Registro abierto", exact: true })).toBeFocused();
    const checkbox = page.getByRole("checkbox", { name: english ? "Send an invitation" : "Mandar una invitación" });
    await checkbox.focus();
    await page.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
    const edit = page.getByRole("button", { name: english ? "Edit example" : "Editar ejemplo", exact: true });
    await edit.scrollIntoViewIfNeeded();
    // El scroll de main despacha su evento en el siguiente frame. Radix cierra
    // un tooltip si todavía se está desplazando su contenedor.
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await edit.focus();
    await expect(page.getByRole("tooltip")).toHaveText(english ? "Edit example" : "Editar ejemplo");
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: english ? "Example form" : "Formulario de ejemplo" });
    await expect(dialog).toBeVisible();
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    await expect(dialog.getByRole("textbox", { name: english ? "Name" : "Nombre", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
  });
}

test("a complete email uses the common tooltip inside the actual user editor", async ({ page }) => {
  await openScreen(page, "/usuarios");
  // With the keyboard: the tooltip opens with the focus of the keyboard, not with a focus given by code after a click (O2).
  await page.getByRole("button", { name: "Editar a ana@example.com", exact: true }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Editar usuario" });
  await expect(dialog).toBeVisible();
  const email = dialog.locator('span[tabindex="0"]').filter({ hasText: "ana@example.com" });
  await email.focus();
  await expect(page.getByRole("tooltip")).toHaveText("ana@example.com");
  await page.keyboard.press("Tab");
  await expect(dialog).toBeVisible();
  await expect(page.locator(":focus")).toBeVisible();
});

// While the profile loads, the shell does not know the permissions or the account yet. Each menu row that depends on a
// permission keeps its place with a loading block of the row's size, and the user menu keeps the avatar's place with
// room for its arrow; every block can be seen on its own surface (2026-11-05). In the bar, expanded or collapsed, in the
// open panel of «Gestión de formularios» and in the top bar nothing moves when the profile arrives; rows without
// permission may leave then. The count's block is seen too inside «Formularios», highlighted as the current page.
type HeldLoads = { releaseVisualProfile(): void; formOverviewFixture: { holdCount(): void; releaseCount(): void } };
for (const collapsed of [false, true]) {
  test(`the shell keeps its place while the profile loads, with loading blocks that can be seen${collapsed ? ", the bar collapsed" : ""}`, async ({ page }) => {
    const state = collapsed ? "collapsed" : "expanded";
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(sidebar => {
      let release!: () => void;
      Object.assign(window, { visualProfileHold: new Promise<void>(resolve => { release = resolve; }), releaseVisualProfile: () => release() });
      localStorage.setItem("arquitecturabase.sidebar", JSON.stringify(sidebar));
    }, state);
    await page.goto(`/src/test/visual/index.html?${new URLSearchParams({ screen: "/formularios", lang: "es", scenario: "forms-overview" })}`);
    await page.evaluate(() => document.fonts.ready);
    // The scene installs its fixtures when its script runs, which a busy machine can leave for after the fonts.
    await page.waitForFunction(() => (window as typeof window & Partial<HeldLoads>).formOverviewFixture !== undefined);
    await page.evaluate(() => (window as typeof window & HeldLoads).formOverviewFixture.holdCount());
    const menu = page.getByRole("navigation", { name: "Navegación principal", exact: true });
    const panel = page.getByRole("navigation", { name: "Gestión de formularios", exact: true });
    const topbar = page.getByRole("banner");
    const marks = (region: Locator) => region.locator('[data-slot="skeleton"]');
    // Forms, WhatsApp and Administration in the bar; in the panel «Formularios» and «Documentos recibidos» and, a line apart,
    // «Catálogos» and «Formularios que faltan» (FU1-B); the avatar above.
    await expect(marks(menu)).toHaveCount(3);
    await expect(marks(panel)).toHaveCount(4);
    await expect(marks(topbar)).toHaveCount(1);
    const boxes = (targets: Locator[]) => Promise.all(targets.map(async target => (await target.boundingBox())!));
    const loadingMenu = await boxes(await marks(menu).all());
    const loadingPanel = await boxes(await marks(panel).all());
    const [loadingAvatar] = await boxes([marks(topbar)]);
    // On white, the page's loading block stands about 1.10 from its surface; in the light panel it stood 1.01, unseen.
    for (const mark of [...await marks(menu).all(), ...await marks(panel).all(), marks(topbar)]) expect.soft(await contrastWithSurface(mark)).toBeGreaterThan(1.08);
    await page.screenshot({ path: `test-results/shell-profile-loading-${state}-1440.png` });
    await page.evaluate(() => (window as typeof window & HeldLoads).releaseVisualProfile());
    const trigger = menu.getByRole("button", { name: "Gestión de formularios", exact: true });
    const rows = [panel.getByRole("link", { name: /^Formularios(?: \(\d+\))?$/ }), panel.getByRole("link", { name: "Catálogos", exact: true })];
    const avatar = topbar.getByRole("button", { name: "Menú de Ana Pérez", exact: true }).locator("span").first();
    await expect(trigger).toBeVisible();
    await expect(rows[0]).toHaveAttribute("aria-current", "page");
    const [row, loadedAvatar, home] = await boxes([trigger, avatar, menu.getByRole("link", { name: "Inicio", exact: true })]);
    // Collapsed, the button of a panel is centered like the icons above it.
    if (collapsed) expect.soft(row.x + row.width / 2).toBeCloseTo(home.x + home.width / 2, 1);
    expect(loadingMenu[0]).toEqual(row);
    // Without their permissions WhatsApp and Administration leave; while loading they measured a row as well.
    expect(loadingMenu.map(box => [box.width, box.height])).toEqual(loadingMenu.map(() => [row.width, row.height]));
    // «Formularios» keeps its place. Without their permissions «Documentos recibidos» and «Formularios que faltan» leave (FU1-B):
    // «Catálogos» keeps the size of its block and goes up the row that «Documentos recibidos» left.
    const [overviewRow, catalogsRow] = await boxes(rows);
    expect(overviewRow).toEqual(loadingPanel[0]);
    expect([catalogsRow.x, catalogsRow.width, catalogsRow.height]).toEqual([loadingPanel[2].x, loadingPanel[2].width, loadingPanel[2].height]);
    expect(catalogsRow.y).toBeCloseTo(loadingPanel[2].y - (loadingPanel[1].y - loadingPanel[0].y), 1);
    expect(loadedAvatar).toEqual(loadingAvatar);
    await expect(marks(rows[0])).toHaveCount(1);
    expect.soft(await contrastWithSurface(marks(rows[0]))).toBeGreaterThan(1.08);
    await page.screenshot({ path: `test-results/shell-profile-count-loading-${state}-1440.png` });
    await page.evaluate(() => (window as typeof window & HeldLoads).formOverviewFixture.releaseCount());
    await expect(rows[0]).toHaveAccessibleName("Formularios (4)");
    await page.screenshot({ path: `test-results/shell-profile-loaded-${state}-1440.png` });
  });
}

// WCAG contrast between a loading block and what is painted behind it, translucent layers included. A canvas
// composites the backgrounds down to the first opaque one, whatever CSS color syntax they use.
function contrastWithSurface(mark: Locator) {
  return mark.evaluate(node => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const paint = (colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) { context.fillStyle = color; context.fillRect(0, 0, 1, 1); }
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const behind: string[] = [];
    for (let element = node.parentElement; element; element = element.parentElement) {
      behind.unshift(getComputedStyle(element).backgroundColor);
      if (paint([behind[0]])[3] === 255) break;
    }
    const luminance = (channels: number[]) => {
      const [r, g, b] = channels.slice(0, 3).map(value => value / 255).map(value => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [own, surface] = [luminance(paint([...behind, getComputedStyle(node).backgroundColor])), luminance(paint(behind))];
    return (Math.max(own, surface) + 0.05) / (Math.min(own, surface) + 0.05);
  });
}

