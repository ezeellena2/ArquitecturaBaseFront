import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api/ApiError";
import { operationalErrorMessage, readErrorMessage } from "@/shared/api/errorFeedback";
import i18n from "@/shared/i18n";
import { problemReporter, registerProblemReporter } from "@/shared/lib/reportProblem";
import { rememberScreen } from "@/shared/lib/supportContext";
import { dismissNotification, notify } from "./notifications";

afterEach(() => vi.restoreAllMocks());

it.each([["success", 4000], ["info", 4000], ["warning", 8000], ["error", 10000]] as const)("uses the shared duration for %s", (kind, duration) => {
  const emit = vi.spyOn(toast, kind);
  notify({ id: "operation:42", kind, message: "Result" });
  expect(emit).toHaveBeenCalledWith("Result", expect.objectContaining({ id: "operation:42", closeButton: true, duration }));
});

it("keeps an actionable notice until its owner retires it", () => {
  const emit = vi.spyOn(toast, "error");
  const dismiss = vi.spyOn(toast, "dismiss");
  notify({ id: "read:42", kind: "error", message: "Offline", action: { label: "Retry", onClick: vi.fn() } });
  expect(emit).toHaveBeenCalledWith("Offline", expect.objectContaining({ duration: Infinity, action: { label: "Retry", onClick: expect.any(Function) } }));
  dismissNotification("read:42");
  expect(dismiss).toHaveBeenCalledWith("read:42");
});

// Sonner applies every dismissal with flushSync, even of a notice it does not have, and that synchronous update restarts a
// route still rendering: the editor stayed on «Cargando…» while an unobserved query was collected and retired over and over.
it("leaves the toaster alone when the notice to retire is not shown", () => {
  const dismiss = vi.spyOn(toast, "dismiss");
  dismissNotification("query:never-shown");
  expect(dismiss).not.toHaveBeenCalled();
});

