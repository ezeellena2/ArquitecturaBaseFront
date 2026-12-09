import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { captureUploads } from "@/test/mocks/xhrUpload";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskLimits, HelpdeskLimitsBody } from "../api/helpdesk";
import { resetNewRequestDraft } from "../newRequestDraft";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");

function setup(limitsOverride?: Partial<HelpdeskLimits>) {
  const baseLimits = cohort.json("helpdesk-limits.json") as HelpdeskLimits;
  server.use(
    http.post("/api/helpdesk/refresh", () => HttpResponse.json({ syncRevision: 0, syncing: false, lastSyncFailed: false })),
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions: ["helpdesk.request"] })),
    http.get("/api/settings/presentation", () => HttpResponse.json({
      appearance: initialAppearance,
      defaultCulture: "es",
      defaultTimeZoneId: "America/Argentina/Buenos_Aires",
      defaultPageSize: 20,
      installedFeatures: ["helpdesk"],
    })),
    http.get("/api/helpdesk/requests", () => cohort.response("helpdesk-requests-mine.json")),
    http.get("/api/helpdesk/requests/similar", () => HttpResponse.json([])),
    http.get("/api/helpdesk/limits", () => HttpResponse.json({ ...baseLimits, ...limitsOverride })),
  );
}

describe("NewRequestPage video zone (AB-239)", () => {
  beforeEach(() => {
    resetNewRequestDraft();
    queryClient.clear();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:video");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    setup();
  });

  afterEach(() => {
    resetNewRequestDraft();
    queryClient.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hides the Video zone when the installation has no private video storage, whose limits leave out the video's (AB-257)", async () => {
    const { maxVideoBytes: _bytes, maxRecordingSeconds: _seconds, videoTypes: _types, ...withoutStorage } = cohort.json("helpdesk-limits.json") as HelpdeskLimitsBody;
    server.use(http.get("/api/helpdesk/limits", () => HttpResponse.json(withoutStorage)));
    renderRouteWithProviders("/soporte/nuevo");

    await screen.findByLabelText("Tipo");
    expect(screen.queryByRole("button", { name: "Adjuntar video" })).not.toBeInTheDocument();
  });

  it("attaches one video, disables «Adjuntar video» with its reason, and removes it without asking", async () => {
    const user = userEvent.setup();
    renderRouteWithProviders("/soporte/nuevo");

    const attach = await screen.findByRole("button", { name: "Adjuntar video" });
    expect(attach).toBeEnabled();

    const picker = document.querySelector('input[type="file"][accept="video/*"]') as HTMLInputElement;
    const video = new File([new Uint8Array(1024)], "demostracion.mp4", { type: "video/mp4" });
    await user.upload(picker, video);

    expect(await screen.findByText("demostracion.mp4")).toBeInTheDocument();
    const disabledAttach = screen.getByRole("button", { name: "Adjuntar video" });
    expect(disabledAttach).toHaveAttribute("aria-disabled", "true");
    await user.hover(disabledAttach.parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Ya hay un video en el pedido.");

    await user.click(screen.getByRole("button", { name: "Quitar demostracion.mp4" }));
    expect(screen.queryByText("demostracion.mp4")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adjuntar video" })).toHaveFocus();
  });

  it("rejects a video that weighs more than the limit and shows the red error below the band", async () => {
    const user = userEvent.setup({ applyAccept: false });
    setup({ maxVideoBytes: 2 * 1024 * 1024 });
    renderRouteWithProviders("/soporte/nuevo");

    await screen.findByRole("button", { name: "Adjuntar video" });
    const picker = document.querySelector('input[type="file"][accept="video/*"]') as HTMLInputElement;
    const huge = new File(["x"], "pesado.mp4", { type: "video/mp4" });
    Object.defineProperty(huge, "size", { value: 3 * 1024 * 1024 });
    await user.upload(picker, huge);

    expect(await screen.findByRole("alert")).toHaveTextContent("El video pesa 3 MB y el tope es de 2 MB.");
    expect(screen.queryByText("pesado.mp4")).not.toBeInTheDocument();
  });

  it("uploads the video in blocks on Send, shows failure notice if Storage fails, and resumes on retry before sending videoKey", async () => {
    const user = userEvent.setup();
    const grant = {
      key: "helpdesk/videos/0199c0de-0000-7000-8000-0000000000a1/0199c0de-0000-7000-8000-0000000000b1",
      uploadUrl: "http://localhost/storage-upload/video?sv=2024-11-04&sig=fake",
      expiresAtUtc: new Date(Date.now() + 3600_000).toISOString(),
    };
    let grantCalls = 0;
    let shouldFailStorage = true;
    const storageCalls: string[] = [];

    server.use(
      http.post("/api/helpdesk/videos", () => {
        grantCalls++;
        return HttpResponse.json(grant);
      }),
      http.put("http://localhost/storage-upload/video", ({ request }) => {
        storageCalls.push(request.url);
        if (shouldFailStorage) return new HttpResponse(null, { status: 403 });
        return new HttpResponse(null, { status: 201 });
      }),
    );

    const sends = captureUploads([{ status: 202, body: cohort.json("helpdesk-request-accepted.json") }]);
    renderRouteWithProviders("/soporte/nuevo");
    await user.type(await screen.findByLabelText("Título"), "No carga la vista previa");
    await user.type(screen.getByLabelText("Qué pasó"), "Queda en blanco al abrir el archivo.");

    const picker = document.querySelector('input[type="file"][accept="video/*"]') as HTMLInputElement;
    await user.upload(picker, new File([new Uint8Array(2048)], "captura.mp4", { type: "video/mp4" }));

    // First Send: Storage fails -> shows error toast and keeps draft.
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("No pudimos subir el video.")).toBeInTheDocument();
    expect(screen.getByText("Al volver a enviar, sigue desde donde quedó.")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("No carga la vista previa");
    expect(sends).toHaveLength(0);

    // Second Send: Storage succeeds -> reuses grant, commits block list, then sends request with videoKey.
    shouldFailStorage = false;
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(sends).toHaveLength(1));
    expect(grantCalls).toBe(1);
    expect(sends[0].body.get("videoKey")).toBe(grant.key);
    expect(storageCalls.some(url => url.includes("comp=blocklist"))).toBe(true);
  });
});
