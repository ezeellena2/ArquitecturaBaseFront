import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "react-oidc-context";
import { useHasUnsavedChanges } from "@/shared/hooks/useUnsavedChangesGuard";
import { notify } from "@/shared/ui/notifications";
import { currentUserQueryKey, currentUserQueryKeyRoot, currentUserSubOf, fetchCurrentUser, useCurrentUser } from "./useCurrentUser";
import { ApiError } from "@/shared/api/ApiError";
import { updateProfile } from "@/shared/api/profile";
import i18n, { changeLanguage, isSupportedLanguage, type SupportedLanguage } from "@/shared/i18n";

/// Aplica en la interfaz el idioma que tiene guardado la cuenta, apenas llega el perfil (sección 9 del spec de
/// la Fase 4). Está montado en `AppLayout`, así que vale para toda pantalla con sesión, y es el **único**
/// lugar del front donde el idioma de la cuenta se aplica.
///
/// **Cuando el idioma de la cuenta y el de este navegador difieren, gana el de la cuenta.** Es el que la
/// persona guardó a propósito y el que la sigue a cualquier máquina; el de `localStorage` es apenas lo último
/// que se eligió en esta. Desde esta tarea, todo cambio hecho con la sesión abierta se guarda en la cuenta,
/// así que si los dos valores no coinciden es porque el de la cuenta se cambió en otro navegador, o porque el
/// de acá se eligió antes de ingresar, en la pantalla de ingreso, que es la única que sigue guardando solo en
/// el navegador.
///
/// Aplicarlo vuelve a montar los editores cuya clave lleva la cultura. Si uno tiene cambios sin guardar (el idioma
/// se cambió en otra pestaña y el perfil se volvió a leer), espera a que no los tenga: se guardaron, se
/// descartaron o se salió del editor.
export function useProfileLanguageSync(): void {
  const { data: user } = useCurrentUser();
  const culture = user?.culture;
  const unsavedChanges = useHasUnsavedChanges();
  // El último idioma de la cuenta que se aplicó (o que ya coincidía).
  const applied = useRef<string | undefined>(undefined);

  useEffect(() => {
    // Cada idioma que trae el perfil se aplica una sola vez, no cada vez que los editores se quedan sin cambios: si
    // no, apenas se descartan los cambios para cambiarlo desde el menú, el perfil todavía viejo lo pisaría antes de
    // que termine el guardado. `i18n.language` se lee del módulo (no de `useTranslation`) para no suscribir a este
    // hook a cada cambio.
    if (culture === applied.current) {
      return;
    }

    if (!isSupportedLanguage(culture) || culture === i18n.language) {
      applied.current = culture;

      return;
    }

    if (unsavedChanges) {
      return;
    }

    applied.current = culture;
    void changeLanguage(culture);
  }, [culture, unsavedChanges]);
}

/// Cambiar el idioma desde una pantalla con sesión: se aplica en la interfaz y se guarda en la cuenta.
///
/// No es un `useMutation` porque no es solo una llamada al servidor: primero toca un sistema externo
/// (i18next) y, si el guardado falla, lo tiene que devolver atrás. Lo que no puede pasar, de ninguna de las
/// tres formas, es que la interfaz y la cuenta queden diciendo cosas distintas.
export function useLanguagePreference(): { change: (language: SupportedLanguage) => Promise<void> } {
  const { t } = useTranslation();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const userQueryKey = currentUserQueryKey(currentUserSubOf(auth));

  async function change(language: SupportedLanguage): Promise<void> {
    const previous = isSupportedLanguage(i18n.language) ? i18n.language : "es";

    if (language === previous) {
      return;
    }

    // La interfaz cambia ya: es lo único que la persona pidió ver, y hacerla esperar una ida y vuelta sería
    // peor que el riesgo de tener que volver atrás.
    await changeLanguage(language);

    // Sin perfil no hay dónde guardarlo (todavía no llegó, o no hay sesión): vale para este navegador y listo.
    if (!user) {
      return;
    }

    try {
      try {
        await updateProfile({ displayName: user.displayName, culture: language, timeZoneId: user.timeZoneId, expectedRevision: user.revision });
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "Users.User.RevisionConflict")) {
          throw error;
        }

        // 409 de revisión (N2): la cuenta cambió en otro lado y el perfil de acá quedó viejo. El menú no tiene un borrador
        // de la persona que proteger: relee el perfil y guarda el idioma una sola vez más, con el nombre, la zona y la
        // revisión releídos, nunca con los viejos. Si vuelve a fallar, queda el aviso de siempre.
        const current = await queryClient.fetchQuery({ queryKey: userQueryKey, queryFn: fetchCurrentUser, staleTime: 0, meta: { errorOwner: "local" } });
        await updateProfile({ displayName: current.displayName, culture: language, timeZoneId: current.timeZoneId, expectedRevision: current.revision });
      }

      // El perfil lo usa medio front (el menú, la barra lateral, las fechas de los listados) y además es de
      // donde `useProfileLanguageSync` toma el idioma: si esto no se invalida, la caché queda diciendo el
      // idioma viejo y lo reaplica en el próximo montaje.
      await queryClient.invalidateQueries({ queryKey: currentUserQueryKeyRoot });
    } catch {
      await changeLanguage(previous);
      notify({ id: "auth/useLanguagePreference:1", kind: "error", message: t("language.saveFailed") });
    }
  }

  return { change };
}
