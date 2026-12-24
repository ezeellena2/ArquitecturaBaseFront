import { act, isInaccessible, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adminHandlers, ana, beto, carla, counts, juan, laura, pageOf } from "../testData";
import type { UserListItem } from "../api/users";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { cellUnder } from "@/test/utils/tableCells";
import { queryClient } from "@/shared/api/queryClient";
import { fetchRoleOptions, fetchRoles, roleOptionsQueryKey, rolesQueryKey, userFilterOptionsQueryKey } from "@/shared/api/roles";
import { server } from "@/test/mocks/server";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const page = pageOf([ana, beto]);

/// Lo mínimo para dibujar la pantalla con la barra de filtros: el listado, el perfil y los conteos.
function listHandlers(body: ReturnType<typeof pageOf> = page) {
  return [
    http.get("/api/users", () => HttpResponse.json(body)),
    http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
  ];
}

/// La fila de una persona, ya con la tabla cargada. Se busca por el nombre, que está en todas las filas de estos datos.
// The status is chosen with the button of the bar of the only piece to choose (DS1-A, 2026-11-22), named by «Estado» and what
// it says. With the keyboard, as the role, for the known mismatch of userEvent with the `pointerdown` of Radix.
async function openStatus() {
  screen.getByRole("button", { name: /^Estado / }).focus();
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox", { name: "Estado" });
}

async function chooseStatus(name: string) {
  await userEvent.click(within(await openStatus()).getByRole("option", { name }));
}

async function rowOf(user: UserListItem) {
  const table = await screen.findByRole("table");
  const cell = await within(table).findByText(user.displayName ?? "");
  const row = cell.closest("tr");

  if (row === null) {
    throw new Error(`No row for ${user.displayName ?? user.id}`);
  }

  return within(row);
}

