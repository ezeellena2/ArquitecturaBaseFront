import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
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
const detailWithVideo = cohort.json("helpdesk-request-detail-video.json") as HelpdeskRequestDetail;

describe("El video en el pedido y borrar un pedido (AB-241, SO32 y SO35)", () => {
  let refreshBodies: string[] = [];

  function setup({
    permissions = ["helpdesk.request"],
    items,
    detail,
  }: {
    permissions?: readonly string[];
    items?: HelpdeskRequestPage["items"];
    detail: HelpdeskRequestDetail;
  }) {
    refreshBodies = [];
    let currentItems = items ?? [{
      id: detail.id,
      ticketKey: detail.ticketKey,
      type: detail.type,
      title: detail.title,
      createdAtUtc: detail.createdAtUtc,
      state: detail.state,
      requesterName: permissions.includes("helpdesk.readall") ? detail.requesterName : null,
    }];

    server.use(
      http.post("/api/helpdesk/refresh", async ({ request }) => {
        refreshBodies.push(await request.text());
        return new HttpResponse(null, { status: 204 });
      }),
      http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
      http.get("/api/settings/presentation", () => HttpResponse.json({
        appearance: initialAppearance,
        defaultCulture: "es",
        defaultTimeZoneId: "America/Argentina/Buenos_Aires",
        defaultPageSize: 20,
        installedFeatures: ["helpdesk"],
      })),
      http.get("/api/helpdesk/requests", () => HttpResponse.json({
        items: currentItems,
        page: 1,
        pageSize: 20,
        totalCount: currentItems.length,
        totalPages: currentItems.length ? 1 : 0,
        hasPrevious: false,
        hasNext: false,
      } satisfies HelpdeskRequestPage)),
      http.get("/api/helpdesk/requests/:id", () => HttpResponse.json(detail)),
      http.get("/api/helpdesk/requests/:id/captures/:fileId", ({ params }) => {
        const isVideo = detail.video?.id === params.fileId;
        return new HttpResponse(new Uint8Array([0x00, 0x00, 0x00, 0x18]), {
          headers: { "content-type": isVideo ? "video/mp4" : "image/png" },
        });
      }),
      http.delete("/api/helpdesk/requests/:id", ({ params }) => {
        currentItems = currentItems.filter(item => item.id !== params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
  }

  beforeEach(() => {
    queryClient.clear();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:attachment");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    queryClient.clear();
    vi.restoreAllMocks();
  });

  it("shows the video thumbnail after the captures, opens PhotoViewer with <video controls>, and sends requestId on refresh", async () => {
    const user = userEvent.setup();
    const withCaptureAndVideo: HelpdeskRequestDetail = {
      ...detailWithVideo,
      captures: [{ id: "0199c0de-0000-7000-8000-000000000099", contentType: "image/png" }],
    };
    setup({ detail: withCaptureAndVideo });
    renderRouteWithProviders("/soporte/" + withCaptureAndVideo.id);

    const panel = await screen.findByRole("region", { name: "Pedido" });
    const captureBtn = await within(panel).findByRole("button", { name: "Ver la captura 1" });
    const videoBtn = await within(panel).findByRole("button", { name: "Ver el video" });
    expect(Boolean(captureBtn.compareDocumentPosition(videoBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

    await waitFor(() => expect(refreshBodies).toContain(JSON.stringify({ requestId: withCaptureAndVideo.id })));

    await user.click(videoBtn);
    const viewer = await screen.findByRole("dialog", { name: "Video" });
    const videoElement = viewer.querySelector("video");
    expect(videoElement).not.toBeNull();
    expect(videoElement).toHaveAttribute("controls");
  });

  it("keeps the trash icon off with its reason while the request is open in Jira, and hides it on someone else's without helpdesk.delete", async () => {
    const user = userEvent.setup();
    setup({ detail: { ...detailWithVideo, state: "inProgress", isMine: true } });
    const view = renderRouteWithProviders("/soporte/" + detailWithVideo.id);

    const panel = await screen.findByRole("region", { name: "Pedido" });
    const trash = await within(panel).findByRole("button", { name: "Borrar el pedido" });
    expect(trash).toHaveAttribute("aria-disabled", "true");
    await user.hover(trash.parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Se puede borrar cuando el pedido está cerrado en Jira.");
    view.unmount();

    // Someone else's request with helpdesk.readall only -> no trash button at all.
    queryClient.clear();
    setup({
      permissions: ["helpdesk.request", "helpdesk.readall"],
      detail: { ...detailWithVideo, state: "resolved", isMine: false, requesterName: "Bruno Pruebas" },
    });
    renderRouteWithProviders(`/soporte/${detailWithVideo.id}?scope=all`);
    const otherPanel = await screen.findByRole("region", { name: "Pedido" });
    await within(otherPanel).findByText("Resuelto");
    expect(within(otherPanel).queryByRole("button", { name: "Borrar el pedido" })).not.toBeInTheDocument();
  });

  it("deletes a closed or Jira-deleted request after confirmation, closes the panel, removes the row and shows the notice", async () => {
    const user = userEvent.setup();
    const deletedInJira: HelpdeskRequestDetail = {
      ...detailWithVideo,
      ticketKey: "SOP-99",
      state: "deleted",
      isMine: false,
      requesterName: "Bruno Pruebas",
    };
    setup({
      permissions: ["helpdesk.request", "helpdesk.readall", "helpdesk.delete"],
      detail: deletedInJira,
    });

    const { router } = renderRouteWithProviders(`/soporte/${deletedInJira.id}?scope=all`);
    const panel = await screen.findByRole("region", { name: "Pedido" });
    expect(await within(panel).findByText("Eliminado en Jira")).toBeVisible();

    const trash = within(panel).getByRole("button", { name: "Borrar el pedido" });
    expect(trash).toBeEnabled();
    await user.click(trash);

    const confirm = await screen.findByRole("dialog", { name: "¿Borrar el pedido SOP-99?" });
    expect(within(confirm).getByText("Se borran de la app el pedido, sus capturas, su video y la conversación. El ticket sigue en Jira.")).toBeVisible();

    await user.click(within(confirm).getByRole("button", { name: "Borrar" }));
    expect(await screen.findByText("Borramos el pedido SOP-99.")).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe("/soporte"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Pedido" })).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText("SOP-99")).not.toBeInTheDocument());
  });
});
