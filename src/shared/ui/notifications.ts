import { toast } from "sonner";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import i18n from "@/shared/i18n";
import { problemReporter } from "@/shared/lib/reportProblem";
import { currentScreen, traceIdFormat } from "@/shared/lib/supportContext";

type Notification = {
  id: string;
  kind: "success" | "error" | "warning" | "info";
  message: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  /** False leaves out «Reportar el problema» on an error of Soporte itself, as the send of «Nuevo pedido» (SO60-A). */
  reportable?: boolean;
};

const durations = { success: 4000, info: 4000, warning: 8000, error: 10000 };

// Touching the action of a notice, any action and not only «Reportar el problema», retires the notice by its id and then runs the
// action (AB-264). Sonner would retire it 200 ms later through the Toaster that showed it, but an action that navigates or closes
// a dialog moves the Toaster out of the dialog's notification host before that, which mounts sonner's Toaster again: that
// retirement was lost and the new Toaster brought the notice back as it subscribed. Retired by its id, no Toaster shows it again.
//
// That retirement still runs by sonner's id, 200 ms after the touch (its time before unmounting a toast): a notice with the same
// id given in between, as «Guardamos los formularios…» right after «Volver a leer» or a «Reintentar» that fails again at once, was
// taken with it. So once its action is touched, the next notice of that id goes under another sonner id and the touched one is
// retired alone. `dismissNotification` follows the id in use.
const inUse = new Map<string, string>();
let renamed = 0;
const sonnerId = (id: string) => inUse.get(id) ?? id;

export function notify({ id, kind, message, description, action, reportable = true }: Notification) {
  const shown = action ?? (kind === "error" && reportable ? reportAction(message) : undefined);
  const current = sonnerId(id);
  const closing = shown && { label: shown.label, onClick: () => {
    toast.dismiss(current);
    if (sonnerId(id) === current) inUse.set(id, `${id}#${++renamed}`);
    shown.onClick();
  } };
  return toast[kind](message, { id: current, description, action: closing, closeButton: true, duration: shown ? Infinity : durations[kind] });
}

/// «Reportar el problema» (SO60-A) on an error whose message shows a code with the W3C shape, while Soporte is registered: the
/// 5xx of a read («…informá el código …») and the uncertain save («…Referencia: …»). A code under a rule's detail, in the
/// description, does not count: that error is the rule's. Touching it retires the notice by its id, as `notify` does with any
/// action (AB-264). The screen of the error and its address are taken now, because the notice stays open while the person moves
/// on; who reports is asked again on the click, so without the module or the permission by then it does nothing (AB-262).
function reportAction(message: string): Notification["action"] {
  const traceId = problemReporter() ? message.split(/[^0-9a-z-]+/i).find(word => traceIdFormat.test(word)) : undefined;
  if (!traceId) return undefined;
  const { screen, returnTo } = currentScreen();
  return { label: i18n.t("common:actions.reportProblem"), onClick: () => problemReporter()?.({ traceId, screen, returnTo }) };
}

// Only a notice that is shown: sonner applies every dismissal with flushSync, and a query cache that retires the notice of each
// collected query would otherwise restart, over and over, a route that is still rendering.
export function dismissNotification(id: string) {
  const current = sonnerId(id);
  if (toast.getToasts().some(shown => shown.id === current)) toast.dismiss(current);
}

// Returns true when this technical failure was handled, leaving local field/terminal states to the caller.
export function notifyOperationalError(error: unknown, id: string, t: (key: string, options?: Record<string, unknown>) => string, publicAccess = false): boolean {
  const feedback = errorFeedback(error, { writing: true, publicAccess });
  if (feedback.kind === "cancelled") return true;
  if (feedback.kind !== "uncertain") return false;
  notify({ id, kind: "error", message: operationalErrorMessage(error, t) });
  return true;
}
