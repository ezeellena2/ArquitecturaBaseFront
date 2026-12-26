import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSystemPresentation } from "@/shared/api/presentation";
import { notify } from "@/shared/ui/notifications";
import { z } from "zod";
import { createUser, userQueryKey, usersQueryKeyRoot, type CreateUserBody, type InvitationChannel } from "../api/users";
import { userFormErrors, type UserFormErrors, type UserFormField } from "../errors";
import { RolesField } from "./RolesField";
import { displayNameMaxLength } from "@/shared/api/accountRules";
import { getLoginMethods, loginMethodsQueryKey } from "@/shared/api/loginMethods";
import { rolesQueryKey } from "@/shared/api/roles";
import { useRestoreFocusOnClose } from "@/shared/hooks/useRestoreFocusOnClose";
import { countryCallingCode } from "@/shared/lib/countries";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { FormField } from "@/shared/ui/FormField";
import { Input } from "@/shared/ui/input";
import { PhoneField } from "@/shared/ui/PhoneField";
import { Picker } from "@/shared/ui/Picker";
import type { RadioOption } from "@/shared/ui/RadioGroupField";

const emailSchema = z.email();

interface Draft {
  email: string;
  /// Vacío hasta que se elige otro: mientras tanto vale el primero de los habilitados, que llegan después.
  country: string;
  number: string;
  displayName: string;
  roles: string[];
  invite: boolean;
  /// El canal que eligió el admin. Si deja de estar disponible (se borró el correo), vale el otro.
  channel: InvitationChannel | undefined;
  consent: boolean;
}

const emptyDraft: Draft = {
  email: "",
  country: "",
  number: "",
  displayName: "",
  roles: [],
  invite: false,
  channel: undefined,
  consent: false,
};

/// El canal que se usa: el elegido si se puede, y si no, el único que se puede. Con los dos, el correo, que es el
/// primero de la lista. Sin ninguno, ninguno: no hay a dónde mandarla.
function effectiveChannel(
  chosen: InvitationChannel | undefined,
  hasEmail: boolean,
  hasPhone: boolean,
): InvitationChannel | undefined {
  if ((chosen === "Email" && hasEmail) || (chosen === "WhatsApp" && hasPhone)) {
    return chosen;
  }

  return hasEmail ? "Email" : hasPhone ? "WhatsApp" : undefined;
}

