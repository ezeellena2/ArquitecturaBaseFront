import { toast } from "sonner";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { admin, adminHandlers } from "../testData";
import { userQueryKey } from "../api/users";
import { loginMethodsQueryKey, type LoginMethods } from "@/shared/api/loginMethods";
import { queryClient } from "@/shared/api/queryClient";
import { loginMethods, whatsappLoginMethods } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";

vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  return { ...actual, useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) };
});

const newUserId = "0199a0c0-0000-7000-8000-000000000001";

/// Lo que responde el alta de una cuenta nueva: su id, y que no se restauró una eliminada.
const createdUser = { id: newUserId, restored: false };

/// El listado de un admin, los medios de ingreso que se pidan y el alta, que guarda lo que recibió y responde lo que se
/// le pase (por defecto, la cuenta nueva).
function withCreate(methods: LoginMethods, respond: () => Response = () => HttpResponse.json(createdUser)) {
  const created: unknown[] = [];

  server.use(
    ...adminHandlers(),
    http.get("/account/login-methods", () => HttpResponse.json(methods)),
    http.post("/api/users", async ({ request }) => {
      created.push(await request.json());

      return respond();
    }),
  );

  return created;
}

function problem(status: number, body: Record<string, unknown>) {
  return () => HttpResponse.json({ status, ...body }, { status });
}

/// Abre "Nuevo usuario" con los medios de ingreso ya cargados: antes de eso, que el número no esté no dice nada.
async function openNewUser() {
  renderRouteWithProviders("/usuarios");

  await userEvent.click(await screen.findByRole("button", { name: "Nuevo usuario" }));
  const dialog = await screen.findByRole("dialog", { name: "Nuevo usuario" });
  await waitFor(() => expect(queryClient.getQueryState(loginMethodsQueryKey)?.status).toBe("success"));

  return within(dialog);
}

/// Elige un rol en el combo del diálogo. Se abre por teclado y no con un clic: en jsdom, después de un test
/// que ya abrió un menú de Radix, el clic sobre el disparador deja de abrirlo (en el navegador no pasa).
async function pickRole(name: string) {
  const combo = await screen.findByRole("button", { name: /^Roles/ });
  combo.focus();
  await userEvent.keyboard("{Enter}");
  await userEvent.click(await screen.findByRole("option", { name }));
  await userEvent.keyboard("{Escape}");
}

/// Abre «Por dónde», que va en la pieza para elegir (DS1-A, 2026-11-22): su botón dice la etiqueta y el canal elegido. Se abre
/// por teclado, como el de los roles.
async function openChannels(dialog: ReturnType<typeof within>) {
  dialog.getByRole("button", { name: /^Por dónde/ }).focus();
  await userEvent.keyboard("{Enter}");

  return screen.findByRole("listbox", { name: "Por dónde" });
}

