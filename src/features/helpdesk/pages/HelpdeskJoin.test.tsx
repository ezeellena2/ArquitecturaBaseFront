import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, delay, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { rememberScreen, rememberTraceId } from "@/shared/lib/supportContext";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type {
  HelpdeskLimits, HelpdeskMessage, HelpdeskRequestDetail, HelpdeskRequestJoinSend, HelpdeskRequestPage,
} from "../api/helpdesk";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");
const colleagueDetail = cohort.json("helpdesk-request-detail-colleague.json") as HelpdeskRequestDetail;
const followedDetail = cohort.json("helpdesk-request-detail-followed.json") as HelpdeskRequestDetail;
const ownDetail = cohort.json("helpdesk-request-detail.json") as HelpdeskRequestDetail;
const joinAccepted = cohort.json("helpdesk-join-accepted.json") as HelpdeskMessage;
const limits = cohort.json("helpdesk-limits.json") as HelpdeskLimits;
const mineWithFollowed = cohort.json("helpdesk-requests-mine.json") as HelpdeskRequestPage;
const mineWithoutColleague: HelpdeskRequestPage = {
  ...mineWithFollowed,
  items: mineWithFollowed.items.filter(item => item.id !== colleagueDetail.id),
  totalCount: mineWithFollowed.items.filter(item => item.id !== colleagueDetail.id).length,
};

const terms = (zone: HTMLElement) => within(zone).getAllByRole("term").map(term => term.textContent);
const definition = (zone: HTMLElement, term: string) =>
  within(zone).getAllByRole("term").find(item => item.textContent === term)?.nextElementSibling?.textContent;

function setup({
  detail,
  list,
  join,
  permissions = ["helpdesk.request"],
}: {
  detail?: () => HelpdeskRequestDetail;
  list?: () => HelpdeskRequestPage;
  join?: (body: HelpdeskRequestJoinSend) => Response | Promise<Response>;
  permissions?: string[];
} = {}) {
  const calls = { detailReads: 0, listReads: 0, meReads: 0, joins: [] as HelpdeskRequestJoinSend[] };
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => {
      calls.meReads++;
      return HttpResponse.json({ ...currentUser, permissions });
    }),
    http.get("/api/settings/presentation", () => HttpResponse.json({
      appearance: initialAppearance,
      defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires",
      defaultPageSize: 20,
      installedFeatures: ["helpdesk"],
    })),
    http.get("/api/helpdesk/limits", () => HttpResponse.json(limits)),
    http.get("/api/helpdesk/requests", () => {
      calls.listReads++;
      return HttpResponse.json(list ? list() : mineWithoutColleague);
    }),
    http.get("/api/helpdesk/requests/:id", () => {
      calls.detailReads++;
      return HttpResponse.json({ ...(detail ? detail() : colleagueDetail), captures: [] });
    }),
    http.post("/api/helpdesk/requests/:id/joins", async ({ request }) => {
      const body = await request.json() as HelpdeskRequestJoinSend;
      calls.joins.push(body);
      return join ? join(body) : HttpResponse.json(joinAccepted, { status: 202 });
    }),
  );
  return calls;
}

