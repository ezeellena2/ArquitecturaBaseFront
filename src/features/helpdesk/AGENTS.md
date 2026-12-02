# Helpdesk: los pedidos al soporte de la app

«Soporte» (`/soporte`, fase 1 «El pedido» y fase 2 «Ver la respuesta»): «Mis pedidos», el pedido en su panel y el diálogo «Nuevo
pedido», iguales a los tableros SO1, SO2, SO3, SO5, SO6-A y SO7-A del [diseño registrado](../../../docs/design/soporte.md). El contrato son los DTO del back, sus
[reglas](../../../../ArquitecturaBase/docs/features/soporte.md) y los cuerpos que exporta a `src/test/fixtures/helpdesk-http`;
las decisiones, el [ADR 0036](../../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md).

## Al modificar

- **Módulo opcional con permiso propio.** «Soporte» va al pie del menú, antes de Administración y debajo de su línea, sólo
  con `helpdesk` en `installedFeatures` y `helpdesk.request` (`layouts/navigation.ts`). La ruta pide el permiso
  (`app/routes.tsx`) y, sin él, muestra `ForbiddenPage` con «Soporte». «De todos» pide además `helpdesk.readall`; el
  servidor vuelve a decidir.
- **El contrato** está en `api/helpdesk.ts`: guards zod estrictos contra los cuerpos exportados (`helpdeskHttpContract`,
  cohorte `helpdesk` de `httpCohort`), sin completar ni normalizar cuerpos. El alta es multipart con los nombres del
  contrato y sube con `api.upload`, como todo envío con archivos.
- **«Mis pedidos» (SO1)** (`pages/HelpdeskPage`, `columns`, `components/RequestFilterBar`): como Usuarios, la búsqueda,
  `type`, `state`, `scope`, `sort`, `page` y `pageSize` viven en la dirección con los nombres del back y sin lo que va por
  omisión (`mine`, `-createdAtUtc`, la página 1). El alcance es una vista, no un filtro: no es un chip, no cuenta para «Hay N
  filtros aplicados.», «Limpiar todo» lo conserva y sólo viaja con `helpdesk.readall`. Mientras haya una fila «Enviando», la
  lista se relee cada 2 s, como el workflow de una respuesta. El aviso de un error es del dueño común de las consultas;
  después de un 429, «Reintentar» espera lo que pidió el servidor.
- **Lo nuevo y «Actualizar» (SO7-A)** (`pages/HelpdeskPage`, `columns`): la página le pregunta a Jira al abrirse y cada vez que
  se abre un pedido, no al cerrarlo (un ref evita la segunda vuelta de StrictMode; el servidor consulta Jira como mucho una vez
  por minuto), y con «Actualizar», que queda `pending` con «Actualizando…» hasta releer la lista y el pedido abierto. Lo
  guardado se ve enseguida, sin esperar la consulta. Si falla, todo queda como estaba y el aviso es de la página
  (`helpdesk:refresh`): el texto del servidor con «Código para reportar» en `Helpdesk.Sync.JiraUnavailable` y el común en lo
  demás; se retira al salir y cuando otra consulta contesta. La primera columna es el punto de la marca, que el lector anuncia
  «Con novedades», sin orden y con «Novedad» sólo para el lector (`headerHidden` de `DataTable`). «Estado» filtra los cinco
  estados en el orden de la columna. Un clic en la fila, o el título (un enlace con `data-request-id`, para el teclado), abre
  `/soporte/<id>` (ruta hija, el mismo permiso) con los filtros, el orden y la página, y `selectedRowKey` marca la fila.
- **El pedido (SO6-A)** (`components/RequestPanel`, `components/RequestConversation`): `SidePanelFrame` con `flush`, montado por
  la página con `useSidePanelNavigation` (↑ ↓ por la lista, también entre páginas; × y Escape cierran y el foco vuelve al título
  de su fila). Lee `GET api/helpdesk/requests/{id}` (`helpdeskRequestQueryKey`), que la consulta a Jira vuelve a leer y que se
  relee cada 2 s mientras el pedido o una respuesta están «Enviando». Un 404 es una respuesta (`null`, «No encontramos el
  pedido», sin aviso); otra falla deja «No pudimos cargar el pedido» con «Reintentar» y su aviso es del dueño común; un 403
  quita la página, como el de la lista. Leer el pedido propio borra su punto de las páginas guardadas, como hace el servidor.
  La conversación es la del chat (`MessageHistory`, un día por `MessageDateDivider`, una `MessageBubble` por mensaje) y arranca
  abajo: primero el pedido, con sus capturas (`PhotoThumbnail` y `PhotoViewer`, bytes privados con `helpdeskCaptureQueryKey`), y
  después los mensajes. Quien pidió va a la derecha («Vos» o su nombre) y el soporte a la izquierda; «Enviando» y «No se pudo
  enviar» van en la entrega de la burbuja. «Tu respuesta» (la parte 2 de AB-185) va en el `footer` del marco.
- **«Nuevo pedido» (SO2)** (`components/NewRequestDialog`): se monta sólo abierto, desde la banda o desde el vacío, con los
  topes de `GET api/helpdesk/limits`; arranca en «Problema» con el foco en Tipo, valida al enviar (y después, mientras se
  corrige) lo obligatorio y los largos del servidor, y las capturas usan la pieza compartida (`useFileChoice`, `FileChoice`).
  «Lo que se envía» es un `DataList`, siempre a la vista. Al guardar relee la lista antes de cerrar: si el «Nuevo pedido» del
  vacío se fue con el primer pedido, el foco vuelve al de la banda. Cerrar no pregunta.
- **El envío (SO3):** un solo dueño del aviso por envío (`helpdesk:new-request`). Con el 202 cierra y avisa: éxito con la
  clave si Jira contestó en la espera, información si el pedido quedó «Enviando». Si falla, el diálogo queda abierto con lo
  escrito: un 400 va a sus campos (`files` en las capturas) y lo demás al aviso; un 5xx o una red cortada son inciertos
  (el texto común, nunca «no se pudo») y releen la lista; un 429 apaga «Enviar» con la espera como motivo; un 403 deja
  «No tenés permiso» en el cuerpo y relee los permisos (SP2).
- **Lo que viaja con el pedido** además de lo que se escribe: la pantalla anterior a Soporte y el último `traceId`, que
  guarda `shared/lib/supportContext` sólo en memoria.
- Textos en el namespace `helpdesk`, en español y en inglés; los del menú, en `common` (`navigation.support`).
