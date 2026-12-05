import { afterEach, describe, expect, it, vi } from "vitest";

// The register lives in the module, as the page lives in memory: each test starts with a new one.
async function fresh() {
  vi.resetModules();
  return import("./supportContext");
}

const traceId = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";

afterEach(() => vi.restoreAllMocks());

describe("supportContext", () => {
  it("keeps the screen opened before Soporte, also after going to «Nuevo pedido» (`/soporte/nuevo`)", async () => {
    const { rememberScreen, supportContext } = await fresh();
    rememberScreen("Usuarios", "/usuarios?search=ana#fila");
    rememberScreen("Soporte", "/soporte");
    rememberScreen("Nuevo pedido", "/soporte/nuevo");
    expect(supportContext().screen).toEqual({ name: "Usuarios", path: "/usuarios" });
  });

  it("keeps «Soporte» when the person entered `/soporte` or `/soporte/nuevo` directly", async () => {
    const { rememberScreen, supportContext } = await fresh();
    rememberScreen("Soporte", "/soporte");
    rememberScreen("Nuevo pedido", "/soporte/nuevo");
    expect(supportContext().screen).toEqual({ name: "Soporte", path: "/soporte" });

    const directNew = await fresh();
    directNew.rememberScreen("Soporte", "/soporte/nuevo");
    directNew.rememberScreen("Nuevo pedido", "/soporte/nuevo");
    expect(directNew.supportContext().screen).toEqual({ name: "Soporte", path: "/soporte" });
  });

  it("keeps the screen before while the current one only changes its query or its name", async () => {
    const { rememberScreen, supportContext } = await fresh();
    rememberScreen("Roles y permisos", "/roles/0199a0c0-0000-7000-8000-000000000001");
    rememberScreen("Ventas", "/roles/0199a0c0-0000-7000-8000-000000000001");
    rememberScreen("Soporte", "/soporte");
    rememberScreen("Soporte", "/soporte?page=2");
    expect(supportContext().screen).toEqual({ name: "Ventas", path: "/roles/0199a0c0-0000-7000-8000-000000000001" });
  });

  it("has neither a screen nor an error before anything happened", async () => {
    const { currentScreen, supportContext } = await fresh();
    expect(supportContext()).toEqual({ screen: null, lastTraceId: null });
    expect(currentScreen()).toEqual({ screen: null, returnTo: null });
  });

  // AB-262: an error notice keeps the screen being shown and its address, for «Reportar el problema».
  it("names the screen being shown with its address and its query, and «Soporte» anywhere inside Soporte", async () => {
    const { currentScreen, rememberScreen, supportContext } = await fresh();
    rememberScreen("Usuarios", "/usuarios?search=ana#fila");
    expect(currentScreen()).toEqual({ screen: { name: "Usuarios", path: "/usuarios" }, returnTo: "/usuarios?search=ana" });
    rememberScreen("Soporte", "/soporte/0199c0de-0000-7000-8000-000000000004?scope=all");
    expect(currentScreen()).toEqual({ screen: { name: "Soporte", path: "/soporte" },
      returnTo: "/soporte/0199c0de-0000-7000-8000-000000000004?scope=all" });
    rememberScreen("Nuevo pedido", "/soporte/nuevo");
    expect(currentScreen()).toEqual({ screen: { name: "Soporte", path: "/soporte" }, returnTo: "/soporte/nuevo" });
    // What a request carries is still the screen before Soporte.
    expect(supportContext().screen).toEqual({ name: "Usuarios", path: "/usuarios" });
  });

  it("keeps the last traceId with the W3C shape the server validates and ignores any other", async () => {
    const { rememberTraceId, supportContext } = await fresh();
    rememberTraceId(traceId);
    expect(supportContext().lastTraceId).toBe(traceId);
    for (const other of ["0HN7M5JL3CSK1:00000001", "00-4BF92F3577B34DA6A3CE929D0E0E4736-00F067AA0BA902B7-01", traceId + "0", undefined, 42]) rememberTraceId(other);
    expect(supportContext().lastTraceId).toBe(traceId);
  });

  it("writes nothing in localStorage or sessionStorage", async () => {
    const written = vi.spyOn(Storage.prototype, "setItem");
    const { rememberScreen, rememberTraceId, supportContext } = await fresh();
    rememberScreen("Usuarios", "/usuarios");
    rememberScreen("Soporte", "/soporte");
    rememberTraceId(traceId);
    supportContext();
    expect(written).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
