import type { QueryClient } from "@tanstack/react-query";
import { api } from "./httpClient";

/// Un rol con sus permisos y cuánta gente lo tiene (`GET /api/roles`, sección 10 del spec de la Fase 4).
export interface RoleListItem {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystemRole: boolean;
  readonly userCount: number;
  readonly permissions: readonly string[];
  /// Vuelve en `expectedRevision` al editarlo (N2): la avanzan los cambios del nombre, la descripción o los permisos.
  readonly revision: number;
}

/// Resumen liviano de un rol para selectores (`GET /api/roles/options`, EC-2): sin conteos de cuentas ni claims.
export interface RoleOption {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystemRole: boolean;
}

/// Vive acá y no en `features/roles` porque lo piden dos módulos: la pantalla de roles y las mutaciones de usuarios que
/// alteran `userCount`. Una feature nunca importa de otra: lo común sube a `shared`.
export const rolesQueryKey = ["roles"] as const;

/// Clave independiente de `rolesQueryKey` y `usersQueryKeyRoot`: cambiar usuarios no invalida el selector liviano de roles,
/// porque `RoleOption` no lleva `userCount`. Se invalida sólo al crear, editar o borrar un rol.
export const roleOptionsQueryKey = ["role-options"] as const;

/// Clave de las opciones de filtro de `/usuarios` (`GET /api/users/filter-counts`, EC-2): desacoplada de `["users"]` para
/// que editar, crear, activar o eliminar cuentas no vuelva a pedirla; sólo cambia con el catálogo de nombres de roles.
export const userFilterOptionsQueryKey = ["user-filter-options"] as const;

/// Frescura explícita de los catálogos livianos de roles (`roleOptionsQueryKey` y `userFilterOptionsQueryKey`), incluso cuando
/// un arnés de pruebas reemplaza las opciones por defecto del `QueryClient`.
export const roleCatalogStaleTime = 30_000;

export function fetchRoles(): Promise<readonly RoleListItem[]> {
  return api.get<readonly RoleListItem[]>("/api/roles");
}

export function fetchRoleOptions(): Promise<readonly RoleOption[]> {
  return api.get<readonly RoleOption[]>("/api/roles/options");
}

export async function invalidateRoleCatalogs(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: rolesQueryKey }),
    queryClient.invalidateQueries({ queryKey: roleOptionsQueryKey }),
    queryClient.invalidateQueries({ queryKey: userFilterOptionsQueryKey }),
  ]);
}
