import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/ApiError";
import { operationalErrorMessage } from "@/shared/api/errorFeedback";
import i18n from "@/shared/i18n";
import { registerProblemReporter } from "@/shared/lib/reportProblem";
import { registerNotificationHost } from "./notificationHost";
import { notify } from "./notifications";
import { Toaster } from "./sonner";

// AB-264: an open dialog holds the one Toaster in its notification host, and closing it moves the Toaster back, which mounts
// sonner's Toaster again. Sonner retired a notice whose action was touched 200 ms later, through the Toaster that showed it:
// that one was gone by then, and the new one brought the notice back as it subscribed. In the menu, «Reportar el problema» on
// the 500 of «Nueva carpeta» goes to the new request and closes the dialog in that same render.
describe("a notice whose action closes the dialog that holds the Toaster (AB-264)", () => {
  let host: HTMLElement;
  let closeDialog: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.body.appendChild(document.createElement("div"));
    closeDialog = registerNotificationHost(host);
    // StrictMode, as the app mounts it.
    render(<StrictMode><Toaster /></StrictMode>);
  });

  afterEach(() => {
    closeDialog();
    host.remove();
    vi.useRealTimers();
  });

  async function touch(action: string) {
    await act(() => vi.advanceTimersByTimeAsync(0));
    const button = screen.getByRole("button", { name: action });
    expect(host).toContainElement(button);
    fireEvent.click(button);
    await act(() => vi.advanceTimersByTimeAsync(1000));
  }

  it("goes away with its own action", async () => {
    act(() => { notify({ id: "folders:create", kind: "error", message: "No se pudo crear la carpeta.", action: { label: "Reintentar", onClick: () => closeDialog() } }); });
    await touch("Reintentar");
    expect(screen.queryByText("No se pudo crear la carpeta.")).not.toBeInTheDocument();
  });

  // Sonner retires a notice whose action was touched 200 ms later, by its id: a notice with the same id given in between, as
  // «Guardamos los formularios…» right after «Volver a leer» or a «Reintentar» that fails again at once, was taken with it.
  it("shows the next notice with the same id even right after its action", async () => {
    act(() => { notify({ id: "folders:forms", kind: "error", message: "Los formularios cambiaron.", action: { label: "Volver a leer", onClick: () => {} } }); });
    await act(() => vi.advanceTimersByTimeAsync(0));
    fireEvent.click(screen.getByRole("button", { name: "Volver a leer" }));
    await act(() => vi.advanceTimersByTimeAsync(20));
    act(() => { notify({ id: "folders:forms", kind: "success", message: "Guardamos los formularios." }); });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(screen.queryByText("Los formularios cambiaron.")).not.toBeInTheDocument();
    expect(screen.getByText("Guardamos los formularios.")).toBeInTheDocument();
  });

  it("goes away with «Reportar el problema»", async () => {
    const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
    const message = operationalErrorMessage(new ApiError(500, { status: 500, code: "General.Unexpected", traceId }), i18n.t, "save");
    const clear = registerProblemReporter(() => closeDialog());
    try {
      act(() => { notify({ id: "folders:create", kind: "error", message }); });
      await touch("Reportar el problema");
      expect(screen.queryByText(message)).not.toBeInTheDocument();
    } finally { clear(); }
  });
});
