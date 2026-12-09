import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import { resetScreenRecording } from "@/shared/lib/screenRecording";
import { httpCohort } from "@/test/httpCohort";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { HelpdeskLimits } from "../api/helpdesk";
import { resetNewRequestDraft } from "../newRequestDraft";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");
  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const cohort = httpCohort("helpdesk");

class FakeVideoTrack extends EventTarget {
  stopped = false;
  stop() {
    this.stopped = true;
  }
}

class FakeMediaRecorder {
  static supportedTypes = new Set<string>(["video/mp4"]);
  static instances: FakeMediaRecorder[] = [];
  static isTypeSupported(mimeType: string) {
    return FakeMediaRecorder.supportedTypes.has(mimeType);
  }

  readonly mimeType: string;
  state: "inactive" | "recording" = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? "video/webm";
    FakeMediaRecorder.instances.push(this);
  }

  start() {
    this.state = "recording";
  }

  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.onstop?.();
  }

  emitChunk(size: number) {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(size)], { type: this.mimeType }) });
  }
}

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

function installRecordingMocks(options?: { mp4Supported?: boolean; getDisplayMedia?: () => Promise<MediaStream> }) {
  FakeMediaRecorder.instances = [];
  FakeMediaRecorder.supportedTypes = new Set(options?.mp4Supported === false ? ["video/webm"] : ["video/mp4"]);
  const track = new FakeVideoTrack();
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  const getDisplayMedia = vi.fn(options?.getDisplayMedia ?? (async () => stream));
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getDisplayMedia },
  });
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  return { track, getDisplayMedia };
}

describe("Grabar la pantalla y barra Grabando (AB-240, SO31-A)", () => {
  beforeEach(() => {
    resetScreenRecording();
    resetNewRequestDraft();
    queryClient.clear();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:recorded");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    setup();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetScreenRecording();
    resetNewRequestDraft();
    queryClient.clear();
    Reflect.deleteProperty(navigator, "mediaDevices");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hides «Grabar la pantalla» when getDisplayMedia or MediaRecorder is not available", async () => {
    Reflect.deleteProperty(navigator, "mediaDevices");
    renderRouteWithProviders("/soporte/nuevo");

    await screen.findByRole("button", { name: "Adjuntar video" });
    expect(screen.queryByRole("button", { name: "Grabar la pantalla" })).not.toBeInTheDocument();
  });

  it("leaves everything as it was when the user cancels the browser share prompt", async () => {
    const user = userEvent.setup();
    const { getDisplayMedia } = installRecordingMocks({
      getDisplayMedia: () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")),
    });
    renderRouteWithProviders("/soporte/nuevo");

    await user.type(await screen.findByLabelText("Título"), "Borrador intacto");
    await user.click(screen.getByRole("button", { name: "Grabar la pantalla" }));

    expect(getDisplayMedia).toHaveBeenCalledWith(expect.objectContaining({
      video: true,
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: "include",
    }));
    expect(screen.getByLabelText("Título")).toHaveValue("Borrador intacto");
    expect(screen.queryByRole("button", { name: "Detener" })).not.toBeInTheDocument();
  });

  it("shows the global recording bar across screens and returns to /soporte/nuevo with the video on «Detener»", async () => {
    const user = userEvent.setup();
    const { track } = installRecordingMocks({ mp4Supported: false });
    const { router } = renderRouteWithProviders("/soporte/nuevo");

    await user.type(await screen.findByLabelText("Título"), "Falla en mi perfil");
    await user.click(screen.getByRole("button", { name: "Grabar la pantalla" }));

    expect(await screen.findByText("Grabando")).toBeInTheDocument();
    expect(screen.getByText("0:00 de 5:00")).toBeInTheDocument();
    expect(FakeMediaRecorder.instances[0]?.mimeType).toContain("video/webm");

    // Navigate to another screen while recording: the bar stays visible.
    await act(() => router.navigate("/perfil"));
    await screen.findByRole("heading", { level: 1, name: "Mi perfil" });
    expect(screen.getByRole("button", { name: "Detener" })).toBeInTheDocument();

    act(() => FakeMediaRecorder.instances[0]!.emitChunk(2048));
    await user.click(screen.getByRole("button", { name: "Detener" }));

    await screen.findByRole("heading", { level: 1, name: "Nuevo pedido al soporte" });
    expect(await screen.findByText("Grabación de la pantalla")).toBeInTheDocument();
    expect(screen.getByLabelText("Título")).toHaveValue("Falla en mi perfil");
    expect(track.stopped).toBe(true);
    expect(screen.getByRole("button", { name: "Grabar la pantalla" })).toHaveAttribute("aria-disabled", "true");
  });

  it("stops and returns to /soporte/nuevo when the browser share track ends", async () => {
    const user = userEvent.setup();
    const { track } = installRecordingMocks({ mp4Supported: true });
    const { router } = renderRouteWithProviders("/soporte/nuevo");

    await user.click(await screen.findByRole("button", { name: "Grabar la pantalla" }));
    expect(FakeMediaRecorder.instances[0]?.mimeType).toContain("video/mp4");

    await act(() => router.navigate("/perfil"));
    await screen.findByRole("heading", { level: 1, name: "Mi perfil" });

    act(() => {
      FakeMediaRecorder.instances[0]!.emitChunk(1024);
      track.dispatchEvent(new Event("ended"));
    });

    await screen.findByRole("heading", { level: 1, name: "Nuevo pedido al soporte" });
    expect(await screen.findByText("Grabación de la pantalla")).toBeInTheDocument();
  });

  it("cuts automatically at maxRecordingSeconds and shows «La grabación llegó a los 5 minutos.»", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    installRecordingMocks();
    renderRouteWithProviders("/soporte/nuevo");

    await user.click(await screen.findByRole("button", { name: "Grabar la pantalla" }));
    await screen.findByRole("button", { name: "Detener" });

    act(() => {
      FakeMediaRecorder.instances[0]!.emitChunk(4096);
      vi.advanceTimersByTime(300_000);
    });

    expect(await screen.findByText("La grabación llegó a los 5 minutos.")).toBeInTheDocument();
    expect(screen.getByText("Grabación de la pantalla")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Detener" })).not.toBeInTheDocument();
  });

  it("cuts automatically when accumulated chunks reach maxVideoBytes", async () => {
    const user = userEvent.setup();
    setup({ maxVideoBytes: 2 * 1024 * 1024 });
    installRecordingMocks();
    renderRouteWithProviders("/soporte/nuevo");

    await user.click(await screen.findByRole("button", { name: "Grabar la pantalla" }));
    await screen.findByRole("button", { name: "Detener" });

    act(() => {
      FakeMediaRecorder.instances[0]!.emitChunk(1024 * 1024);
      FakeMediaRecorder.instances[0]!.emitChunk(1024 * 1024);
    });

    await waitFor(() => expect(screen.queryByRole("button", { name: "Detener" })).not.toBeInTheDocument());
    expect(await screen.findByText("Grabación de la pantalla")).toBeInTheDocument();
    expect(await screen.findByText("La grabación llegó al tope de 2 MB.")).toBeInTheDocument();
  });
});
