import type { HelpdeskConfirmationSend, HelpdeskLimitsBody, HelpdeskMessage, HelpdeskRequestDetail, HelpdeskRequestListItem, HelpdeskRequestPage, HelpdeskSettings, HelpdeskSettingValues, HelpdeskSimilarRequest, HelpdeskSimilarRequestState, HelpdeskVideoUpload } from "@/features/helpdesk/api/helpdesk";

/// A row or a detail as the backend sends them: a «Sistema» request comes without `requesterName` (SO62-A).
type WithoutRequester<T> = Omit<T, "requesterName"> & { requesterName?: string | null };
import exportedLimits from "../fixtures/helpdesk-http/helpdesk-limits.json" with { type: "json" };
import initialSettings from "../fixtures/helpdesk-http/helpdesk-settings.json" with { type: "json" };

// The exported `version` is the backend commit of each export, and the scenes show it: they keep one, so a new export does not
// change them.
const limits = { ...exportedLimits, version: "54679f96845fc2f8697625a02b110466e6b8430c" } satisfies HelpdeskLimitsBody;

/**
 * Soporte (SO1, SO2, SO3, SO5, SO6-A, SO7-A, SO8, SO30-B, SO31-A, SO32 to SO35, SO50-A and SO72-A) without a server. The limits are
 * the body the backend exports (`fixtures/helpdesk-http`), with `classifies` in `helpdesk-classifies`, where the installation's AI
 * sorts the requests (SO50-A);
 * the requests are a double written by hand with the shape of the exported pages, with titles of any business, the people of the
 * other scenes and the five states, two of Ana's with something new. `helpdesk` is whoever asks for help and `helpdesk-all` also
 * reads the requests of the company («De todos»). `helpdesk-loading` never answers the list, `helpdesk-empty` has no requests,
 * `helpdesk-error` fails with its code, `helpdesk-wait` asks to wait (429), `helpdesk-denied` cannot ask for help and
 * `helpdesk-no-captures` keeps no screenshots. The question to Jira answers at once, except in `helpdesk-refreshing`, where it never
 * answers, and in `helpdesk-jira-down`, where Jira does not answer. The send goes by XMLHttpRequest, outside this fetch double:
 * each scene answers it. An open request (SO6-A) is a double with the shape of the exported detail: the conversation of SOP-104 with
 * a reply that failed, SOP-118 without replies (and with `origin: "whatsapp"` in `helpdesk-whatsapp`, SO72-A), the one still «Enviando»
 * and Juan's, seen with «De todos». `helpdesk-request-loading`
 * never answers it, `helpdesk-request-error` fails with its code and `helpdesk-request-missing` does not find it. A reply is kept in
 * its conversation «Enviando», as if Jira had not taken it yet, except in `helpdesk-replying`, where it never gets an answer.
 * `helpdesk-followed` (SO42) starts with Ana following Laura's SOP-101, with something new and a conversation of several people.
 * Phase 6: in `helpdesk-confirm` (SO61-A) the support fixed Ana's SOP-99 and «¿Se arregló?» waits for her; her answer arrives
 * «Enviando» and, with «Sigue pasando», the next question to Jira finds the ticket reopened: «Recibido» and the answer sent.
 * `helpdesk-system` (SO62-A) reads «De todos» with SOP-140, a failure the app sent by itself that came back after it was resolved.
 * `helpdesk-reply-uncertain` (SO60-A) gets a 5xx with its code for a reply, an uncertain save. What the backend writes («Se
 * arregló.», «Sigue pasando. …», «Volvió a pasar. …» and the «Sistema» title and description) stays in Spanish in both languages,
 * as it reaches the support.
 */