// «Reportar el problema» (SO60-A): an error notice whose text carries a code with the W3C shape offers it, while Soporte is
// registered. The texts are the real ones of the transport: the 5xx of a read and the uncertain save.
describe("«Reportar el problema» in an error notice (SO60-A)", () => {
  const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";
  const read5xx = () => readErrorMessage(new ApiError(500, { status: 500, code: "General.Unexpected", traceId }), i18n.t);
  const uncertainSave = () => operationalErrorMessage(new ApiError(500, { status: 500, code: "General.Unexpected", traceId }), i18n.t, "save");
  const reportAction = (emit: ReturnType<typeof vi.spyOn>) => (emit.mock.lastCall?.[1] as { action?: { label: string; onClick: () => void } } | undefined)?.action;

  it("is offered on an error with a code while someone is registered, keeps the notice and reports that code", () => {
    const emit = vi.spyOn(toast, "error");
    const report = vi.fn();
    const clear = registerProblemReporter(report);
    try {
      for (const message of [read5xx(), uncertainSave()]) {
        notify({ id: "query:users", kind: "error", message });
        // The text does not change: it serves the same without Soporte.
        expect(emit).toHaveBeenLastCalledWith(message, expect.objectContaining({ duration: Infinity,
          action: { label: "Reportar el problema", onClick: expect.any(Function) } }));
        reportAction(emit)?.onClick();
        expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ traceId }));
      }
      expect(report).toHaveBeenCalledTimes(2);
    } finally { clear(); }
  });

  // AB-262: where the error happened goes with the notice, which stays open while the person moves on; who reports is asked on the
  // click, so a notice already shown does nothing once Soporte cleared what it registered.
  it("takes the screen of the error and its address with the notice, and asks who reports on the click", () => {
    const emit = vi.spyOn(toast, "error");
    const report = vi.fn();
    const clear = registerProblemReporter(report);
    try {
      rememberScreen("Usuarios", "/usuarios?search=ana");
      notify({ id: "query:users", kind: "error", message: read5xx() });
      const action = reportAction(emit);
      rememberScreen("Roles y permisos", "/roles");
      action?.onClick();
      expect(report).toHaveBeenCalledWith({ traceId, screen: { name: "Usuarios", path: "/usuarios" }, returnTo: "/usuarios?search=ana" });
      notify({ id: "query:users", kind: "error", message: read5xx() });
      const shown = reportAction(emit);
      clear();
      shown?.onClick();
      expect(report).toHaveBeenCalledTimes(1);
    } finally { clear(); }
  });

  it("is not offered without anyone registered, and goes away when Soporte clears it", () => {
    const emit = vi.spyOn(toast, "error");
    notify({ id: "query:users", kind: "error", message: read5xx() });
    expect(emit).toHaveBeenLastCalledWith(read5xx(), expect.objectContaining({ duration: 10000, action: undefined }));
    const clear = registerProblemReporter(vi.fn());
    clear();
    expect(problemReporter()).toBeNull();
    notify({ id: "query:users", kind: "error", message: read5xx() });
    expect(reportAction(emit)).toBeUndefined();
  });

  it("is not offered offline, with «El servicio no responde» or on an error with its detail, also with the code below it", () => {
    const emit = vi.spyOn(toast, "error");
    const clear = registerProblemReporter(vi.fn());
    try {
      const ruleError = new ApiError(409, { status: 409, code: "Users.User.Duplicated", detail: "Ya hay una persona con ese correo.", traceId });
      for (const error of [ApiError.network(), new ApiError(502, { status: 502 }), ruleError]) {
        notify({ id: "operation", kind: "error", message: readErrorMessage(error, i18n.t) });
        expect(reportAction(emit)).toBeUndefined();
        notify({ id: "operation", kind: "error", message: operationalErrorMessage(error, i18n.t) });
        expect(reportAction(emit)).toBeUndefined();
      }
      // A screen may show the code under the detail («Código para reportar: …»): the error is still the rule's.
      notify({ id: "operation", kind: "error", message: readErrorMessage(ruleError, i18n.t), description: i18n.t("common:errors.traceId", { traceId }) });
      expect(reportAction(emit)).toBeUndefined();
    } finally { clear(); }
  });

  it("keeps the notice's own action, and is not offered on another kind or when the notice is not reportable", () => {
    const clear = registerProblemReporter(vi.fn());
    try {
      const error = vi.spyOn(toast, "error");
      const retry = { label: "Reintentar", onClick: vi.fn() };
      notify({ id: "query:users", kind: "error", message: read5xx(), action: retry });
      const shown = reportAction(error);
      expect(shown?.label).toBe("Reintentar");
      // AB-264: touching it retires the notice by the id it was shown with, and then runs the action. The next notice of that id
      // goes under another one, so the retirement does not take it.
      const shownId = error.mock.lastCall?.[1]?.id;
      expect(String(shownId)).toMatch(/^query:users/);
      const dismiss = vi.spyOn(toast, "dismiss");
      shown?.onClick();
      expect(dismiss).toHaveBeenCalledWith(shownId);
      expect(retry.onClick).toHaveBeenCalledOnce();
      notify({ id: "query:users", kind: "error", message: read5xx() });
      expect(error.mock.lastCall?.[1]?.id).not.toBe(shownId);
      // The send of «Nuevo pedido» is Soporte's own error.
      notify({ id: "helpdesk:new-request", kind: "error", message: uncertainSave(), reportable: false });
      expect(error).toHaveBeenLastCalledWith(uncertainSave(), expect.objectContaining({ duration: 10000, action: undefined }));
      const warning = vi.spyOn(toast, "warning");
      notify({ id: "operation", kind: "warning", message: read5xx() });
      expect(reportAction(warning)).toBeUndefined();
    } finally { clear(); }
  });

  it("says «Report the problem» in English", async () => {
    const emit = vi.spyOn(toast, "error");
    const clear = registerProblemReporter(vi.fn());
    await i18n.changeLanguage("en");
    try {
      notify({ id: "query:users", kind: "error", message: read5xx() });
      expect(reportAction(emit)?.label).toBe("Report the problem");
    } finally {
      clear();
      await i18n.changeLanguage("es");
    }
  });
});
