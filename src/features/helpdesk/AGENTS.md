# Helpdesk: los pedidos al soporte de la app

«Soporte» (`/soporte`, `/soporte/nuevo` y `/configuracion/soporte`, fases 1 a 7): «Mis pedidos», el pedido en su panel con su
conversación, video, origen «Por WhatsApp» y borrado de cerrados, la pantalla «Nuevo pedido» con zonas, sus pedidos parecidos y
«Lo ordena» cuando la IA clasifica, subida directa de video y grabación de pantalla, sumarse al pedido de un compañero y seguirlo, y
«Configuración › Soporte», iguales a los tableros SO1 a SO8, SO30-B, SO31-A, SO32 a SO35, SO40-A, SO41 a SO43, SO50-A, SO60-A a
SO64 y SO72-A del
[diseño registrado](../../../docs/design/soporte.md). El contrato son los DTO del back, sus
[reglas](../../../../ArquitecturaBase/docs/features/soporte.md) y los cuerpos que exporta a `src/test/fixtures/helpdesk-http`;
las decisiones, el [ADR 0036](../../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md).

## Al modificar

- **Módulo opcional con permisos propios.** «Soporte» va al pie del menú, antes de Administración y debajo de su línea, sólo
  con `helpdesk` en `installedFeatures` y `helpdesk.request` (`layouts/navigation.ts`). `/soporte` y `/soporte/nuevo` piden
  `helpdesk.request` (`app/routes.tsx`) y, sin él, muestran `ForbiddenPage` con «Soporte». «De todos» pide además
  `helpdesk.readall`; borrar un pedido ajeno cerrado pide `helpdesk.delete`; y `/configuracion/soporte` pide `settings.manage`
  con `feature: "helpdesk"` en Administración › Configuración. El servidor vuelve a decidir.
- **El contrato** está en `api/helpdesk.ts`: guards zod estrictos contra los cuerpos exportados (`helpdeskHttpContract`, cohorte
  `helpdesk` de `httpCohort`), sin completar ni normalizar cuerpos. La lista y el detalle aceptan `origin` opcional (`"whatsapp"`
  o `"system"`, omitido en los pedidos de la app); un pedido «Sistema» llega sin `requesterName`. El detalle suma `canConfirm`
  (sólo `true`) y los mensajes, `kind` `fixed`, `stillHappening` y `recurred` (éste, sin autor). `confirmHelpdeskRequest`
  responde «¿Se arregló?» y «Sigue pasando» se corta en `helpdeskStillHappeningMaxLength` (3.985, el tope del back; fase 6).
  La guarda completa sólo lo que el back deja afuera cuando no aplica:
  `classifies` de los topes (fase 5, sólo en `true`) se lee `false`; sin almacenamiento privado, `maxVideoBytes` y
  `maxRecordingSeconds` se leen 0 y `videoTypes`, `[]`; `video` del detalle, que llega sólo con uno, `null`; y `requesterName` de
  la lista y del detalle, que falta en una cuenta sin nombre, `null` (AB-257 y AB-258). El alta es multipart (`api.upload`) con
  `files` y `videoKey` opcional; el video sube antes directo al Storage con el permiso SAS de `POST api/helpdesk/videos`.
- **«Mis pedidos» y «Actualizar» (SO1 y SO7-A)** (`pages/HelpdeskPage`, `columns`, `components/RequestFilterBar`): la búsqueda,
  `type`, `state`, `scope`, `sort`, `page` y `pageSize` viven en la dirección sin los valores por omisión (`mine`,
  `-createdAtUtc`, página 1). El alcance es una vista, no un filtro. La página consulta `POST api/helpdesk/refresh` al abrirse,
  al abrir un pedido (mandando `{ requestId }` para detectar también si el ticket fue eliminado en Jira) y con «Actualizar»
  (`pending` con «Actualizando…»); si Jira falla, conserva lo guardado y avisa (`helpdesk:refresh`). «Estado» acepta varios (`state` repetido, AB-447) de los seis
  estados, en el orden de la columna (`sending`, `received`, `inProgress`, `resolved`, `failed`, `deleted` en `Badge outline`).
  Mientras haya una fila «Enviando», la lista se relee cada 2 s.