describe("UserFormDialog", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("the fields", () => {
    it("asks for an email, a WhatsApp number or both, with the country", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();

      // Sin leyendas: los dos campos están a la vista y, si faltan los dos, lo dice el error del alta.
      expect(screen.getByRole("dialog", { name: "Nuevo usuario" })).not.toHaveAccessibleDescription();
      expect(dialog.queryByText(/con uno alcanza/)).not.toBeInTheDocument();
      expect(dialog.getByRole("textbox", { name: "Correo electrónico" })).toBeInTheDocument();
      expect(dialog.getByRole("textbox", { name: "Número de WhatsApp" })).toBeInTheDocument();
      // El país arranca en el primero de los habilitados.
      expect(dialog.getByRole("button", { name: "País Argentina, +54" })).toBeInTheDocument();
      expect(dialog.getByRole("textbox", { name: "Nombre" })).not.toHaveAccessibleDescription();
      expect(dialog.getByRole("button", { name: "Roles Sin roles" })).toBeInTheDocument();
      expect(dialog.getByRole("checkbox", { name: "Mandarle una invitación" })).not.toBeChecked();
      expect(dialog.getByRole("button", { name: "Crear" })).toBeInTheDocument();
    });

    it("turns Roles off without permission to read them, and gives that as its reason", async () => {
      withCreate(whatsappLoginMethods);
      // Aparte y después: dentro de un mismo `server.use`, gana el primero que coincide.
      server.use(http.get("/api/me", () => HttpResponse.json({ ...admin, permissions: ["users.read", "users.manage"] })));

      const dialog = await openNewUser();

      // El campo está, apagado y sin un texto en su lugar: el motivo es su tooltip y su descripción.
      const roles = await dialog.findByRole("button", { name: "Roles Sin roles" });
      expect(roles).toBeDisabled();
      expect(roles).toHaveAccessibleDescription("Para asignar roles necesitás permiso de lectura sobre ellos.");
      for (const text of dialog.queryAllByText("Para asignar roles necesitás permiso de lectura sobre ellos.")) {
        expect(text).not.toBeVisible();
      }
    });

    it("does not let the name grow past what the backend accepts", async () => {
      // `AccountRules.DisplayNameMaxLength` del backend: el campo no deja pasarse, en vez de que lo rechace el servidor.
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();

      expect(dialog.getByRole("textbox", { name: "Nombre" })).toHaveAttribute("maxlength", "100");
    });

    it("shows the fields in the order of the board", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();

      const names = [
        dialog.getByRole("textbox", { name: "Correo electrónico" }),
        dialog.getByRole("textbox", { name: "Número de WhatsApp" }),
        dialog.getByRole("textbox", { name: "Nombre" }),
        dialog.getByRole("button", { name: "Roles Sin roles" }),
        dialog.getByRole("checkbox", { name: "Mandarle una invitación" }),
      ];

      for (const [index, element] of names.slice(1).entries()) {
        expect(names[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
    });

    it("follows the fields with the invitation in the common pieces, without a separator line", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      // Lista de chequeo (2026-11-11): the checkbox, the channel and the consent, with no line or box of their own. The
      // channel goes in the shared piece for choosing (DS1-A, 2026-11-22), named by its label and the one chosen.
      expect(dialog.queryByRole("separator")).not.toBeInTheDocument();
      expect(dialog.getByRole("button", { name: "Por dónde Por WhatsApp" })).toBeInTheDocument();
      expect(dialog.getByRole("checkbox", { name: "La persona aceptó recibir mensajes por WhatsApp en +54 351 555-1234." })).not.toBeChecked();
    });

    it("hides the number and the WhatsApp channel when WhatsApp is off", async () => {
      withCreate({ google: true, whatsapp: false, whatsappCountries: [], whatsappNumber: null, registrationOpen: true });

      const dialog = await openNewUser();

      expect(screen.getByRole("dialog", { name: "Nuevo usuario" })).not.toHaveAccessibleDescription();
      expect(dialog.queryByRole("textbox", { name: "Número de WhatsApp" })).not.toBeInTheDocument();

      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      const channels = await openChannels(dialog);
      expect(within(channels).getByRole("option", { name: "Por correo" })).toBeInTheDocument();
      expect(within(channels).queryByRole("option", { name: "Por WhatsApp" })).not.toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
    });

    it("asks for the email under its field when WhatsApp is off, without sending anything", async () => {
      const created = withCreate(loginMethods);

      const dialog = await openNewUser();
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      // Sin el número en pantalla, el correo es lo único que identifica a la cuenta. El backend contestaría "Cargá un
      // correo o un número de WhatsApp.", que nombra un campo que no está.
      const email = dialog.getByRole("textbox", { name: "Correo electrónico" });
      expect(email).toHaveAccessibleDescription("Ingresá un correo electrónico válido.");
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(dialog.queryByText("Cargá un correo o un número de WhatsApp.")).not.toBeInTheDocument();
      expect(created).toEqual([]);
    });

    it("creates a user with an email when WhatsApp is off", async () => {
      const created = withCreate(loginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await pickRole("Admin");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() =>
        expect(created).toEqual([
          { email: "nueva@example.com", phone: null, displayName: null, roles: ["Admin"], invitation: null },
        ]),
      );
    });
  });

  describe("creating", () => {
    it("says it is creating, and takes no second click, while the answer is on its way", async () => {
      let release = () => {};
      const answered = new Promise<void>((resolve) => {
        release = resolve;
      });
      const created = withCreate(whatsappLoginMethods, () => HttpResponse.json(createdUser));
      server.use(
        http.post("/api/users", async ({ request }) => {
          created.push(await request.json());
          await answered;

          return HttpResponse.json(createdUser);
        }),
      );

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      const creating = await dialog.findByRole("button", { name: "Creando…" });
      expect(creating).toHaveAttribute("aria-busy", "true");
      expect(creating).toBeDisabled();
      await userEvent.click(creating);
      expect(created).toHaveLength(1);

      release();
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nuevo usuario" })).not.toBeInTheDocument());
    });

    it("says the person can sign in when the account is new", async () => {
      withCreate(whatsappLoginMethods);
      const success = vi.spyOn(toast, "success");

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() => expect(success).toHaveBeenCalledWith("Listo: ya puede ingresar.", expect.anything()));
    });

    it("says it restored the account when the email or the number were of a deleted one", async () => {
      // N4: el backend restaura la cuenta eliminada, sólo con lo que se cargó, y lo dice; la pantalla no dice «creado».
      withCreate(whatsappLoginMethods, () => HttpResponse.json({ id: newUserId, restored: true }));
      const success = vi.spyOn(toast, "success");
      // El detalle de la cuenta eliminada que quedó en caché: restaurarla avanza su revisión (N2).
      queryClient.setQueryData(userQueryKey(newUserId), { id: newUserId, revision: 1 });

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "vuelve@example.com");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() =>
        expect(success).toHaveBeenCalledWith(
          "Listo: ese correo o ese número eran de una cuenta eliminada. La restauramos con su historia y sólo con los datos que cargaste; ya puede ingresar.",
          expect.anything(),
        ),
      );
      expect(success).not.toHaveBeenCalledWith("Listo: ya puede ingresar.", expect.anything());
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Nuevo usuario" })).not.toBeInTheDocument());
      expect(queryClient.getQueryState(userQueryKey(newUserId))?.isInvalidated).toBe(true);
    });

    it("creates a user with only an email", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await pickRole("Admin");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() =>
        expect(created).toEqual([
          { email: "nueva@example.com", phone: null, displayName: null, roles: ["Admin"], invitation: null },
        ]),
      );
    });

    it("creates a user with only a number, as it was typed and with its country", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Laura Ríos");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() =>
        expect(created).toEqual([
          {
            email: null,
            phone: { country: "AR", number: "351 555-1234" },
            displayName: "Laura Ríos",
            roles: [],
            invitation: null,
          },
        ]),
      );
    });

    it("sends the country the admin picked", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      // Con teclado, como los demás desplegables de Radix en los tests (ver UserMenu.test.tsx).
      dialog.getByRole("button", { name: "País Argentina, +54" }).focus();
      await userEvent.keyboard("{Enter}");
      await userEvent.click(await screen.findByRole("option", { name: "Uruguay, +598" }));
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "94 123 456");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() =>
        expect(created).toEqual([
          {
            email: null,
            phone: { country: "UY", number: "94 123 456" },
            displayName: null,
            roles: [],
            invitation: null,
          },
        ]),
      );
    });

    it("invites by email", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      // Con correo y sin número, el único canal posible queda elegido.
      expect(dialog.getByRole("button", { name: "Por dónde Por correo" })).toBeInTheDocument();
      expect(dialog.queryByRole("checkbox", { name: /aceptó recibir mensajes/ })).not.toBeInTheDocument();

      await userEvent.click(dialog.getByRole("button", { name: "Crear e invitar" }));

      await waitFor(() =>
        expect(created).toEqual([
          {
            email: "nueva@example.com",
            phone: null,
            displayName: null,
            roles: [],
            invitation: { channel: "Email", consent: false },
          },
        ]),
      );
    });

    it("invites by WhatsApp once the admin confirms the consent", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Laura Ríos");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(dialog.getByRole("button", { name: "Por dónde Por WhatsApp" })).toBeInTheDocument();

      // Por qué se pide va en la (i) al final de la casilla, y sigue siendo su descripción.
      const consent = dialog.getByRole("checkbox", {
        name: "Laura aceptó recibir mensajes por WhatsApp en +54 351 555-1234.",
      });
      expect(consent).toHaveAccessibleDescription("Sin esto, WhatsApp no permite escribirle primero.");
      expect(
        dialog.getByRole("button", { name: "Más información sobre Laura aceptó recibir mensajes por WhatsApp en +54 351 555-1234." }),
      ).toHaveAccessibleDescription("Sin esto, WhatsApp no permite escribirle primero.");
      expect(dialog.queryByText("Sin esto, WhatsApp no permite escribirle primero.", { selector: "p" })).not.toBeInTheDocument();

      await userEvent.click(consent);
      await userEvent.click(dialog.getByRole("button", { name: "Crear e invitar" }));

      await waitFor(() =>
        expect(created).toEqual([
          {
            email: null,
            phone: { country: "AR", number: "351 555-1234" },
            displayName: "Laura Ríos",
            roles: [],
            invitation: { channel: "WhatsApp", consent: true },
          },
        ]),
      );
    });

    it("lets the admin pick WhatsApp when there are both an email and a number", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "laura@example.com");
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Laura Ríos");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(dialog.getByRole("button", { name: "Por dónde Por correo" })).toBeInTheDocument();

      await userEvent.click(within(await openChannels(dialog)).getByRole("option", { name: "Por WhatsApp" }));
      await userEvent.click(dialog.getByRole("checkbox", { name: /aceptó recibir mensajes/ }));
      await userEvent.click(dialog.getByRole("button", { name: "Crear e invitar" }));

      await waitFor(() =>
        expect(created).toEqual([
          {
            email: "laura@example.com",
            phone: { country: "AR", number: "351 555-1234" },
            displayName: "Laura Ríos",
            roles: [],
            invitation: { channel: "WhatsApp", consent: true },
          },
        ]),
      );
    });
  });

  describe("the channels", () => {
    // La opción se prende sola al cargar el correo o el número. Apagada, su motivo es la descripción de la opción (MA1-A),
    // sin un texto debajo del campo.
    it("turns Por correo off without an email, with its reason", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(dialog.queryByText(/para usar esta opción/)).not.toBeInTheDocument();
      const channels = await openChannels(dialog);
      const email = within(channels).getByRole("option", { name: "Por correo" });
      expect(email).toHaveAttribute("aria-disabled", "true");
      expect(email).toHaveAccessibleDescription("Sin correo");
      expect(within(channels).getByRole("option", { name: "Por WhatsApp" })).not.toHaveAttribute("aria-disabled");
      await userEvent.keyboard("{Escape}");
    });

    it("turns Por WhatsApp off without a number, with its reason", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(dialog.queryByText(/para usar esta opción/)).not.toBeInTheDocument();
      const channels = await openChannels(dialog);
      const whatsapp = within(channels).getByRole("option", { name: "Por WhatsApp" });
      expect(whatsapp).toHaveAttribute("aria-disabled", "true");
      expect(whatsapp).toHaveAccessibleDescription("Sin WhatsApp");
      expect(within(channels).getByRole("option", { name: "Por correo" })).not.toHaveAttribute("aria-disabled");
      await userEvent.keyboard("{Escape}");
    });

    it("says that the person agreed when there is no name to say it with", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(
        dialog.getByRole("checkbox", { name: "La persona aceptó recibir mensajes por WhatsApp en +54 351 555-1234." }),
      ).toBeInTheDocument();
    });
  });

  // AB-92: con un número mal cargado, la invitación y el código de ingreso le llegan a otra persona. La casilla lo repite para
  // releerlo antes de invitar.
  describe("the number in the consent", () => {
    it("follows the number as it is corrected", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      const number = dialog.getByRole("textbox", { name: "Número de WhatsApp" });
      await userEvent.type(number, "351 555-1234");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));
      await userEvent.type(number, "{Backspace}5");

      expect(
        dialog.getByRole("checkbox", { name: "La persona aceptó recibir mensajes por WhatsApp en +54 351 555-1235." }),
      ).toBeInTheDocument();
    });

    it("does not repeat the prefix of a number that was typed with it", async () => {
      withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "+598 94 123 456");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));

      expect(
        dialog.getByRole("checkbox", { name: "La persona aceptó recibir mensajes por WhatsApp en +598 94 123 456." }),
      ).toBeInTheDocument();
    });
  });

  describe("the errors", () => {
    it("reports a general rejection once without losing the dialog", async () => {
      const errorToast = vi.spyOn(toast, "error");
      withCreate(
        whatsappLoginMethods,
        problem(400, { code: "Users.Identity.Required", detail: "Cargá un correo o un número de WhatsApp." }),
      );

      const dialog = await openNewUser();
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() => expect(errorToast).toHaveBeenCalledWith("Cargá un correo o un número de WhatsApp.", expect.objectContaining({ id: "users:create:error", duration: 10000 })));
      expect(errorToast).toHaveBeenCalledTimes(1);
      expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Nuevo usuario" })).toBeInTheDocument();
    });

    it("puts a repeated email under the email", async () => {
      withCreate(
        whatsappLoginMethods,
        problem(409, { code: "Users.User.AlreadyExists", detail: "Ese correo ya tiene cuenta." }),
      );

      const dialog = await openNewUser();
      const email = dialog.getByRole("textbox", { name: "Correo electrónico" });
      await userEvent.type(email, "ana@example.com");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      // El texto lo decide el `code`, no el `detail`.
      await waitFor(() => expect(email).toHaveAccessibleDescription("Ya existe una cuenta con ese correo."));
      expect(email).toHaveAttribute("aria-invalid", "true");
    });

    it("puts a repeated number under the number", async () => {
      withCreate(
        whatsappLoginMethods,
        problem(409, { code: "Users.Phone.AlreadyExists", detail: "Ese número ya tiene cuenta." }),
      );

      const dialog = await openNewUser();
      const number = dialog.getByRole("textbox", { name: "Número de WhatsApp" });
      await userEvent.type(number, "351 555-1234");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() => expect(number).toHaveAccessibleDescription("Ya existe una cuenta con ese número."));
    });

    it("puts a number that is not a mobile under the number", async () => {
      withCreate(whatsappLoginMethods, problem(400, { code: "Users.Phone.Invalid", detail: "El número no es válido." }));

      const dialog = await openNewUser();
      const number = dialog.getByRole("textbox", { name: "Número de WhatsApp" });
      await userEvent.type(number, "123");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      await waitFor(() => expect(number).toHaveAccessibleDescription("Ingresá un número de celular válido."));
    });

    it("puts the missing consent under the checkbox", async () => {
      const message = "Confirmá que la persona aceptó recibir mensajes por WhatsApp.";
      withCreate(
        whatsappLoginMethods,
        problem(400, {
          code: "Users.Invitation.ConsentRequired",
          detail: message,
          errors: { "invitation.consent": [message] },
        }),
      );

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Laura Ríos");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));
      await userEvent.click(dialog.getByRole("button", { name: "Crear e invitar" }));

      const consent = dialog.getByRole("checkbox", { name: /aceptó recibir mensajes/ });
      await waitFor(() =>
        expect(consent).toHaveAccessibleDescription(`Sin esto, WhatsApp no permite escribirle primero. ${message}`),
      );
    });

    it("puts the missing name for a WhatsApp invitation under the name", async () => {
      const message = "Para invitar por WhatsApp, cargá el nombre de la persona.";
      withCreate(
        whatsappLoginMethods,
        problem(400, { code: "Users.Invitation.NameRequired", detail: message, errors: { displayName: [message] } }),
      );

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Número de WhatsApp" }), "351 555-1234");
      await userEvent.click(dialog.getByRole("checkbox", { name: "Mandarle una invitación" }));
      await userEvent.click(dialog.getByRole("checkbox", { name: /aceptó recibir mensajes/ }));
      await userEvent.click(dialog.getByRole("button", { name: "Crear e invitar" }));

      await waitFor(() => expect(dialog.getByRole("textbox", { name: "Nombre" })).toHaveAccessibleDescription(message));
    });

    it("shows the message of the field the backend rejected", async () => {
      withCreate(
        whatsappLoginMethods,
        problem(400, {
          code: "Validation.Failed",
          detail: "Revisá los datos ingresados.",
          errors: { displayName: ["El nombre no puede tener más de 100 caracteres."] },
        }),
      );

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.type(dialog.getByRole("textbox", { name: "Nombre" }), "Ana");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      // Sin esto el diálogo quedaba abierto sin un solo mensaje, como si el botón no hiciera nada.
      expect(await dialog.findByRole("alert")).toHaveTextContent("El nombre no puede tener más de 100 caracteres.");
    });

    it("prefers the backend's message for the email over the generic one", async () => {
      withCreate(
        whatsappLoginMethods,
        problem(400, {
          code: "Validation.Failed",
          detail: "Revisá los datos ingresados.",
          errors: { email: ["El correo no puede tener más de 254 caracteres."] },
        }),
      );

      const dialog = await openNewUser();
      await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "nueva@example.com");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      // "Ingresá un correo electrónico válido" no explicaría qué pasó: el formato estaba bien.
      expect(await dialog.findByRole("alert")).toHaveTextContent("El correo no puede tener más de 254 caracteres.");
    });

    it("checks the format of the email before sending it", async () => {
      const created = withCreate(whatsappLoginMethods);

      const dialog = await openNewUser();
      const email = dialog.getByRole("textbox", { name: "Correo electrónico" });
      await userEvent.type(email, "no-es-un-correo");
      await userEvent.click(dialog.getByRole("button", { name: "Crear" }));

      expect(email).toHaveAccessibleDescription("Ingresá un correo electrónico válido.");
      expect(created).toEqual([]);
    });
  });

  it("gives the focus back to the button that opened the dialog", async () => {
    withCreate(whatsappLoginMethods);

    renderRouteWithProviders("/usuarios");

    const newUser = await screen.findByRole("button", { name: "Nuevo usuario" });
    newUser.focus();
    await userEvent.click(newUser);
    await screen.findByRole("dialog");

    await userEvent.keyboard("{Escape}");

    // Radix solo le devuelve el foco a un DialogTrigger propio, y acá lo abre un Button cualquiera: sin
    // `onCloseAutoFocus` el foco cae en <body> y el siguiente Tab arranca desde el principio del documento.
    await waitFor(() => expect(newUser).toHaveFocus());
  });

  it("reports a field rejection arriving after the dialog was closed", async () => {
    const error = vi.spyOn(toast, "error");
    withCreate(whatsappLoginMethods);
    let respond!: () => void;
    let started = false;
    server.use(http.post("/api/users", async () => {
      started = true;
      await new Promise<void>(resolve => { respond = resolve; });
      return HttpResponse.json({ status: 400, errors: { email: ["Ese correo ya está en uso."] } }, { status: 400 });
    }));
    const dialog = await openNewUser();
    await userEvent.type(dialog.getByRole("textbox", { name: "Correo electrónico" }), "existing@example.test");
    await userEvent.click(dialog.getByRole("button", { name: "Crear" }));
    await waitFor(() => expect(started).toBe(true));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    respond();
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
    expect(error.mock.calls[0][0]).toContain("Ese correo ya está en uso.");
  });
});
