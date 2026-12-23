import { expect, test, type Page } from "@playwright/test";

// Soporte (SO1, SO2, SO3 and SO5, boards chosen on 2026-11-29, and SO6-A, SO7-A, SO8 and the boards of the phases 3, 4, 5 and 7,
// chosen on 2026-12-02, docs/design/soporte.md):
// «Mis pedidos» and «De todos» with their states and the dot of what is new, «Actualizar», the open request in its panel with its
// conversation, «Tu respuesta» and its states, on the phone at full screen, the dialog «Nuevo pedido» and what happens on sending,
// in es/en at 1440, 390 and 320. The clock stays on 2026-12-01.
const words = {
  es: { title: "Soporte", menu: "Menú de Ana Pérez", newRequest: "Nuevo pedido", dialog: "Nuevo pedido al soporte", subject: "Título",
    what: "Qué pasó", send: "Enviar", cancel: "Cancelar", attach: "Adjuntar", recordScreen: "Grabar la pantalla", attachVideo: "Adjuntar video",
    recording: "Grabando", recordingProgress: "0:42 de 5:00", stopRecording: "Detener", recordedName: "Grabación de la pantalla",
    videoFull: "Ya hay un video en el pedido.", videoTooLarge: "El video pesa 140 MB y el tope es de 100 MB.",
    uploadingVideo: "Subiendo el video… 50%", videoFailed: "No pudimos subir el video.", videoResume: "Al volver a enviar, sigue desde donde quedó.",
    requests: "Pedidos", emptyMine: "Todavía no le pediste nada al soporte",
    noMatches: "Ningún pedido coincide", loadFailed: "No pudimos cargar los pedidos", forbidden: "No tenés permiso",
    required: "Completá este dato.", sending: "Enviando…", sent: "Enviamos el pedido SOP-132.", wait: "Hiciste demasiados pedidos seguidos.",
    removeType: "Quitar el filtro Tipo", refresh: "Actualizar", refreshing: "Actualizando…", hasNews: "Con novedades",
    jiraDown: "No pudimos consultar al soporte: lo que ves puede no estar al día.", panel: "Pedido", conversation: "Conversación",
    capture: "Ver la captura 1", openVideo: "Ver el video", videoViewer: "Video",
    deleteAction: "Borrar el pedido", deleteOnlyClosed: "Se puede borrar cuando el pedido está cerrado en Jira.",
    deleteTitle: "¿Borrar el pedido SOP-99?", deleteConfirm: "Borrar", deletedNotice: "Borramos el pedido SOP-99.",
    deletedInJira: "Eliminado en Jira",
    replyFailed: "No se pudo enviar", onItsWay: "Enviando", requestFailed: "No pudimos cargar el pedido",
    notFound: "No encontramos el pedido", reply: "Tu respuesta", answer: "Responder", answering: "Respondiendo…",
    noTicket: "Vas a poder responder cuando el pedido llegue al soporte.", replyText: "¿Saben si va a filtrar también las respuestas del Excel?",
    maxVideo: "Tamaño máximo de un video", maxRecording: "Duración máxima de una grabación",
    retentionDays: "Borrar los pedidos cerrados después de", saveSettings: "Guardar cambios",
    videoRangeError: "Ingresá un número entre 1 y 100.", reviewSettings: "Revisar valores actuales",
    reviewChanges: "Revisar cambios", resolvedSection: "Pedidos resueltos", confirmationDays: "Esperar la confirmación",
    confirmationUnit: "días después de resuelto", confirmationRangeError: "Tiene que ser de 1 a 90.",
    confirmationHelp: "De 1 a 90 días. Pasado el plazo, «¿Se arregló?» deja de aparecer y el pedido queda como arreglado.",
    reportProblem: "Reportar el problema", lastError: "Último error", fixedQuestion: "¿Se arregló?", stillHappening: "Sigue pasando",
    fixed: "Se arregló", whatStillHappens: "Qué sigue pasando", received: "Recibido", system: "Sistema",
    stillHappeningText: "Probé con la versión nueva y la foto sigue sin adjuntarse.",
    systemSubtitle: "SOP-140 · Problema · Sistema · 01/12/2026, 3:14",
    whatsappSubtitle: "SOP-118 · Problema · Por WhatsApp · 20/11/2026, 15:40",
    requestSection: "El pedido", similarSection: "Pedidos parecidos", capturesSection: "Capturas",
    similarTitle: "Los totales del tablero no cierran",
    similarFirst: "Los totales del tablero no coinciden con la planilla",
    joinAction: "A mí también me pasa", joinWhat: "Contá lo tuyo (opcional)", joinSubmit: "Sumarme",
    joinRecipient: "Soporte de la app, en SOP-101",
    joinText: "En el resumen mensual los totales tampoco coinciden con la planilla.",
    joinedNotice: "Te sumaste a SOP-101.", previous: "Anterior", next: "Siguiente", you: "Vos",
    sentSection: "Lo que le llega al soporte", recipient: "Le llega a", sortedBy: "Lo ordena", sortedByValue: "La IA de la app",
    yourName: "Tu nombre",
    close: "Cerrar" },
  en: { title: "Support", menu: "Ana Pérez's menu", newRequest: "New request", dialog: "New request to the support", subject: "Title",
    what: "What happened", send: "Send", cancel: "Cancel", attach: "Attach", recordScreen: "Record screen", attachVideo: "Attach video",
    recording: "Recording", recordingProgress: "0:42 of 5:00", stopRecording: "Stop", recordedName: "Screen recording",
    videoFull: "There is already a video in the request.", videoTooLarge: "The video weighs 140 MB and the limit is 100 MB.",
    uploadingVideo: "Uploading the video… 50%", videoFailed: "We could not upload the video.", videoResume: "When you send again, it continues from where it left off.",
    requests: "Requests", emptyMine: "You have not asked the support for anything yet",
    noMatches: "No request matches", loadFailed: "We could not load the requests", forbidden: "You don't have permission",
    required: "Fill in this field.", sending: "Sending…", sent: "We sent the request SOP-132.", wait: "You made too many requests in a row.",
    removeType: "Remove the Type filter", refresh: "Refresh", refreshing: "Refreshing…", hasNews: "With news",
    jiraDown: "We could not reach support: what you see may not be up to date.", panel: "Request", conversation: "Conversation",
    capture: "View screenshot 1", openVideo: "View video", videoViewer: "Video",
    deleteAction: "Delete request", deleteOnlyClosed: "It can be deleted once the request is closed in Jira.",
    deleteTitle: "Delete request SOP-99?", deleteConfirm: "Delete", deletedNotice: "We deleted the request SOP-99.",
    deletedInJira: "Deleted in Jira",
    replyFailed: "Could not be sent", onItsWay: "Sending", requestFailed: "We could not load the request",
    notFound: "We could not find the request", reply: "Your reply", answer: "Reply", answering: "Replying…",
    noTicket: "You can reply once the request reaches support.", replyText: "Will it filter the responses in the spreadsheet too?",
    maxVideo: "Maximum size of a video", maxRecording: "Maximum recording length",
    retentionDays: "Delete closed requests after", saveSettings: "Save changes",
    videoRangeError: "Enter a number between 1 and 100.", reviewSettings: "Review current values",
    reviewChanges: "Review changes", resolvedSection: "Resolved requests", confirmationDays: "Wait for confirmation",
    confirmationUnit: "days after it is resolved", confirmationRangeError: "It must be from 1 to 90.",
    confirmationHelp: "From 1 to 90 days. After that, “Is it fixed?” no longer shows up and the request counts as fixed.",
    reportProblem: "Report the problem", lastError: "Last error", fixedQuestion: "Is it fixed?", stillHappening: "Still happening",
    fixed: "It is fixed", whatStillHappens: "What is still happening", received: "Received", system: "System",
    stillHappeningText: "I tried the new version and the photo still does not attach.",
    systemSubtitle: "SOP-140 · Problem · System · 12/01/2026, 3:14 AM",
    whatsappSubtitle: "SOP-118 · Problem · Via WhatsApp · 11/20/2026, 3:40 PM",
    requestSection: "The request", similarSection: "Similar requests", capturesSection: "Screenshots",
    similarTitle: "The dashboard totals do not add up",
    similarFirst: "The dashboard totals do not match the spreadsheet",
    joinAction: "This happens to me too", joinWhat: "Tell your case (optional)", joinSubmit: "Join",
    joinRecipient: "The app's support, on SOP-101",
    joinText: "In the monthly summary the totals do not match the spreadsheet either.",
    joinedNotice: "You joined SOP-101.", previous: "Previous", next: "Next", you: "You",
    sentSection: "What reaches support", recipient: "Goes to", sortedBy: "Sorted by", sortedByValue: "The app's AI",
    yourName: "Your name",
    close: "Close" },
} as const;
type Language = keyof typeof words;
/// The scenes where the question to Jira of the opening never ends, or where there is no band: the others wait for it, so the
/// capture has «Actualizar» on and the list read again. With an open request that never arrives, the question waits for it too.
const unsettled = new Set(["helpdesk-loading", "helpdesk-denied", "helpdesk-refreshing", "helpdesk-request-loading"]);
/// The requests of the double that the panel scenes open.
const requestIds = { withReplies: "0199c0de-0000-7000-8000-000000000004", withoutReplies: "0199c0de-0000-7000-8000-000000000001",
  sending: "0199c0de-0000-7000-8000-000000000006", juans: "0199c0de-0000-7000-8000-000000000005", closed: "0199c0de-0000-7000-8000-000000000002",
  colleague: "0199c0de-0000-7000-8000-000000000008", system: "0199c0de-0000-7000-8000-000000000010" };