- **El pedido, su video y el borrado (SO6-A, SO32, SO35 y SO72-A)** (`components/RequestPanel`, `components/RequestConversation`,
  `components/RequestReply`): `SidePanelFrame` con `flush` y `useSidePanelNavigation`; el renglón gris suma «Por WhatsApp»
  (`origins.whatsapp`) después del tipo cuando `origin === "whatsapp"`, sin cambiar «Mis pedidos». El primer mensaje muestra la descripción,
  las capturas (`PhotoThumbnail`) y después el video (`VideoThumbnail size="compact"`, sin bajarlo: recuadro con ▶), que abren
  `PhotoViewer` sobre bytes privados (`fetchHelpdeskCapture`, con `<video controls playsInline>` para `video/*`). El video se
  pide sólo en el visor y sale de la caché al cerrarlo (`gcTime: 0`). En `navigationActions` va el tacho
  (`destructive-ghost`, `icon-touch` en el celular) para pedidos propios o con `helpdesk.delete`: habilitado en `resolved` o
  `deleted`, apagado con «Se puede borrar cuando el pedido está cerrado en Jira.» mientras sigue abierto, y con `ConfirmDialog`
  (`pending`) antes de `DELETE api/helpdesk/requests/{id}`; un 404 no es un borrado: relee el pedido y avisa
  `delete.notFound`. «Tu respuesta» va en pedidos propios y se apaga sin ticket o con
  `deleted` («El ticket ya no existe en Jira.»), con su motivo sobre «Responder».
- **«¿Se arregló?» y el pedido «Sistema» (SO61-A y SO62-A, fase 6).** Con `canConfirm`, `components/RequestConfirmation`
  reemplaza «Tu respuesta» por la pregunta, «Sigue pasando» (`outline`) y «Se arregló» (primario). «Sigue pasando» abre ahí la
  caja obligatoria, que corta en 3.985 («Qué sigue pasando», Cancelar y Enviar). El 202 deja el mensaje «· Enviando» y vuelve
  «Tu respuesta»; un 409 relee el detalle y la pregunta se va. Lo escrito vive en `RequestPanel`, por pedido: si la pregunta se
  va sin enviarlo (un 409 o una relectura sin `canConfirm`), pasa a «Tu respuesta» (`initialText`) con el foco, salvo que la
  relectura ya traiga el «Sigue pasando» guardado de un envío incierto; cambiar de pedido lo descarta (AB-262). Si el detalle
  trae otro estado que su fila en una página de la lista a la vista (`type: "active"`), `RequestPanel` relee la lista. Un
  «Sistema» dice «Sistema» en gris en «Pidió» (`columns`) y en el renglón gris (`origins.system`); su primer
  mensaje y «Volvió a pasar» (`kind: "recurred"`) van con `MessageBubble tone="neutral"` (el gris de la página con el texto de
  la página, no el del chat, así un chat oscuro se sigue leyendo) y «Sistema · hh:mm», sin pie, porque
  no llegan `canReply`, `canConfirm` ni `canJoin`. Los textos que escribe el back («Se arregló.», «Sigue pasando. …», «Volvió
  a pasar. …») se muestran tal cual, también en inglés: es lo que le llega al soporte. Textos en `confirm.*`.
- **«Nuevo pedido» (SO30-B, SO31-A, SO34 y SO50-A)** (`pages/NewRequestPage`, `newRequestDraft`, `videoUpload`): pantalla
  propia en `/soporte/nuevo` con migas «Inicio / Soporte / Nuevo pedido», cuatro zonas `Surface` («El pedido», «Capturas»,
  «Video» y «Lo que le llega al soporte») y borrador en memoria por usuario que se conserva al navegar o grabar y se limpia al
  recargar, cancelar o enviar. Con `classifies` en los topes, «Lo que le llega al soporte» suma la fila «Lo ordena» («La IA de
  la app») justo después de «Le llega a»; sin él, no la muestra. Un video por pedido (MP4, MOV o WebM, hasta `maxVideoBytes`):
  «Grabar la pantalla» aparece sólo con `getDisplayMedia` + `MediaRecorder` (no en el celular), usa `shared/lib/screenRecording`
  sin audio y muestra la barra global `ScreenRecordingBar` abajo al centro hasta detener, dejar de compartir o llegar al tope de
  duración o tamaño; al tocar Enviar, `videoUpload` sube el archivo en bloques de 4 MiB con reintento por bloque,
  `If-None-Match: *` en `Put Block List` (su 409 o 412 cuenta como hecho: la clave es de ese permiso) y reanudación si falla o
  vence el SAS.
- **Configuración › Soporte (SO33 y SO63)** (`pages/HelpdeskSettingsPage`): zonas «Video» (`maxVideoMiB` 1–100,
  `maxRecordingMinutes` 1–10), «Pedidos resueltos» (`confirmationDays` 1–90, «días después de resuelto», con su explicación en
  la (i), como los otros números, por la regla «sin leyendas», y «Tiene que ser de 1 a 90.») y «Pedidos cerrados» (`closedRequestRetentionDays` 1–3650), en ese orden; el
  `PUT` exige los cuatro. Lectura fresca al montar, validación por rango en
  `FormField`, guardado atómico con `expectedRevision` que invalida `helpdeskLimitsQueryKey`, y revisión con `ComparisonTable`
  ante 409 (`Helpdesk.Settings.RevisionConflict`) o resultado incierto.
