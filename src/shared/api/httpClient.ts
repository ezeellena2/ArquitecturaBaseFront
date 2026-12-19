import { rememberTraceId } from "@/shared/lib/supportContext";
import { ApiError } from "./ApiError";
import { isProblemDetails, type ProblemDetails } from "./problemDetails";

interface HttpClientOptions {
  getAccessToken?: () => string | undefined;
  getLanguage?: () => string;
  /// Renueva la sesión y devuelve el token nuevo, o undefined si ya no se puede.
  renewSession?: () => Promise<string | undefined>;
  /// Se llama cuando un 401 no se pudo recuperar: la app manda al login.
  onSessionExpired?: () => void;
}

const defaults: HttpClientOptions = {};
let options: HttpClientOptions = defaults;

/// Una sola renovación a la vez: el backend revoca toda la cadena si se reusa un refresh token.
let renewal: Promise<string | undefined> | undefined;

export function configureHttpClient(next: HttpClientOptions): void {
  options = { ...defaults, ...next };
}

export function resetHttpClient(): void {
  options = defaults;
  renewal = undefined;
}

function renewOnce(): Promise<string | undefined> {
  renewal ??= (options.renewSession?.() ?? Promise.resolve(undefined))
    // El 401 original es el contrato de la API. Una falla interna de OIDC también significa que no hay token
    // nuevo, pero no debe escapar como un Error ajeno ni saltear onSessionExpired.
    .catch(() => undefined)
    .finally(() => {
      renewal = undefined;
    });

  return renewal;
}

/// Espera la renovación en vuelo, si hay una; nunca falla. El cierre de sesión la espera antes de dejar los tokens:
/// oidc-client-ts guarda el usuario renovado sin mirar si mientras tanto se borró.
export async function waitForSessionRenewal(): Promise<void> {
  await renewal;
}

async function readProblem(response: Response): Promise<ProblemDetails> {
  try {
    const body: unknown = await response.json();

    return isProblemDetails(body) ? body : {};
  } catch {
    return {};
  }
}

async function send(path: string, init: RequestInit, token: string | undefined): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("accept")) headers.set("accept", "application/json");

  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }

  const language = options.getLanguage?.();

  if (language) {
    headers.set("accept-language", language);
  }

  if (init.body instanceof FormData) headers.delete("content-type");
  else if (init.body !== undefined) headers.set("content-type", "application/json");

  return fetch(path, { ...init, headers });
}

/// Un multipart con el avance de la subida: XHR informa el progreso que `fetch` no da. Los mismos encabezados que `send`.
function sendWithProgress(path: string, init: RequestInit, token: string | undefined, onProgress: (fraction: number) => void): Promise<Response> {
  return new Promise((resolve, reject) => {
    // La señal pudo cancelarse mientras se renovaba la sesión entre intentos.
    const { signal } = init;
    signal?.throwIfAborted();
    const xhr = new XMLHttpRequest();
    xhr.open(init.method ?? "POST", path);
    xhr.setRequestHeader("accept", "application/json");
    if (token) xhr.setRequestHeader("authorization", `Bearer ${token}`);
    const language = options.getLanguage?.();
    if (language) xhr.setRequestHeader("accept-language", language);
    xhr.upload.onprogress = event => { if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total); };
    xhr.onload = () => {
      const headers = new Headers();
      for (const line of xhr.getAllResponseHeaders().trim().split(/[\r\n]+/)) {
        const separator = line.indexOf(":");
        if (separator > 0) headers.append(line.slice(0, separator).trim(), line.slice(separator + 1).trim());
      }
      resolve(new Response(xhr.status === 204 ? null : xhr.responseText, { status: xhr.status, headers }));
    };
    xhr.onerror = () => reject(new TypeError("The upload could not reach the server."));
    xhr.onabort = () => reject(new DOMException("The upload was aborted.", "AbortError"));
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    xhr.send(init.body as XMLHttpRequestBodyInit);
  });
}

