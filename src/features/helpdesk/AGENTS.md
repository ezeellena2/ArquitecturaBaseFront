# Helpdesk: los pedidos al soporte de la app

«Soporte» (`/soporte`, `/soporte/nuevo` y `/configuracion/soporte`, fases 1 a 3 y 7): «Mis pedidos», el pedido en su panel con su
conversación, video, origen «Por WhatsApp» y borrado de cerrados, la pantalla «Nuevo pedido» con zonas, subida directa de video y
grabación de pantalla, y «Configuración › Soporte», iguales a los tableros SO1 a SO8, SO30-B, SO31-A, SO32 a SO35 y SO72-A del
[diseño registrado](../../../docs/design/soporte.md). El contrato son los DTO del back, sus
[reglas](../../../../ArquitecturaBase/docs/features/soporte.md) y los cuerpos que exporta a `src/test/fixtures/helpdesk-http`;
las decisiones, el [ADR 0036](../../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md).

## Al modificar

- **Módulo opcional con permisos propios.** «Soporte» va al pie del menú, antes de Administración y debajo de su línea, sólo
  con `helpdesk` en `installedFeatures` y `helpdesk.request` (`layouts/navigation.ts`). `/soporte` y `/soporte/nuevo` piden
  `helpdesk.request` (`app/routes.tsx`) y, sin él, muestran `ForbiddenPage` con «Soporte». «De todos» pide además
  `helpdesk.readall`; borrar un pedido ajeno cerrado pide `helpdesk.delete`; y `/configuracion/soporte` pide `settings.manage`
  con `feature: "helpdesk"` en Administración › Configuración. El servidor vuelve a decidir.
- **El contrato** está en `api/helpdesk.ts`: guards zod estrictos contra los cuerpos exportados (`helpdeskHttpContract`,
  cohorte `helpdesk` de `httpCohort`), sin completar ni normalizar cuerpos. El detalle acepta `origin` opcional (`"whatsapp"`,
  omitido en los pedidos de la app); el listado no lleva `origin`. El alta es multipart (`api.upload`) con `files` y
  `videoKey` opcional; el video sube antes directo al Storage con el permiso SAS de `POST api/helpdesk/videos`.
- **«Mis pedidos» y «Actualizar» (SO1 y SO7-A)** (`pages/HelpdeskPage`, `columns`, `components/RequestFilterBar`): la búsqueda,
  `type`, `state`, `scope`, `sort`, `page` y `pageSize` viven en la dirección sin los valores por omisión (`mine`,
  `-createdAtUtc`, página 1). El alcance es una vista, no un filtro. La página consulta `POST api/helpdesk/refresh` al abrirse,
  al abrir un pedido (mandando `{ requestId }` para detectar también si el ticket fue eliminado en Jira) y con «Actualizar»
  (`pending` con «Actualizando…»); si Jira falla, conserva lo guardado y avisa (`helpdesk:refresh`). «Estado» filtra los seis
  estados en el orden de la columna (`sending`, `received`, `inProgress`, `resolved`, `failed`, `deleted` en `Badge outline`).
  Mientras haya una fila «Enviando», la lista se relee cada 2 s.
- **El pedido, su video y el borrado (SO6-A, SO32, SO35 y SO72-A)** (`components/RequestPanel`, `components/RequestConversation`,
  `components/RequestReply`): `SidePanelFrame` con `flush` y `useSidePanelNavigation`; el renglón gris suma «Por WhatsApp»
  (`origins.whatsapp`) después del tipo cuando `origin === "whatsapp"`, sin cambiar «Mis pedidos». El primer mensaje muestra la descripción,
  las capturas (`PhotoThumbnail`) y después el video (`VideoThumbnail size="compact"`), que abren `PhotoViewer` sobre bytes
  privados (`fetchHelpdeskCapture`, con `<video controls playsInline>` para `video/*`). En `navigationActions` va el tacho
  (`destructive-ghost`, `icon-touch` en el celular) para pedidos propios o con `helpdesk.delete`: habilitado en `resolved` o
  `deleted`, apagado con «Se puede borrar cuando el pedido está cerrado en Jira.» mientras sigue abierto, y con `ConfirmDialog`
  (`pending`) antes de `DELETE api/helpdesk/requests/{id}`. «Tu respuesta» va en pedidos propios y se apaga sin ticket o con
  `deleted` («El ticket ya no existe en Jira.»), con su motivo sobre «Responder».
- **«Nuevo pedido» (SO30-B, SO31-A y SO34)** (`pages/NewRequestPage`, `newRequestDraft`, `videoUpload`): pantalla propia en
  `/soporte/nuevo` con migas «Inicio / Soporte / Nuevo pedido», cuatro zonas `Surface` («El pedido», «Capturas», «Video» y «Lo
  que le llega al soporte») y borrador en memoria por usuario que se conserva al navegar o grabar y se limpia al recargar,
  cancelar o enviar. Un video por pedido (MP4, MOV o WebM, hasta `maxVideoBytes`): «Grabar la pantalla» aparece sólo con
  `getDisplayMedia` + `MediaRecorder` (no en el celular), usa `shared/lib/screenRecording` sin audio y muestra la barra global
  `ScreenRecordingBar` abajo al centro hasta detener, dejar de compartir o llegar al tope de duración o tamaño; al tocar Enviar,
  `videoUpload` sube el archivo en bloques de 4 MiB con reintento por bloque, `If-None-Match: *` en `Put Block List` y
  reanudación si falla o vence el SAS.
- **Configuración › Soporte (SO33)** (`pages/HelpdeskSettingsPage`): zonas «Video» (`maxVideoMiB` 1–100, `maxRecordingMinutes`
  1–10) y «Pedidos cerrados» (`closedRequestRetentionDays` 1–3650), lectura fresca al montar, validación por rango en
  `FormField`, guardado atómico con `expectedRevision` que invalida `helpdeskLimitsQueryKey`, y revisión con `ComparisonTable`
  ante 409 (`Helpdesk.Settings.RevisionConflict`) o resultado incierto.
- **En el celular (SO5, SO8 y SO34):** desde 320 px sin desplazamiento lateral de la página; controles táctiles de 44 px,
  Cancelar y Enviar del mismo ancho al pie de «Nuevo pedido», sólo «Adjuntar video» (`accept="video/*"`) y el pedido a pantalla
  completa con su miniatura de video.
- **Lo que viaja con el pedido** además de lo escrito: la pantalla anterior a Soporte y el último `traceId` (`supportContext`,
  sólo en memoria). Textos en `helpdesk` (`es` y `en`) y enlaces del menú en `common` (`navigation.support`,
  `navigation.helpdeskSettings`).