- **Parecidos, sumarse y seguir (SO40-A a SO42)** (`pages/NewRequestPage`, `columns`, `components/RequestPanel`,
  `components/JoinRequestDialog`, `components/RequestConversation`, `components/RequestReply`):
  - la zona «Pedidos parecidos» pide `GET api/helpdesk/requests/similar` con el título asentado (`useSettledValue`, 400 ms), desde
    `helpdeskSimilarMinTitleLength` letras y dentro del tope del título. Es dueña de su error (`errorOwner: "local"`, sin
    reintentos): sin filas o con una falla, no aparece ni avisa. `similarRequestColumns` no ordena ni pagina, y el título abre
    `/soporte/<id>` con el borrador todavía en memoria;
  - un pedido que no está en la lista abre con `navigation.unlisted`: sin ↑ ↓, sin posición y sin flechas del teclado. Con
    `canJoin` y sin poder responder, «A mí también me pasa» va al pie en lugar de «Tu respuesta»;
  - `JoinRequestDialog` toma `supportContext` al abrirse, con el texto opcional hasta `helpdeskReplyMaxLength`. El 202 deja el
    detalle en la caché como seguido (`isFollowing`, `canReply`) con la adhesión «Enviando», relee el pedido y las listas, avisa y
    lleva el foco a «Tu respuesta» (`onCloseAutoFocus`). Un 409 cierra con su motivo; lo incierto deja abierto lo escrito;
  - la conversación nombra a cada persona de la empresa (`authorName`, «Vos» con `isMine` y, sin nombre, «Sin nombre», como
    «Pidió» y el renglón gris: AB-259) y antepone «A mí también me pasa.» a
    la adhesión (`kind: "meToo"`). Quien sigue responde como quien pidió: después de lo incierto, la caja se vacía sólo con una
    respuesta propia.
- **En el celular (SO5, SO8, SO34 y SO43):** desde 320 px sin desplazamiento lateral de la página; controles táctiles de 44 px,
  Cancelar y Enviar del mismo ancho al pie de «Nuevo pedido», sólo «Adjuntar video» (`accept="video/*"`) y el pedido a pantalla
  completa con su miniatura de video. Los parecidos van en filas de 44 px (`DataTable size="touch"`) y su tabla se desplaza
  dentro de la zona, como «Mis pedidos»; «A mí también me pasa» va a todo el ancho y su diálogo ocupa la pantalla. Con SO64,
  «¿Se arregló?» lleva sus dos botones del mismo ancho y de 44 px, y un aviso con acción (como «Reportar el problema») deja el
  texto arriba y la acción abajo a la derecha, de 44 px: es una regla de `index.css` para toda la app.
- **«Reportar el problema» (SO60-A)** (`components/HelpdeskProblemReporter`, montado en el caparazón por `app/routes.tsx`): con
  `helpdesk` instalado y `helpdesk.request`, registra en `shared/lib/reportProblem` qué hace el botón del aviso de error: abrir
  `/soporte/nuevo` con «Problema», el código del aviso y la vuelta a la pantalla del error, en el estado de la navegación y nunca
  en storage. La pantalla y su dirección las toma el aviso al crearse («Soporte» si el error pasó adentro) y el clic lee el
  registro en ese momento; con un borrador a medias, «Nuevo pedido» lo conserva con su tipo y sólo le suma el código y la
  pantalla (AB-262). El estado lleva de quién es el error: el navegador lo conserva, y para otra cuenta no vale (AB-406).
  Lo que el caparazón tenía abierto (un diálogo del menú, «Editar usuario», el cajón) se cierra al llegar,
  porque cambia la pantalla (`layouts/useScreenState`, AB-264). Sin el módulo o sin el permiso no hay registro: ningún aviso lo
  ofrece y el clic de uno abierto no hace nada.
- **Lo que viaja con el pedido** además de lo escrito: la pantalla anterior a Soporte y el último `traceId` (`supportContext`,
  sólo en memoria). Textos en `helpdesk` (`es` y `en`) y enlaces del menú en `common` (`navigation.support`,
  `navigation.helpdeskSettings`).

El refresco de Jira se encola al abrir Soporte o tocar «Actualizar». El aviso `helpdesk.sync` y la lectura breve de estado usan `syncRevision` antes de invalidar lista o detalle. La selección de otra fila lee su detalle. El visor pide permiso de reproducción y reproduce el video por rango del mismo origen; la descarga se solicita al tocar «Descargar».
