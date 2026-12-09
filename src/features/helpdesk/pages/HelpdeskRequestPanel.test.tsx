import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskRequestDetail, HelpdeskRequestPage } from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
/// The request with its captures and its conversation, as the backend exports it: a reply of Ana still «Enviando».
const exported = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
const mine = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
const [, followedRow, newsRow] = mine.items;
/// The detail of a row of «Míos»: the exported conversation with the row's id, number, type, title and state.
const detailOf = (id: string): HelpdeskRequestDetail => {
  const row = mine.items.find(item => item.id === id);
  return row ? { ...exported, id, ticketKey: row.ticketKey, type: row.type, title: row.title, state: row.state } : exported;
};

let refreshes = 0;

/// Whoever opens Soporte with the module installed. The list is the exported page of «Míos»; `detail` answers each request
/// (the exported conversation by default) and `refresh` the question to Jira (204 by default). The reads of each request are kept.
function setup({ permissions = ["helpdesk.request"], culture = "es", detail, refresh }: { permissions?: readonly string[];
  culture?: "es" | "en"; detail?: (id: string) => Response | Promise<Response>; refresh?: () => Response | Promise<Response> } = {}) {
  const reads: string[] = [];
  server.use(
    http.post("/api/helpdesk/refresh", () => { refreshes++; return refresh ? refresh() : HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false }); }),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, culture, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: culture,
      defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: ["helpdesk"] })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/requests/:id", ({ params }) => {
      const id = String(params.id);
      reads.push(id);
      return detail ? detail(id) : HttpResponse.json(detailOf(id));
    }),
    http.get("/api/helpdesk/requests/:id/captures/:fileId", () => new HttpResponse(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } })),
  );
  return reads;
}

/// The question to Jira and the reads after it are over: «Actualizar» is on again.
const refreshed = () => screen.findByRole("button", { name: "Actualizar" });
const panel = () => screen.findByRole("region", { name: "Pedido" });
const messages = (region: HTMLElement) => within(within(region).getByLabelText("Conversación")).getAllByRole("article");