/// The code of the read that fails in `helpdesk-error` and of the reply without an answer in `helpdesk-reply-uncertain`.
const readCode = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
const saveCode = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";

/// SO64: on the phone, the notice takes the width, with its text above and its action below on the right, 44 px tall.
async function expectNoticeOnPhone(page: Page, width: number) {
  const notice = (await page.locator("[data-sonner-toast]").boundingBox())!;
  const content = (await page.locator("[data-sonner-toast] [data-content]").boundingBox())!;
  const action = (await page.locator("[data-sonner-toast] [data-button]").boundingBox())!;
  expect(notice.width).toBeGreaterThanOrEqual(width - 32 - 1);
  expect(action.y).toBeGreaterThanOrEqual(content.y + content.height);
  expect(action.height).toBeGreaterThanOrEqual(44);
  expect(notice.x + notice.width - (action.x + action.width)).toBeLessThanOrEqual(24);
}

/// Soporte in a scenario; `address` follows `/soporte`: the open request (`/<id>`) and the query string.
async function open(page: Page, language: Language, width: number, scenario = "helpdesk", address = "") {
  if (width < 640) {
    // Mobile browsers have no `getDisplayMedia` (JT33 / SO34): only «Adjuntar video» is offered.
    await page.addInitScript(() => {
      if (typeof MediaDevices !== "undefined") {
        Object.defineProperty(MediaDevices.prototype, "getDisplayMedia", { configurable: true, value: undefined });
      }
    });
  }
  await page.clock.setFixedTime(new Date("2026-12-01T15:00:00Z"));
  await page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/soporte" + address)}&scenario=${scenario}&lang=${language}`);
  await page.getByRole("button", { name: words[language].menu, exact: true }).waitFor({ state: "visible" });
  await expect(page.getByRole("heading", { level: 1, name: words[language].title })).toBeVisible();
  if (!unsettled.has(scenario)) await expect(page.getByRole("button", { name: words[language].refresh, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/// A screenshot of the size the backend takes, drawn in the page: a band of the app and a box of color.
async function capture(page: Page, name: string, fill: string) {
  const base64 = await page.evaluate(async color => {
    const canvas = new OffscreenCanvas(320, 200);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f4f6f0"; context.fillRect(0, 0, 320, 200);
    context.fillStyle = "#24352b"; context.fillRect(0, 0, 320, 28);
    context.fillStyle = color; context.fillRect(40, 60, 240, 100);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer());
    let text = "";
    for (const byte of bytes) text += String.fromCharCode(byte);
    return btoa(text);
  }, fill);
  return { name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

async function openSettings(page: Page, language: Language, width: number, scenario = "helpdesk-settings") {
  await page.clock.setFixedTime(new Date("2026-12-01T15:00:00Z"));
  await page.setViewportSize({ width, height: width < 768 ? 900 : 1000 });
  await page.goto(`/src/test/visual/index.html?screen=${encodeURIComponent("/configuracion/soporte")}&scenario=${scenario}&lang=${language}`);
  await page.getByRole("button", { name: words[language].menu, exact: true }).waitFor({ state: "visible" });
  await expect(page.getByRole("heading", { level: 1, name: words[language].title, exact: true })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: new RegExp("^" + words[language].maxVideo) })).toHaveValue("100");
  await page.evaluate(() => document.fonts.ready);
}

async function openNewRequest(page: Page, language: Language) {
  await page.getByRole("link", { name: words[language].newRequest, exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: words[language].dialog })).toBeVisible();
  await expect(page.getByLabel(words[language].subject, { exact: true })).toBeVisible();
}

async function fill(page: Page, language: Language) {
  await page.getByLabel(words[language].subject, { exact: true }).fill(language === "es" ? "El Excel de respuestas sale sin la columna de fotos" : "The responses spreadsheet comes without the photos column");
  await page.getByLabel(words[language].what, { exact: true }).fill(language === "es"
    ? "Bajo el Excel de «Visita» y la columna de fotos viene vacía, aunque las respuestas tienen fotos."
    : "I download the spreadsheet of «Visit» and the photos column is empty, although the responses have photos.");
  await page.locator('input[type="file"][accept*="image/png"]').setInputFiles([await capture(page, "planilla.png", "#285a3d"), await capture(page, "respuesta.png", "#7a5c2e")]);
  await expect(page.getByRole("img", { name: "respuesta.png" })).toBeVisible();
}

for (const language of ["es", "en"] as const) {
  const text = words[language];
  for (const width of [1440, 390, 320]) {
    test(`«Mis pedidos» in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      const table = page.getByRole("table");
      await expect(table.getByRole("cell", { name: "SOP-127" }).or(table.getByText("SOP-104"))).toBeVisible();
      // The dot of what is new, with its name for the reader, in the first column (SO7-A).
      await expect(table.getByRole("img", { name: text.hasNews })).toHaveCount(2);
      // The page never scrolls sideways; on the phone the table does, inside its box (SO5).
      expect(await fitsWidth(page)).toBe(true);
      if (width < 640) {
        const box = page.getByRole("region", { name: text.requests });
        expect(await box.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
        // The band: «Soporte» and, under it on the right, «Actualizar» and «Nuevo pedido», on one line (SO8).
        const title = (await page.getByRole("heading", { level: 1, name: text.title }).boundingBox())!;
        const refresh = (await page.getByRole("button", { name: text.refresh, exact: true }).boundingBox())!;
        const create = (await page.getByRole("link", { name: text.newRequest, exact: true }).first().boundingBox())!;
        expect(refresh.y).toBeGreaterThanOrEqual(title.y + title.height);
        expect(Math.abs(refresh.y - create.y)).toBeLessThanOrEqual(1);
        expect(refresh.x + refresh.width).toBeLessThan(create.x);
        expect(create.x + create.width).toBeGreaterThan(width - 24);
      }
      await expect(page).toHaveScreenshot(`helpdesk-${language}-${width}.png`, { fullPage: true });
    });

    test(`the page «Nuevo pedido» with screenshots (SO30-B) in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      await openNewRequest(page, language);
      await fill(page, language);
      expect(await fitsWidth(page)).toBe(true);
      if (width < 640) {
        // On the phone, no «Grabar la pantalla», 44 px touch targets, and Cancelar and Enviar sit at the foot with the same width (SO34).
        await expect(page.getByRole("button", { name: text.recordScreen, exact: true })).toHaveCount(0);
        const typePicker = (await page.getByRole("button", { name: new RegExp("^" + (language === "es" ? "Tipo" : "Type")) }).boundingBox())!;
        expect(typePicker.height).toBeGreaterThanOrEqual(44);
        const attachVideo = (await page.getByRole("button", { name: text.attachVideo, exact: true }).boundingBox())!;
        expect(attachVideo.height).toBeGreaterThanOrEqual(44);
        const cancel = (await page.getByRole("button", { name: text.cancel, exact: true }).boundingBox())!;
        const send = (await page.getByRole("button", { name: text.send, exact: true }).boundingBox())!;
        expect(cancel.height).toBeGreaterThanOrEqual(44);
        expect(send.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(cancel.width - send.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(cancel.y - send.y)).toBeLessThanOrEqual(1);
        expect(cancel.y + cancel.height).toBeGreaterThan(900 - 80);
      } else {
        await expect(page.getByRole("button", { name: text.recordScreen, exact: true })).toBeVisible();
      }
      await expect(page).toHaveScreenshot(`helpdesk-new-${language}-${width}.png`, { fullPage: true });
    });
  }

  for (const width of [390, 320]) {
    test(`the request at full screen on the phone (SO8) in ${language} at ${width}px`, async ({ page }) => {
      // From the list: its row opens the request, which takes the screen under the bar of the app, with its conversation starting
      // at the bottom and «Tu respuesta» at the foot.
      await open(page, language, width);
      await page.getByRole("table").getByRole("cell", { name: "SOP-104", exact: true }).click();
      const panel = page.getByRole("dialog", { name: text.panel, exact: true });
      await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
      await expect(panel.getByText(text.replyFailed, { exact: true })).toBeVisible();
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toBeEnabled();
      const history = panel.getByLabel(text.conversation, { exact: true });
      expect(await history.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(1);
      const frame = (await panel.boundingBox())!;
      expect(frame.x).toBe(0);
      expect(frame.width).toBe(width);
      // The × at the top right.
      const close = (await panel.getByRole("button", { name: text.close, exact: true }).boundingBox())!;
      expect(close.x + close.width).toBeGreaterThan(width - 24);
      expect(close.y).toBeLessThan(frame.y + 24);
      // «Responder» across the width of «Tu respuesta», 44 px tall, at the foot.
      const answer = (await panel.getByRole("button", { name: text.answer, exact: true }).boundingBox())!;
      expect(answer.height).toBeGreaterThanOrEqual(44);
      expect(answer.width).toBeGreaterThanOrEqual(width - 32 - 1);
      expect(answer.y + answer.height).toBeGreaterThan(900 - 80);
      // Nothing scrolls sideways: neither the page nor the panel.
      expect(await fitsWidth(page)).toBe(true);
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-open-${language}-${width}.png`);
    });
  }

  test(`«De todos» with filters and chips in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "helpdesk-all", "?scope=all&type=problem");
    await expect(page.getByRole("button", { name: text.removeType, exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Juan Gómez" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-all-filtered-${language}-1440.png`, { fullPage: true });
  });

  test(`«Actualizar» and Jira without an answer in ${language}`, async ({ page }) => {
    // While Jira answers, «Actualizar» is off with its ring and the list kept is already in sight (SO7-A).
    await open(page, language, 1440, "helpdesk-refreshing");
    await expect(page.getByRole("button", { name: text.refreshing, exact: true })).toBeDisabled();
    await expect(page.getByRole("cell", { name: "SOP-104" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-refreshing-${language}-1440.png`, { fullPage: true });

    // Jira does not answer: the list stays as it was and the notice says so, with its code.
    await open(page, language, 1440, "helpdesk-jira-down");
    await expect(page.getByText(text.jiraDown)).toBeVisible();
    await expect(page.getByRole("cell", { name: "SOP-104" })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-jira-down-${language}-1440.png`, { fullPage: true });
  });

  test(`the request in its panel next to the list (SO6-A) in ${language}`, async ({ page }) => {
    const panel = page.getByRole("region", { name: text.panel, exact: true });
    const box = panel.getByRole("textbox", { name: text.reply, exact: true });
    // With replies: its row stays marked and its dot is gone; the conversation starts at the bottom, with the request first and its
    // captures, and the last reply, which failed, says so after the hour. «Tu respuesta» waits empty at the foot.
    await open(page, language, 1440, "helpdesk", "/" + requestIds.withReplies);
    await expect(page.getByRole("row", { selected: true })).toContainText("SOP-104");
    await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
    await expect(panel.getByText(text.replyFailed, { exact: true })).toBeVisible();
    await expect(page.getByRole("table").getByRole("img", { name: text.hasNews })).toHaveCount(1);
    await expect(box).toHaveValue("");
    await expect(box).toBeEnabled();
    const history = panel.getByLabel(text.conversation, { exact: true });
    expect(await history.evaluate(element => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(1);
    await expect(page).toHaveScreenshot(`helpdesk-open-${language}-1440.png`, { fullPage: true });

    // Without replies: only the request, at the bottom, without another text.
    await open(page, language, 1440, "helpdesk", "/" + requestIds.withoutReplies);
    await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
    await expect(panel.getByRole("article")).toHaveCount(1);
    await expect(box).toBeEnabled();
    await expect(page).toHaveScreenshot(`helpdesk-request-no-replies-${language}-1440.png`, { fullPage: true });

    // Still «Enviando»: no number in the grey line and the request says so after the hour. «Tu respuesta» and «Responder» are off,
    // and the reason opens over «Responder».
    await open(page, language, 1440, "helpdesk", "/" + requestIds.sending);
    await expect(panel.getByRole("article").getByText(text.onItsWay, { exact: true })).toBeVisible();
    await expect(box).toBeDisabled();
    const answer = panel.getByRole("button", { name: text.answer, exact: true });
    await expect(answer).toHaveAttribute("aria-disabled", "true");
    await answer.locator("..").hover();
    await expect(page.getByRole("tooltip")).toHaveText(text.noTicket);
    await expect(page).toHaveScreenshot(`helpdesk-request-sending-${language}-1440.png`, { fullPage: true });

    // Someone else's, with «De todos»: their name instead of «Vos», on the same side, and no «Tu respuesta».
    await open(page, language, 1440, "helpdesk-all", "/" + requestIds.juans + "?scope=all");
    await expect(panel.getByText("SOP-127 · ", { exact: false })).toContainText("Juan Gómez");
    await expect(box).toHaveCount(0);
    await expect(page).toHaveScreenshot(`helpdesk-request-other-${language}-1440.png`, { fullPage: true });

    // Loading: the frame with its ring in the place of the conversation.
    await open(page, language, 1440, "helpdesk-request-loading", "/" + requestIds.withReplies);
    await expect(panel).toHaveAttribute("aria-busy", "true");
    await expect(page).toHaveScreenshot(`helpdesk-request-loading-${language}-1440.png`, { fullPage: true });

    // It failed: «Reintentar» in the panel, and the cause with its code in the notice.
    await open(page, language, 1440, "helpdesk-request-error", "/" + requestIds.withReplies);
    await expect(panel.getByRole("heading", { name: text.requestFailed })).toBeVisible();
    await expect(page.getByText(/00-4bf92f3577b34da6a3ce929d0e0e4736/)).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-request-error-${language}-1440.png`, { fullPage: true });

    // It does not exist, or it is someone else's without the permission: no notice.
    await open(page, language, 1440, "helpdesk-request-missing", "/" + requestIds.withReplies);
    await expect(panel.getByRole("heading", { name: text.notFound })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-request-missing-${language}-1440.png`, { fullPage: true });
  });

  test(`«Tu respuesta» in ${language}`, async ({ page }) => {
    const panel = page.getByRole("region", { name: text.panel, exact: true });
    const box = panel.getByRole("textbox", { name: text.reply, exact: true });
    const answer = panel.getByRole("button", { name: text.answer, exact: true });
    // Empty, «Responder» says what is missing under the box.
    await open(page, language, 1440, "helpdesk", "/" + requestIds.withReplies);
    await answer.click();
    await expect(panel.getByText(text.required, { exact: true })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-reply-required-${language}-1440.png`, { fullPage: true });

    // Saved: the box is empty again, with the focus in it, and the reply goes to the bottom «Enviando», under the one that could
    // not be sent.
    await box.fill(text.replyText);
    await answer.click();
    await expect(panel.getByRole("article").last()).toContainText(text.replyText);
    await expect(panel.getByRole("article").last()).toContainText(text.onItsWay);
    await expect(panel.getByRole("article").filter({ hasText: text.replyFailed })).toBeVisible();
    await expect(box).toHaveValue("");
    await expect(box).toBeFocused();
    await expect(page).toHaveScreenshot(`helpdesk-reply-sent-${language}-1440.png`, { fullPage: true });

    // While it is saved, «Respondiendo…», with what was written in sight.
    await open(page, language, 1440, "helpdesk-replying", "/" + requestIds.withReplies);
    await box.fill(text.replyText);
    await answer.click();
    await expect(panel.getByRole("button", { name: text.answering, exact: true })).toBeDisabled();
    await expect(page).toHaveScreenshot(`helpdesk-reply-sending-${language}-1440.png`, { fullPage: true });
  });

  test(`the states of the list in ${language}`, async ({ page }) => {
    await open(page, language, 1440, "helpdesk-loading");
    await expect(page.getByRole("status").filter({ hasText: language === "es" ? "Cargando" : "Loading" }).first()).toBeAttached();
    await expect(page).toHaveScreenshot(`helpdesk-loading-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-empty");
    await expect(page.getByRole("heading", { name: text.emptyMine })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-empty-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-all", "?scope=all&search=zzz");
    await expect(page.getByRole("heading", { name: text.noMatches })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-no-matches-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-error");
    await expect(page.getByRole("heading", { name: text.loadFailed })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-error-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-wait");
    await expect(page.getByRole("heading", { name: text.loadFailed })).toBeVisible();
    await expect(page.getByRole("button", { name: language === "es" ? "Reintentar" : "Retry", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveScreenshot(`helpdesk-wait-${language}-1440.png`, { fullPage: true });

    await open(page, language, 1440, "helpdesk-denied");
    await expect(page.getByRole("heading", { name: text.forbidden })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-denied-${language}-1440.png`, { fullPage: true });
  });

  test(`what happens on sending in ${language}`, async ({ page }) => {
    await open(page, language, 1440);
    // Sending, with what was written in sight.
    let answer: (status: number, body: unknown) => void = () => {};
    await page.route(url => url.pathname === "/api/helpdesk/requests", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const { status, body } = await new Promise<{ status: number; body: unknown }>(resolve => { answer = (status, body) => resolve({ status, body }); });
      await route.fulfill({ status, json: body });
    });
    await openNewRequest(page, language);
    await page.getByRole("button", { name: text.send, exact: true }).click();
    await expect(page.getByText(text.required).first()).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-new-errors-${language}-1440.png`, { fullPage: true });
    await fill(page, language);
    await page.getByRole("button", { name: text.send, exact: true }).click();
    await expect(page.getByRole("button", { name: text.sending })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-new-sending-${language}-1440.png`, { fullPage: true });
    // Too many requests: «Enviar» waits, with the notice of the server.
    answer(429, { title: "Too many", status: 429, code: "Helpdesk.Request.TooMany", detail: text.wait, retryAfter: 600 });
    await expect(page.getByText(text.wait)).toBeVisible();
    await expect(page.getByRole("button", { name: text.send, exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveScreenshot(`helpdesk-new-wait-${language}-1440.png`, { fullPage: true });

    // Without the permission any more: ForbiddenPage with «Soporte».
    await open(page, language, 1440);
    await openNewRequest(page, language);
    await fill(page, language);
    await page.getByRole("button", { name: text.send, exact: true }).click();
    answer(403, { title: "Forbidden", status: 403, code: "Authorization.Forbidden" });
    await expect(page.getByRole("heading", { name: text.forbidden })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-new-forbidden-${language}-1440.png`, { fullPage: true });

    // Saved, and Jira answered in time: goes back to «Mis pedidos» with the number in the notice.
    await open(page, language, 1440);
    await openNewRequest(page, language);
    await fill(page, language);
    await page.getByRole("button", { name: text.send, exact: true }).click();
    answer(202, { id: "0199c0de-0000-7000-8000-000000000007", ticketKey: "SOP-132", type: "problem", title: "x", createdAtUtc: "2026-12-01T15:00:00Z", state: "received" });
    await expect(page.getByText(text.sent)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: text.title })).toBeVisible();
  });

  test(`the zone «Video» and its upload states (SO30-B) in ${language}`, async ({ page }) => {
    await open(page, language, 1440);
    await openNewRequest(page, language);
    await page.getByLabel(text.subject, { exact: true }).fill(language === "es" ? "La vista previa queda en blanco" : "The preview stays blank");
    await page.getByLabel(text.what, { exact: true }).fill(language === "es" ? "Abro el documento y no carga." : "I open the document and it does not load.");

    // Oversized video: error below the band, without adding it.
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="file"][accept="video/*"]')!;
      const huge = new File(["x"], "pesado.mp4", { type: "video/mp4" });
      Object.defineProperty(huge, "size", { value: 140 * 1024 * 1024 });
      const transfer = new DataTransfer();
      transfer.items.add(huge);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(page.getByRole("alert")).toHaveText(text.videoTooLarge);
    await expect(page).toHaveScreenshot(`helpdesk-new-video-too-large-${language}-1440.png`, { fullPage: true });

    // Attached video (6 MiB -> 2 blocks of 4 MiB + 2 MiB): thumbnail with ×, and «Adjuntar video» off with its reason.
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="file"][accept="video/*"]')!;
      const clip = new File([new Uint8Array(6 * 1024 * 1024)], "demostracion.mp4", { type: "video/mp4" });
      const transfer = new DataTransfer();
      transfer.items.add(clip);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect(page.getByText("demostracion.mp4")).toBeVisible();
    const attachVideo = page.getByRole("button", { name: text.attachVideo, exact: true });
    await expect(attachVideo).toHaveAttribute("aria-disabled", "true");
    await attachVideo.locator("..").hover();
    await expect(page.getByRole("tooltip")).toHaveText(text.videoFull);
    await page.mouse.move(10, 10, { steps: 5 });
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page).toHaveScreenshot(`helpdesk-new-video-${language}-1440.png`, { fullPage: true });

    // Uploading: block 0 completes (4 MiB of 8 MiB = 50 %) while block 1 waits -> progress bar + «Subiendo el video… 50%».
    await page.getByRole("button", { name: language === "es" ? "Quitar demostracion.mp4" : "Remove demostracion.mp4", exact: true }).click();
    await page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="file"][accept="video/*"]')!;
      const clip = new File([new Uint8Array(8 * 1024 * 1024)], "demostracion.mp4", { type: "video/mp4" });
      const transfer = new DataTransfer();
      transfer.items.add(clip);
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await page.evaluate(() => {
      let blockIndex = 0;
      const previous = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        const parsed = new URL(raw, location.origin);
        if (parsed.pathname === "/__visual/helpdesk-video") {
          if (parsed.searchParams.get("comp") === "block") {
            const current = blockIndex++;
            if (current === 0) return new Response(null, { status: 201 });
            const status = await new Promise<number>(resolve => {
              Object.assign(window, { __finishVideoBlock: resolve });
            });
            return new Response(null, { status });
          }
          return new Response(null, { status: 201 });
        }
        return previous(input, init);
      };
    });

    await page.getByRole("button", { name: text.send, exact: true }).click();
    await expect(page.getByRole("button", { name: text.uploadingVideo, exact: true })).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    await expect(page).toHaveScreenshot(`helpdesk-new-video-uploading-${language}-1440.png`, { fullPage: true });

    // Block 1 fails (403 from Storage): notice says it could not upload and resumes on retry.
    await page.evaluate(() => (window as unknown as { __finishVideoBlock: (status: number) => void }).__finishVideoBlock(403));
    await expect(page.getByText(text.videoFailed)).toBeVisible();
    await expect(page.getByText(text.videoResume)).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-new-video-failed-${language}-1440.png`, { fullPage: true });
  });

  test(`«Grabar la pantalla» and the bar «Grabando» (SO31-A) in ${language}`, async ({ page }) => {
    await page.addInitScript(() => {
      class VisualTrack extends EventTarget {
        stop() {}
      }
      class VisualMediaRecorder {
        static isTypeSupported(mimeType: string) { return mimeType.startsWith("video/mp4"); }
        readonly mimeType = "video/mp4";
        state: "inactive" | "recording" = "inactive";
        ondataavailable: ((event: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = "recording";
          this.ondataavailable?.({ data: new Blob([new Uint8Array(2048)], { type: "video/mp4" }) });
        }
        stop() {
          if (this.state === "inactive") return;
          this.state = "inactive";
          this.onstop?.();
        }
      }
      const track = new VisualTrack();
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getDisplayMedia: async () => ({ getTracks: () => [track], getVideoTracks: () => [track] }) },
      });
      Object.assign(window, { MediaRecorder: VisualMediaRecorder });
    });

    await open(page, language, 1440);
    await openNewRequest(page, language);
    await page.getByLabel(text.subject, { exact: true }).fill(language === "es" ? "El Excel de respuestas sale sin la columna de fotos" : "The responses spreadsheet comes without the photos column");
    await page.getByLabel(text.what, { exact: true }).fill(language === "es"
      ? "Bajo el Excel de «Visita» y la columna de fotos viene vacía, aunque las respuestas tienen fotos."
      : "I download the spreadsheet of «Visit» and the photos column is empty, although the responses have photos.");

    await page.clock.setFixedTime(new Date("2026-12-01T15:00:00Z"));
    await page.getByRole("button", { name: text.recordScreen, exact: true }).click();
    await expect(page.getByText(text.recording, { exact: true })).toBeVisible();
    // Move to another screen while recording: the bar stays centered at the bottom (SO31-A).
    await page.getByRole("navigation", { name: language === "es" ? "Migas de pan" : "Breadcrumb" })
      .getByRole("link", { name: text.title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: text.title })).toBeVisible();

    await page.clock.setFixedTime(new Date("2026-12-01T15:00:42Z"));
    await expect(page.getByText(text.recordingProgress, { exact: true })).toBeVisible();
    const stop = page.getByRole("button", { name: text.stopRecording, exact: true });
    await expect(stop).toBeVisible();
    const barBox = (await page.getByRole("region", { name: text.recordedName, exact: true }).boundingBox())!;
    expect(Math.abs((barBox.x + barBox.width / 2) - 720)).toBeLessThan(16);
    expect(barBox.y + barBox.height).toBeGreaterThan(1000 - 40);
    await expect(page).toHaveScreenshot(`helpdesk-recording-${language}-1440.png`);

    // Stopping returns to «Nuevo pedido» with the video in its zone, its 0:42 duration and both video buttons off.
    await stop.click();
    await expect(page.getByRole("heading", { level: 1, name: text.dialog })).toBeVisible();
    await expect(page.getByText(text.recordedName, { exact: true })).toBeVisible();
    await expect(page.getByText("0:42", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: text.recordScreen, exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: text.attachVideo, exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(page).toHaveScreenshot(`helpdesk-new-recorded-${language}-1440.png`, { fullPage: true });
  });

  test(`the video in the request and deleting a closed request (SO32 and SO35) in ${language}`, async ({ page }) => {
    const panel = page.getByRole("region", { name: text.panel, exact: true });

    // SO32: the video thumbnail after the captures in the first bubble, and PhotoViewer with <video controls>.
    await open(page, language, 1440, "helpdesk-video", "/" + requestIds.withReplies);
    await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
    const openVideo = panel.getByRole("button", { name: text.openVideo, exact: true });
    await expect(openVideo).toBeVisible();
    // On an open request, the trash icon is off with its reason.
    const disabledTrash = panel.getByRole("button", { name: text.deleteAction, exact: true });
    await expect(disabledTrash).toHaveAttribute("aria-disabled", "true");
    await disabledTrash.locator("..").hover();
    await expect(page.getByRole("tooltip")).toHaveText(text.deleteOnlyClosed);
    await page.mouse.move(10, 10, { steps: 5 });
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(page).toHaveScreenshot(`helpdesk-request-video-${language}-1440.png`, { fullPage: true });

    await openVideo.click();
    const viewer = page.getByRole("dialog", { name: text.videoViewer, exact: true });
    await expect(viewer.locator("video[controls]")).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-video-viewer-${language}-1440.png`);
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);

    // SO35: «Eliminado en Jira» (`Badge outline`) and trash enabled.
    await open(page, language, 1440, "helpdesk-deleted", "/" + requestIds.closed);
    await expect(panel.getByText(text.deletedInJira, { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: text.deleteAction, exact: true })).toBeEnabled();
    await expect(page).toHaveScreenshot(`helpdesk-request-deleted-${language}-1440.png`, { fullPage: true });

    // SO35: resolved request (`SOP-99`) -> trash enabled, confirmation dialog, deletion closes panel and notifies.
    await open(page, language, 1440, "helpdesk", "/" + requestIds.closed);
    const trash = panel.getByRole("button", { name: text.deleteAction, exact: true });
    await expect(trash).toBeEnabled();
    await expect(page).toHaveScreenshot(`helpdesk-request-resolved-${language}-1440.png`, { fullPage: true });

    await trash.click();
    const confirm = page.getByRole("dialog", { name: text.deleteTitle, exact: true });
    await expect(confirm).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-delete-confirm-${language}-1440.png`);

    await confirm.getByRole("button", { name: text.deleteConfirm, exact: true }).click();
    await expect(page.getByText(text.deletedNotice)).toBeVisible();
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("table").getByText("SOP-99")).toHaveCount(0);
  });

  for (const width of [1440, 390, 320]) {
    test(`Configuración › Soporte (SO33 and SO63) in ${language} at ${width}px`, async ({ page }) => {
      await openSettings(page, language, width);
      // SO63: «Pedidos resueltos» between «Video» and «Pedidos cerrados», with the deadline the backend exports (7) and its
      // explanation in the (i), not in gray under the box (AB-262, 2026-12-05).
      const resolved = page.getByRole("region", { name: text.resolvedSection, exact: true });
      await expect(resolved.getByRole("spinbutton", { name: new RegExp("^" + text.confirmationDays) })).toHaveValue("7");
      await expect(resolved.getByText(text.confirmationUnit, { exact: true })).toBeVisible();
      await expect(resolved.getByRole("button", { name: new RegExp(text.confirmationDays) })).toHaveAccessibleDescription(text.confirmationHelp);
      await expect(resolved.getByText(text.confirmationHelp, { exact: true })).toBeHidden();
      await expect(page.getByRole("main").getByRole("region")).toHaveText([/^Video/i, new RegExp("^" + text.resolvedSection, "i"), /^(Pedidos cerrados|Closed requests)/i]);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-settings-${language}-${width}.png`, { fullPage: true });
    });
  }

  test(`Configuración › Soporte out-of-range and 409 conflict (SO33 and SO63) in ${language}`, async ({ page }) => {
    await openSettings(page, language, 1440);
    const maxVideo = page.getByRole("spinbutton", { name: new RegExp("^" + text.maxVideo) });
    await maxVideo.fill("150");
    await page.getByRole("spinbutton", { name: new RegExp("^" + text.confirmationDays) }).fill("120");
    await page.getByRole("button", { name: text.saveSettings, exact: true }).click();
    await expect(page.getByText(text.videoRangeError, { exact: true })).toBeVisible();
    // SO63: its own message in red under the box; the explanation stays in the (i).
    await expect(page.getByText(text.confirmationRangeError, { exact: true })).toBeVisible();
    await expect(page.getByText(text.confirmationHelp, { exact: true })).toBeHidden();
    await expect(page).toHaveScreenshot(`helpdesk-settings-range-${language}-1440.png`, { fullPage: true });

    await openSettings(page, language, 1440, "helpdesk-settings-conflict");
    await page.getByRole("spinbutton", { name: new RegExp("^" + text.retentionDays) }).fill("30");
    await page.getByRole("button", { name: text.saveSettings, exact: true }).click();
    await page.getByRole("main").getByRole("button", { name: text.reviewSettings, exact: true }).click();
    await expect(page.getByRole("region", { name: text.reviewChanges })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-settings-conflict-${language}-1440.png`, { fullPage: true });
  });

  for (const width of [390, 320]) {
    test(`«Nuevo pedido» with video and the open request with video on the phone (SO34) in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width);
      await openNewRequest(page, language);
      await page.getByLabel(text.subject, { exact: true }).fill(language === "es"
        ? "La foto no se adjunta desde el celular"
        : "The photo does not attach from the phone");
      await page.getByLabel(text.what, { exact: true }).fill(language === "es"
        ? "Elijo la foto, aparece cargando y después la pregunta queda vacía."
        : "I choose the photo, it shows loading and then the question stays empty.");
      await expect(page.getByRole("button", { name: text.recordScreen, exact: true })).toHaveCount(0);
      const videoInput = page.locator('input[type="file"][accept="video/*"]');
      await expect(videoInput).toHaveCount(1);
      await videoInput.setInputFiles({ name: "IMG_4521.MOV", mimeType: "video/quicktime", buffer: Buffer.alloc(2048, 7) });
      await expect(page.getByText("IMG_4521.MOV", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: text.attachVideo, exact: true })).toHaveAttribute("aria-disabled", "true");
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-new-video-${language}-${width}.png`, { fullPage: true });

      // SO34 right side: the open request at full screen on the phone with its video thumbnail in the first message.
      await page.getByRole("button", { name: text.cancel, exact: true }).click();
      await expect(page.getByRole("heading", { level: 1, name: text.title })).toBeVisible();
      await page.getByRole("table").getByRole("cell", { name: "SOP-99", exact: true }).click();
      const panel = page.getByRole("dialog", { name: text.panel, exact: true });
      await expect(panel.getByRole("button", { name: text.openVideo, exact: true })).toBeVisible();
      const trash = (await panel.getByRole("button", { name: text.deleteAction, exact: true }).boundingBox())!;
      expect(trash.width).toBeGreaterThanOrEqual(44);
      expect(trash.height).toBeGreaterThanOrEqual(44);
      expect(await fitsWidth(page)).toBe(true);
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-request-video-phone-${language}-${width}.png`);
    });
  }

  for (const width of [1440, 390, 320]) {
    test(`the request that arrived by WhatsApp (SO72-A) in ${language} at ${width}px`, async ({ page }) => {
      await open(page, language, width, "helpdesk-whatsapp", width >= 640 ? "/" + requestIds.withoutReplies : "");
      // «Mis pedidos» keeps its columns, with «Pidió» always since SO42 (SO72-A).
      await expect(page.getByRole("table").getByRole("columnheader")).toHaveCount(7);
      if (width < 640) {
        await page.getByRole("table").getByRole("cell", { name: "SOP-118", exact: true }).click();
      }
      const panel = page.getByRole(width < 640 ? "dialog" : "region", { name: text.panel, exact: true });
      await expect(panel.getByText(text.whatsappSubtitle, { exact: true })).toBeVisible();
      await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toBeEnabled();
      if (width < 640) {
        expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      }
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-request-whatsapp-${language}-${width}.png`, { fullPage: width >= 640 });
    });
  }

  test(`«Pedidos parecidos» in «Nuevo pedido» (SO40-A) in ${language}`, async ({ page }) => {
    await open(page, language, 1440);
    await openNewRequest(page, language);
    await page.getByLabel(text.subject, { exact: true }).fill(text.similarTitle);
    const similarZone = page.getByRole("region", { name: text.similarSection, exact: true });
    await expect(similarZone.getByRole("link", { name: text.similarFirst, exact: true })).toBeVisible();
    const requestBox = (await page.getByRole("region", { name: text.requestSection, exact: true }).boundingBox())!;
    const similarBox = (await similarZone.boundingBox())!;
    const capturesBox = (await page.getByRole("region", { name: text.capturesSection, exact: true }).boundingBox())!;
    expect(similarBox.y).toBeGreaterThanOrEqual(requestBox.y + requestBox.height);
    expect(capturesBox.y).toBeGreaterThanOrEqual(similarBox.y + similarBox.height);
    expect(await fitsWidth(page)).toBe(true);
    await expect(page).toHaveScreenshot(`helpdesk-new-similar-${language}-1440.png`, { fullPage: true });

    // Clicking the title opens the colleague's request in the panel; returning to «Nuevo pedido» keeps what was written.
    await similarZone.getByRole("link", { name: text.similarFirst, exact: true }).click();
    const panel = page.getByRole("region", { name: text.panel, exact: true });
    await expect(panel.getByRole("heading", { level: 2, name: text.similarFirst, exact: true })).toBeVisible();
    await openNewRequest(page, language);
    await expect(page.getByLabel(text.subject, { exact: true })).toHaveValue(text.similarTitle);
  });

  test(`the colleague's request and «A mí también me pasa» (SO41) in ${language}`, async ({ page }) => {
    const panel = page.getByRole("region", { name: text.panel, exact: true });
    await open(page, language, 1440, "helpdesk", "/" + requestIds.colleague);
    await expect(panel.getByText("SOP-101 · ", { exact: false })).toContainText("Laura Ríos");
    await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: text.previous, exact: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: text.next, exact: true })).toHaveCount(0);
    const joinButton = panel.getByRole("button", { name: text.joinAction, exact: true });
    await expect(joinButton).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-colleague-${language}-1440.png`, { fullPage: true });

    await joinButton.click();
    const dialog = page.getByRole("dialog", { name: text.joinAction, exact: true });
    await expect(dialog.getByText(text.joinRecipient, { exact: true })).toBeVisible();
    await dialog.getByLabel(text.joinWhat, { exact: true }).fill(text.joinText);
    await expect(page).toHaveScreenshot(`helpdesk-join-dialog-${language}-1440.png`);

    await dialog.getByRole("button", { name: text.joinSubmit, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(text.joinedNotice, { exact: true })).toBeVisible();
    await expect(page.getByRole("row", { selected: true })).toContainText("SOP-101");
    await expect(panel.getByRole("button", { name: text.previous, exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: text.next, exact: true })).toBeVisible();
    await expect(panel.getByRole("article").last()).toContainText(text.joinText);
    await expect(panel.getByRole("article").last()).toContainText(text.onItsWay);
    const replyBox = panel.getByRole("textbox", { name: text.reply, exact: true });
    await expect(replyBox).toBeFocused();
    await expect(page).toHaveScreenshot(`helpdesk-joined-${language}-1440.png`, { fullPage: true });
  });

  test(`«Mis pedidos» with a followed request and its conversation of several people (SO42) in ${language}`, async ({ page }) => {
    // The followed request is in «Míos» with its dot and the name of whoever asked in «Pidió».
    await open(page, language, 1440, "helpdesk-followed");
    const row = page.getByRole("table").getByRole("row").filter({ hasText: "SOP-101" });
    await expect(row.getByRole("cell", { name: "Laura Ríos", exact: true })).toBeVisible();
    await expect(row.getByRole("img", { name: text.hasNews })).toBeVisible();
    await expect(page).toHaveScreenshot(`helpdesk-followed-${language}-1440.png`, { fullPage: true });

    // Open, it is seen as an own one: ↑ ↓, the position and «Tu respuesta», without «A mí también me pasa». The people of the
    // company go on the right with their names («Vos» for Ana) and the support on the left; the dot is gone.
    await row.getByRole("link").click();
    const panel = page.getByRole("region", { name: text.panel, exact: true });
    await expect(panel.getByRole("button", { name: text.previous, exact: true })).toBeVisible();
    await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toBeEnabled();
    await expect(panel.getByRole("button", { name: text.joinAction, exact: true })).toHaveCount(0);
    const articles = panel.getByRole("article");
    await expect(articles).toHaveCount(6);
    await expect(articles.nth(0)).toContainText("Laura Ríos");
    await expect(articles.nth(2)).toContainText("Jorge Díaz");
    await expect(articles.nth(3)).toContainText(text.you);
    await expect(row.getByRole("img", { name: text.hasNews })).toHaveCount(0);
    await expect(page).toHaveScreenshot(`helpdesk-followed-open-${language}-1440.png`, { fullPage: true });
  });

  for (const width of [390, 320]) {
    test(`«Pedidos parecidos», the colleague's request and «A mí también me pasa» on the phone (SO43) in ${language} at ${width}px`, async ({ page }) => {
      // «Nuevo pedido» takes the screen with its zones one under the other, and the similar requests between «El pedido» and
      // «Capturas» (SO30-B): the same three columns, each row 44 px to touch, and the table moves sideways inside its zone, as
      // «Mis pedidos» (SO5), never the page.
      await open(page, language, width);
      await openNewRequest(page, language);
      await page.getByLabel(text.subject, { exact: true }).fill(text.similarTitle);
      const similarZone = page.getByRole("region", { name: text.similarSection, exact: true });
      const firstLink = similarZone.getByRole("link", { name: text.similarFirst, exact: true });
      await expect(firstLink).toBeVisible();
      const requestBox = (await page.getByRole("region", { name: text.requestSection, exact: true }).boundingBox())!;
      const similarBox = (await similarZone.boundingBox())!;
      const capturesBox = (await page.getByRole("region", { name: text.capturesSection, exact: true }).boundingBox())!;
      expect(similarBox.y).toBeGreaterThanOrEqual(requestBox.y + requestBox.height);
      expect(capturesBox.y).toBeGreaterThanOrEqual(similarBox.y + similarBox.height);
      await expect(similarZone.getByRole("columnheader")).toHaveCount(3);
      const rows = similarZone.getByRole("row").filter({ has: page.getByRole("cell") });
      await expect(rows).toHaveCount(2);
      for (const row of await rows.all()) {
        const { height } = (await row.boundingBox())!;
        expect(height).toBeGreaterThanOrEqual(44);
        expect(height).toBeLessThanOrEqual(45);
      }
      const table = similarZone.getByRole("table");
      expect(await table.evaluate(element => element.parentElement!.scrollWidth > element.parentElement!.clientWidth)).toBe(true);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-new-similar-${language}-${width}.png`, { fullPage: true });

      // The title opens the colleague's request at full screen, without ↑ ↓ because it is not in the list, and «A mí también me
      // pasa» at the foot, across the width and 44 px tall.
      await firstLink.click();
      const panel = page.getByRole("dialog", { name: text.panel, exact: true });
      await expect(panel.getByRole("heading", { level: 2, name: text.similarFirst, exact: true })).toBeVisible();
      await expect(panel.getByRole("button", { name: text.capture, exact: true })).toBeVisible();
      await expect(panel.getByRole("button", { name: text.previous, exact: true })).toHaveCount(0);
      await expect(panel.getByRole("button", { name: text.next, exact: true })).toHaveCount(0);
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toHaveCount(0);
      const frame = (await panel.boundingBox())!;
      expect(frame.x).toBe(0);
      expect(frame.width).toBe(width);
      const joinButton = panel.getByRole("button", { name: text.joinAction, exact: true });
      const join = (await joinButton.boundingBox())!;
      expect(join.height).toBeGreaterThanOrEqual(44);
      expect(join.width).toBeGreaterThanOrEqual(width - 32 - 1);
      expect(join.y + join.height).toBeGreaterThan(900 - 80);
      expect(await fitsWidth(page)).toBe(true);
      expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-colleague-${language}-${width}.png`);

      // The dialog to join takes the screen too, with Cancelar and «Sumarme» of 44 px at its foot.
      await joinButton.click();
      const dialog = page.getByRole("dialog", { name: text.joinAction, exact: true });
      await expect(dialog.getByText(text.joinRecipient, { exact: true })).toBeVisible();
      await dialog.getByLabel(text.joinWhat, { exact: true }).fill(text.joinText);
      const dialogBox = (await dialog.boundingBox())!;
      expect(dialogBox.x).toBe(0);
      expect(dialogBox.width).toBe(width);
      for (const name of [text.cancel, text.joinSubmit]) {
        expect((await dialog.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-join-dialog-${language}-${width}.png`);
    });
  }

  for (const width of [1440, 390, 320]) {
    test(`«Lo ordena» in «Nuevo pedido» when the installation's AI sorts the requests (SO50-A) in ${language} at ${width}px`, async ({ page }) => {
      // One more row of «Lo que le llega al soporte», right after «Le llega a» and like the others; without `classifies` the
      // page stays as in `helpdesk-new-*`.
      await open(page, language, width, "helpdesk-classifies");
      await openNewRequest(page, language);
      const sentZone = page.getByRole("region", { name: text.sentSection, exact: true });
      const labels = sentZone.getByRole("term");
      await expect(labels.nth(0)).toHaveText(text.recipient);
      await expect(labels.nth(1)).toHaveText(text.sortedBy);
      await expect(labels.nth(2)).toHaveText(text.yourName);
      await expect(sentZone.getByRole("definition").nth(1)).toHaveText(text.sortedByValue);
      if (width < 640) {
        // On the phone the zone ends under the buttons at the foot: it is brought into view, whole, above them.
        await sentZone.evaluate(element => element.scrollIntoView({ block: "center" }));
        const zone = (await sentZone.boundingBox())!;
        const cancel = (await page.getByRole("button", { name: text.cancel, exact: true }).boundingBox())!;
        expect(zone.y + zone.height).toBeLessThanOrEqual(cancel.y);
      }
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-new-classifies-${language}-${width}.png`, { fullPage: true });
    });
  }

  // Phase 6 (SO60-A to SO64). «Reportar el problema» in the notice of a read that fails with its code (the list, in
  // `helpdesk-error`) and of an uncertain save (a reply without an answer), and «Nuevo pedido» opened from the notice with
  // «Problema» and the code of the notice as «Último error».
  for (const width of [1440, 390, 320]) {
    test(`«Reportar el problema» in the notice of a read and of a save (SO60-A and SO64) in ${language} at ${width}px`, async ({ page }) => {
      const phone = width < 640;
      await open(page, language, width, "helpdesk-error");
      const report = page.getByRole("button", { name: text.reportProblem, exact: true });
      await expect(report).toBeVisible();
      await expect(page.locator("[data-sonner-toast]")).toContainText(readCode);
      if (phone) await expectNoticeOnPhone(page, width);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-report-read-${language}-${width}.png`);

      await report.click();
      await expect(page.getByRole("heading", { level: 1, name: text.dialog })).toBeVisible();
      await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
      const sent = page.getByRole("region", { name: text.sentSection, exact: true });
      await expect(sent.getByText(text.lastError, { exact: true })).toBeVisible();
      await expect(sent.getByText(readCode, { exact: true })).toBeVisible();
      await expect(page.getByLabel(text.subject, { exact: true })).toHaveValue("");
      // On the phone the zone ends under the buttons of the foot: it is brought into view, whole, above them.
      if (phone) await sent.evaluate(element => element.scrollIntoView({ block: "center" }));
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-report-new-${language}-${width}.png`, { fullPage: !phone });

      await open(page, language, width, "helpdesk-reply-uncertain", phone ? "" : "/" + requestIds.withReplies);
      if (phone) await page.getByRole("table").getByRole("cell", { name: "SOP-104", exact: true }).click();
      const panel = page.getByRole(phone ? "dialog" : "region", { name: text.panel, exact: true });
      await panel.getByRole("textbox", { name: text.reply, exact: true }).fill(text.replyText);
      await panel.getByRole("button", { name: text.answer, exact: true }).click();
      await expect(report).toBeVisible();
      await expect(page.locator("[data-sonner-toast]")).toContainText(saveCode);
      // What was written stays in the box: the save is uncertain.
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toHaveValue(text.replyText);
      if (phone) await expectNoticeOnPhone(page, width);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-report-save-${language}-${width}.png`);
    });
  }

  // «¿Se arregló?» at the foot of Ana's resolved problem, «Sigue pasando» while it is written, its message «Enviando» with «Tu
  // respuesta» back, and the request reopened: «Recibido» in the header and in its row (SO61-A, and SO64 on the phone).
  for (const width of [1440, 390, 320]) {
    test(`«¿Se arregló?» and «Sigue pasando» (SO61-A and SO64) in ${language} at ${width}px`, async ({ page }) => {
      const phone = width < 640;
      await open(page, language, width, "helpdesk-confirm", phone ? "" : "/" + requestIds.closed);
      const row = page.getByRole("table").getByRole("row").filter({ hasText: "SOP-99" });
      if (phone) {
        await row.getByRole("cell", { name: "SOP-99", exact: true }).click();
        // The pointer leaves the row it touched, which the panel covers, so it does not rest on the video.
        await page.mouse.move(16, 100);
      }
      const panel = page.getByRole(phone ? "dialog" : "region", { name: text.panel, exact: true });
      const question = panel.getByRole("group", { name: text.fixedQuestion, exact: true });
      await expect(question).toBeVisible();
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toHaveCount(0);
      const stillHappening = question.getByRole("button", { name: text.stillHappening, exact: true });
      const fixed = question.getByRole("button", { name: text.fixed, exact: true });
      if (phone) {
        // SO64: the question above, and the two buttons below, of the same width and 44 px tall, across the foot.
        const [left, right, label] = [(await stillHappening.boundingBox())!, (await fixed.boundingBox())!, (await question.getByText(text.fixedQuestion).boundingBox())!];
        expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
        expect(Math.min(left.height, right.height)).toBeGreaterThanOrEqual(44);
        expect(left.y).toBeGreaterThanOrEqual(label.y + label.height);
        expect(right.x + right.width - left.x).toBeGreaterThanOrEqual(width - 32 - 1);
        expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      }
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-confirm-question-${language}-${width}.png`);

      await stillHappening.click();
      const box = panel.getByRole("textbox", { name: text.whatStillHappens, exact: true });
      await expect(box).toBeFocused();
      await box.fill(text.stillHappeningText);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-confirm-writing-${language}-${width}.png`);

      await panel.getByRole("button", { name: text.send, exact: true }).click();
      // What the backend writes, as it reaches the support, also in English.
      await expect(panel.getByRole("article").last()).toContainText("Sigue pasando. " + text.stillHappeningText);
      await expect(panel.getByRole("article").last()).toContainText(text.onItsWay);
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toBeFocused();
      await expect(question).toHaveCount(0);
      await expect(page).toHaveScreenshot(`helpdesk-confirm-sending-${language}-${width}.png`);

      // The explicit refresh finds the reopened ticket. On a phone the list action is outside the conversation.
      if (phone) {
        await panel.getByRole("button", { name: text.close, exact: true }).click();
        await page.getByRole("button", { name: text.refresh, exact: true }).click();
        await expect(row).toContainText(text.received);
        await row.getByRole("cell", { name: "SOP-99", exact: true }).click();
        // As when it was first opened: the pointer does not rest on the video, whatever the height of the row.
        await page.mouse.move(16, 100);
      } else {
        await page.getByRole("button", { name: text.refresh, exact: true }).click();
      }
      await expect(panel.getByText(text.received, { exact: true })).toBeVisible();
      await expect(panel.getByRole("article").last()).not.toContainText(text.onItsWay);
      if (!phone) await expect(row).toContainText(text.received);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-confirm-reopened-${language}-${width}.png`);
      if (phone) {
        await panel.getByRole("button", { name: text.close, exact: true }).click();
        await expect(row).toContainText(text.received);
      }
    });
  }

  // The «Sistema» request in «De todos» (SO62-A): «Sistema» in gray in «Pidió», and its panel with the failure in gray on the
  // right, in four lines, and «Volvió a pasar», without «Tu respuesta» nor «¿Se arregló?».
  for (const width of [1440, 390, 320]) {
    test(`the «Sistema» request and its row in «De todos» (SO62-A) in ${language} at ${width}px`, async ({ page }) => {
      const phone = width < 640;
      await open(page, language, width, "helpdesk-system", "?scope=all");
      const row = page.getByRole("table").getByRole("row").filter({ hasText: "SOP-140" });
      const requester = row.getByText(text.system, { exact: true });
      await expect(requester).toBeVisible();
      // On the phone the table moves sideways inside its zone (SO43): «Pidió» is brought into sight.
      await requester.scrollIntoViewIfNeeded();
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-system-list-${language}-${width}.png`, { fullPage: !phone });
      await row.getByRole("cell", { name: "SOP-140", exact: true }).click();
      await page.mouse.move(16, 100);
      const panel = page.getByRole(phone ? "dialog" : "region", { name: text.panel, exact: true });
      await expect(panel.getByText(text.systemSubtitle, { exact: true })).toBeVisible();
      await expect(panel.getByRole("article").first()).toContainText("Versión: 2026.12.01");
      await expect(panel.getByRole("article").last()).toContainText("Volvió a pasar. Código: " + saveCode);
      await expect(panel.getByRole("textbox", { name: text.reply, exact: true })).toHaveCount(0);
      await expect(panel.getByRole("group", { name: text.fixedQuestion, exact: true })).toHaveCount(0);
      if (phone) expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await fitsWidth(page)).toBe(true);
      await expect(page).toHaveScreenshot(`helpdesk-system-${language}-${width}.png`, { fullPage: !phone });
    });
  }
}