describe("El pedido de un compañero y «A mí también me pasa» (SO41, AB-208)", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  afterEach(() => {
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("shows «A mí también me pasa» only with canJoin, and hides ↑ ↓ and position when the request is not in the list", async () => {
    setup();
    renderRouteWithProviders("/soporte/" + colleagueDetail.id);

    const panel = await screen.findByRole("region", { name: "Pedido" });
    expect(await within(panel).findByRole("button", { name: "A mí también me pasa" })).toBeVisible();
    expect(within(panel).queryByLabelText("Tu respuesta")).not.toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Anterior" })).not.toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Siguiente" })).not.toBeInTheDocument();
    expect(within(panel).queryByText(/\d+ de \d+/)).not.toBeInTheDocument();
  });

  it("does not show «A mí también me pasa» on own, followed or closed requests without canJoin", async () => {
    setup({ detail: () => ownDetail, list: () => mineWithFollowed });
    const ownView = renderRouteWithProviders("/soporte/" + ownDetail.id);
    const ownPanel = await screen.findByRole("region", { name: "Pedido" });
    expect(await within(ownPanel).findByLabelText("Tu respuesta")).toBeVisible();
    expect(within(ownPanel).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument();
    ownView.unmount();

    queryClient.clear();
    setup({ detail: () => followedDetail, list: () => mineWithFollowed });
    const followedView = renderRouteWithProviders("/soporte/" + followedDetail.id);
    const followedPanel = await screen.findByRole("region", { name: "Pedido" });
    expect(await within(followedPanel).findByLabelText("Tu respuesta")).toBeVisible();
    expect(within(followedPanel).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument();
    followedView.unmount();

    queryClient.clear();
    setup({
      detail: () => ({ ...colleagueDetail, state: "resolved", canJoin: undefined }),
      list: () => mineWithFollowed,
      permissions: ["helpdesk.request", "helpdesk.readall"],
    });
    renderRouteWithProviders("/soporte/" + colleagueDetail.id + "?scope=all");
    const closedPanel = await screen.findByRole("region", { name: "Pedido" });
    await within(closedPanel).findByRole("heading", { level: 2, name: colleagueDetail.title });
    expect(within(closedPanel).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument();
    expect(within(closedPanel).queryByLabelText("Tu respuesta")).not.toBeInTheDocument();
  });

  it("shows what will be sent in the dialog, validates > 4.000 chars, and on 202 closes, notifies, rereads and focuses «Tu respuesta»", async () => {
    const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    rememberScreen("Respuestas", "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas?page=2");
    rememberTraceId(traceId);

    let joined = false;
    const postJoinDetail: HelpdeskRequestDetail = {
      ...colleagueDetail,
      canJoin: undefined,
      isFollowing: true,
      canReply: true,
      messages: [...colleagueDetail.messages, joinAccepted],
    };
    const postJoinList: HelpdeskRequestPage = {
      ...mineWithoutColleague,
      items: [
        {
          id: colleagueDetail.id,
          ticketKey: colleagueDetail.ticketKey,
          type: colleagueDetail.type,
          title: colleagueDetail.title,
          createdAtUtc: colleagueDetail.createdAtUtc,
          state: colleagueDetail.state,
          requesterName: colleagueDetail.requesterName,
        },
        ...mineWithoutColleague.items,
      ],
      totalCount: mineWithoutColleague.totalCount + 1,
      totalPages: 1,
    };

    const calls = setup({
      detail: () => (joined ? postJoinDetail : colleagueDetail),
      list: () => (joined ? postJoinList : mineWithoutColleague),
      join: async () => {
        await delay(50);
        joined = true;
        return HttpResponse.json(joinAccepted, { status: 202 });
      },
    });

    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + colleagueDetail.id);
    const panel = await screen.findByRole("region", { name: "Pedido" });
    await user.click(await within(panel).findByRole("button", { name: "A mí también me pasa" }));

    const dialog = await screen.findByRole("dialog", { name: "A mí también me pasa" });
    expect(terms(dialog)).toEqual(["Le llega a", "Tu nombre", "Tu correo", "Pantalla", "Versión", "Último error"]);
    expect(definition(dialog, "Le llega a")).toBe(`Soporte de la app, en ${colleagueDetail.ticketKey}`);
    expect(definition(dialog, "Tu nombre")).toBe("Ana");
    expect(definition(dialog, "Tu correo")).toBe("ana@example.com");
    expect(definition(dialog, "Pantalla")).toBe("Respuestas");
    expect(definition(dialog, "Versión")).toBe(limits.version);
    expect(definition(dialog, "Último error")).toBe(traceId);

    // Over 4.000 characters fails client validation before calling the server.
    const box = within(dialog).getByLabelText("Contá lo tuyo (opcional)");
    await user.click(box);
    await user.paste("x".repeat(4001));
    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));
    expect(box).toHaveAccessibleDescription("Escribí hasta 4.000 caracteres.");
    expect(calls.joins).toHaveLength(0);

    await user.clear(box);
    await user.type(box, "En el resumen mensual tampoco cierra el importe.");
    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));
    expect(await within(dialog).findByRole("button", { name: "Sumándote…" })).toHaveAttribute("aria-busy", "true");

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "A mí también me pasa" })).not.toBeInTheDocument());
    expect(calls.joins).toEqual([{
      text: "En el resumen mensual tampoco cierra el importe.",
      screenName: "Respuestas",
      screenPath: "/formularios/0199a0c0-0000-7000-8000-000000000001/respuestas",
      lastTraceId: traceId,
    }]);
    expect(await screen.findByText(`Te sumaste a ${colleagueDetail.ticketKey}.`)).toBeVisible();
    expect(await within(panel).findByText(new RegExp(`A mí también me pasa\\. ${joinAccepted.text}`))).toBeVisible();
    expect(within(panel).getByText("Enviando")).toBeVisible();

    const replyBox = await within(panel).findByLabelText("Tu respuesta");
    await waitFor(() => expect(replyBox).toHaveFocus());
    expect(within(screen.getByRole("table")).getByText(colleagueDetail.ticketKey!)).toBeVisible();
  });

  it("closes the dialog on 409, shows the server's detail in the notice and rereads the request", async () => {
    let resolved = false;
    const calls = setup({
      detail: () => (resolved ? { ...colleagueDetail, state: "resolved", canJoin: undefined } : colleagueDetail),
      join: () => {
        resolved = true;
        return HttpResponse.json({
          title: "Conflicto",
          status: 409,
          code: "Helpdesk.Request.JoinNotOpen",
          detail: "El pedido ya no está abierto.",
        }, { status: 409 });
      },
    });

    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + colleagueDetail.id);
    const panel = await screen.findByRole("region", { name: "Pedido" });
    await user.click(await within(panel).findByRole("button", { name: "A mí también me pasa" }));
    const dialog = await screen.findByRole("dialog", { name: "A mí también me pasa" });
    const readsBefore = calls.detailReads;

    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "A mí también me pasa" })).not.toBeInTheDocument());
    expect(await screen.findByText("El pedido ya no está abierto.")).toBeVisible();
    await waitFor(() => expect(calls.detailReads).toBeGreaterThan(readsBefore));
    await waitFor(() => expect(within(panel).queryByRole("button", { name: "A mí también me pasa" })).not.toBeInTheDocument());
  });

  it("keeps the dialog open with what was written on 500, shows the uncertain operational notice and rereads the request", async () => {
    const errorTraceId = "00-77777777777777777777777777777777-8888888888888888-01";
    const calls = setup({
      join: () => HttpResponse.json({ title: "Error", status: 500, code: "Server.Unexpected", traceId: errorTraceId }, { status: 500 }),
    });

    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + colleagueDetail.id);
    const panel = await screen.findByRole("region", { name: "Pedido" });
    await user.click(await within(panel).findByRole("button", { name: "A mí también me pasa" }));
    const dialog = await screen.findByRole("dialog", { name: "A mí también me pasa" });
    const box = within(dialog).getByLabelText("Contá lo tuyo (opcional)");
    await user.type(box, "Detalle escrito que no se pierde.");
    const readsBefore = calls.detailReads;

    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));

    expect(await screen.findByText(new RegExp("Referencia: " + errorTraceId))).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "A mí también me pasa" })).toBeVisible();
    expect(box).toHaveValue("Detalle escrito que no se pierde.");
    await waitFor(() => expect(calls.detailReads).toBeGreaterThan(readsBefore));
  });

  it(" puts a 400 validation error under the field and shows SP2 inside the dialog on 403", async () => {
    let mode: "400" | "403" = "400";
    const calls = setup({
      join: () => mode === "400"
        ? HttpResponse.json({
            title: "Datos inválidos",
            status: 400,
            code: "Validation.Failed",
            errors: { text: ["El texto tiene caracteres que no se pueden guardar."] },
          }, { status: 400 })
        : HttpResponse.json({ title: "Prohibido", status: 403, code: "Authorization.Forbidden" }, { status: 403 }),
    });

    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/" + colleagueDetail.id);
    const panel = await screen.findByRole("region", { name: "Pedido" });
    await user.click(await within(panel).findByRole("button", { name: "A mí también me pasa" }));
    const dialog = await screen.findByRole("dialog", { name: "A mí también me pasa" });
    const box = within(dialog).getByLabelText("Contá lo tuyo (opcional)");

    await user.type(box, "Texto inválido");
    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));
    await waitFor(() => expect(box).toHaveAccessibleDescription("El texto tiene caracteres que no se pueden guardar."));
    expect(document.querySelector("[data-sonner-toast]")).toBeNull();

    mode = "403";
    const meBefore = calls.meReads;
    await user.click(within(dialog).getByRole("button", { name: "Sumarme" }));
    expect(await within(dialog).findByRole("heading", { name: "No tenés permiso" })).toBeVisible();
    await waitFor(() => expect(calls.meReads).toBeGreaterThan(meBefore));
  });
});