async function request<T>(path: string, init: RequestInit = {}, binary: boolean | "download" | "file" = false,
  transport: (path: string, init: RequestInit, token: string | undefined) => Promise<Response> = send): Promise<T> {
  let token = options.getAccessToken?.();
  let response: Response;

  try {
    response = await transport(path, init, token);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw ApiError.network();
  }

  // Un 401 puede ser solo un access token vencido: se renueva una vez y se reintenta.
  if (response.status === 401 && options.renewSession) {
    token = await renewOnce();

    if (token) {
      try {
        response = await transport(path, init, token);
      } catch (error) {
        if (init.signal?.aborted) throw error;
        throw ApiError.network();
      }
    }
  }

  if (response.status === 401) {
    options.onSessionExpired?.();
  }

  if (!response.ok) {
    const problem = await readProblem(response);
    // A request to the support carries the code of the last error the person saw (AB-163); only one with the W3C shape.
    rememberTraceId(problem.traceId);
    throw new ApiError(response.status, problem);
  }

  if (binary) {
    try {
      const blob = await response.blob();
      if (binary === "download" || binary === "file") {
        const disposition = response.headers.get("content-disposition") ?? "";
        const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
        const plain = /filename="([^"]+)"|filename=([^;]+)/i.exec(disposition);
        let fileName = (plain?.[1] ?? plain?.[2])?.trim() ?? null;
        if (encoded) { try { fileName = decodeURIComponent(encoded); } catch { /* A malformed optional filename does not invalidate the content. */ } }
        return (binary === "file" ? { blob, fileName, contentLanguage: response.headers.get("content-language") } : { blob, fileName }) as T;
      }
      return blob as T;
    }
    catch (error) { if (init.signal?.aborted) throw error; throw ApiError.network(); }
  }

  if (response.status === 204 || response.headers.get("content-length") === "0") {
    return undefined as T;
  }

  // Un 202 sin cuerpo (el reenvío de una invitación) puede llegar sin `Content-Length`, según el servidor y lo que haya
  // en el medio: se lee el texto y un cuerpo vacío es "sin resultado", no un JSON roto.
  const text = await response.text();

  return (text === "" ? undefined : JSON.parse(text)) as T;
}

function sendStream(path: string, signal: AbortSignal, token: string | undefined, extra?: Record<string, string>): Promise<Response> {
  const headers = new Headers(extra);
  headers.set("accept", "text/event-stream");
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  const language = options.getLanguage?.();
  if (language) {
    headers.set("accept-language", language);
  }

  return fetch(path, { method: "GET", cache: "no-store", signal, headers });
}

/// Abre un stream autenticado de larga duración (SSE, ADR 0043). Comparte el token en memoria y el candado único
/// de renovación ante 401, sin registrar traceId ni mostrar notificaciones globales ante cortes de red.
export async function openAuthenticatedStream(path: string, signal: AbortSignal, extraHeaders?: Record<string, string>): Promise<Response> {
  let token = options.getAccessToken?.();
  let response = await sendStream(path, signal, token, extraHeaders);

  if (response.status === 401 && options.renewSession && !signal.aborted) {
    token = await renewOnce();
    if (token && !signal.aborted) {
      response = await sendStream(path, signal, token, extraHeaders);
    }
  }

  if (response.status === 401 && !signal.aborted) {
    options.onSessionExpired?.();
  }

  return response;
}

export interface ApiDownload { blob: Blob; fileName: string | null }

export interface ApiFile extends ApiDownload { contentLanguage: string | null }

export const api = {
  file: (path: string, init?: RequestInit) => request<ApiFile>(path, { ...init, method: init?.method ?? "GET", cache: "no-store" }, "file"),
  download: (path: string, body: unknown, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("accept", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return request<ApiDownload>(path, { ...init, method: "POST", body: JSON.stringify(body), cache: "no-store", headers }, "download");
  },
  blob: (path: string, init?: RequestInit) =>
    request<Blob>(path, { ...init, method: "GET", cache: "no-store" }, true),
  get: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: "GET" }),
  post: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "POST", body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "PUT", body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown, init?: RequestInit) =>
    request<T>(path, { ...init, method: "PATCH", body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) }),
  delete: <T>(path: string, init?: RequestInit) => request<T>(path, { ...init, method: "DELETE" }),
  /// POST multipart que informa el avance de la subida (de 0 a 1). Mismos errores, sesión y cancelación que `post`.
  upload: <T>(path: string, body: FormData, onProgress: (fraction: number) => void, init?: RequestInit) =>
    request<T>(path, { ...init, method: "POST", body }, false, (target, current, token) => sendWithProgress(target, current, token, onProgress)),
};
