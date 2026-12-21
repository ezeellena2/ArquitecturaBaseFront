import { act, screen, waitFor, within } from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { queryClient } from "@/shared/api/queryClient";
import { initialAppearance } from "@/shared/lib/appearance";
import aiUsage from "@/test/fixtures/usage-http/ai-usage.json" with { type: "json" };
import emptyAiUsage from "@/test/fixtures/usage-http/ai-usage-empty.json" with { type: "json" };
import whatsAppUsage from "@/test/fixtures/usage-http/whatsapp-usage.json" with { type: "json" };
import emptyWhatsAppUsage from "@/test/fixtures/usage-http/whatsapp-usage-empty.json" with { type: "json" };
import unavailable from "@/test/fixtures/usage-http/whatsapp-usage-unavailable.json" with { type: "json" };
import unconfigured from "@/test/fixtures/usage-http/whatsapp-usage-unconfigured.json" with { type: "json" };
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import type { AiCosts } from "../api/usage";

vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));
vi.setConfig({ testTimeout: 15_000 });

const everything = ["ai.read", "ai.manage", "settings.manage"];
const checkedAtUtc = "2026-11-27T15:03:00Z";
const costs = (month: string, providerCosts: AiCosts["providerCosts"]): AiCosts => ({ month, providerCosts });
const novemberCosts = costs("2026-11", [
  { provider: "OpenRouter", amountUsd: 0.0182, checkedAtUtc },
  { provider: "OpenAI", amountUsd: 3.9876, checkedAtUtc },
]);
const zeroCosts = (month: string) => costs(month, [
  { provider: "OpenRouter", amountUsd: 0, checkedAtUtc },
  { provider: "OpenAI", amountUsd: 0, checkedAtUtc },
]);
const defaultAiCosts = (month: string) => HttpResponse.json(month === "2026-11" ? novemberCosts : zeroCosts(month));

let permissions: string[];
let features: string[];
let reads: string[];
let costReads: string[];

function serve(ai: (month: string) => Response | Promise<Response>, whatsapp: (month: string) => Response | Promise<Response>,
  aiCosts: (month: string) => Response | Promise<Response> = defaultAiCosts) {
  server.use(
    http.get("/api/me", () => HttpResponse.json({ ...currentUser, permissions })),
    http.get("/api/settings/presentation", () => HttpResponse.json({ appearance: initialAppearance, defaultCulture: "es", defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, installedFeatures: features })),
    http.get("/api/ai/usage", ({ request }) => { const month = new URL(request.url).searchParams.get("month")!; reads.push("ai " + month); return ai(month); }),
    http.get("/api/ai/usage/costs", ({ request }) => { const month = new URL(request.url).searchParams.get("month")!; costReads.push(month); return aiCosts(month); }),
    http.get("/api/whatsapp/usage", ({ request }) => { const month = new URL(request.url).searchParams.get("month")!; reads.push("whatsapp " + month); return whatsapp(month); }),
  );
}

beforeEach(() => {
  queryClient.clear(); permissions = everything; features = ["assistant", "whatsapp"]; reads = []; costReads = [];
  // The 27th of November in Buenos Aires: the month of the business is 2026-11.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-27T15:00:00Z"));
  serve(month => HttpResponse.json(month === "2026-11" ? aiUsage : emptyAiUsage),
    month => HttpResponse.json(month === "2026-11" ? whatsAppUsage : emptyWhatsAppUsage));
});
afterEach(() => { vi.useRealTimers(); queryClient.clear(); toast.dismiss(); vi.restoreAllMocks(); });

const aiTable = () => screen.findByRole("table", { name: "Consumo de la inteligencia artificial de 11/2026" });
const whatsAppTable = () => screen.findByRole("table", { name: "Mensajes de WhatsApp de 11/2026" });
const rows = (table: HTMLElement) => within(table).getAllByRole("row").map(row => [...within(row).queryAllByRole("rowheader"), ...within(row).queryAllByRole("cell")].map(cell => cell.textContent));

async function openMonths() {
  const trigger = await screen.findByRole("button", { name: /^Mes / });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox", { name: "Mes" });
}

