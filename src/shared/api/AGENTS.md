# Shared API: transporte y contratos reutilizados

`httpClient` agrega token e idioma, coordina renovación y transforma ProblemDetails en `ApiError`. Los otros archivos comparten contratos y endpoints entre áreas.

## Al modificar

- Toda llamada al backend pasa por `api`; consultas y mutaciones se coordinan con TanStack Query.
- Los errores se deciden por `code`, nunca por el texto; conservá extensiones de ProblemDetails y errores por campo.
- FormData viaja como multipart sin fijar Content-Type: el navegador agrega su boundary. Conserva sesión, idioma, cancelación y la única renovación; JSON mantiene su tratamiento. El transporte no importa ninguna feature.
- El `traceId` W3C de un error queda en `shared/lib/supportContext` para el pedido al soporte (AB-163); el transporte no guarda nada más.
- Conservá tratamiento de respuestas sin cuerpo, errores de red, renovación única y expiración de sesión; no duplicar `fetch` en una pantalla. El cierre de sesión espera la renovación en vuelo con `waitForSessionRenewal`, que nunca falla.
- `aiUsage` valida los reportes de costos por proveedor (nulo si está desactivado, lista vacía si falló el servicio) y comparte el contrato, la clave y la lectura mensual entre Consumo y el selector de modelo de IA.
- Un endpoint usado por varias features vive acá; uno exclusivo queda en `features/<área>/api`.
- Mantené claves de consultas e invalidaciones coherentes con listas, conteos, detalle y usuario actual.
- El transporte no notifica. La interpretación técnica y el dueño global/local de consultas
  siguen el contrato común; `silent` no autoriza ocultar un error operativo. Los tests de la
  política conservan el mismo manejador del QueryClient productivo.

## Referencias

- [Datos, errores y mutaciones](../../../docs/architecture.md).
- [Tests del transporte](httpClient.test.ts).
- [Error común](ApiError.ts).
- [Contrato de mensajes y estados](../../../docs/guides/mensajes-y-estados.md).

QueryCache emite una vez por queryHash, conserva datos previos y retira acciones sin observadores. Red y errores desconocidos admiten como máximo dos reintentos; HTTP y cancelación no se reintentan. Una cancelación del transporte conserva AbortError.

`operationalErrorMessage` conserva la recuperación por revisión para sus consumidores existentes; la configuración interna con revisión/409 puede elegir `save` para ofrecer otro guardado explícito (ADR 0018). Los catálogos Manual y Filters usan ese contexto; no cambia la recuperación de efectos externos.

`api.blob` reutiliza token, idioma, renovación y errores del transporte; pide contenido privado con `cache: no-store`. Las rutas de archivo viven bajo la respuesta; no se siguen URLs del servidor ni se usa SAS.

`api.download` hace POST binario con el cuerpo privado, sesión/idioma/renovación, cancelación y ProblemDetails comunes. Lee el nombre de Content-Disposition (incluido filename*); no guarda cuerpo ni bytes en caché/storage.

`liveNotices` mantiene la única conexión SSE autenticada (`GET /api/live-notices`, ADR 0043) con `openAuthenticatedStream` de `httpClient` (token en `Authorization: Bearer`, renovación única ante 401, sin toasts ni `rememberTraceId`). Expone `useLiveNoticesConnection` (montado en `AppLayout`), `useLiveQueryInvalidation` y `useLiveNotice`, que aceptan uno o varios tipos; con la pestaña oculta conserva el stream abierto y difiere los refrescos hasta volver a estar visible, y ante `event: replaced` pausa la reconexión mientras esté oculta. Los avisos se juntan por `(tipo, id)` en una ventana de 300 ms (`LIVE_NOTICE_WINDOW_MS`, A2) y se entregan juntos: cada consulta se relee una vez por ventana con `cancelRefetch: false`, aunque la pidan varios avisos o tipos, y si ya estaba leyendo se la espera y se lee una vez más; un manejador oye cada objeto una vez por ventana. Una resincronización descarta la ventana abierta. `onResync` recibe el cliente que va a invalidar sus consultas activas para evitar repetir esa lectura. `emitLiveNoticeForTest` pasa por la misma ventana. Al reconectar manda `Last-Event-ID` (`<época>.<último id>`) y, si el `ready` dice `resumed`, evita la resincronización general (M14). Sólo las operaciones pendientes con `readOnReady` releen su estado al primer `ready` y al reanudar. Ante un 429 espera Retry-After o más, con el backoff de cualquier falla y repartida entre pestañas.