beforeEach(() => {
  queryClient.clear();
  refreshes = 0;
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:capture");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("El pedido (SO6-A)", () => {
  it("opens the request next to the list with its state, its grey line and its conversation, the request first", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "Exportar a planilla" })).toBeVisible();
    expect(within(region).getByText("En curso")).toBeVisible();
    // The number, the type and the date and time it was sent, in the person's zone; who asked only when it is someone else.
    expect(within(region).getByText(`${exported.ticketKey} · Mejora · 05/12/2026, 18:36`)).toBeVisible();
    // The list stays in sight next to the panel.
    expect(screen.getByRole("heading", { level: 1, name: "Soporte" })).toBeVisible();

    const conversation = within(region).getByLabelText("Conversación");
    expect(within(conversation).getByText("05/12/2026")).toBeVisible();
    const [request, support, reply] = messages(region);
    // The request itself goes first, on the side of whoever asked, with its captures, which open.
    expect(request).toHaveAccessibleName("Mensaje saliente");
    expect(request).toHaveTextContent("Lo que necesito es exportar.");
    expect(request).toHaveTextContent(/Vos ·\s*18:36$/);
    expect(within(request).getAllByRole("button", { name: /^Ver la captura \d/ })).toHaveLength(2);
    // The support on the other side.
    expect(support).toHaveAccessibleName("Mensaje recibido");
    expect(support).toHaveTextContent("Ya lo estamos viendo");
    expect(support).toHaveTextContent(/Soporte ·\s*18:35$/);
    // A reply that did not reach Jira yet says so after the hour.
    expect(reply).toHaveAccessibleName("Mensaje saliente");
    expect(reply).toHaveTextContent(/^Gracias, quedo atentaVos ·\s*18:36\s*Enviando$/);
  });

  it("opens a capture of the request in the viewer", async () => {
    setup();
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    await waitFor(() => expect(within(region).getByRole("button", { name: "Ver la captura 2" })).toBeVisible());
    await user.click(within(region).getByRole("button", { name: "Ver la captura 2" }));
    const viewer = await screen.findByRole("dialog", { name: "Captura 2" });
    expect(within(viewer).getByRole("img", { name: "captura-2.png" })).toBeVisible();
  });

  it("names who asked instead of «Vos» in someone else's request", async () => {
    setup({
      permissions: ["helpdesk.request", "helpdesk.readall"],
      detail: () => HttpResponse.json({
        ...exported,
        isMine: false,
        canReply: undefined,
        requesterName: "Bruno Pruebas",
        messages: exported.messages.map(message =>
          message.author === "requester" ? { ...message, authorName: "Bruno Pruebas", isMine: undefined } : message),
      }),
    });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(await within(region).findByText(`${exported.ticketKey} · Mejora · Bruno Pruebas · 05/12/2026, 18:36`)).toBeVisible();
    const [request, , reply] = messages(region);
    expect(request).toHaveTextContent(/Bruno Pruebas ·\s*18:36$/);
    expect(reply).toHaveTextContent(/Bruno Pruebas ·\s*18:36\s*Enviando$/);
    expect(within(region).queryByText(/Vos/)).not.toBeInTheDocument();
  });

  // AB-258 and AB-259: the backend leaves out `requesterName` and `authorName` when the account has no name. Its own request
  // reads as any other, with «Vos»; someone else's says «Sin nombre» where the name goes, never who asked nor «Vos».
  it("opens the request of an account without a name as the backend sends it, with «Vos» in its own messages", async () => {
    const unnamed = cohort.json("helpdesk-request-detail-unnamed.json") as HelpdeskRequestDetail;
    setup({ detail: () => cohort.response("helpdesk-request-detail-unnamed.json") });
    renderRouteWithProviders("/soporte/" + unnamed.id);
    const region = await panel();
    expect(await within(region).findByText(`${unnamed.ticketKey} · Problema · 05/12/2026, 18:36`)).toBeVisible();
    const [request, support, reply] = messages(region);
    expect(request).toHaveTextContent(/^Entro a Pedidos y la lista queda en blanco\.Vos ·\s*18:36$/);
    expect(support).toHaveTextContent(/^Ya lo estamos viendo\.Soporte ·\s*18:37$/);
    expect(reply).toHaveTextContent(/^Gracias, quedo atento\.Vos ·\s*18:38$/);
  });

  it("names «Sin nombre» who asked without a name, in the grey line and in the conversation, in both languages", async () => {
    const i18n = (await import("@/shared/i18n")).default;
    const unnamed = cohort.json("helpdesk-request-detail-unnamed.json") as HelpdeskRequestDetail;
    // The same request, opened by someone else with «De todos».
    const someoneElses = () => HttpResponse.json({ ...unnamed, isMine: false, canReply: undefined,
      messages: unnamed.messages.map(({ isMine: _isMine, ...message }) => message) });
    setup({ permissions: ["helpdesk.request", "helpdesk.readall"], detail: someoneElses });
    try {
      const first = renderRouteWithProviders("/soporte/" + unnamed.id);
      const region = await panel();
      expect(await within(region).findByText(`${unnamed.ticketKey} · Problema · Sin nombre · 05/12/2026, 18:36`)).toBeVisible();
      const [request, , reply] = messages(region);
      expect(request).toHaveTextContent(/Sin nombre ·\s*18:36$/);
      expect(reply).toHaveTextContent(/^Gracias, quedo atento\.Sin nombre ·\s*18:38$/);
      expect(within(region).queryByText(/Vos/)).not.toBeInTheDocument();
      first.unmount();

      await act(() => i18n.changeLanguage("en"));
      queryClient.clear();
      setup({ culture: "en", permissions: ["helpdesk.request", "helpdesk.readall"], detail: someoneElses });
      renderRouteWithProviders("/soporte/" + unnamed.id);
      const enRegion = await screen.findByRole("region", { name: "Request" });
      expect(await within(enRegion).findByText(`${unnamed.ticketKey} · Problem · Unnamed · 12/05/2026, 6:36 PM`)).toBeVisible();
      expect(within(within(enRegion).getByLabelText("Conversation")).getAllByRole("article")[0]).toHaveTextContent(/Unnamed ·\s*6:36 PM$/);
    } finally {
      await act(() => i18n.changeLanguage("es"));
    }
  });

  it("names «Sin nombre» a follower without a name in an own request, instead of «Vos»", async () => {
    // An adhesion and a reply of someone without a name come without `authorName` and without `isMine`.
    setup({ detail: () => HttpResponse.json({ ...exported, messages: [...exported.messages,
      { id: "01a246cb-6300-7000-8000-000000000001", author: "requester", text: "", createdAtUtc: "2026-12-05T15:29:33Z", state: "sent", kind: "meToo" },
      { id: "01a246cb-6300-7000-8000-000000000002", author: "requester", text: "Me pasa lo mismo.", createdAtUtc: "2026-12-05T15:30:33Z", state: "sent" },
    ] } satisfies HelpdeskRequestDetail) });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    await within(region).findByText(`${exported.ticketKey} · Mejora · 05/12/2026, 18:36`);
    const [request, , own, joined, reply] = messages(region);
    expect(request).toHaveTextContent(/Vos ·\s*18:36$/);
    expect(own).toHaveTextContent(/Vos ·\s*18:36\s*Enviando$/);
    expect(joined).toHaveTextContent(/^A mí también me pasa\.Sin nombre ·\s*12:29$/);
    expect(reply).toHaveTextContent(/^Me pasa lo mismo\.Sin nombre ·\s*12:30$/);
  });

  // SO41 and SO42 (AB-209): in a request followed by several people, the people of the company go on the right with their name
  // («Vos» for whoever opens it) and the support on the left; an adhesion says «A mí también me pasa.» and then what was written.
  it("puts each person of the company on the right with their name and «Vos», the support on the left, and the adhesions with their text", async () => {
    const followed = cohort.json("helpdesk-request-detail-followed.json") as HelpdeskRequestDetail;
    setup({ detail: () => cohort.response("helpdesk-request-detail-followed.json") });
    renderRouteWithProviders("/soporte/" + followed.id);
    const region = await panel();
    expect(await within(region).findByText(`${followed.ticketKey} · Problema · Ana Pruebas · 05/12/2026, 18:39`)).toBeVisible();
    const [request, joined, support, colleague, mineOnItsWay] = messages(region);
    expect(request).toHaveAccessibleName("Mensaje saliente");
    expect(request).toHaveTextContent(/^Toco Guardar y aparece un mensaje inesperado\..*Ana Pruebas ·\s*18:39$/);
    expect(joined).toHaveAccessibleName("Mensaje saliente");
    expect(joined).toHaveTextContent(/^A mí también me pasa\. Me pasa también desde hoy a la mañana\.Vos ·\s*18:39$/);
    expect(support).toHaveAccessibleName("Mensaje recibido");
    expect(support).toHaveTextContent(/^Identificamos la causa y estamos preparando el arreglo\.Soporte ·\s*18:40$/);
    expect(colleague).toHaveAccessibleName("Mensaje saliente");
    expect(colleague).toHaveTextContent(/^Avísenme cuando esté disponible\.Ana Pruebas ·\s*18:41$/);
    expect(mineOnItsWay).toHaveAccessibleName("Mensaje saliente");
    expect(mineOnItsWay).toHaveTextContent(/^Quedo atento también\.Vos ·\s*18:42\s*Enviando$/);
  });

  it("says only «A mí también me pasa.» in an adhesion without text, with the name of whoever joined", async () => {
    const followed = cohort.json("helpdesk-request-detail-followed.json") as HelpdeskRequestDetail;
    setup({ detail: () => HttpResponse.json({ ...followed, messages: followed.messages.map(message =>
      message.kind === "meToo" ? { ...message, text: "", authorName: "Carla Pruebas", isMine: undefined } : message) }) });
    renderRouteWithProviders("/soporte/" + followed.id);
    const region = await panel();
    await within(region).findByText(`${followed.ticketKey} · Problema · Ana Pruebas · 05/12/2026, 18:39`);
    expect(messages(region)[1]).toHaveTextContent(/^A mí también me pasa\.Carla Pruebas ·\s*18:39$/);
  });

  // SO72-A (AB-252): a request created from WhatsApp adds «Por WhatsApp» / «Via WhatsApp» right after the type in the grey line,
  // while «Mis pedidos» keeps its columns unchanged.
  it("adds «Por WhatsApp» after the type in the grey line of a WhatsApp request in both languages, without changing «Mis pedidos»", async () => {
    const i18n = (await import("@/shared/i18n")).default;
    const fromWhatsApp = cohort.json("helpdesk-request-detail-whatsapp.json") as HelpdeskRequestDetail;
    setup({ detail: () => cohort.response("helpdesk-request-detail-whatsapp.json") });
    try {
      const first = renderRouteWithProviders("/soporte/" + fromWhatsApp.id);
      const region = await panel();
      expect(await within(region).findByText(`${fromWhatsApp.ticketKey} · Problema · Por WhatsApp · 05/12/2026, 18:38`)).toBeVisible();
      const headers = within(screen.getByRole("table")).getAllByRole("columnheader").map(header => header.textContent?.replace(/[↑↓↕]/g, "").trim());
      expect(headers).toEqual(["Novedad", "N°", "Enviado", "Tipo", "Título", "Pidió", "Estado"]);
      first.unmount();

      await act(() => i18n.changeLanguage("en"));
      queryClient.clear();
      setup({ culture: "en", detail: () => cohort.response("helpdesk-request-detail-whatsapp.json") });
      const second = renderRouteWithProviders("/soporte/" + fromWhatsApp.id);
      const ownEnRegion = await screen.findByRole("region", { name: "Request" });
      expect(await within(ownEnRegion).findByText(`${fromWhatsApp.ticketKey} · Problem · Via WhatsApp · 12/05/2026, 6:38 PM`)).toBeVisible();
      second.unmount();

      queryClient.clear();
      setup({
        culture: "en",
        permissions: ["helpdesk.request", "helpdesk.readall"],
        detail: () => HttpResponse.json({ ...fromWhatsApp, isMine: false, requesterName: "Bruno Pruebas" }),
      });
      renderRouteWithProviders("/soporte/" + fromWhatsApp.id);
      const enRegion = await screen.findByRole("region", { name: "Request" });
      expect(await within(enRegion).findByText(`${fromWhatsApp.ticketKey} · Problem · Via WhatsApp · Bruno Pruebas · 12/05/2026, 6:38 PM`)).toBeVisible();
    } finally {
      await act(() => i18n.changeLanguage("es"));
    }
  });

  it("shows a request still «Enviando» without its number, with only the request and its state after the hour", async () => {
    setup({ detail: () => HttpResponse.json({ ...exported, ticketKey: null, state: "sending", captures: [], messages: [] }) });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(await within(region).findByText("Mejora · 05/12/2026, 18:36")).toBeVisible();
    expect(messages(region)).toHaveLength(1);
    expect(messages(region)[0]).toHaveTextContent(/^Lo que necesito es exportar\.Vos ·\s*18:36\s*Enviando$/);
  });

  it("reads the request again every 2 s while a reply is being sent, and stops when it is settled, also when it failed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let failed = false;
    const reads = setup({ detail: () => HttpResponse.json(failed
      ? { ...exported, messages: exported.messages.map(message => message.state === "sending" ? { ...message, state: "failed" } : message) }
      : exported) });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    await refreshed();
    const before = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(reads.length).toBeGreaterThan(before));
    failed = true;
    await act(() => vi.advanceTimersByTimeAsync(2000));
    // A failed reply says so in the danger tone of the delivery; it is retried by itself, in the server.
    await waitFor(() => expect(messages(region)[2]).toHaveTextContent(/Vos ·\s*18:36\s*No se pudo enviar$/));
    const after = reads.length;
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(reads.length).toBe(after);
  });

  it("keeps the frame with its ring while the request arrives", async () => {
    setup({ detail: async () => { await delay("infinite"); return HttpResponse.json(exported); } });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(within(region).getByRole("status")).toHaveTextContent("Cargando…");
    expect(within(region).queryByLabelText("Conversación")).not.toBeInTheDocument();
  });

  it("offers «Reintentar» when the request fails, with the cause and its code in the notice", async () => {
    let fail = true;
    setup({ detail: () => fail ? HttpResponse.json({ title: "Error", status: 500, code: "Server.Unexpected", traceId }, { status: 500 }) : HttpResponse.json(exported) });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(await within(region).findByRole("heading", { name: "No pudimos cargar el pedido" })).toBeVisible();
    expect(await screen.findByText(new RegExp(traceId))).toBeVisible();
    fail = false;
    await user.click(within(region).getByRole("button", { name: "Reintentar" }));
    expect(await within(region).findByRole("heading", { level: 2, name: "Exportar a planilla" })).toBeVisible();
  });

  it("says it did not find the request, without a notice, when it does not exist or is someone else's", async () => {
    setup({ detail: () => HttpResponse.json({ title: "No encontrado", status: 404, code: "Helpdesk.Request.NotFound", detail: "No encontramos el pedido." }, { status: 404 }) });
    renderRouteWithProviders("/soporte/" + exported.id);
    const region = await panel();
    expect(await within(region).findByRole("heading", { name: "No encontramos el pedido" })).toBeVisible();
    expect(within(region).queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(screen.queryByText("No encontramos el pedido.")).not.toBeInTheDocument();
  });

  it("shows the lack of permission of the page when the server takes it away", async () => {
    setup({ detail: () => HttpResponse.json({ title: "Forbidden", status: 403, code: "Authorization.Forbidden" }, { status: 403 }) });
    renderRouteWithProviders("/soporte/" + exported.id);
    expect(await screen.findByRole("heading", { name: "No tenés permiso" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Pedido" })).not.toBeInTheDocument();
  });
});

describe("Moving through the list and closing (SO6-A, SO7-A)", () => {
  it("goes to the next and the previous request with ↓ and ↑, and Escape gives the focus back to the row's title", async () => {
    setup();
    const user = userEvent.setup();
    const { router } = renderRouteWithProviders(`/soporte/${followedRow.id}?sort=title`);
    let region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "El filtro tarda en abrir" })).toBeVisible();
    expect(within(region).getByText("2 de 3")).toBeVisible();
    await waitFor(() => expect(region).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/" + newsRow.id));
    region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "No guarda el formulario" })).toBeVisible();
    expect(within(region).getByText("SOP-131 · Problema · 05/12/2026, 18:36")).toBeVisible();
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/" + followedRow.id));
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte/" + newsRow.id));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    // ↑ ↓ and closing keep the address of the list: the order and the size the list fixed on opening, as in every list (AB-174).
    await waitFor(() => expect(router.state.location.search).toBe("?sort=title&pageSize=20"));
    expect(screen.queryByRole("region", { name: "Pedido" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByRole("link", { name: "No guarda el formulario" })).toHaveFocus();
  });

  it("shows only the conversation of the request it moves to, never the one of the request it left", async () => {
    // Each request with its own messages: the panel keeps one conversation and one reply, also after ↓ and ↑.
    const own = (id: string): HelpdeskRequestDetail => {
      const base = detailOf(id);
      return { ...base, description: "Pedido: " + base.title, messages: base.messages.map(message => ({ ...message, id: message.id.slice(0, -12) + id.slice(-12), text: message.text + " (" + base.title + ")" })) };
    };
    setup({ detail: id => HttpResponse.json(own(id)) });
    const user = userEvent.setup();
    renderRouteWithProviders(`/soporte/${followedRow.id}?sort=title`);
    let region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "El filtro tarda en abrir" })).toBeVisible();
    await waitFor(() => expect(region).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "No guarda el formulario" })).toBeVisible();
    await waitFor(() => expect(within(region).getAllByLabelText("Conversación")).toHaveLength(1));
    expect(messages(region).map(message => message.textContent).join(" ")).not.toContain(followedRow.title);
    await user.keyboard("{ArrowUp}");
    region = await panel();
    expect(await within(region).findByRole("heading", { level: 2, name: "El filtro tarda en abrir" })).toBeVisible();
    await waitFor(() => expect(within(region).getAllByLabelText("Conversación")).toHaveLength(1));
    expect(within(region).getAllByRole("textbox", { name: "Tu respuesta" }).length).toBeLessThanOrEqual(1);
    expect(messages(region).map(message => message.textContent).join(" ")).not.toContain(newsRow.title);
  });

  it("reads a selected request once and reloads it only when a refresh advances the revision", async () => {
    let revision = 0;
    const selected = mine.items.find(item => item.title === "No guarda el formulario")!.id;
    const reads = setup({ detail: id => HttpResponse.json({ ...detailOf(id), state: "received" }),
      refresh: () => HttpResponse.json({ syncRevision: revision, syncing: false, lastSyncFailed: false }) });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    await refreshed();
    expect(refreshes).toBe(1);

    await user.click(within(table).getByRole("link", { name: "No guarda el formulario" }));
    await within(await panel()).findByRole("heading", { level: 2, name: "No guarda el formulario" });
    expect(refreshes).toBe(1);
    expect(reads).toEqual([selected]);

    await user.click(await refreshed());
    await waitFor(() => expect(refreshes).toBe(2));
    await refreshed();
    expect(reads).toEqual([selected]);

    revision = 1;
    await user.click(await refreshed());
    await waitFor(() => expect(reads).toEqual([selected, selected]));
    expect(refreshes).toBe(3);
  });

  it("takes the dot away from the row when its request opens, without waiting for Jira", async () => {
    // Jira never answers: the list is not read again, and the dot goes because reading the request cleared what was new.
    setup({ refresh: () => new Promise<Response>(() => {}) });
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte");
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("img", { name: "Con novedades" })).toBeVisible();
    await user.click(within(table).getByRole("link", { name: "No guarda el formulario" }));
    expect(await within(await panel()).findByRole("heading", { level: 2, name: "No guarda el formulario" })).toBeVisible();
    await waitFor(() => expect(within(screen.getByRole("table")).queryByRole("img", { name: "Con novedades" })).not.toBeInTheDocument());
  });
});