describe("UsersPage", () => {
  it("keeps the last list and reports a failed refresh once", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(...adminHandlers(), ...listHandlers());
    renderRouteWithProviders("/usuarios");
    await rowOf(ana);
    server.use(http.get("/api/users", () => HttpResponse.json({ code: "General.Unexpected", traceId: "refresh-123" }, { status: 500 })));

    await act(async () => { await queryClient.refetchQueries({ predicate: query => query.queryKey[0] === "users" }); });

    expect(await rowOf(ana)).toBeDefined();
    expect(screen.queryByRole("heading", { name: "No pudimos cargar los datos" })).not.toBeInTheDocument();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0]?.[0]).toContain("refresh-123");
  });
  // AppProviders usa el queryClient de la app (un singleton, con staleTime). Sin esto, la respuesta de
  // /api/users de un test queda cacheada y se filtra al siguiente, que pisó el handler con otra respuesta
  // (mismo patrón que Sidebar.test.tsx).
  beforeEach(() => {
    queryClient.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps activation pending until the administrator confirms, and lets them cancel", async () => {
    let activated = 0;
    server.use(
      ...adminHandlers([ana, beto]),
      http.post("/api/users/2/activate", () => {
        activated += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRouteWithProviders("/usuarios");
    await userEvent.click(await screen.findByRole("button", { name: "Activar a beto@example.com" }));
    const dialog = await screen.findByRole("dialog", { name: "Activar a beto@example.com" });
    expect(activated).toBe(0);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(activated).toBe(0);
    await userEvent.click(screen.getByRole("button", { name: "Activar a beto@example.com" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Activar" }));
    await waitFor(() => expect(activated).toBe(1));
  });

  it.each([
    ["Activar a beto@example.com", "Activar", "Activando…", "post", "/api/users/2/activate"],
    ["Desactivar a ana@example.com", "Desactivar", "Desactivando…", "post", "/api/users/1/deactivate"],
    ["Eliminar a ana@example.com", "Eliminar", "Eliminando…", "delete", "/api/users/1"],
  ] as const)("keeps «%s» open, saying what it is doing, until the answer arrives", async (action, confirm, working, method, path) => {
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    let requests = 0;
    server.use(
      ...adminHandlers([ana, beto]),
      http[method](path, async () => {
        requests += 1;
        await answered;

        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRouteWithProviders("/usuarios");
    await userEvent.click(await screen.findByRole("button", { name: action }));
    const dialog = await screen.findByRole("dialog", { name: action });
    await userEvent.click(within(dialog).getByRole("button", { name: confirm }));

    // La confirmación espera la respuesta abierta, con el aro y el gerundio, y no deja pedirlo otra vez ni cancelarlo.
    const busy = within(dialog).getByRole("button", { name: working });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await userEvent.click(busy);
    expect(requests).toBe(1);

    release();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("dims the rows it shows while a new search reads, and lets them go when the answer arrives", async () => {
    const releases: (() => void)[] = [];
    server.use(
      http.get("/api/users", async ({ request }) => {
        if (new URL(request.url).searchParams.has("search")) {
          await new Promise<void>((resolve) => releases.push(resolve));
        }

        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );
    renderRouteWithProviders("/usuarios");
    const containerOf = () => screen.getByRole("table").closest('[data-slot="table-container"]');
    await screen.findByRole("table");
    expect(containerOf()).not.toHaveAttribute("aria-busy");

    await userEvent.type(screen.getByRole("searchbox"), "ana");

    // Las filas de antes quedan a la vista, atenuadas e inertes, con la línea que corre bajo el encabezado.
    await waitFor(() => expect(containerOf()).toHaveAttribute("aria-busy", "true"));
    expect(within(screen.getByRole("table")).getAllByRole("rowgroup")[1]).toHaveAttribute("inert");

    // La tabla se atenúa antes de que el pedido llegue al servidor: soltarlo sin esperarlo lo dejaría retenido.
    await waitFor(() => expect(releases).toHaveLength(1));
    releases.forEach((release) => release());

    await waitFor(() => expect(containerOf()).not.toHaveAttribute("aria-busy"));
  });

  it("keeps the inactive status accessible and the activation action compact without visible labels", async () => {
    server.use(...adminHandlers([ana, beto]));
    renderRouteWithProviders("/usuarios");
    const row = (await screen.findByText("beto@example.com")).closest("tr")!;
    expect(within(row).getByText("Inactivo")).toHaveClass("sr-only");
    const button = within(row).getByRole("button", { name: "Activar a beto@example.com" });
    expect(button).toHaveClass("w-8");
    expect(button).not.toHaveTextContent("Activar");
    await userEvent.hover(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Activar");
  });

  it.each(["/usuarios", "/usuarios?search=ana"])("omits the filter result counter at %s and keeps pagination", async (path) => {
    server.use(...listHandlers());
    renderRouteWithProviders(path);
    await screen.findByRole("table");
    expect(screen.queryByText("2 de 2", { exact: true })).not.toBeInTheDocument();
    expect(screen.getByText("1–2 de 2")).toBeInTheDocument();
  });

  it("shows the users of the first page", async () => {
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");

    // El usuario de sesión por defecto (test/mocks/handlers.ts) también se llama Ana <ana@example.com> y su
    // correo aparece siempre al pie del sidebar: hay que acotar la búsqueda a la tabla para no toparse con
    // esa otra coincidencia (y de paso, esperar a que la tabla haya montado, no cualquier texto suelto).
    const table = await screen.findByRole("table");
    expect(within(table).getByText("ana@example.com")).toBeInTheDocument();
    expect(within(table).getByText("beto@example.com")).toBeInTheDocument();
  });

  it("calls the columns Correo, WhatsApp and Verificado, and searches by email, name or number (UD5)", async () => {
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    // One piece of data per column: the email and the number are two, and whether the number is verified, a third.
    for (const name of ["Correo", "WhatsApp", "Verificado"]) expect(within(table).getByRole("columnheader", { name })).toBeInTheDocument();
    expect(within(table).queryByRole("columnheader", { name: "Usuario" })).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Buscar por correo, nombre o número" })).toHaveAttribute(
      "placeholder",
      "Buscar por correo, nombre o número",
    );
  });

  it("shows the email and, in their own columns, the WhatsApp number and whether it is verified (UD5)", async () => {
    server.use(...listHandlers(pageOf([carla])));

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const row = (await within(table).findByText("Carla Paz")).closest("tr")!;
    expect(cellUnder(table, row, "Correo")).toHaveTextContent("carla@example.com");
    expect(cellUnder(table, row, "WhatsApp")).toHaveTextContent(/^\+54 9 11 5555-4444$/);
    expect(cellUnder(table, row, "Verificado")).toHaveTextContent(/^Sí$/);
    // The number is in its column: the mark that said «also enters with WhatsApp» is gone.
    expect(within(row).queryByRole("img", { name: /whatsapp/i })).not.toBeInTheDocument();
  });

  it("says a dash for the number of a person without one", async () => {
    server.use(...listHandlers(pageOf([ana])));

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const row = (await within(table).findByText("Ana")).closest("tr")!;
    expect(cellUnder(table, row, "Correo")).toHaveTextContent("ana@example.com");
    expect(cellUnder(table, row, "WhatsApp")).toHaveTextContent(/^—$/);
    expect(cellUnder(table, row, "Verificado")).toHaveTextContent(/^—$/);
  });

  it("shows the formatted number and a dash for the email of a person without one", async () => {
    server.use(...listHandlers(pageOf([juan])));

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const row = (await within(table).findByText("Juan Gómez")).closest("tr")!;
    // The formatted number the backend sends, never the E.164; the status dot stays in front of the email (exception C).
    expect(cellUnder(table, row, "WhatsApp")).toHaveTextContent(/^\+54 9 11 2345-6789$/);
    expect(within(row).queryByText("+5491123456789")).not.toBeInTheDocument();
    expect(cellUnder(table, row, "Correo")).toHaveTextContent("—");
    expect(cellUnder(table, row, "Verificado")).toHaveTextContent(/^Sí$/);
  });

  it("says No for a number that the person has not used yet, and what that means", async () => {
    server.use(...listHandlers(pageOf([laura])));

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const row = (await within(table).findByText("Laura Ríos")).closest("tr")!;
    expect(cellUnder(table, row, "WhatsApp")).toHaveTextContent(/^\+54 9 351 555-1234$/);
    const verified = cellUnder(table, row, "Verificado");
    expect(within(verified).getByText("No", { exact: true })).toBeInTheDocument();
    // Lo que quiere decir es texto de la fila, al alcance del lector de pantalla. Un `aria-describedby` sobre algo que
    // no recibe foco no alcanza: jsdom calcula la descripción igual, pero NVDA y JAWS no la leen en modo exploración.
    const explanation = within(verified).getByText("Número que cargó un admin y con el que la persona todavía no entró.");
    expect(isInaccessible(explanation)).toBe(false);
  });

  describe("the help on an unverified number, which the keyboard reaches too", () => {
    const explanation = "Número que cargó un admin y con el que la persona todavía no entró.";

    /// Lo que tiene el foco después de un Shift+Tab desde "Editar", la primera acción de la fila: el «No» de
    /// "Verificado", porque el correo, el número, el nombre, los roles y la fecha no reciben foco.
    async function focusBeforeEdit(row: Awaited<ReturnType<typeof rowOf>>, identifier: string) {
      row.getByRole("button", { name: `Editar a ${identifier}` }).focus();
      await userEvent.tab({ shift: true });

      return document.activeElement;
    }

    it("reaches the No of an unverified number with the keyboard, and what shows up there is what it means", async () => {
      // "Lo que hace el puntero también lo hace el teclado" (fundamento visual): la ayuda que aparece al pasar el mouse
      // aparece también al llegar con Tab, y para eso el «No» tiene que poder recibir el foco.
      server.use(...adminHandlers([laura]));

      renderRouteWithProviders("/usuarios");

      const focused = await focusBeforeEdit(await rowOf(laura), "+54 9 351 555-1234");
      expect(focused).toHaveTextContent(/^No/);
      expect(focused).toHaveTextContent(explanation);
    });

    it("closes the help with Esc without moving the focus, and brings it back on the next visit", async () => {
      server.use(...adminHandlers([laura]));

      renderRouteWithProviders("/usuarios");

      const row = await rowOf(laura);
      const badge = await focusBeforeEdit(row, "+54 9 351 555-1234");
      expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
      await userEvent.keyboard("{Escape}");

      // WCAG 1.4.13: la ayuda tapa la fila de arriba, así que tiene que poder cerrarse sin irse de donde se está.
      expect(badge).toHaveFocus();
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

      await userEvent.tab();
      await focusBeforeEdit(row, "+54 9 351 555-1234");
      expect(badge).toHaveFocus();
      expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
    });

    it("closes the help with Esc while the pointer is on the No, wherever the focus is", async () => {
      server.use(...adminHandlers([laura]));

      renderRouteWithProviders("/usuarios");

      const mark = (await rowOf(laura)).getByText("No", { exact: true });
      await userEvent.hover(mark);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
      await userEvent.keyboard("{Escape}");

      expect(mark).not.toHaveFocus();
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

      await userEvent.unhover(mark);
      await userEvent.hover(mark);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(explanation);
    });
  });

  it("says the status in words and not only with a colour", async () => {
    // "El color nunca comunica solo" (fundamento visual). El punto es decorativo: lo que se lee es la
    // palabra, y sin esta prueba el día que alguien deje el punto solo nadie se entera.
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");

    const rows = within(await screen.findByRole("table")).getAllByRole("row");

    expect(within(rows[1]).getByText("Activo")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Inactivo")).toBeInTheDocument();
  });

  it("shows the roles of each row", async () => {
    // Sin esta columna, saber qué rol tiene alguien obliga a abrir su diálogo fila por fila.
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");

    expect(within(rows[1]).getByText("Admin")).toBeInTheDocument();
    // Quien no tiene ninguno muestra la raya, no una celda vacía que parece un dato que no cargó. Por celda
    // y no por texto: beto tampoco tiene nombre, así que la raya aparece varias veces en su fila.
    expect(cellUnder(table, rows[2], "Roles")).toHaveTextContent(/^—$/);
  });

  it("shows multiple roles as readable text in the same cell", async () => {
    server.use(...listHandlers(pageOf([{ ...ana, roles: ["Admin", "Supervisor"] }])));
    renderRouteWithProviders("/usuarios");

    const table = await screen.findByRole("table");
    const row = within(table).getAllByRole("row")[1];
    expect(cellUnder(table, row, "Roles")).toHaveTextContent("Admin, Supervisor");
  });

  it("offers Editar first, and names every action with the email or, without one, the number", async () => {
    server.use(...adminHandlers([ana, juan]));

    renderRouteWithProviders("/usuarios");

    const anaRow = await rowOf(ana);
    const anaActions = anaRow.getAllByRole("button");
    expect(anaActions.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Editar a ana@example.com",
      "Desactivar a ana@example.com",
      "Eliminar a ana@example.com",
    ]);

    const juanRow = await rowOf(juan);
    expect(juanRow.getByRole("button", { name: "Editar a +54 9 11 2345-6789" })).toBeInTheDocument();
    expect(juanRow.getByRole("button", { name: "Desactivar a +54 9 11 2345-6789" })).toBeInTheDocument();
    expect(juanRow.getByRole("button", { name: "Eliminar a +54 9 11 2345-6789" })).toBeInTheDocument();
  });

  it("names the confirmation with the number when the person has no email", async () => {
    server.use(...adminHandlers([juan]));

    renderRouteWithProviders("/usuarios");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar a +54 9 11 2345-6789" }));

    expect(await screen.findByRole("dialog", { name: "Eliminar a +54 9 11 2345-6789" })).toBeInTheDocument();
  });

  it("sends the search to the backend and keeps it in the URL", async () => {
    const requests: string[] = [];
    server.use(
      http.get("/api/users", ({ request }) => {
        requests.push(new URL(request.url).search);
        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );

    renderRouteWithProviders("/usuarios");
    await screen.findByRole("table");
    await userEvent.type(screen.getByRole("searchbox"), "ana");

    await waitFor(() => expect(requests.at(-1)).toContain("search=ana"));
  });

  it("shows the message when the search returns nothing", async () => {
    server.use(...listHandlers(pageOf([])));

    renderRouteWithProviders("/usuarios");

    expect(await screen.findByRole("heading", { name: /no encontramos usuarios/i })).toBeInTheDocument();
  });

  it("sends the filters to the backend and keeps them in the URL", async () => {
    const requests: string[] = [];
    server.use(
      http.get("/api/users", ({ request }) => {
        requests.push(new URL(request.url).search);
        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );

    renderRouteWithProviders("/usuarios");
    await screen.findByRole("table");

    await chooseStatus("Inactivos");


    await waitFor(() => expect(requests.at(-1)).toContain("isActive=false"));
  });

  // OT1-C (2026-11-22): every column with a datum orders in the server, by its header and by «Ordenar por», with the same `sort`.
  function sortRequests() {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get("/api/users", ({ request }) => {
        requests.push(new URL(request.url).searchParams);
        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );
    return requests;
  }

  const header = (name: string) => within(screen.getByRole("table")).getByRole("columnheader", { name });

  it("orders by a header in its useful direction, back on the first page, and keeps the order in the URL", async () => {
    const requests = sortRequests();
    const { router } = renderRouteWithProviders("/usuarios?page=2&pageSize=20&search=ana&isActive=true");
    await screen.findByRole("table", {}, { timeout: 5000 });
    // Without an order chosen, the server's usual one is a column: the newest first, with its arrow and its words.
    expect(requests.at(-1)?.has("sort")).toBe(false);
    expect(header("Creado")).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("button", { name: "Ordenar por: Creado, más reciente primero" })).toBeVisible();

    await userEvent.click(within(header("Verificado")).getByRole("button", { name: "Verificado" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-verified"));
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get("sort")).toBe("-verified");
    expect(params.has("page")).toBe(false);
    expect(params.get("search")).toBe("ana");
    expect(params.get("isActive")).toBe("true");
    expect(requests.at(-1)?.get("page")).toBe("1");
    expect(header("Verificado")).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("button", { name: "Ordenar por: Verificado, «Sí» primero" })).toBeVisible();

    await userEvent.click(within(header("Verificado")).getByRole("button", { name: "Verificado" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("verified"));
  });

  it.each([
    ["Correo", "email"], ["WhatsApp", "whatsapp"], ["Verificado", "-verified"], ["Nombre", "displayName"], ["Creado", "createdAtUtc"],
  ])("orders «%s» by the server field %s", async (name, sort) => {
    const requests = sortRequests();
    renderRouteWithProviders("/usuarios");
    await screen.findByRole("table", {}, { timeout: 5000 });
    await userEvent.click(within(header(name)).getByRole("button", { name }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe(sort));
  });

  it("does not order by the roles, which are several values, nor by the actions", async () => {
    server.use(...adminHandlers());
    renderRouteWithProviders("/usuarios");
    await screen.findByRole("table", {}, { timeout: 5000 });
    expect(within(header("Roles")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(header("Acciones")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("changes the order from «Ordenar por», last in the bar, without touching the filters", async () => {
    const requests = sortRequests();
    const { router } = renderRouteWithProviders("/usuarios?sort=email&role=Admin");
    await screen.findByRole("table", {}, { timeout: 5000 });
    expect(requests.at(-1)?.get("sort")).toBe("email");
    const trigger = screen.getByRole("button", { name: "Ordenar por: Correo, de la A a la Z" });
    expect(screen.getByRole("button", { name: /Más filtros/ }).compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => trigger.focus());
    await userEvent.keyboard("{Enter}");
    await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "WhatsApp" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("whatsapp"));
    expect(new URLSearchParams(router.state.location.search).get("role")).toBe("Admin");
    await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitemradio", { name: "De la Z a la A" }));
    await waitFor(() => expect(requests.at(-1)?.get("sort")).toBe("-whatsapp"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(header("WhatsApp")).toHaveAttribute("aria-sort", "descending");
  });

  it("asks for the filter options once, without the search or the filters, because it does not show their counts (N30)", async () => {
    const listRequests: string[] = [];
    const countRequests: string[] = [];
    server.use(
      http.get("/api/users", ({ request }) => {
        listRequests.push(new URL(request.url).search);
        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", ({ request }) => {
        countRequests.push(new URL(request.url).search);
        return HttpResponse.json(counts);
      }),
    );

    renderRouteWithProviders("/usuarios?isActive=true");
    await screen.findByRole("table");
    await userEvent.type(screen.getByRole("searchbox"), "ana");
    await waitFor(() => expect(listRequests.at(-1)).toContain("search=ana"));
    await chooseStatus("Inactivos");
    await waitFor(() => expect(listRequests.at(-1)).toContain("isActive=false"));

    expect(countRequests).toEqual([""]);
  });

  it("filters the status with the bar's button, «Todos» first and apart, and choosing the one it has changes nothing", async () => {
    server.use(...listHandlers());

    const { router } = renderRouteWithProviders("/usuarios?isActive=true");
    await screen.findByRole("table");
    expect(screen.getByRole("button", { name: "Estado Activos" })).toBeInTheDocument();

    const list = await openStatus();
    const options = within(list).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Todos", "Activos", "Inactivos"]);
    expect(options[0]!.nextElementSibling).toHaveAttribute("role", "presentation");
    expect(within(list).getByRole("option", { name: "Activos" })).toHaveAttribute("aria-selected", "true");
    const before = router.state.location.search;
    await userEvent.click(within(list).getByRole("option", { name: "Activos" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Estado Activos" })).toHaveFocus();
    expect(router.state.location.search).toBe(before);

    await chooseStatus("Todos");
    await waitFor(() => expect(router.state.location.search).not.toContain("isActive"));
    expect(screen.getByRole("button", { name: "Estado Todos" })).toBeInTheDocument();
  });

  it("shows a chip per filter and takes it out one by one", async () => {
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios?isActive=false");
    await screen.findByRole("table");

    const quitar = screen.getByRole("button", { name: /quitar el filtro estado/i });

    await userEvent.click(quitar);

    expect(screen.queryByRole("button", { name: /quitar el filtro estado/i })).not.toBeInTheDocument();
  });

  it("offers each role and each date without its count, none of them off", async () => {
    // FO1-A (2026-11-03): un filtro de opciones es un desplegable simple, una opción por renglón, sin la cantidad ni
    // nada debajo, y ninguna se apaga por no traer nada: si no hay coincidencias, el vacío lo dice y ofrece limpiar.
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");
    await screen.findByRole("table");

    // Con teclado y no con clic, por la descoordinación conocida de userEvent con el `pointerdown` de Radix
    // (el mismo motivo que `openMenu` en UserMenu.test.tsx).
    const trigger = screen.getByRole("button", { name: /^Rol / });
    trigger.focus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("option", { name: "Soporte" })).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("option", { name: "Admin" })).not.toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");

    const more = screen.getByRole("button", { name: /más filtros/i });
    more.focus();
    await userEvent.keyboard("{Enter}");

    // The bar's button keeps saying "Más filtros"; the list is named by what it filters, with "Cualquier fecha" first.
    const created = await screen.findByRole("listbox", { name: "Creado" });
    expect(within(created).getAllByRole("option")[0]).toHaveAccessibleName("Cualquier fecha");
    expect(within(created).getByRole("option", { name: "Últimos 7 días" })).not.toHaveAttribute("aria-disabled", "true");
    expect(within(created).getByRole("option", { name: "Últimos 30 días" })).toBeInTheDocument();
  });

  // AB-447 (2026-12-22): el rol acepta varios, cada uno con su parámetro. Con dos, viene quien tiene alguno.
  it("filters by several roles without losing any of two quick choices, and takes the filter out when none is left", async () => {
    const requests: URLSearchParams[] = [];
    server.use(
      http.get("/api/users", ({ request }) => {
        requests.push(new URL(request.url).searchParams);
        return HttpResponse.json(page);
      }),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );

    const { router } = renderRouteWithProviders("/usuarios?page=2&isActive=true");
    await screen.findByRole("table");

    screen.getByRole("button", { name: "Rol Cualquier rol" }).focus();
    await userEvent.keyboard("{Enter}");
    // «Cualquier rol» no es una opción más: alcanza con destildar.
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Admin", "Soporte", "User"]);
    await userEvent.click(screen.getByRole("option", { name: "Soporte" }));
    await userEvent.click(screen.getByRole("option", { name: "Admin" }));

    await waitFor(() => expect(requests.at(-1)?.getAll("role")).toEqual(["Soporte", "Admin"]));
    expect(requests.at(-1)?.get("page")).toBe("1");
    expect(requests.at(-1)?.get("isActive")).toBe("true");
    expect(new URLSearchParams(router.state.location.search).getAll("role")).toEqual(["Soporte", "Admin"]);
    await userEvent.keyboard("{Escape}");
    // Se leen en el orden de la lista, en el botón y en su recuadro.
    expect(screen.getByRole("button", { name: "Rol Admin, Soporte" })).toHaveFocus();
    const chip = screen.getByRole("button", { name: "Quitar el filtro Rol" });
    expect(chip.parentElement).toHaveTextContent("Rol: Admin, Soporte");

    await userEvent.click(chip);
    await waitFor(() => expect(router.state.location.search).not.toContain("role="));
    expect(screen.getByRole("button", { name: "Rol Cualquier rol" })).toBeInTheDocument();
  });

  it("filters from one button next to the search on the phone, and creates with the +", async () => {
    const media = vi.spyOn(globalThis, "matchMedia").mockImplementation((query) => ({ matches: query === "(width < 640px)", media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }) as MediaQueryList);
    try {
      server.use(...adminHandlers());
      const { router } = renderRouteWithProviders("/usuarios?role=Admin&role=Soporte&isActive=true");
      await screen.findByRole("table");

      expect(screen.queryByRole("button", { name: /^(Estado|Rol) / })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Filtros y orden, 2 aplicados" }));
      const sheet = within(await screen.findByRole("dialog", { name: "Filtros y orden" }));
      await userEvent.click(sheet.getByRole("button", { name: "Rol Admin, Soporte" }));
      await userEvent.click(within(await screen.findByRole("dialog", { name: "Rol" })).getByRole("option", { name: "Admin" }));
      await waitFor(() => expect(router.state.location.search).toBe("?role=Soporte&isActive=true&pageSize=20"));
      await userEvent.click(within(screen.getByRole("dialog", { name: "Rol" })).getByRole("button", { name: "Listo" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await userEvent.click(await screen.findByRole("button", { name: "Nuevo usuario" }));
      expect(await screen.findByRole("dialog", { name: "Nuevo usuario" })).toBeInTheDocument();
    } finally {
      media.mockRestore();
    }
  });

  it("marks the chosen role in its menu", async () => {
    // OE1-A (2026-11-03): la elegida sólo cambiaba a un verde casi blanco. Ahora lleva su casilla marcada.
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios?role=Admin");
    await screen.findByRole("table");

    const trigger = screen.getByRole("button", { name: /^Rol / });
    trigger.focus();
    await userEvent.keyboard("{Enter}");

    expect(await screen.findByRole("option", { name: /admin/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: "Soporte" })).toHaveAttribute("aria-selected", "false");
  });

  it("tells apart an empty list from one that no filter matches", async () => {
    server.use(...listHandlers(pageOf([])));

    renderRouteWithProviders("/usuarios?isActive=false&role=Admin");

    // Son dos vacíos distintos: "todavía no hay usuarios" no se arregla igual que "ninguno coincide".
    expect(await screen.findByRole("heading", { name: /ningún usuario coincide/i })).toBeInTheDocument();
    expect(screen.getByText("Hay 2 filtros aplicados.")).toBeInTheDocument();
    // Cómo salir lo dice el botón: el vacío no lo explica con otra frase.
    expect(screen.queryByText(/probá quitando/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /limpiar filtros/i })).toBeInTheDocument();
  });

  it("shows the forbidden page when the backend answers 403", async () => {
    server.use(
      http.get("/api/users", () =>
        HttpResponse.json({ status: 403, code: "Http.Forbidden", detail: "No tenés permiso." }, { status: 403 }),
      ),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );

    renderRouteWithProviders("/usuarios");

    // La sección 6.1 del spec pide la pantalla de "sin permiso", no un error dentro del listado.
    expect(await screen.findByRole("heading", { name: /no tenés permiso/i })).toBeInTheDocument();
  });

  it("shows the error state with the traceId when the backend fails", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(
      http.get("/api/users", () =>
        HttpResponse.json(
          { status: 500, code: "General.Unexpected", detail: "Ocurrió un error inesperado.", traceId: "trace-123" },
          { status: 500 },
        ),
      ),
      http.get("/api/users/filter-counts", () => HttpResponse.json(counts)),
    );

    renderRouteWithProviders("/usuarios");

    expect(await screen.findByRole("heading", { name: "No pudimos cargar los datos" })).toBeInTheDocument();
    expect(screen.queryByText("Código para reportar: trace-123")).not.toBeInTheDocument();
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0]?.[0]).toContain("trace-123");
    expect(screen.getByRole("button", { name: /reintentar/i })).toBeInTheDocument();
  });

  it("explains the protection rule when the backend refuses to deactivate the last admin", async () => {
    const toastError = vi.spyOn(toast, "error");
    server.use(
      ...adminHandlers(),
      http.post("/api/users/1/deactivate", () =>
        HttpResponse.json(
          { status: 409, code: "Users.User.LastAdmin", detail: "Tiene que quedar un administrador." },
          { status: 409 },
        ),
      ),
    );

    renderRouteWithProviders("/usuarios");

    await userEvent.click(await screen.findByRole("button", { name: "Desactivar a ana@example.com" }));
    await userEvent.click(await screen.findByRole("button", { name: "Desactivar" }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "No podés dejar al sistema sin administradores. Asigná el rol Admin a otra cuenta activa y volvé a intentar.", expect.objectContaining({ id: expect.any(String), closeButton: true, duration: 10000 })
      ),
    );
  });

  it("says what is lost before deleting, and deletes when confirmed", async () => {
    let deleted = 0;
    server.use(
      ...adminHandlers(),
      http.delete("/api/users/1", () => {
        deleted += 1;

        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderRouteWithProviders("/usuarios");

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar a ana@example.com" }));

    expect(await screen.findByText(/su historial de ingresos se conserva/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));

    await waitFor(() => expect(deleted).toBe(1));
  });

  it("marks the roles catalogue as stale after deleting a user", async () => {
    server.use(...adminHandlers(), http.delete("/api/users/1", () => new HttpResponse(null, { status: 204 })));

    renderRouteWithProviders("/usuarios");

    // La caché de roles, como si se viniera de /roles.
    await queryClient.fetchQuery({ queryKey: rolesQueryKey, queryFn: fetchRoles });
    expect(queryClient.getQueryState(rolesQueryKey)?.isInvalidated).toBe(false);

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar a ana@example.com" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));

    // Eliminar una cuenta cambia el `userCount` de los roles que tenía. Sin invalidar, /roles muestra el
    // conteo viejo durante los 30 s de staleTime, y puede ofrecer borrar un rol que todavía tiene gente.
    await waitFor(() => expect(queryClient.getQueryState(rolesQueryKey)?.isInvalidated).toBe(true));
  });

  it("keeps user filter options and lightweight role options cached across user mutations and does not block GET /api/users behind presentation when pageSize is in the URL", async () => {
    let releasePresentation = () => {};
    const presentationHold = new Promise<void>((resolve) => {
      releasePresentation = resolve;
    });
    let filterOptionCalls = 0;
    server.use(...adminHandlers());
    server.use(
      http.get("/api/settings/presentation", async () => {
        await presentationHold;
        return HttpResponse.json({
          appearance: {
            primaryColor: "#285A3D",
            menuColor: "#24352B",
            headerColor: "#DFE8D9",
            alternateRowColor: "#F4F6F0",
            menuAccentColor: "#E8A33D",
            font: "public-sans",
            overrides: {},
          },
          defaultCulture: "es",
          defaultTimeZoneId: "America/Argentina/Buenos_Aires",
          defaultPageSize: 20,
        });
      }),
      http.get("/api/users/filter-counts", () => {
        filterOptionCalls += 1;
        return HttpResponse.json(counts);
      }),
      http.delete("/api/users/1", () => new HttpResponse(null, { status: 204 })),
    );

    renderRouteWithProviders("/usuarios?pageSize=20");

    // La tabla llega con pageSize=20 de la URL aunque /api/settings/presentation siga pendiente.
    await rowOf(ana);
    releasePresentation();
    await waitFor(() => expect(filterOptionCalls).toBe(1));

    await queryClient.fetchQuery({ queryKey: rolesQueryKey, queryFn: fetchRoles });
    await queryClient.fetchQuery({ queryKey: roleOptionsQueryKey, queryFn: fetchRoleOptions });
    expect(queryClient.getQueryState(userFilterOptionsQueryKey)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(roleOptionsQueryKey)?.isInvalidated).toBe(false);

    await userEvent.click(await screen.findByRole("button", { name: "Eliminar a ana@example.com" }));
    await userEvent.click(await screen.findByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(queryClient.getQueryState(rolesQueryKey)?.isInvalidated).toBe(true));

    expect(queryClient.getQueryState(userFilterOptionsQueryKey)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(roleOptionsQueryKey)?.isInvalidated).toBe(false);
    expect(filterOptionCalls).toBe(1);
  });

  it("hides the new user button and the row actions without users.manage", async () => {
    // El handler por defecto de /api/me devuelve permissions: ["users.read"].
    server.use(...listHandlers());

    renderRouteWithProviders("/usuarios");

    // Hay que esperar a que /api/me haya resuelto: hasta que no llega, los permisos están pendientes y las
    // acciones tampoco se ven, con lo cual la aserción pasaría sin haber probado nada. El pie del sidebar
    // solo pinta el correo cuando esa consulta trajo al usuario (mismo patrón que Sidebar.test.tsx).
    const sidebar = await screen.findByRole("complementary");
    await within(sidebar).findByText("ana@example.com");

    expect(screen.queryByRole("button", { name: "Nuevo usuario" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /editar a/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /eliminar a/i })).not.toBeInTheDocument();
  });
});
