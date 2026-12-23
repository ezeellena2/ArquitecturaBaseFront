import { z } from "zod";
import { api } from "@/shared/api/httpClient";
import type { PagedResult } from "@/shared/api/pagedResult";
import { userFilterOptionsQueryKey } from "@/shared/api/roles";

/// Una fila de `GET /api/users`. Una cuenta puede no tener correo (la creó el bot, o un admin con el número), y
/// entonces se la nombra por el número.
export interface UserListItem {
  readonly id: string;
  readonly email: string | null;
  /// En E.164 ("+5491123456789"). No se muestra nunca: para eso está `formattedPhoneNumber`.
  readonly phoneNumber: string | null;
  /// False mientras la persona no entró con ese número: es lo que cargó un admin, o un invitado que no respondió.
  readonly phoneNumberConfirmed: boolean;
  /// El número para mostrar ("+54 9 11 2345-6789"), como lo agrupa el backend para su país. Null sin número.
  readonly formattedPhoneNumber: string | null;
  readonly displayName: string | null;
  readonly isActive: boolean;
  readonly createdAtUtc: string;
  /// Ordenados por nombre desde el backend: la tabla los muestra y dos cargas tienen que verse igual.
  readonly roles: readonly string[];
}

/// Por dónde sale una invitación (`UserInvitationChannel` del backend, que viaja por su nombre).
export type InvitationChannel = "Email" | "WhatsApp";

/// Cómo va una invitación. Por WhatsApp, cualquiera de estos. Por correo lo dice la cola (N5): `Pending` mientras espera
/// salir (se reintenta hasta que vence), `Sent` cuando el servidor de correo la aceptó, `Failed` si la cola no la tomó, el
/// servidor la rechazó o venció sin salir, y `Uncertain` si se cortó mientras salía o su lugar en la cola venció sin
/// noticias (un día). `Uncertain` (H7 y N8): no se sabe si salió; se revisa con la persona antes de reenviarla.
export type InvitationDeliveryStatus = "Pending" | "Sent" | "Delivered" | "Read" | "Failed" | "Uncertain";

/// La última invitación que se le mandó a la cuenta: la franja de abajo de los medios de ingreso en la edición (tablero
/// "Editar usuario · B", puntos 1 y 4). `deliveryStatus` es null sólo si su canal no tiene quién siga la entrega (un
/// módulo que se quitó): no dice que salió, y la franja no muestra ningún estado (`LastInvitation` del backend).
export interface LastInvitation {
  readonly channel: InvitationChannel;
  readonly sentAtUtc: string;
  readonly deliveryStatus: InvitationDeliveryStatus | null;
}

/// Entre una invitación y la siguiente a la misma cuenta hay que esperar un minuto (`UserInvitation.ResendCooldown` del
/// backend, que si no responde 429 con `retryAfter`). También después de una que "No llegó": el backend no la cobra si
/// la cola no tomó el mensaje, pero sí si el que avisó la falla fue el webhook de Meta, y el detalle no los distingue.
export const invitationResendWaitSeconds = 60;

/// El detalle que devuelve `GET /api/users/{id}`: lo de la fila, más si el correo está verificado y la última
/// invitación. Es lo que usa el diálogo de edición. `revision` vuelve en `expectedRevision` al guardar (N2): la avanza
/// cada cambio del nombre, el correo, el número, los roles o el estado.
export interface UserDetail extends UserListItem {
  readonly emailConfirmed: boolean;
  readonly lastInvitation: LastInvitation | null;
  readonly revision: number;
}

/// Lo que el backend sabe filtrar (`ListUsersRequest`). Los tres viajan como están en la URL; `role` se repite, uno por rol.
export interface UserFilters {
  readonly isActive?: string;
  readonly role?: readonly string[];
  readonly createdWithinDays?: string;
}

export type UserFilterKey = keyof UserFilters;

/// Las claves de filtro, en el orden en que se muestran y en que se listan los chips. Viven acá, al lado del
/// tipo que las declara, y no en el componente de la barra: las usa también la pantalla.
export const userFilterKeys: readonly UserFilterKey[] = ["isActive", "role", "createdWithinDays"];

/// Los que aceptan varias opciones: con dos roles, trae a quien tiene alguno (AB-447).
export const userSeveralFilterKeys = ["role"] as const;
export type UserSeveralFilterKey = (typeof userSeveralFilterKeys)[number];

export interface UsersQuery extends UserFilters {
  readonly page: number;
  readonly pageSize: number;
  readonly sort?: string;
  readonly search?: string;
}

/// Lo que devuelve `GET /api/users/filter-counts` (EC-2, EC-D5): nombres de roles ordenados y plazos de "Creado", en una
/// sola consulta liviana sobre `AspNetRoles` sin conteos muertos sobre `AspNetUsers` (FO1-A, N30).
export interface UserFilterOptions {
  readonly roles: readonly string[];
  readonly createdWithin: readonly number[];
}

export type UserFilterCounts = UserFilterOptions;

const userFilterOptionsSchema = z.strictObject({
  roles: z.array(z.string()),
  createdWithin: z.array(z.number().int()),
});