/// Alta de un usuario (`POST /api/users`, tablero "WhatsApp · Usuarios: alta con teléfono", punto 2): un correo, un
/// número de WhatsApp o los dos, y, si se pide, una invitación por uno de los dos. Lo que carga el admin queda sin
/// verificar hasta que la persona entra con eso.
///
/// Con WhatsApp apagado (`login-methods`), el número y el canal WhatsApp no se ofrecen: el alta es la de siempre, con
/// el correo.
///
/// Por WhatsApp, la invitación es una plantilla que Meta solo deja mandar a quien aceptó recibir mensajes: el admin
/// lo confirma con la casilla del consentimiento, y el backend guarda quién y cuándo.
///
/// La pantalla lo monta solo mientras está abierto, así el formulario arranca vacío cada vez sin tener que
/// resetearlo a mano cuando cambia `open`.
export function UserFormDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("users");
  const queryClient = useQueryClient();
  const restoreFocus = useRestoreFocusOnClose();
  const isMounted = useRef(true);
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false; }; }, []);

  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<UserFormErrors>({ fields: {} });

  const { data: methods } = useQuery({
    queryKey: loginMethodsQueryKey,
    queryFn: getLoginMethods,
    // Si no llegan, el alta sigue con el correo: no hay nada que avisar.
    meta: { silent: true },
  });
  const { data: presentation } = useSystemPresentation();
  const whatsappInstalled = presentation?.installedFeatures?.includes("whatsapp") === true;
  const countries = whatsappInstalled && methods?.whatsapp === true ? methods.whatsappCountries : [];
  const whatsappEnabled = countries.length > 0;
  const country = draft.country || (countries[0] ?? "");

  const hasEmail = draft.email.trim() !== "";
  const hasPhone = whatsappEnabled && draft.number.trim() !== "";
  const channel = effectiveChannel(draft.channel, hasEmail, hasPhone);
  const asksConsent = draft.invite && channel === "WhatsApp";

  // Los campos que están en pantalla: un error de uno que no está va arriba de los botones.
  const visibleFields: UserFormField[] = ["email", "displayName"];

  if (whatsappEnabled) {
    visibleFields.push("phone");
  }

  if (draft.invite) {
    visibleFields.push("channel");
  }

  if (asksConsent) {
    visibleFields.push("consent");
  }

  function change(changes: Partial<Draft>, field?: UserFormField) {
    setDraft((previous) => ({ ...previous, ...changes }));

    // Lo que se corrige deja de estar en error; lo demás sigue marcado hasta el próximo intento.
    if (field !== undefined && errors.fields[field] !== undefined) {
      setErrors((previous) => ({ ...previous, fields: { ...previous.fields, [field]: undefined } }));
    }
  }

  const mutation = useMutation({
    mutationFn: (body: CreateUserBody) => createUser(body),
    onSuccess: async (result) => {
      // Con el correo o el número de una cuenta eliminada, el backend la restaura en vez de crear otra (N4).
      notify({
        id: "features/users/components/UserFormDialog:1",
        kind: "success",
        message: t(result.restored ? "create.restored" : "create.success"),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersQueryKeyRoot }),
        // Restaurar una cuenta avanza su revisión (N2): el detalle que quedó en caché ya no es el de ahora.
        queryClient.invalidateQueries({ queryKey: userQueryKey(result.id) }),
        // El alta/edición/borrado cambia el `userCount` de los roles: sin esto, /roles muestra el conteo
        // viejo durante los 30 s de staleTime, y puede ofrecer borrar un rol que todavía tiene gente.
        queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
      ]);
      onClose();
    },
    onError: (error) => {
      const next = userFormErrors(error, t, isMounted.current ? visibleFields : []);
      setErrors({ fields: next.fields });
      if (next.form) notify({ id: "users:create:error", kind: "error", message: next.form });
    },
  });

  function submit() {
    const email = draft.email.trim();

    // El formato se mira acá; que haya un correo o un número, y todo lo demás, lo decide el backend. Con WhatsApp
    // apagado no hay número en pantalla y el correo es obligatorio, como antes de WhatsApp: el "Cargá un correo o un
    // número de WhatsApp." del backend nombraría un campo que no está.
    if ((email !== "" || !whatsappEnabled) && !emailSchema.safeParse(email).success) {
      setErrors({ fields: { email: t("form.emailInvalid") } });

      return;
    }

    setErrors({ fields: {} });
    mutation.mutate({
      email: email || null,
      phone: hasPhone ? { country, number: draft.number.trim() } : null,
      displayName: draft.displayName.trim() || null,
      roles: draft.roles,
      // Sin un canal posible no hay invitación que pedir: el backend contesta que falta el correo o el número.
      invitation:
        draft.invite && channel !== undefined ? { channel, consent: channel === "WhatsApp" && draft.consent } : null,
    });
  }

  // Sin el correo o el número, su opción queda apagada y se prende sola al cargarlo: no hace falta explicarlo debajo.
  const channelOptions: RadioOption[] = [{ value: "Email", label: t("invitation.email"), disabled: !hasEmail }];

  if (whatsappEnabled) {
    channelOptions.push({ value: "WhatsApp", label: t("invitation.whatsApp"), disabled: !hasPhone });
  }

  // "Laura aceptó…": con el nombre de pila, como la saluda la plantilla. Sin nombre, "La persona aceptó…". Repite el número
  // para releerlo antes de invitar: a un número mal cargado le llegan la invitación y el código de ingreso (AB-92).
  const firstName = draft.displayName.trim().split(/\s+/)[0] ?? "";
  const app = t("common:app.name");
  const number = draft.number.trim();
  const callingCode = countryCallingCode(country);
  const phone = callingCode === null || number.startsWith("+") ? number : `${callingCode} ${number}`;
  const consentLabel = firstName
    ? t("invitation.consent", { name: firstName, phone, app })
    : t("invitation.consentWithoutName", { phone, app });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      {/* Con la invitación abierta, el formulario no entra en una pantalla baja: el diálogo común scrollea adentro. */}
      <DialogContent onCloseAutoFocus={restoreFocus}>
        {/* Sin descripción: los campos están a la vista y, si falta el correo o el número, lo dice el error del alta. */}
        <DialogHeader>
          <DialogTitle>{t("create.title")}</DialogTitle>
        </DialogHeader>

        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <FormField label={t("form.email")} required={!whatsappEnabled} error={errors.fields.email}>
            <Input
              type="email"
              autoComplete="off"
              placeholder={t("form.emailPlaceholder")}
              value={draft.email}
              onChange={(event) => change({ email: event.target.value }, "email")}
            />
          </FormField>

          {whatsappEnabled ? (
            <PhoneField
              label={t("common:phone.label")}
              error={errors.fields.phone}
              countries={countries}
              country={country}
              onCountryChange={(next) => change({ country: next }, "phone")}
              value={draft.number}
              onChange={(event) => change({ number: event.target.value }, "phone")}
            />
          ) : null}

          <FormField label={t("form.displayName")} error={errors.fields.displayName}>
            <Input
              type="text"
              autoComplete="off"
              maxLength={displayNameMaxLength}
              value={draft.displayName}
              onChange={(event) => change({ displayName: event.target.value }, "displayName")}
            />
          </FormField>

          <RolesField value={draft.roles} onChange={(roles) => change({ roles })} />

          {/* La invitación, con las piezas comunes tal como son (lista de chequeo, 2026-11-11): la casilla y, al marcarla,
              por dónde y, por WhatsApp, el consentimiento, juntos y sin línea, recuadro ni márgenes propios. Las opciones
              no llevan título: de qué se tratan lo dice la casilla de arriba. */}
          <div className="flex flex-col gap-1">
            <CheckboxField
              label={t("invitation.send")}
              checked={draft.invite}
              onCheckedChange={(invite) => change({ invite }, "channel")}
            />

            {/* The channel goes in the shared piece for choosing, like any list (DS1-A, 2026-11-22). */}
            {draft.invite ? (
              <FormField label={t("invitation.channel")} error={errors.fields.channel}>
                <Picker
                  label={t("invitation.channel")}
                  value={channel ?? null}
                  options={channelOptions.map((option) => ({ id: option.value, label: option.label,
                    disabledReason: option.disabled ? (option.value === "Email" ? t("invitation.emailMissing") : t("invitation.phoneMissing")) : null }))}
                  onChange={(next) => change({ channel: next === "WhatsApp" ? "WhatsApp" : "Email" }, "channel")}
                />
              </FormField>
            ) : null}

            {asksConsent ? (
              <CheckboxField
                label={consentLabel}
                help={t("invitation.consentHint")}
                error={errors.fields.consent}
                checked={draft.consent}
                onCheckedChange={(consent) => change({ consent }, "consent")}
              />
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" pending={mutation.isPending}>
              {mutation.isPending ? t("create.creating") : draft.invite ? t("create.submitAndInvite") : t("create.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
