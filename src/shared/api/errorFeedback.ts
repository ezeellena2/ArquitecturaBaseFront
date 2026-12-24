import { ApiError } from "./ApiError";

export function errorFeedback(error: unknown, options: { writing?: boolean; publicAccess?: boolean; fields?: readonly string[]; conflictCodes?: readonly string[] } = {}) {
  const apiError = error instanceof ApiError ? error : undefined;
  const fields = Object.fromEntries(Object.entries(apiError?.errors ?? {}).filter(([key]) => options.fields?.includes(key)));
  const unmatchedFields = Object.keys(apiError?.errors ?? {}).some((key) => !options.fields?.includes(key));
  const kind = typeof error === "object" && error !== null && "name" in error && error.name === "AbortError" ? "cancelled"
    : apiError?.status === 429 ? "wait"
    : apiError?.status === 401 && !options.publicAccess ? "session"
    : apiError?.status === 403 && !options.publicAccess ? "forbidden"
    : apiError?.code && options.conflictCodes?.includes(apiError.code) ? "conflict"
    : Object.keys(fields).length > 0 && !unmatchedFields ? "fields"
    : options.writing && (!apiError || apiError.isNetworkError || apiError.status >= 500) ? "uncertain"
    : "error";
  return { kind, fields, detail: apiError?.detail, traceId: apiError?.traceId, retryAfterSeconds: apiError?.retryAfterSeconds, network: apiError?.isNetworkError ?? false };
}

/// Un 5xx sin referencia que informar: no lo armó la Api, que siempre manda `code` y `traceId`. Es el 502 o el 504 del
/// ingress, o un cuerpo que no es ProblemDetails (N9). Su texto dice que el servicio no responde, sin «informá el código ?».
const isUnavailable = (error: unknown) => error instanceof ApiError && error.status >= 500 && !error.traceId;

/// Un 503 que declaró la Api, con su código y su texto: no respondió un sistema de afuera, como la base de la empresa. Al leer se
/// dice con esas palabras, porque no es un error inesperado ni sirve informar un código.
const isDeclared = (error: unknown): error is ApiError & { detail: string } => error instanceof ApiError && error.status === 503 && !!error.code && !!error.detail;

export function operationalErrorMessage(error: unknown, t: (key: string, options?: Record<string, unknown>) => string, recovery: "review" | "save" = "review"): string {
  const feedback = errorFeedback(error, { writing: true });
  if (feedback.kind === "uncertain" && isUnavailable(error)) return t(recovery === "save" ? "common:errors.unavailableSave" : "common:errors.unavailableWrite");
  if (feedback.kind === "uncertain") return t(recovery === "save" ? "common:errors.saveRetry" : "common:errors.writeUncertain", { traceId: feedback.traceId ?? "?" });
  return feedback.detail ?? t("common:states.error");
}

export function readErrorMessage(error: unknown, t: (key: string, options?: Record<string, unknown>) => string): string {
  const feedback = errorFeedback(error);
  return feedback.network ? t("common:errors.network")
    : isDeclared(error) ? error.detail
    : isUnavailable(error) ? t("common:errors.unavailable")
    : error instanceof ApiError && error.status >= 500 ? t("common:errors.unexpected", { traceId: feedback.traceId ?? "?" })
    : feedback.detail ?? t("common:states.error");
}