/// Un número como lo carga el admin: el país elegido y el número tal como se escribió. El que lo interpreta es el
/// servidor, con las mismas reglas que el ingreso (un celular de un país habilitado).
export interface PhoneInput {
  readonly country: string;
  readonly number: string;
}

/// `consent` es la confirmación del admin de que la persona aceptó recibir mensajes por WhatsApp. Por correo va en
/// false: no se pide.
export interface InvitationRequest {
  readonly channel: InvitationChannel;
  readonly consent: boolean;
}

/// `POST /api/users`: un correo, un número o los dos (sin ninguno, `Users.Identity.Required`), y, si se pide, una
/// invitación. Lo que no se cargó va en null.
export interface CreateUserBody {
  readonly email: string | null;
  readonly phone: PhoneInput | null;
  readonly displayName: string | null;
  readonly roles: readonly string[];
  readonly invitation: InvitationRequest | null;
}

/// `PUT /api/users/{id}` reemplaza el nombre y los roles: mandar solo los roles le borraría el nombre a la persona. El
/// correo y el número son opcionales y solo se mandan si se agregaron: ausentes, no cambian. Lo que se agrega queda
/// sin verificar hasta que la persona entra con eso. `expectedRevision` es la del detalle con el que se abrió el borrador:
/// si la cuenta cambió en el medio, 409 `Users.User.RevisionConflict` (N2).
export interface UpdateUserBody {
  readonly displayName: string | null;
  readonly roles: readonly string[];
  readonly expectedRevision: number;
  readonly email?: string;
  readonly phone?: PhoneInput;
}

/// Prefijo de todas las consultas del listado: es lo que invalidan las mutaciones, sin importar la página,
/// el orden ni la búsqueda que tenga puesta la pantalla.
export const usersQueryKeyRoot = ["users"] as const;

export const usersQueryKey = (query: UsersQuery) => ["users", query] as const;

/// Clave desacoplada de `usersQueryKeyRoot`: editar, crear, activar o eliminar usuarios no re-ejecuta esta consulta;
/// sólo se invalida al crear, editar o eliminar un rol (`invalidateRoleCatalogs`).
export const userFilterCountsQueryKey = () => userFilterOptionsQueryKey;

export const userQueryKey = (id: string) => ["user", id] as const;

/// Solo lo que está puesto: un parámetro vacío no es "sin filtro" para el backend, que contesta 400 a un
/// `role=` sin valor a propósito. El que acepta varias opciones se repite.
function appendFilters(params: URLSearchParams, filters: UserFilters & { readonly search?: string }) {
  for (const [key, value] of Object.entries(filters)) {
    for (const item of [value].flat()) {
      if (item) {
        params.append(key, item);
      }
    }
  }
}

export function fetchUsers(query: UsersQuery): Promise<PagedResult<UserListItem>> {
  const params = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });

  if (query.sort) {
    params.set("sort", query.sort);
  }

  appendFilters(params, {
    search: query.search,
    isActive: query.isActive,
    role: query.role,
    createdWithinDays: query.createdWithinDays,
  });

  return api.get<PagedResult<UserListItem>>(`/api/users?${params.toString()}`);
}

/// Sin filtros ni búsqueda: el backend lee sólo los nombres ordenados de `AspNetRoles` (0 lecturas de `AspNetUsers`).
export async function fetchUserFilterCounts(): Promise<UserFilterOptions> {
  return userFilterOptionsSchema.parse(await api.get<unknown>("/api/users/filter-counts"));
}

export function fetchUser(id: string): Promise<UserDetail> {
  return api.get<UserDetail>(`/api/users/${id}`);
}

/// Lo que responde `POST /api/users` (201, `CreateUserResponse` del backend): el id de la cuenta y si era una borrada
/// que se restauró con ese correo o ese número (N4). Una restaurada vuelve sólo con lo que cargó el admin.
export interface CreateUserResult {
  readonly id: string;
  readonly restored: boolean;
}

export function createUser(body: CreateUserBody): Promise<CreateUserResult> {
  return api.post<CreateUserResult>("/api/users", body);
}

export function updateUser(id: string, body: UpdateUserBody): Promise<void> {
  return api.put<void>(`/api/users/${id}`, body);
}

/// 204: le saca el número, suelta su chat y cierra sus sesiones (el caso del teléfono perdido o robado). 409
/// `Users.User.LastLoginMethod` si el admin se lo quiere sacar a sí mismo y no tiene otro medio de ingreso.
export function unlinkUserPhone(id: string): Promise<void> {
  return api.delete<void>(`/api/users/${id}/whatsapp`);
}

/// 202: la invitación sale en segundo plano. Por WhatsApp, `consent` es la confirmación del admin; por correo va en
/// false. 429 `Users.Invitation.TooManyRequests` con `retryAfter` si pasó menos de un minuto desde la anterior.
export function sendInvitation(id: string, body: InvitationRequest): Promise<void> {
  return api.post<void>(`/api/users/${id}/invitation`, body);
}

export function setUserActive(id: string, isActive: boolean): Promise<void> {
  return api.post<void>(`/api/users/${id}/${isActive ? "activate" : "deactivate"}`);
}

export function deleteUser(id: string): Promise<void> {
  return api.delete<void>(`/api/users/${id}`);
}