export function createHelpdeskVisualFixtures(language: "es" | "en", scenario: string) {
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const es = language === "es";
  const requests: HelpdeskRequestListItem[] = [
    { id: "0199c0de-0000-7000-8000-000000000006", ticketKey: null, type: "problem", state: "sending", createdAtUtc: "2026-11-29T14:42:00Z", requesterName: "Ana Pérez",
      title: es ? "El Excel de respuestas sale sin la columna de fotos" : "The responses spreadsheet comes without the photos column" },
    { id: "0199c0de-0000-7000-8000-000000000005", ticketKey: "SOP-127", type: "problem", state: "received", createdAtUtc: "2026-11-27T12:18:00Z", requesterName: "Juan Gómez",
      title: es ? "Al publicar en WhatsApp aparece «Algo salió mal»" : "Publishing on WhatsApp shows «Something went wrong»" },
    { id: "0199c0de-0000-7000-8000-000000000001", ticketKey: "SOP-118", type: "problem", state: "received", createdAtUtc: "2026-11-20T18:40:00Z", requesterName: "Ana Pérez",
      title: es ? "El mapa de la pregunta de ubicación no carga" : "The map of the location question does not load" },
    { id: "0199c0de-0000-7000-8000-000000000004", ticketKey: "SOP-104", type: "improvement", state: "inProgress", createdAtUtc: "2026-11-12T21:02:00Z", requesterName: "Ana Pérez",
      hasNews: true, title: es ? "Poder filtrar las respuestas por fecha de carga" : "Filter the responses by the date they were loaded" },
    { id: "0199c0de-0000-7000-8000-000000000003", ticketKey: null, type: "improvement", state: "failed", createdAtUtc: "2026-11-05T13:30:00Z", requesterName: "Laura Ríos",
      title: es ? "Exportar la lista de pedidos a una planilla" : "Export the list of requests to a spreadsheet" },
    { id: "0199c0de-0000-7000-8000-000000000002", ticketKey: "SOP-99", type: "problem", state: "resolved", createdAtUtc: "2026-10-30T16:05:00Z", requesterName: "Ana Pérez",
      hasNews: true, title: es ? "La foto no se adjunta desde el celular" : "The photo does not attach from the phone" },
  ];
  // Open requests of colleagues that «Pedidos parecidos» (SO40-A) offers when writing a title about the dashboard, without changing
  // the rows of the existing list scenes.
  const similarRequests: HelpdeskRequestListItem[] = [
    { id: "0199c0de-0000-7000-8000-000000000008", ticketKey: "SOP-101", type: "problem", state: "inProgress", createdAtUtc: "2026-11-28T16:15:00Z", requesterName: "Laura Ríos",
      title: es ? "Los totales del tablero no coinciden con la planilla" : "The dashboard totals do not match the spreadsheet" },
    { id: "0199c0de-0000-7000-8000-000000000009", ticketKey: "SOP-112", type: "problem", state: "received", createdAtUtc: "2026-11-30T11:20:00Z", requesterName: "Juan Gómez",
      title: es ? "El tablero muestra en cero el filtro del mes" : "The dashboard shows zero for the month filter" },
  ];
  // What each request says and its conversation, by date; the ids of the messages and the captures follow the request's.
  const support = (id: string, createdAtUtc: string, text: string) => ({ id, author: "support" as const, text, createdAtUtc, state: null });
  // A reply of a person of the company, as the server sends it: Ana's own by default (`isMine`, «Vos»); another person, with only
  // their name.
  const reply = (id: string, createdAtUtc: string, text: string, state: "sending" | "sent" | "failed", authorName = "Ana Pérez"): HelpdeskMessage => ({
    id, author: "requester", authorName, ...(authorName === "Ana Pérez" ? { isMine: true as const } : {}), text, createdAtUtc, state,
  });
  const adhesion = (id: string, createdAtUtc: string, authorName: string, text: string, state: "sending" | "sent" | "failed", isMine = false): HelpdeskMessage => ({
    id, author: "requester", authorName, ...(isMine ? { isMine: true as const } : {}), kind: "meToo", text, createdAtUtc, state,
  });
  const conversations: Record<string, Pick<HelpdeskRequestDetail, "description" | "captures" | "video" | "messages">> = {
    "0199c0de-0000-7000-8000-000000000004": {
      description: es ? "Necesitamos filtrar las respuestas por la fecha en que se cargaron, no sólo por la fecha en que se enviaron."
        : "We need to filter the responses by the date they were loaded, not only by the date they were sent.",
      captures: [{ id: "0199c0de-0000-7000-8000-000000000041", contentType: "image/png" }, { id: "0199c0de-0000-7000-8000-000000000042", contentType: "image/png" }],
      video: scenario === "helpdesk-video" ? { id: "0199c0de-0000-7000-8000-000000000049", contentType: "video/mp4" } : null,
      messages: [
        support("0199c0de-0000-7000-8000-000000000043", "2026-11-13T13:12:00Z", es ? "Gracias, Ana. ¿Lo necesitás en la lista de respuestas o también en el Excel?"
          : "Thanks, Ana. Do you need it in the list of responses or in the spreadsheet too?"),
        reply("0199c0de-0000-7000-8000-000000000044", "2026-11-13T14:05:00Z", es ? "En los dos, si se puede." : "In both, if possible.", "sent"),
        support("0199c0de-0000-7000-8000-000000000045", "2026-11-28T12:30:00Z", es ? "Ya está en curso: sale en la próxima versión y te avisamos acá."
          : "It is in progress: it comes in the next version and we will let you know here."),
        reply("0199c0de-0000-7000-8000-000000000046", "2026-12-01T13:41:00Z", es ? "Gracias, quedo atenta." : "Thanks, I'll keep an eye on it.", "failed"),
      ],
    },
    "0199c0de-0000-7000-8000-000000000001": {
      description: es ? "Al abrir la pregunta de ubicación, el mapa queda en gris y no muestra el punto." : "When I open the location question, the map stays grey and does not show the point.",
      captures: [{ id: "0199c0de-0000-7000-8000-000000000011", contentType: "image/png" }], video: null, messages: [],
    },
    "0199c0de-0000-7000-8000-000000000006": {
      description: es ? "Bajo el Excel de «Visita» y la columna de fotos viene vacía, aunque las respuestas tienen fotos."
        : "I download the spreadsheet of «Visit» and the photos column is empty, although the responses have photos.",
      captures: [], video: null, messages: [],
    },
    "0199c0de-0000-7000-8000-000000000005": {
      description: es ? "Al publicar el formulario en WhatsApp aparece «Algo salió mal» y no se publica." : "Publishing the form on WhatsApp shows «Something went wrong» and it is not published.",
      captures: [], video: null, messages: [support("0199c0de-0000-7000-8000-000000000051", "2026-11-28T18:20:00Z", es ? "Gracias, Juan. Lo estamos revisando." : "Thanks, Juan. We are looking into it.")],
    },
    "0199c0de-0000-7000-8000-000000000002": {
      description: es ? "Elijo la foto, aparece cargando y después la pregunta queda vacía."
        : "I choose the photo, it shows loading and then the question stays empty.",
      captures: [],
      video: { id: "0199c0de-0000-7000-8000-000000000021", contentType: "video/mp4" },
      messages: [
        support("0199c0de-0000-7000-8000-000000000022", "2026-10-30T16:40:00Z", es ? "Gracias. ¿Pasa con cualquier foto o sólo con las de la cámara?"
          : "Thanks. Does it happen with any photo or only with camera photos?"),
      ],
    },
    "0199c0de-0000-7000-8000-000000000008": {
      description: es ? "En el tablero mensual los totales no coinciden con la planilla descargada con el mismo filtro."
        : "In the monthly dashboard the totals do not match the spreadsheet downloaded with the same filter.",
      captures: [{ id: "0199c0de-0000-7000-8000-000000000081", contentType: "image/png" }],
      video: null,
      messages: [
        support("0199c0de-0000-7000-8000-000000000082", "2026-11-28T19:10:00Z", es ? "Gracias, Laura. Estamos revisando el redondeo por fila."
          : "Thanks, Laura. We are checking the per-row rounding."),
        adhesion("0199c0de-0000-7000-8000-000000000083", "2026-11-29T12:12:00Z", "Jorge Díaz",
          es ? "En el reporte semanal el total del mes tampoco cierra." : "In the weekly report the monthly total does not add up either.", "sent"),
      ],
    },
    "0199c0de-0000-7000-8000-000000000009": {
      description: es ? "Al elegir el mes actual en el filtro del tablero las tarjetas quedan en cero."
        : "When choosing the current month in the dashboard filter the cards stay at zero.",
      captures: [], video: null, messages: [],
    },
  };
  if (scenario === "helpdesk-deleted") {
    const target = requests.find(item => item.id === "0199c0de-0000-7000-8000-000000000002");
    if (target) target.state = "deleted";
  }
  const everyone = scenario === "helpdesk-all" || scenario === "helpdesk-system";
  let settings: HelpdeskSettings = { ...initialSettings };
  /// The own or followed requests whose detail was read: the list no longer marks them.
  const seen = new Set<string>();
  /// Requests Ana joined with «A mí también me pasa» (SO41).
  const followed = new Set<string>();
  /// Ana follows a colleague's request: it goes into «Míos» by date, with the name of whoever asked (SO42).
  const follow = (id: string, hasNews?: true) => {
    followed.add(id);
    const colleague = similarRequests.find(item => item.id === id);
    if (!colleague || requests.some(item => item.id === id)) return;
    const insertAt = requests.findIndex(item => item.createdAtUtc < colleague.createdAtUtc);
    const row = { ...colleague, ...(hasNews ? { hasNews } : {}) };
    if (insertAt < 0) requests.push(row);
    else requests.splice(insertAt, 0, row);
  };
  // `helpdesk-followed` (SO42): Ana already joined Laura's SOP-101, which has something new for her, and the conversation has
  // several people of the company: Laura, Jorge and Ana herself, on the right with their names, and the support on the left.
  if (scenario === "helpdesk-followed") {
    follow("0199c0de-0000-7000-8000-000000000008", true);
    conversations["0199c0de-0000-7000-8000-000000000008"]!.messages.push(
      adhesion("0199c0de-0000-7000-8000-000000000084", "2026-11-30T13:41:00Z", "Ana Pérez",
        es ? "En el resumen mensual los totales tampoco coinciden con la planilla." : "In the monthly summary the totals do not match the spreadsheet either.",
        "sent", true),
      reply("0199c0de-0000-7000-8000-000000000085", "2026-11-30T14:05:00Z",
        es ? "Gracias por sumarse. Pasa con los filtros del mes en curso." : "Thanks for joining. It happens with the current month filters.", "sent",
        "Laura Ríos"),
      support("0199c0de-0000-7000-8000-000000000086", "2026-12-01T12:20:00Z", es
        ? "Encontramos el problema en el redondeo; sale en la próxima versión." : "We found the problem in the rounding; it comes in the next version."),
    );
  }
  // `helpdesk-confirm` (SO61-A): Ana's SOP-99, resolved, with the support asking her to try the fix.
  const confirming = scenario === "helpdesk-confirm";
  const confirmId = "0199c0de-0000-7000-8000-000000000002";
  let confirmation: HelpdeskMessage | undefined;
  /// The next question to Jira after the answer: the message is sent and, with «Sigue pasando», the ticket is open again.
  let delivered = false;
  if (confirming) {
    conversations[confirmId]!.messages.push(support("0199c0de-0000-7000-8000-000000000023", "2026-12-01T12:45:00Z", es
      ? "Ya está corregido en la versión 2026.12.01. ¿Lo podés probar?" : "It is fixed in version 2026.12.01. Can you try it?"));
  }
  const reopened = (id: string) => confirming && id === confirmId && delivered && confirmation?.kind === "stillHappening";
  // `helpdesk-system` (SO62-A): the failure the app sent by itself, resolved by the support, came back and reopened it.
  const systemId = "0199c0de-0000-7000-8000-000000000010";
  const systemRow = { id: systemId, ticketKey: "SOP-140", type: "problem", state: "received", createdAtUtc: "2026-12-01T06:14:00Z",
    origin: "system", title: "Falla en EmailDispatchBackgroundService: SmtpException" } satisfies WithoutRequester<HelpdeskRequestListItem>;
  const systemDetail = {
    ...systemRow, isMine: false, captures: [], video: null,
    description: "Dónde: EmailDispatchBackgroundService\nFalla: System.Net.Mail.SmtpException\n"
      + "Código: 00-7c1e9a40d2b84f6c9e0a3b5d6f718293-1a2b3c4d5e6f7081-01\nVersión: 2026.12.01",
    messages: [
      support("0199c0de-0000-7000-8000-000000000101", "2026-12-01T11:20:00Z", es
        ? "Lo corregimos en la versión 2026.12.01." : "We fixed it in version 2026.12.01."),
      { id: "0199c0de-0000-7000-8000-000000000102", author: "requester", kind: "recurred", state: "sent", createdAtUtc: "2026-12-01T14:32:00Z",
        text: "Volvió a pasar. Código: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01" },
    ],
  } satisfies WithoutRequester<HelpdeskRequestDetail>;
  /// A screenshot of the app as the person attached it: a band of the app and a box of color.
  const capture = async (fill: string) => {
    const canvas = new OffscreenCanvas(320, 200);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#f4f6f0"; context.fillRect(0, 0, 320, 200);
    context.fillStyle = "#24352b"; context.fillRect(0, 0, 320, 28);
    context.fillStyle = fill; context.fillRect(40, 60, 240, 100);
    return new Response(await canvas.convertToBlob({ type: "image/png" }), { headers: { "Content-Type": "image/png" } });
  };
  return {
    permissions: scenario === "helpdesk-denied" || scenario.startsWith("helpdesk-settings") ? [] : everyone ? ["helpdesk.request", "helpdesk.readall"] : ["helpdesk.request"],
    async handle(request: Request): Promise<Response | undefined> {
      const url = new URL(request.url);
      if (url.pathname === "/api/helpdesk/settings") {
        if (request.method === "GET") return json(settings satisfies HelpdeskSettings);
        const { expectedRevision, ...values } = await request.json() as HelpdeskSettingValues & { expectedRevision: number };
        if (scenario === "helpdesk-settings-conflict" && expectedRevision === 0) {
          settings = { ...settings, maxVideoMiB: 60, revision: 1 };
          return json({ status: 409, code: "Helpdesk.Settings.RevisionConflict" }, 409);
        }
        settings = { ...values, revision: settings.revision + 1 };
        return json(settings satisfies HelpdeskSettings);
      }
      if (url.pathname === "/api/helpdesk/limits") {
        if (scenario === "helpdesk-no-captures") {
          // Without private storage the backend leaves out the video's limits (AB-257).
          const { maxVideoBytes: _bytes, maxRecordingSeconds: _seconds, videoTypes: _types, ...withoutStorage } = limits;
          return json({ ...withoutStorage, maxCaptures: 0 } satisfies HelpdeskLimitsBody);
        }
        if (scenario === "helpdesk-classifies") return json({ ...limits, classifies: true } satisfies HelpdeskLimitsBody);
        return json(limits satisfies HelpdeskLimitsBody);
      }
      if (url.pathname === "/api/helpdesk/videos" && request.method === "POST") {
        const grant: HelpdeskVideoUpload = {
          key: "helpdesk/videos/0199c0de-0000-7000-8000-0000000000a1/0199c0de-0000-7000-8000-0000000000b1",
          uploadUrl: new URL("/__visual/helpdesk-video?sv=2024-11-04&sig=fake", request.url).toString(),
          expiresAtUtc: "2026-12-01T16:00:00Z",
        };
        return json(grant);
      }
      if (url.pathname === "/__visual/helpdesk-video" && request.method === "PUT") {
        return new Response(null, { status: 201 });
      }
      if (url.pathname === "/api/helpdesk/refresh" && request.method === "POST") {
        if (scenario === "helpdesk-refreshing") return new Promise<Response>(() => {});
        if (scenario === "helpdesk-jira-down") return json({ title: "Error", status: 500, code: "Helpdesk.Sync.JiraUnavailable", traceId: "00-7d3c1a5e9b2f4c6d8e0a1b2c3d4e5f60-1a2b3c4d5e6f7a8b-01",
          detail: es ? "No pudimos consultar al soporte: lo que ves puede no estar al día." : "We could not reach support: what you see may not be up to date." }, 500);
        if (confirmation) delivered = true;
        return new Response(null, { status: 204 });
      }
      if (url.pathname === "/api/helpdesk/requests/similar" && request.method === "GET") {
        const title = (url.searchParams.get("title") ?? "").trim().toLocaleLowerCase();
        const matches: HelpdeskSimilarRequest[] = title.length >= 3 && /tablero|dashboard/.test(title)
          ? similarRequests.map(({ id, ticketKey, title: itemTitle, state }) => ({
              id, ticketKey: ticketKey!, title: itemTitle, state: state as HelpdeskSimilarRequestState,
            }))
          : [];
        return json(matches);
      }
      const joined = /^\/api\/helpdesk\/requests\/([^/]+)\/joins$/.exec(url.pathname);
      if (joined && request.method === "POST") {
        const [, id] = joined;
        const { text } = await request.json() as { text?: string | null };
        follow(id);
        const message = adhesion("0199c0de-0000-7000-8000-000000000089", "2026-12-01T15:00:00Z", "Ana Pérez", (text ?? "").trim(), "sending", true);
        conversations[id]?.messages.push(message);
        return json(message satisfies HelpdeskMessage, 202);
      }
      const confirmed = /^\/api\/helpdesk\/requests\/([^/]+)\/confirmation$/.exec(url.pathname);
      if (confirmed && request.method === "POST") {
        const answer = await request.json() as HelpdeskConfirmationSend;
        confirmation = {
          id: "0199c0de-0000-7000-8000-000000000024", author: "requester", authorName: "Ana Pérez", isMine: true, createdAtUtc: "2026-12-01T15:00:00Z",
          state: "sending", ...answer.fixed ? { kind: "fixed", text: "Se arregló." } : { kind: "stillHappening", text: "Sigue pasando. " + answer.text },
        };
        return json(confirmation satisfies HelpdeskMessage, 202);
      }
      const replied = /^\/api\/helpdesk\/requests\/([^/]+)\/replies$/.exec(url.pathname);
      if (replied && request.method === "POST") {
        if (scenario === "helpdesk-replying") return new Promise<Response>(() => {});
        if (scenario === "helpdesk-reply-uncertain") return json({ title: "Error", status: 500, code: "Server.Unexpected", traceId: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01" }, 500);
        const { text } = await request.json() as { text: string };
        const message = reply("0199c0de-0000-7000-8000-000000000047", "2026-12-01T15:00:00Z", text, "sending");
        conversations[replied[1]]?.messages.push(message);
        return json(message satisfies HelpdeskMessage, 202);
      }
      const opened = /^\/api\/helpdesk\/requests\/([^/]+)(?:\/captures\/([^/]+))?$/.exec(url.pathname);
      if (opened && request.method === "DELETE") {
        const [, id] = opened;
        const index = requests.findIndex(item => item.id === id);
        if (index >= 0) requests.splice(index, 1);
        return new Response(null, { status: 204 });
      }
      if (opened && request.method === "GET") {
        const [, id, fileId] = opened;
        if (fileId) {
          if (fileId.endsWith("21") || fileId.endsWith("49")) {
            return new Response(new Uint8Array([0x00, 0x00, 0x00, 0x18]), { headers: { "Content-Type": "video/mp4" } });
          }
          return capture(fileId.endsWith("42") ? "#7a5c2e" : "#285a3d");
        }
        if (scenario === "helpdesk-request-loading") return new Promise<Response>(() => {});
        if (scenario === "helpdesk-request-error") return json({ title: "Error", status: 500, code: "Server.Unexpected", traceId: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" }, 500);
        // Nobody asked a «Sistema» request: no `requesterName`, nobody replies, joins or confirms it (SO62-A).
        if (scenario === "helpdesk-system" && id === systemId) return json(systemDetail);
        const row = requests.find(item => item.id === id) ?? similarRequests.find(item => item.id === id);
        const conversation = conversations[id];
        const isOpen = row?.state === "received" || row?.state === "inProgress";
        const isMine = row?.requesterName === "Ana Pérez";
        const isFollowing = followed.has(id);
        if (scenario === "helpdesk-request-missing" || !row || !conversation || !everyone && !isMine && !isFollowing && !isOpen) {
          return json({ title: es ? "No encontrado" : "Not found", status: 404, code: "Helpdesk.Request.NotFound", detail: es ? "No encontramos el pedido." : "We could not find the request." }, 404);
        }
        // Reading their own or followed request clears what was new for whoever opens it, as the server does.
        if (isMine || isFollowing) seen.add(id);
        const answered = confirming && id === confirmId ? confirmation : undefined;
        return json({
          id, ticketKey: row.ticketKey, type: row.type, title: row.title, createdAtUtc: row.createdAtUtc, state: reopened(id) ? "received" : row.state,
          ...(scenario === "helpdesk-whatsapp" ? { origin: "whatsapp" as const } : {}),
          requesterName: row.requesterName!, isMine,
          ...(isFollowing ? { isFollowing: true as const } : {}),
          ...(!isMine && !isFollowing && isOpen ? { canJoin: true as const } : {}),
          ...((isMine || isFollowing) && row.ticketKey && row.state !== "deleted" ? { canReply: true as const } : {}),
          ...(confirming && id === confirmId && !confirmation ? { canConfirm: true as const } : {}),
          ...conversation,
          messages: answered ? [...conversation.messages, { ...answered, state: delivered ? "sent" : "sending" }] : conversation.messages,
        } satisfies HelpdeskRequestDetail);
      }
      if (url.pathname !== "/api/helpdesk/requests" || request.method !== "GET") return undefined;
      if (scenario === "helpdesk-loading") return new Promise<Response>(() => {});
      if (scenario === "helpdesk-error") return json({ title: "Error", status: 500, code: "Server.Unexpected", traceId: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" }, 500);
      if (scenario === "helpdesk-wait") return json({ title: es ? "Demasiados pedidos" : "Too many requests", status: 429, code: "RateLimit.Exceeded",
        detail: es ? "Hiciste demasiadas consultas seguidas. Probá en unos segundos." : "You made too many requests in a row. Try again in a few seconds.", retryAfter: 45 }, 429);
      const all = url.searchParams.get("scope") === "all";
      const search = url.searchParams.get("search")?.toLocaleLowerCase();
      const type = url.searchParams.get("type");
      const state = url.searchParams.get("state");
      const listed: WithoutRequester<HelpdeskRequestListItem>[] = scenario === "helpdesk-empty" ? [] : [...scenario === "helpdesk-system" && all ? [systemRow] : [], ...requests
        .filter(item => all || item.requesterName === "Ana Pérez" || followed.has(item.id))
        // «Pidió» goes always, also in «Míos», as the server sends it (SO42).
        .map(item => ({ ...item, state: reopened(item.id) ? "received" as const : item.state, hasNews: seen.has(item.id) ? undefined : item.hasNews }))];
      const items = listed.filter(item => (!type || item.type === type) && (!state || item.state === state) && (!search || item.title.toLocaleLowerCase().includes(search)));
      const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
      const page = { items, page: 1, pageSize, totalCount: items.length, totalPages: items.length ? 1 : 0, hasPrevious: false, hasNext: false } satisfies Omit<HelpdeskRequestPage, "items"> & { items: WithoutRequester<HelpdeskRequestListItem>[] };
      return json(page);
    },
  };
}
