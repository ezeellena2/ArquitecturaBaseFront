import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./ApiError";
import { api, configureHttpClient, resetHttpClient, waitForSessionRenewal } from "./httpClient";
import { server } from "@/test/mocks/server";
import { supportContext } from "@/shared/lib/supportContext";

describe("httpClient", () => {
  it.each(['inline; filename="Vista.pdf"','inline; filename=Vista.pdf'])("reads PDF bytes, actual language and server filename %s",async(disposition)=>{configureHttpClient({getAccessToken:()=>"pdf-token",getLanguage:()=>"en"});server.use(http.post("/api/forms/test/preview",async({request})=>{expect(request.headers.get("authorization")).toBe("Bearer pdf-token");expect(request.headers.get("accept")).toBe("application/pdf");expect(await request.json()).toEqual({culture:"en"});return new HttpResponse(new Uint8Array([37,80,68,70]),{headers:{"content-type":"application/pdf","content-language":"es","content-disposition":disposition}});}));const result=await api.file("/api/forms/test/preview",{method:"POST",body:JSON.stringify({culture:"en"}),headers:{accept:"application/pdf"}});expect(result.blob.size).toBe(4);expect(result.contentLanguage).toBe("es");expect(result.fileName).toBe("Vista.pdf");});

  it("downloads a binary POST using the shared session and server filename with private filters only in the body",async()=>{
    configureHttpClient({getAccessToken:()=>"binary-token",getLanguage:()=>"en"});
    let captured:unknown;
    server.use(http.post("/api/forms/test/export",async({request})=>{
      expect(request.headers.get("authorization")).toBe("Bearer binary-token");
      expect(request.headers.get("accept-language")).toBe("en");
      expect(new URL(request.url).search).toBe("");captured=await request.json();
      return new HttpResponse(new Uint8Array([80,75]),{headers:{"content-type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","content-disposition":"attachment; filename*=UTF-8''Respuestas.xlsx"}});
    }));
    const result=await api.download("/api/forms/test/export",{filter:{search:"private"}});
    expect(captured).toEqual({filter:{search:"private"}});expect(result.fileName).toBe("Respuestas.xlsx");expect(result.blob.size).toBe(2);
  });
  it("preserves cancellation without reporting a network failure", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(api.get("/api/me", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
  beforeEach(() => resetHttpClient());
  afterEach(() => resetHttpClient());

  it("returns the parsed body and sends the token and the language", async () => {
    configureHttpClient({ getAccessToken: () => "token-123", getLanguage: () => "en" });
    let authorization: string | null = null;
    let language: string | null = null;
    server.use(
      http.get("/api/me", ({ request }) => {
        authorization = request.headers.get("authorization");
        language = request.headers.get("accept-language");
        return HttpResponse.json({ email: "ana@example.com" });
      }),
    );

    const me = await api.get<{ email: string }>("/api/me");

    expect(me.email).toBe("ana@example.com");
    expect(authorization).toBe("Bearer token-123");
    expect(language).toBe("en");
  });

  // AB-163: a request to the support carries the traceId of the last error the person saw, only with the shape the server takes.
  it("remembers the W3C traceId of an error, keeps it after one without that shape and after a success", async () => {
    const traceId = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
    server.use(http.get("/api/me", () => HttpResponse.json({ title: "Error", status: 500, code: "Server.Unexpected", traceId }, { status: 500 })));
    await expect(api.get("/api/me")).rejects.toBeInstanceOf(ApiError);
    expect(supportContext().lastTraceId).toBe(traceId);

    server.use(http.get("/api/me", () => HttpResponse.json({ title: "Error", status: 400, code: "Validation.Failed", traceId: "0HN7M5JL3CSK1:00000001" }, { status: 400 })));
    await expect(api.get("/api/me")).rejects.toBeInstanceOf(ApiError);
    expect(supportContext().lastTraceId).toBe(traceId);

    server.use(http.get("/api/me", () => HttpResponse.json({ email: "ana@example.com" })));
    await api.get("/api/me");
    expect(supportContext().lastTraceId).toBe(traceId);
  });

  it("turns a problem details response into an ApiError", async () => {
    server.use(
      http.post("/account/login-code/verify", () =>
        HttpResponse.json(
          {
            title: "Datos inválidos",
            status: 400,
            detail: "El código no es válido.",
            code: "Auth.LoginCode.Invalid",
            traceId: "trace-1",
            attemptsLeft: 4,
          },
          { status: 400, headers: { "content-type": "application/problem+json" } },
        ),
      ),
    );

    const error = await api.post("/account/login-code/verify", { code: "000000" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("Auth.LoginCode.Invalid");
    expect(apiError.detail).toBe("El código no es válido.");
    expect(apiError.traceId).toBe("trace-1");
    expect(apiError.problem.attemptsLeft).toBe(4);
  });

  it("exposes the field errors of a validation problem", async () => {
    server.use(
      http.post("/account/login-code/verify", () =>
        HttpResponse.json(
          { status: 400, code: "Validation.Failed", errors: { returnUrl: ["La dirección de retorno no es válida."] } },
          { status: 400 },
        ),
      ),
    );

    const error = (await api.post("/account/login-code/verify", {}).catch((caught: unknown) => caught)) as ApiError;

    expect(error.errors?.returnUrl?.[0]).toBe("La dirección de retorno no es válida.");
  });

  it("renews the session once and retries after a 401", async () => {
    let token = "expired";
    const renewSession = vi.fn(async () => {
      token = "fresh";
      return token;
    });
    configureHttpClient({ getAccessToken: () => token, renewSession });
    server.use(
      http.get("/api/users", ({ request }) =>
        request.headers.get("authorization") === "Bearer fresh"
          ? HttpResponse.json({ items: [] })
          : new HttpResponse(null, { status: 401 }),
      ),
    );

    const page = await api.get<{ items: unknown[] }>("/api/users");

    expect(page.items).toEqual([]);
    expect(renewSession).toHaveBeenCalledTimes(1);
  });

  it("renews only once for several requests that fail at the same time", async () => {
    let token = "expired";
    const renewSession = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      token = "fresh";
      return token;
    });
    configureHttpClient({ getAccessToken: () => token, renewSession });
    server.use(
      http.get("/api/users", ({ request }) =>
        request.headers.get("authorization") === "Bearer fresh"
          ? HttpResponse.json({ items: [] })
          : new HttpResponse(null, { status: 401 }),
      ),
    );

    await Promise.all([api.get("/api/users"), api.get("/api/users"), api.get("/api/users")]);

    expect(renewSession).toHaveBeenCalledTimes(1);
  });

  it("lets the sign-out wait for a renewal in flight, which would store the user again", async () => {
    let finishRenewal: () => void = () => undefined;
    const renewSession = vi.fn(() => new Promise<string | undefined>((resolve) => {
      finishRenewal = () => resolve(undefined);
    }));
    configureHttpClient({ getAccessToken: () => "expired", renewSession });
    server.use(http.get("/api/users", () => new HttpResponse(null, { status: 401 })));
    const failedRequest = api.get("/api/users").catch(() => undefined);
    await vi.waitFor(() => expect(renewSession).toHaveBeenCalledOnce());
    let settled = false;

    const waiting = waitForSessionRenewal().then(() => {
      settled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(settled).toBe(false);
    finishRenewal();
    await waiting;
    await failedRequest;
  });

  it("does not wait when no renewal is in flight", async () => {
    await expect(waitForSessionRenewal()).resolves.toBeUndefined();
  });

  it("gives up with a 401 error when the session cannot be renewed", async () => {
    const onSessionExpired = vi.fn();
    configureHttpClient({
      getAccessToken: () => "expired",
      renewSession: async () => undefined,
      onSessionExpired,
    });
    server.use(http.get("/api/users", () => new HttpResponse(null, { status: 401 })));

    const error = (await api.get("/api/users").catch((caught: unknown) => caught)) as ApiError;

    expect(error.status).toBe(401);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("keeps the original 401 problem when the renewal callback rejects", async () => {
    const renewalFailure = new Error("login_required");
    const renewSession = vi.fn().mockRejectedValue(renewalFailure);
    const onSessionExpired = vi.fn();
    configureHttpClient({ getAccessToken: () => "expired", renewSession, onSessionExpired });
    server.use(
      http.get("/api/users", () =>
        HttpResponse.json(
          {
            status: 401,
            code: "Http.Unauthorized",
            detail: "La sesión venció.",
            traceId: "trace-renewal",
          },
          { status: 401 },
        ),
      ),
    );

    const error = await api.get("/api/users").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).not.toBe(renewalFailure);
    expect(error).toMatchObject({
      status: 401,
      code: "Http.Unauthorized",
      detail: "La sesión venció.",
      traceId: "trace-renewal",
    });
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("shares a rejected renewal and releases it for a later retry", async () => {
    let token = "expired";
    let rejectRenewal: (reason?: unknown) => void = () => undefined;
    const rejectedRenewal = new Promise<string | undefined>((_, reject) => {
      rejectRenewal = reject;
    });
    const renewSession = vi
      .fn<() => Promise<string | undefined>>()
      .mockReturnValueOnce(rejectedRenewal)
      .mockImplementationOnce(async () => {
        token = "fresh";
        return token;
      });
    const onSessionExpired = vi.fn();
    configureHttpClient({ getAccessToken: () => token, renewSession, onSessionExpired });
    server.use(
      http.get("/api/users", ({ request }) =>
        request.headers.get("authorization") === "Bearer fresh"
          ? HttpResponse.json({ items: [] })
          : HttpResponse.json({ status: 401, code: "Http.Unauthorized" }, { status: 401 }),
      ),
    );

    const failedRequests = [api.get("/api/users"), api.get("/api/users"), api.get("/api/users")];
    await vi.waitFor(() => expect(renewSession).toHaveBeenCalledTimes(1));
    rejectRenewal(new Error("login_required"));

    const errors = await Promise.all(failedRequests.map((request) => request.catch((caught: unknown) => caught)));

    expect(errors).toHaveLength(3);
    expect(errors.every((error) => error instanceof ApiError && error.status === 401)).toBe(true);
    expect(renewSession).toHaveBeenCalledTimes(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(3);

    await expect(api.get<{ items: unknown[] }>("/api/users")).resolves.toEqual({ items: [] });
    expect(renewSession).toHaveBeenCalledTimes(2);
  });

  it("throws a 401 error without trying to renew when renewSession is not configured", async () => {
    const onSessionExpired = vi.fn();
    configureHttpClient({ getAccessToken: () => undefined, onSessionExpired });
    server.use(http.get("/api/me", () => new HttpResponse(null, { status: 401 })));

    const error = (await api.get("/api/me").catch((caught: unknown) => caught)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("reports network failures", async () => {
    server.use(http.get("/api/me", () => HttpResponse.error()));

    const error = (await api.get("/api/me").catch((caught: unknown) => caught)) as ApiError;

    expect(error.isNetworkError).toBe(true);
    expect(error.status).toBe(0);
  });

  it("returns undefined for an empty response", async () => {
    server.use(http.delete("/api/users/1", () => new HttpResponse(null, { status: 204 })));

    await expect(api.delete("/api/users/1")).resolves.toBeUndefined();
  });

  it("returns undefined for an accepted request without a body, even without a content length", async () => {
    // El reenvío de una invitación responde 202 sin cuerpo. Que llegue el `Content-Length: 0` depende del servidor y
    // de lo que haya en el medio: sin él, leer el cuerpo como JSON reventaba y el envío, que salió, parecía fallido.
    server.use(http.post("/api/users/1/invitation", () => new HttpResponse(null, { status: 202 })));

    await expect(api.post("/api/users/1/invitation", { channel: "Email", consent: false })).resolves.toBeUndefined();
  });
});

it("reads private binary content through the same renewal and language pipeline", async () => {
  resetHttpClient();
  configureHttpClient({ getAccessToken: () => "expired", getLanguage: () => "es", renewSession: async () => "renewed" });
  server.use(http.get("/api/files/test", ({request}) => request.headers.get("authorization") !== "Bearer renewed"
    ? new HttpResponse(null, {status:401})
    : new HttpResponse(new Uint8Array([1,2,3]), {headers:{"content-type":"image/png", "x-language":request.headers.get("accept-language")??""}})));
  const blob = await api.blob("/api/files/test");
  expect(blob.type).toBe("image/png");
  expect(new Uint8Array(await blob.arrayBuffer())).toEqual(new Uint8Array([1,2,3]));
  resetHttpClient();
});

it.each([404,429])("binary reads preserve ProblemDetails for HTTP %s",async status=>{
 server.use(http.get("/api/files/error",({request})=>request.headers.get("accept")==="application/octet-stream"
  ? new HttpResponse("Plain status",{status,headers:{"content-type":"text/plain"}})
  : HttpResponse.json({title:"Error",detail:"Safe detail",code:"Files.Content.NotFound",traceId:"trace-file",retryAfter:23},{status,headers:{"content-type":"application/problem+json"}})));
 const result:unknown=await api.blob("/api/files/error").catch((error:unknown)=>error);
 expect(result).toBeInstanceOf(ApiError);
 expect(result).toMatchObject({status,traceId:"trace-file",detail:"Safe detail",...(status===429?{retryAfterSeconds:23}:{})});
});

it("leaves the FormData boundary to the browser and preserves the file through the single session renewal", async () => {
  const file = new File(["Code,Text\nN,Norte"], "Opciones.csv", { type: "text/csv" });
  const body = new FormData(); body.append("file", file); body.append("mode", "Append"); body.append("expectedRevision", "7");
  const requests: RequestInit[] = [];
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_path, init) => {
    requests.push(init!);
    return requests.length === 1 ? HttpResponse.json({}, { status: 401 }) : HttpResponse.json({ done: true });
  });
  configureHttpClient({ getAccessToken: () => "old", getLanguage: () => "es", renewSession: async () => "fresh" });
  try {
    await expect(api.post("/api/forms/catalogs/import", body)).resolves.toEqual({ done: true });
    expect(requests).toHaveLength(2);
    expect(requests.map(request => new Headers(request.headers).get("authorization"))).toEqual(["Bearer old", "Bearer fresh"]);
    for (const request of requests) {
      expect(new Headers(request.headers).get("content-type")).toBeNull();
      expect(new Headers(request.headers).get("accept-language")).toBe("es");
      expect(request.body).toBe(body);
      expect((request.body as FormData).get("file")).toBe(file);
      expect((request.body as FormData).get("mode")).toBe("Append");
    }
  } finally { fetch.mockRestore(); resetHttpClient(); }
});

describe("api.upload", () => {
  const sent: { headers: Record<string, string>; body: unknown }[] = [];
  const aborted = vi.fn();
  class FakeUpload { onprogress: ((event: ProgressEvent) => void) | null = null; }
  class FakeXhr {
    static responses: { status: number; body: string }[] = [];
    upload = new FakeUpload(); status = 0; responseText = ""; headers: Record<string, string> = {};
    onload: (() => void) | null = null; onerror: (() => void) | null = null; onabort: (() => void) | null = null;
    onloadend: (() => void) | null = null;
    open() {}
    setRequestHeader(name: string, value: string) { this.headers[name] = value; }
    getAllResponseHeaders() { return "content-type: application/json\r\n"; }
    abort() { aborted(); this.onabort?.(); this.onloadend?.(); }
    send(body: unknown) {
      sent.push({ headers: this.headers, body });
      this.upload.onprogress?.({ lengthComputable: true, loaded: 64, total: 100 } as ProgressEvent);
      const response = FakeXhr.responses.shift();
      if (!response) return;
      this.status = response.status; this.responseText = response.body; this.onload?.(); this.onloadend?.();
    }
  }
  beforeEach(() => {
    sent.length = 0;
    aborted.mockClear();
    FakeXhr.responses = [];
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
  });
  afterEach(() => { vi.unstubAllGlobals(); resetHttpClient(); });

  it("does not send a multipart when the signal was already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    FakeXhr.responses = [{ status: 204, body: "" }];

    await expect(api.upload("/api/files", new FormData(), vi.fn(), { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(sent).toHaveLength(0);
  });

  it("does not resend a multipart aborted while renewing the session", async () => {
    const controller = new AbortController();
    let finishRenewal!: () => void;
    const renewSession = vi.fn(() => new Promise<string>((resolve) => {
      finishRenewal = () => resolve("fresh");
    }));
    configureHttpClient({ getAccessToken: () => "old", renewSession });
    FakeXhr.responses = [{ status: 401, body: "" }, { status: 204, body: "" }];

    const upload = api.upload("/api/files", new FormData(), vi.fn(), { signal: controller.signal });
    await vi.waitFor(() => expect(renewSession).toHaveBeenCalledOnce());
    controller.abort();
    finishRenewal();
    await expect(upload).rejects.toMatchObject({ name: "AbortError" });
    expect(sent).toHaveLength(1);
    expect(aborted).not.toHaveBeenCalled();
  });

  it("aborts an active upload without reporting a network failure", async () => {
    const controller = new AbortController();
    const upload = api.upload("/api/files", new FormData(), vi.fn(), { signal: controller.signal });
    controller.abort();
    await expect(upload).rejects.toMatchObject({ name: "AbortError" });
    expect(aborted).toHaveBeenCalledOnce();
  });

  it("uploads a multipart with progress through the same session, language, renewal and problem details", async () => {
    const controller = new AbortController();
    configureHttpClient({ getAccessToken: () => "old", getLanguage: () => "en", renewSession: async () => "fresh" });
    FakeXhr.responses = [{ status: 401, body: "" }, { status: 200, body: JSON.stringify({ number: "LEC-000322" }) }];
    const body = new FormData(); body.append("requestId", "r");
    const progress: number[] = [];
    await expect(api.upload("/api/forms/entries/f", body, fraction => progress.push(fraction), { signal: controller.signal })).resolves.toEqual({ number: "LEC-000322" });
    controller.abort();
    expect(aborted).not.toHaveBeenCalled();
    expect(sent.map(request => request.headers.authorization)).toEqual(["Bearer old", "Bearer fresh"]);
    expect(sent.every(request => request.headers["accept-language"] === "en" && request.body === body && !("content-type" in request.headers))).toBe(true);
    expect(progress).toEqual([0.64, 0.64]);
    FakeXhr.responses = [{ status: 409, body: JSON.stringify({ title: "Conflicto", status: 409, code: "Forms.Entry.VersionChanged" }) }];
    await expect(api.upload("/api/forms/entries/f", body, () => {})).rejects.toMatchObject({ status: 409, code: "Forms.Entry.VersionChanged" });
  });
});
