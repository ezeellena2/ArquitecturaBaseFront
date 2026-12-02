// What travels with a request to the support of the app (AB-163): the screen the person opened before Soporte, which is where
// the problem usually is, and the traceId of the last error of the API. Only in this tab's memory: never in storage, the URL or
// the logs. The shell writes the screen when it navigates (the breadcrumbs) and the HTTP client the traceId of an error.

export interface SupportScreen {
  /// The name the menu or the breadcrumbs give it, in the language of the person.
  readonly name: string;
  /// Its path, without what follows `?` or `#`.
  readonly path: string;
}

/// The shape of the traceId that ProblemDetails carries (W3C) and the server validates: another one would end in a 400.
const traceIdFormat = /^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/;

let current: SupportScreen | null = null;
let previous: SupportScreen | null = null;
let lastTraceId: string | null = null;

/// The screen being shown. When its path changes, the one shown until then becomes the previous; the same path with another
/// query or another name (the leaf of its breadcrumbs arrived) only renames it.
export function rememberScreen(name: string, path: string): void {
  const screen: SupportScreen = { name, path: path.split(/[?#]/, 1)[0] };
  if (current !== null && current.path !== screen.path) previous = current;
  current = screen;
}

/// The traceId of an error of the API, only with the W3C shape; any other leaves the last one.
export function rememberTraceId(value: unknown): void {
  if (typeof value === "string" && traceIdFormat.test(value)) lastTraceId = value;
}

/// What a request carries: the screen before the current one (Soporte) or, if the person entered Soporte directly, the current
/// one; and the traceId of the last error, if there was one.
export function supportContext(): { screen: SupportScreen | null; lastTraceId: string | null } {
  return { screen: previous ?? current, lastTraceId };
}
