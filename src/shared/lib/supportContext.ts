// What travels with a request to the support of the app (AB-163): the screen the person opened before Soporte, which is where
// the problem usually is, and the traceId of the last error of the API. Only in this tab's memory: never in storage, the URL or
// the logs. The shell writes the screen when it navigates (the breadcrumbs) and the HTTP client the traceId of an error. The
// screen being shown and its address are what an error notice keeps for «Reportar el problema» (SO60-A, AB-262).

export interface SupportScreen {
  /// The name the menu or the breadcrumbs give it, in the language of the person.
  readonly name: string;
  /// Its path, without what follows `?` or `#`.
  readonly path: string;
}

/// The shape of the traceId that ProblemDetails carries (W3C) and the server validates: another one would end in a 400. An error
/// notice whose text shows a code with this shape offers «Reportar el problema» (SO60-A).
export const traceIdFormat = /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/;
const isSupportPath = (path: string) => path === "/soporte" || path.startsWith("/soporte/");

let current: SupportScreen | null = null;
let previous: SupportScreen | null = null;
let address: string | null = null;
let lastTraceId: string | null = null;

/// The screen being shown, and its address with its query. Inside Soporte (`/soporte`, `/soporte/<id>`, `/soporte/nuevo`) it is
/// «Soporte» (`/soporte`), by the name its breadcrumbs give it on entering, and the screen opened before entering Soporte is kept;
/// entering `/soporte` or `/soporte/nuevo` directly keeps «Soporte».
export function rememberScreen(name: string, path: string): void {
  const cleanPath = path.split(/[?#]/, 1)[0];
  address = path.split("#", 1)[0];
  if (isSupportPath(cleanPath)) {
    const entering = current !== null && !isSupportPath(current.path);
    if (entering) previous = current;
    if (cleanPath === "/soporte" || current === null || entering) current = { name, path: "/soporte" };
    return;
  }
  const screen: SupportScreen = { name, path: cleanPath };
  if (current !== null && current.path !== screen.path && !isSupportPath(current.path)) previous = current;
  current = screen;
}

/// The traceId of an error of the API, only with the W3C shape; any other leaves the last one.
export function rememberTraceId(value: unknown): void {
  if (typeof value === "string" && traceIdFormat.test(value)) lastTraceId = value;
}

/// What a request carries: the screen before entering Soporte or, if the person entered Soporte directly, «Soporte»;
/// and the traceId of the last error, if there was one.
export function supportContext(): { screen: SupportScreen | null; lastTraceId: string | null } {
  return { screen: previous ?? current, lastTraceId };
}

/// Where the person is now: the screen being shown («Soporte» anywhere inside Soporte) and its address with its query, to go back
/// to it. An error notice takes it when it is created, because it stays open while the person moves on (SO60-A, AB-262).
export function currentScreen(): { screen: SupportScreen | null; returnTo: string | null } {
  return { screen: current, returnTo: address };
}
