import { useQuery } from "@tanstack/react-query";
import { useAuth } from "react-oidc-context";
import { api } from "@/shared/api/httpClient";

/// Perfil, roles y permisos del usuario de la sesión (sección 5.6 del spec).
export interface CurrentUser {
  readonly id: string;
  /// Null en una cuenta creada desde WhatsApp, que se identifica con el número. Una cuenta tiene al menos uno de
  /// los dos. Para nombrarla en la interfaz, `accountNameOf` (`auth/accountName`).
  readonly email: string | null;
  readonly emailConfirmed: boolean;
  /// En E.164 ("+5491123456789"), o null. Sirve para comparar, no para mostrar: la interfaz nunca lo muestra así.
  readonly phoneNumber: string | null;
  /// El número para leer ("+54 9 11 2345-6789"), agrupado por el servidor, que es el que sabe cómo se agrupa cada
  /// país. Null sin número.
  readonly formattedPhoneNumber: string | null;
  /// El número con el medio tapado ("+54 9 11 •••• 6789"), para confirmar algo sin repetirlo entero. Null sin número.
  readonly maskedPhoneNumber: string | null;
  readonly phoneNumberConfirmed: boolean;
  readonly hasGoogleLogin: boolean;
  readonly displayName: string | null;
  readonly culture: string;
  readonly timeZoneId: string;
  /// Último ingreso, en UTC (sección 9 del spec de la Fase 4). Viene `null` si todavía no hay ninguno guardado.
  readonly lastLoginAtUtc: string | null;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
  /// La de la cuenta, la misma que compara la administración: `PUT /api/me` la manda de vuelta en `expectedRevision` (N2).
  readonly revision: number;
}

export const currentUserQueryKeyRoot = ["current-user"] as const;

export function currentUserSubOf(auth: { readonly user?: { readonly profile?: { readonly sub?: string } } | null }): string {
  return auth.user?.profile?.sub || "anonymous";
}

export function currentUserQueryKey(sub?: string | null) {
  return ["current-user", sub || "anonymous"] as const;
}

export function fetchCurrentUser(): Promise<CurrentUser> {
  return api.get<CurrentUser>("/api/me");
}

export function useCurrentUser(options?: { readonly refetchOnMount?: boolean | "always" }) {
  const auth = useAuth();
  const sub = currentUserSubOf(auth);

  return useQuery({
    queryKey: currentUserQueryKey(sub),
    queryFn: fetchCurrentUser,
    enabled: auth.isAuthenticated,
    staleTime: 5 * 60_000,
    ...(options?.refetchOnMount === undefined ? {} : { refetchOnMount: options.refetchOnMount }),
  });
}