describe("UsagePage", () => {
  it.each([true, false])("distinguishes OpenRouter alone from an unavailable billing service (%s)", async (online) => {
    const reports = online ? [{ provider: "OpenRouter" as const, amountUsd: 0, checkedAtUtc }] : [];
    serve(() => HttpResponse.json(aiUsage), () => HttpResponse.json(whatsAppUsage), month => HttpResponse.json(costs(month, reports)));
    renderRouteWithProviders("/configuracion/consumo");
    await aiTable();
    await whatsAppTable();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent(online ? "OpenRouterUSD 0,00" : "Inteligencia artificialNo disponible");
    expect(summary).not.toHaveTextContent("OpenAI");
    expect(summary).not.toHaveTextContent("Total del mes");
    expect(summary).not.toHaveTextContent("Estimado con tus precios");
    expect(summary).not.toHaveTextContent("Mes UTC");
  });

  it("keeps OpenRouter and OpenAI cards separate with sub-cent decimal precision and shows No disponible on partial outage", async () => {
    serve(() => HttpResponse.json(aiUsage), () => HttpResponse.json(whatsAppUsage), month => HttpResponse.json(costs(month, [
      { provider: "OpenAI", amountUsd: null, checkedAtUtc },
      { provider: "OpenRouter", amountUsd: 0.0019475, checkedAtUtc },
    ])));
    renderRouteWithProviders("/configuracion/consumo");
    await aiTable();
    await whatsAppTable();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("OpenRouterUSD 0,0019475");
    expect(summary).toHaveTextContent("OpenAINo disponible");
    expect(summary).not.toHaveTextContent("OpenAIUSD 0,00");
    expect(summary).not.toHaveTextContent("Total del mes");
  });

  it("shows the AI table while the billing service is still waking up, and then its cards", async () => {
    // AB-441: the billing service sleeps with no replica and takes about 21 s to answer; the table does not wait for it.
    let answer!: () => void;
    serve(() => HttpResponse.json(aiUsage), () => HttpResponse.json(whatsAppUsage),
      month => new Promise<Response>(resolve => { answer = () => resolve(HttpResponse.json(costs(month, novemberCosts.providerCosts))); }));
    renderRouteWithProviders("/configuracion/consumo");
    expect(rows(await aiTable())).toContainEqual(["Total", "1.402", "2.315.400", "186.250", "96,5 min"]);
    await whatsAppTable();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("WhatsAppUSD 12,90");
    expect(summary).not.toHaveTextContent("OpenAI");
    expect(summary).not.toHaveTextContent("No disponible");
    expect(screen.getByRole("button", { name: "Actualizando…" })).toBeDisabled();
    answer();
    await waitFor(() => expect(summary).toHaveTextContent("OpenRouterUSD 0,0182"));
    expect(summary).toHaveTextContent("OpenAIUSD 3,9876");
    expect(await screen.findByRole("button", { name: "Actualizar" })).toBeEnabled();
  });

  it("shows only provider spend cards, the clean 5-column AI utilization table, and WhatsApp per message category", async () => {
    const { router } = renderRouteWithProviders("/configuracion/consumo");
    expect(await screen.findByRole("heading", { level: 1, name: "Consumo" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Mes / })).toHaveAccessibleName("Mes 11/2026");
    const table = await aiTable();
    expect(within(table).getAllByRole("columnheader").map(header => header.textContent)).toEqual([
      "Modelo", "Pedidos", "Tokens de entrada", "Tokens de salida", "Audio",
    ]);
    expect(rows(table)).toEqual([
      [],
      ["gpt-6.1-sol", "1.284", "2.315.400", "186.250", "—"],
      ["gpt-transcribe", "118", "—", "—", "96,5 min"],
      ["Total", "1.402", "2.315.400", "186.250", "96,5 min"],
    ]);
    expect(screen.queryByText(/Sin precio/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Precios de/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/pedidos no informaron su uso/)).not.toBeInTheDocument();
    expect(rows(await whatsAppTable())).toEqual([
      [],
      ["Marketing", "120", "USD 7,42"],
      ["Utilidad", "310", "USD 4,96"],
      ["Autenticación (códigos de ingreso)", "18", "USD 0,52"],
      ["Atención (respuestas dentro de las 24 h)", "2.480", "USD 0,00"],
      ["Total", "2.928", "USD 12,90"],
    ]);
    const whatsapp = screen.getByRole("region", { name: "WhatsApp" });
    expect(within(whatsapp).getByText("Número").nextElementSibling).toHaveTextContent("+54 9 3406 40-1234");
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("OpenRouterUSD 0,0182");
    expect(summary).toHaveTextContent("OpenAIUSD 3,9876");
    expect(summary).toHaveTextContent("WhatsAppUSD 12,90");
    expect(summary).not.toHaveTextContent("Mes UTC");
    expect(summary).not.toHaveTextContent("Según Meta");
    expect(summary).not.toHaveTextContent("Estimado con tus precios");
    expect(summary).not.toHaveTextContent("Total del mes");
    expect(router.state.location.search).toBe("");
    expect(reads).toEqual(["ai 2026-11", "whatsapp 2026-11"]);
    expect(costReads).toEqual(["2026-11"]);
  });

  it("refreshes all visible zones with the Actualizar button, showing Actualizando… while in flight and keeping the selected month", async () => {
    const { router } = renderRouteWithProviders("/configuracion/consumo?mes=2026-10");
    await screen.findByText("En 10/2026 no hubo pedidos a la IA");
    await screen.findByText("En 10/2026 Meta no informa mensajes entregados");
    let resolveAi!: (response: Response) => void;
    serve(
      month => new Promise<Response>(resolve => {
        resolveAi = () => resolve(HttpResponse.json({ ...aiUsage, month }));
      }),
      month => HttpResponse.json({ ...whatsAppUsage, month }),
    );
    await userEvent.click(await screen.findByRole("button", { name: "Actualizar" }));
    const refreshingButton = await screen.findByRole("button", { name: "Actualizando…" });
    expect(refreshingButton).toBeDisabled();
    resolveAi(HttpResponse.json(aiUsage));
    expect(await screen.findByRole("button", { name: "Actualizar" })).toBeEnabled();
    expect(await screen.findByText("1.402")).toBeVisible();
    expect(await screen.findByText("2.928")).toBeVisible();
    expect(reads).toEqual(["ai 2026-10", "whatsapp 2026-10", "ai 2026-10", "whatsapp 2026-10"]);
    expect(costReads).toEqual(["2026-10", "2026-10"]);
    expect(router.state.location.search).toBe("?mes=2026-10");
  });

  it("does not request Meta usage on focus even after the cache becomes stale", async () => {
    renderRouteWithProviders("/configuracion/consumo");
    await whatsAppTable();
    try {
      vi.setSystemTime(new Date("2026-11-27T15:06:00Z"));
      await act(async () => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      });
      await waitFor(() => expect(reads.filter(read => read.startsWith("ai "))).toHaveLength(2));
      expect(reads.filter(read => read.startsWith("whatsapp "))).toHaveLength(1);
    } finally {
      focusManager.setFocused(undefined);
    }
  });

  it("offers the last twelve months and keeps the chosen one in the address", async () => {
    const { router } = renderRouteWithProviders("/configuracion/consumo");
    await aiTable();
    const list = await openMonths();
    const options = within(list).getAllByRole("option");
    expect(options.map(option => option.textContent)).toEqual(["11/2026", "10/2026", "09/2026", "08/2026", "07/2026", "06/2026", "05/2026", "04/2026", "03/2026", "02/2026", "01/2026", "12/2025"]);
    await userEvent.click(within(list).getByRole("option", { name: "10/2026" }));
    await waitFor(() => expect(router.state.location.search).toBe("?mes=2026-10"));
    expect(await screen.findByText("En 10/2026 no hubo pedidos a la IA")).toBeVisible();
    expect(await screen.findByText("En 10/2026 Meta no informa mensajes entregados")).toBeVisible();
    const summary = screen.getByRole("region", { name: "Resumen de 10/2026" });
    expect(summary).toHaveTextContent("OpenRouterUSD 0,00");
    expect(summary).toHaveTextContent("OpenAIUSD 0,00");
    expect(summary).toHaveTextContent("WhatsAppUSD 0,00");
    expect(reads).toEqual(["ai 2026-11", "whatsapp 2026-11", "ai 2026-10", "whatsapp 2026-10"]);
  });

  it("opens the month of the address, and the current one for a month the list does not offer", async () => {
    renderRouteWithProviders("/configuracion/consumo?mes=2026-10");
    expect(await screen.findByRole("button", { name: /^Mes / })).toHaveAccessibleName("Mes 10/2026");
    await screen.findByText("En 10/2026 no hubo pedidos a la IA");
    queryClient.clear();
    renderRouteWithProviders("/configuracion/consumo?mes=2024-01");
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Mes / }).at(-1)).toHaveAccessibleName("Mes 11/2026"));
  });

  it("shows only the zone of the AI to whoever reads the AI and not the settings", async () => {
    permissions = ["ai.read"];
    renderRouteWithProviders("/configuracion/consumo");
    await aiTable();
    expect(screen.queryByRole("region", { name: "WhatsApp" })).not.toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("OpenRouterUSD 0,0182");
    expect(summary).toHaveTextContent("OpenAIUSD 3,9876");
    expect(summary).not.toHaveTextContent("WhatsApp");
    expect(reads).toEqual(["ai 2026-11"]);
    await userEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    await waitFor(() => expect(reads).toEqual(["ai 2026-11", "ai 2026-11"]));
    await waitFor(() => expect(costReads).toEqual(["2026-11", "2026-11"]));
  });

  it("shows only the zone of WhatsApp to whoever manages the settings without the AI", async () => {
    permissions = ["settings.manage"];
    renderRouteWithProviders("/configuracion/consumo");
    await whatsAppTable();
    expect(screen.queryByRole("region", { name: "Inteligencia artificial" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Resumen de 11/2026" })).toHaveTextContent("WhatsAppUSD 12,90");
    expect(reads).toEqual(["whatsapp 2026-11"]);
    expect(costReads).toEqual([]);
  });

  it.each([
    ["without either permission", [] as string[], ["assistant", "whatsapp"]],
    ["with the permissions but without the modules", everything, [] as string[]],
  ])("says «No tenés permiso» %s", async (_, granted, installed) => {
    permissions = granted; features = installed;
    renderRouteWithProviders("/configuracion/consumo");
    expect(await screen.findByText("No tenés permiso")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Consumo" })).toBeInTheDocument();
    expect(reads).toEqual([]);
    expect(costReads).toEqual([]);
  });

  it("shows No disponible (never USD 0) when Meta fails to respond, and reads it again on retry", async () => {
    const error = vi.spyOn(toast, "error");
    let failed = false;
    serve(() => HttpResponse.json(aiUsage), () => { if (failed) return HttpResponse.json(whatsAppUsage); failed = true; return HttpResponse.json(unavailable, { status: 500 }); });
    renderRouteWithProviders("/configuracion/consumo");
    const zone = await screen.findByRole("region", { name: "WhatsApp" });
    expect(await within(zone).findByText("No pudimos leer el consumo de Meta")).toBeVisible();
    await waitFor(() => expect(error).toHaveBeenCalledWith("Meta no respondió. Probá de nuevo en unos minutos.", expect.objectContaining({ id: "usage:whatsapp" })));
    expect(error).toHaveBeenCalledTimes(1);
    await aiTable();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("WhatsAppNo disponible");
    expect(summary).not.toHaveTextContent("WhatsAppUSD 0,00");
    await userEvent.click(within(zone).getByRole("button", { name: "Reintentar" }));
    await whatsAppTable();
  });

  it("omits the WhatsApp summary card when the installation has no WhatsApp number configured", async () => {
    serve(() => HttpResponse.json(aiUsage), () => HttpResponse.json(unconfigured));
    renderRouteWithProviders("/configuracion/consumo");
    expect(await screen.findByText("Esta instalación todavía no tiene un número de WhatsApp")).toBeVisible();
    await aiTable();
    const summary = screen.getByRole("region", { name: "Resumen de 11/2026" });
    expect(summary).toHaveTextContent("OpenRouterUSD 0,0182");
    expect(summary).toHaveTextContent("OpenAIUSD 3,9876");
    expect(summary).not.toHaveTextContent("WhatsApp");
  });
});
