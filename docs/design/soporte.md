# Soporte: los tableros elegidos (SO1, SO2, SO3, SO5, SO6-A, SO7-A y SO8)

Fecha: **2026-11-29**. Una persona de cualquier empresa le cuenta un problema o le pide una mejora al soporte de quien
provee la app, desde una sección «Soporte». Cada pedido termina siendo un ticket en el Jira del proveedor, con la
etiqueta de su empresa. El titular aprobó estos tableros el 2026-11-29. El alcance y las decisiones (JT8 a JT12 y lo
decidido en el diseño) están en [G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29);
esta es su fase 1, «El pedido».

Origen: el lienzo aparte [Soporte](https://claude.ai/artifact/6r6nDpTdQ5MuBwBaFqtUen), tableros `SO1-Pedidos`,
`SO2-Nuevo`, `SO3-Enviado` y `SO5-Celular`. El lienzo es privado y puede cambiar fuera de Git: este documento congela lo
elegido. SO4, el pedido desde el asistente, espera la primera etapa del motor del
[ADR 0034](../../../ArquitecturaBase/docs/decisions/0034-acciones-del-asistente.md). SO6-A, SO7-A y SO8 son la fase 2,
elegidos el 2026-12-02: están en [la fase 2](#la-fase-2-ver-la-respuesta-so6-a-so7-a-y-so8).

| Tablero | Qué define |
| --- | --- |
| **SO1 · Mis pedidos** | La sección en el menú y la lista de pedidos: barra de filtros, tabla, paginado, carga, los dos vacíos, error, sin permiso, «Míos» y «De todos» |
| **SO2 · Nuevo pedido** | El diálogo: tipo, título, descripción, capturas y lo que se envía; vacío, completo, enviando, error y 429 |
| **SO3 · Enviado** | Qué pasa al enviar: Jira contesta, tarda o no se pudo crear el ticket |
| **SO5 · Celular** | La lista y el diálogo a 390 px |

## La sección

- **Menú:** «Soporte» va al pie del menú, antes de Administración y debajo de su línea, con un ícono de ayuda (un círculo
  con un signo de pregunta). Aparece sólo con el módulo prendido (`installedFeatures` trae `helpdesk`) y con el permiso
  de pedir ayuda. Las migas dicen «Inicio / Soporte».
- **Dirección:** `/soporte?search=&type=&state=&scope=&sort=&page=&pageSize=`, con los nombres del backend. Lo que va por
  omisión no va en la dirección: «Míos», el orden por «Enviado», el más reciente primero (`-createdAtUtc`), y la página 1.
  Cambiar la búsqueda, un filtro o el orden vuelve a la página 1; «Limpiar todo» conserva el orden. Como
  `features/users` (`usePagination`, `useFilters`).
- **Permisos:** dos, del [ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md):
  `helpdesk.request` (pedir ayuda: enviar pedidos y ver los propios) y `helpdesk.readall` (ver los pedidos de la
  empresa). Sin el primero, «Soporte» no está en el menú y la dirección muestra la falta de permiso.
- **La banda:** «Soporte» y, a la derecha, «Nuevo pedido».

## Mis pedidos (SO1)

La barra: «Buscar en títulos», «Tipo» (Todos los tipos, Problema, Mejora), «Estado» (Todos los estados y los de abajo),
el alcance y, a la derecha, «Ordenar por». El alcance («Míos» o «De todos») está siempre a la vista para quien puede ver
los pedidos de la empresa, con «Míos» por omisión; sin ese permiso no aparece. Los filtros puestos van como chips debajo
de la barra, con «Limpiar todo».

Una fila por pedido:

| Columna | Qué va en la celda | Orden |
| --- | --- | --- |
| N° | El número del ticket (`SOP-132`); «—» en gris mientras no existe | Por el número (SOP-99 antes que SOP-100), los que no tienen al final |
| Enviado | La fecha y la hora en que se guardó el pedido (`29/11/2026, 11:42`) | Por omisión, el más reciente primero |
| Tipo | «Problema» o «Mejora» | Por el texto |
| Título | El título, cortado con `CellText` si no entra | Por el texto |
| Pidió | El nombre de quien lo pidió; sólo con «De todos» | Por el texto |
| Estado | «Enviando», «Recibido» o «No se pudo enviar», en `Badge` | En ese orden |

En la fase 1 el número no es un enlace: el detalle del pedido es SO6. `SOP` es un ejemplo: va la clave del proyecto de
soporte que fije el despliegue.

**El estado es el del envío.** En la fase 1 la columna dice si el ticket ya existe: «Enviando» (`outline`), «Recibido»
(`success`) o «No se pudo enviar» (`danger`). Los estados del ticket en Jira («En curso», «Resuelto»), que el tablero
muestra como ejemplo, llegan con la fase 2, como dice el mismo SO3.

### Estados

| Estado | Qué se ve |
| --- | --- |
| Cargando | La tabla con su encabezado y el aro en el alto de ocho renglones (ES1-A) |
| Sin pedidos | «Todavía no le pediste nada al soporte» con «Míos» y «Todavía no hay pedidos» con «De todos», con «Nuevo pedido» |
| Sin coincidencias | «Ningún pedido coincide», «Hay N filtros aplicados.» y «Limpiar filtros», como Usuarios |
| Error | «No pudimos cargar los pedidos» con «Reintentar»; la causa y el código van en el aviso de abajo |
| Sin permiso | `ForbiddenPage` con el título «Soporte» (SP1-B) |
| 429 | El aviso de abajo, y «Reintentar» apagado con la espera como motivo, como Documentos recibidos |
| Una fila «Enviando» | La lista vuelve a leer cada pocos segundos mientras haya una, como `useResponseWorkflow`, así el número aparece solo |

## Nuevo pedido (SO2)

El diálogo de siempre, de 32rem: «Nuevo pedido al soporte», con el × arriba a la derecha. De arriba abajo:

1. **Tipo:** la pieza para elegir, con «Problema» y «Mejora»; arranca en «Problema».
2. **Título:** obligatorio, sin placeholder.
3. **La descripción:** «Qué pasó» para un problema y «Qué necesitás» para una mejora; obligatoria, sin placeholder.
4. **Capturas:** «Adjuntar» en el renglón de la etiqueta, a la derecha. Abre el selector de imágenes (PNG y JPG); también
   se puede pegar o soltar una. Cada captura se ve como **miniatura con su ×**, como las fotos de la carga de un
   formulario; quitarla no pregunta, porque nada sube antes de enviar. Lo que no sirve (el tipo, el tamaño, demasiadas)
   se dice debajo del campo; con el tope lleno, «Adjuntar» queda apagado con su motivo.
5. **Lo que se envía,** en `DataList`, siempre a la vista: «Le llega a» (Soporte de la app), «Tu nombre», «Tu correo»,
   «Pantalla», «Versión» y, si hubo uno, «Último error» con su código.

Abajo, Cancelar y Enviar. Los topes de las capturas, los largos del título y la descripción y la versión los manda el
servidor.

- **La pantalla** es la última que abrió la persona antes de entrar a Soporte, que es donde suele estar el problema (en
  el tablero, «Respuestas»). Viaja su nombre y su dirección, sin lo que sigue al «?». Si entró directo, «Soporte».
- **Enviar** está habilitado desde el principio, como toda alta. Se valida al enviar: lo que falta dice «Completá este
  dato.» debajo de su campo. Mientras se envía, `Button pending` con «Enviando…».
- **Si falla:** el diálogo queda abierto con lo cargado.
  - Un 5xx o una falla de red: el aviso de abajo con el texto común de lo incierto, y la lista vuelve a leer: si el
    pedido se guardó, se ve su fila.
  - Un 429: el aviso de abajo, y «Enviar» apagado con la espera como motivo, con la cuenta regresiva.
  - Un 403: el cuerpo del diálogo pasa a «No tenés permiso» (`EmptyState embedded`) y se vuelven a leer los permisos (SP2).
- **El foco:** al abrir, en Tipo; al cerrar, vuelve al botón que lo abrió, o al «Nuevo pedido» de la banda si ese botón
  ya no está (el del vacío desaparece con el primer pedido). Cerrar no pregunta.

## El envío (SO3)

El diálogo se cierra cuando el pedido quedó guardado. El ticket se crea fuera de esa transacción, con una espera corta:

| Jira | Qué se ve |
| --- | --- |
| Contestó en la espera | El aviso de éxito «Enviamos el pedido SOP-132.» y la fila con su número y «Recibido» |
| Tarda | El aviso «Guardamos el pedido. El número aparece en la lista en cuanto llegue.» y la fila con «—» y «Enviando»; se completa sola |
| No se pudo crear | Después de los reintentos, la fila dice «No se pudo enviar». La persona no hace nada: el pedido quedó guardado, quien administra la instalación recibe el aviso y, cuando se arregla, se reenvía solo |

## En el celular (SO5)

- La barra apila la búsqueda y los desplegables, con «Ordenar por» a todo el ancho; los controles miden 44 px.
- La tabla tiene las mismas columnas que en la compu, con la misma fecha y hora, y se desplaza de costado dentro de su
  caja, nunca la página.
- El diálogo ocupa la pantalla (`mobileFullscreen`), con Cancelar y Enviar al pie, los dos del mismo ancho, y «Adjuntar»
  como botón táctil. Lo que se envía dice lo mismo que en la compu.
- Desde 320 px, las mismas piezas que a 390.

## Lo que se fijó al registrar

Lo que el tablero no dice, o lo que las reglas de la app no dejan copiar tal cual. Se resolvió con la opción más simple,
salvo los tres puntos que eligió el titular el 2026-11-29 (marcados abajo):

- **Los tipos son «Problema» y «Mejora»** (elegido): «Pedido» se confundía con la sección («Tipo: Pedido», «Ningún pedido
  coincide»). En Jira, un problema va como «Error» y una mejora como «Tarea» (JT11).
- **Las capturas, en miniatura con su ×** (elegido), como las fotos de la carga: el chip «nombre · tamaño» del tablero
  sería una tercera forma.
- **La pantalla es la anterior a Soporte** (elegido).
- **La carga** usa el aro dentro de la tabla, no renglones esqueleto ([ES1-A](visual-baseline.md#esqueletos-de-carga--2026-11-06)).
- **Sin leyendas** ([regla](visual-baseline.md#leyendas-y-carga--2026-11-01)): el vacío va sin «Contá un problema o pedí
  una mejora…» y la falta de permiso, sin «Tu rol no puede pedir ayuda…» ([SP1-B](visual-baseline.md#la-falta-de-permiso--2026-11-24)).
  Los placeholders con instrucciones («En pocas palabras», «Qué hiciste, qué esperabas y qué pasó») no van: un
  placeholder sólo muestra un ejemplo.
- **El vacío con «De todos»** tiene su propio título: «Todavía no le pediste nada…» deja de ser cierto ahí.
- **Sin coincidencias** muestra los chips y cuántos filtros hay, como Usuarios ([listados](visual-baseline.md#listados-y-filtros)).
- **El código del error** va en el aviso de abajo, no dentro del vacío ([mensajes](../guides/mensajes-y-estados.md)).
- **El orden por omisión** es «Enviado», el más reciente primero, con la flecha en esa columna: el tablero la ponía en
  «N°» ([ordenar](visual-baseline.md#ordenar-por-columnas--2026-11-22)).
- **«Enviando…» no va en «N°»:** la columna dice «—» hasta que exista el ticket y el estado va sólo en «Estado»
  ([un dato por columna](visual-baseline.md#un-dato-por-columna--2026-11-09)).
- **El estado va en `Badge`**, como en Documentos recibidos, no con puntos de color (uno de ellos, azul, no es un token).
- **«Enviar» no se apaga** mientras falta algo y no se atenúa al enviar ([botones y estados](visual-baseline.md#botones-y-estados--2026-10-23)).
- **Los errores del envío** van en el aviso de abajo, no en recuadros rojos dentro del diálogo. Un 5xx es incierto: no
  se dice «no se pudo» ni «probá de nuevo». En el 429, «Enviar» queda apagado con su espera.
- **Lo que se envía** va en `DataList`, no en un renglón gris ([lecturas](visual-baseline.md#lecturas), RF2). Sigue a la
  vista, como pedía la nota del tablero, y suma «Último error» porque también viaja.
- **Sin «Lo vas a ver en «Soporte» con su estado.»** en el aviso: en Soporte la fila ya está a la vista. Vuelve con SO4,
  cuando se pida desde Inicio.
- **En el celular** van todas las columnas, «Estado» y «Ordenar por», y la fecha con su hora: el tablero las recortaba.

## Correspondencia con `shared/ui`

| Parte | Pieza |
| --- | --- |
| Menú y migas | `layouts/navigation.ts`, `Sidebar` (el enlace al pie es nuevo: hoy el pie tiene sólo Administración), `Breadcrumbs`. Falta el ícono de ayuda en `icons.tsx` |
| La banda | `Page` con `actions` y `Button` |
| La barra | `FilterBar`, `SearchInput`, `Picker trigger="button"` (Tipo, Estado y el alcance), `SortMenu` |
| Filtros puestos | `FilterChip` y «Limpiar todo» |
| La tabla | `Surface` con `DataTable` (`sort`, `onSortChange`, `scrollLabel`), `CellText` en Título, `Badge` en Estado, `formatDateTimeInZone` |
| Paginado | `Pagination` |
| Carga, vacíos y error | `DataTable` (`isLoading`, `emptyTitle`, `emptyDescription`, `emptyAction`, `error`, `onRetry`, `retryReason`) |
| Sin permiso | `ForbiddenPage`; en el diálogo, `EmptyState embedded` |
| El diálogo | `Dialog`, `DialogContent` (`mobileFullscreen`), `DialogHeader`, `DialogTitle`, `DialogFooter`, `FormField`, `Picker`, `Input`, `Textarea`, `Button pending` |
| Las capturas | `useFileChoice` con `ImageThumbnails`, `AttachButton` y `FileProblems` (`shared/ui/FileChoice`): las miniaturas de las fotos de la carga, que subieron de Formularios a `shared/ui` (AB-162) |
| Lo que se envía | `DataList` |
| La espera de un 429 | `DisabledReason`, `useCountdown`, `useWaitText` |
| Avisos | `notify` (`success`, `info`, `error`) |
| El foco al cerrar | `useRestoreFocusOnClose`, con el «Nuevo pedido» de la banda como alternativa |

Estado: elegido y registrado el 2026-11-29, antes de programar, y programado con AB-124 (back) y AB-125 (front, 2026-12-02),
con sus escenas en `src/test/visual/helpdesk.spec.ts`. Falta pasar los tableros al lienzo del sistema visual.

## La fase 2: ver la respuesta (SO6-A, SO7-A y SO8)

Fecha: **2026-12-02**. Quien pidió ve en «Soporte» el estado de su pedido en el Jira del proveedor y lo que le contesta
el soporte, y le responde desde ahí. El titular eligió **SO6-A** y **SO7-A** el 2026-12-02. Descartó SO6-B (el pedido
en una pantalla propia) y SO7-B (lo nuevo con la fila en negrita). Las decisiones son JT16 (la consulta a pedido) y JT17
(sin avisos que lleguen solos), de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29), y la
[enmienda del ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md#enmienda-2026-12-02-la-fase-2-ver-la-respuesta).

Origen: el lienzo aparte [Soporte](https://claude.ai/artifact/6r6nDpTdQ5MuBwBaFqtUen), tableros `SO6-Detalle`
(forma A), `SO7-Avisos` (marca A) y `SO8-Celular`. `SO7-Avisos` conserva el nombre del archivo, pero ya no dibuja
avisos.

| Tablero | Qué define |
| --- | --- |
| **SO6-A · El pedido y su conversación** | El panel junto a la lista: el encabezado, la conversación, «Tu respuesta» y sus estados |
| **SO7-A · Lo nuevo y «Actualizar»** | «Mis pedidos» con la consulta a Jira, el punto de lo nuevo, los estados del ticket y el aviso cuando Jira no contesta |
| **SO8 · Celular** | La lista con el punto y el pedido a pantalla completa, a 390 px |

### La consulta a Jira

- La app le pregunta a Jira al entrar a «Soporte» o al abrir un pedido, y con «Actualizar». Lo hace como mucho una vez
  por minuto en cada instalación: dentro de ese minuto, la pantalla usa lo guardado. No hay nada en segundo plano.
- La pantalla muestra enseguida lo guardado y se completa sola cuando Jira contesta: la lista y el panel se actualizan
  donde están, sin moverse.
- Mientras tanto, «Actualizar» queda apagado con el aro y «Actualizando…».
- Si Jira no contesta, todo sigue como estaba. El aviso de abajo dice «No pudimos consultar al soporte: lo que ves puede
  no estar al día.» con el código, como todo error.

### Mis pedidos con lo nuevo (SO7-A)

La banda: «Soporte» y, a la derecha, «Actualizar» y «Nuevo pedido», en ese orden. La barra y el paginado no cambian
(SO1). Una fila por pedido:

| Columna | Qué va en la celda | Orden |
| --- | --- | --- |
| (sin título a la vista; «Novedad» para el lector de pantalla) | Un punto verde si el pedido tiene algo nuevo para quien pidió, que el lector anuncia como «Con novedades»; vacía si no | No ordena: es un ícono |
| N°, Enviado, Tipo, Título y Pidió | Como en SO1 | Como en SO1 |
| Estado | «Enviando», «Recibido», «En curso», «Resuelto» o «No se pudo enviar», en `Badge` | En ese orden |

- **El estado.** «Recibido», «En curso» y «Resuelto» salen de la categoría del estado del ticket en Jira («Por hacer»,
  «En curso» y «Listo»). Los otros dos son los del envío. Van en `Badge`: «Enviando» y «Recibido» en `outline`, «En
  curso» en `secondary`, «Resuelto» en `success` y «No se pudo enviar» en `danger`. El filtro «Estado» suma los nuevos,
  en el mismo orden.
- **Lo nuevo** es de quien pidió: un comentario del soporte o un cambio de estado después de la última vez que abrió el
  pedido. Se borra al abrirlo. Con «De todos», sólo se marcan los propios.
- **Abrir el pedido:** un clic en la fila lo abre en el panel (`/soporte/<id>`, con los filtros, el orden y la página en
  la dirección), y la fila queda marcada, como en «Documentos recibidos». Al cerrar el panel, el foco vuelve a su fila.
- La relectura mientras haya una fila «Enviando» sigue como en SO1.

### El pedido (SO6-A)

Un panel a la derecha de la lista, con el marco del de «Documentos recibidos»: ↑ y ↓ pasan al pedido anterior o al
siguiente de la lista, y × o Escape lo cierran.

- **El encabezado:** el título del pedido con su estado en `Badge`. Debajo, en gris y separados por «·», van el número
  (si ya existe), el tipo, quién pidió (sólo si es otra persona) y la fecha y la hora de envío: «SOP-99 · Problema ·
  30/10/2026, 13:05».
- **La conversación**, con la forma del chat de WhatsApp de la app: el fondo del chat, la fecha de cada día y una
  burbuja por mensaje. Arranca abajo, en lo último.
  - Lo de la persona va a la derecha, en verde, con «Vos · 11:05» debajo, o el nombre de quien pidió si es otra persona.
  - Lo del soporte va a la izquierda, en blanco, con «Soporte · 10:12»: el comentario sin `#cliente`.
  - El primer mensaje es el pedido: la descripción, con sus capturas en miniatura, que abren la captura.
  - Una respuesta que todavía no llegó a Jira suma «· Enviando» después de la hora, y una que falló, «· No se pudo
    enviar» en rojo. Se reintenta sola.
- **«Tu respuesta» y «Responder»,** al pie del panel. La caja de texto lleva su nombre para el lector de pantalla.
  - Admite hasta 4.000 caracteres. Vacía, al responder dice «Completá este dato.» debajo.
  - Mientras se guarda, `Button pending` con «Respondiendo…». Después, la respuesta aparece abajo con «· Enviando».
  - Mientras el pedido está «Enviando» o «No se pudo enviar», la caja y «Responder» están apagados, con el motivo sobre
    el botón: «Vas a poder responder cuando el pedido llegue al soporte.».
  - En un pedido de otra persona («De todos») no aparecen.

| Estado | Qué se ve |
| --- | --- |
| Cargando | El marco con el aro en el lugar de la conversación |
| Error | «No pudimos cargar el pedido» con «Reintentar»; la causa y el código, en el aviso de abajo |
| No existe, o es de otra persona sin el permiso de ver los de la empresa | «No encontramos el pedido» |
| Sin respuestas | Sólo el pedido, sin otro texto |
| El pedido «Enviando» | El pedido con «· Enviando» y la respuesta apagada con su motivo |
| La respuesta «Enviando» o «No se pudo enviar» | Abajo, con su estado después de la hora |
| De otra persona | La conversación sin «Tu respuesta» |
| Actualizando | Lo guardado, con «Actualizando…» en la banda de la lista |
| Jira no contesta | Lo guardado y el aviso de abajo |
| Sin el permiso de pedir ayuda | `ForbiddenPage` con el título «Soporte», como la lista (SP1-B) |

### En el celular (SO8)

- La lista lleva la columna del punto primera. En la banda, «Soporte» y, debajo a la derecha, «Actualizar» y «Nuevo
  pedido».
- El pedido ocupa la pantalla, con el × de 44 px arriba a la derecha. «Tu respuesta» va al pie, con «Responder» a todo
  el ancho.
- Desde 320 px, las mismas piezas.

### Lo que se fijó al registrar la fase 2

- **«Recibido» deja el verde:** pasa de `success` a `outline`, y el verde queda para «Resuelto». «En curso» va en
  `secondary`.
- **El renglón gris del encabezado** es el del panel de «Documentos recibidos» (DOC5-A), no un dato debajo de otro.
- **La columna del punto** no tiene título a la vista ni ordena, porque es un ícono
  ([un dato por columna](visual-baseline.md#un-dato-por-columna--2026-11-09),
  [ordenar](visual-baseline.md#ordenar-por-columnas--2026-11-22)).
- **El motivo de «Responder» apagado** va sobre el control, no al lado
  ([lo apagado](visual-baseline.md#el-motivo-de-lo-apagado--2026-11-09)).
- **Sin texto en una conversación vacía:** el pedido ya está a la vista.
- **Sin «Nuevo» en cada mensaje:** el punto de la lista lleva al pedido, y lo último queda abajo.
- **La respuesta va sin capturas** (G.0), así que no hay «Adjuntar».
- **Sin avisos que lleguen solos** (JT17): el SO7 anterior dibujaba el número en «Soporte», el aviso con la app abierta
  y WhatsApp. No van, y el menú no cambia.

### Correspondencia con `shared/ui` (fase 2)

| Parte | Pieza |
| --- | --- |
| «Actualizar» | `Button` con `pending`, en las `actions` de `Page` |
| La columna del punto | `DataTable`, con una columna de ícono sin `sortable` y con `headerHidden`: «Novedad» sólo para el lector |
| Abrir el pedido | `DataTable` con `onRowClick` y `selectedRowKey`, como «Documentos recibidos»; el título es el enlace del teclado y adonde vuelve el foco |
| El marco del panel | `SidePanelFrame` (`shared/ui`) con `flush`, para que la conversación lo llene, y `useSidePanelNavigation` (`shared/hooks`), que subieron de `features/business-forms` porque una feature no importa otra (AB-182) |
| El estado | `Badge` (`outline`, `secondary`, `success` y `danger`) |
| La conversación | `MessageHistory`, `MessageDateDivider` y `MessageBubble`, ya en `shared/ui`, con «Enviando» y «No se pudo enviar» en la entrega de la burbuja; las capturas del pedido, con `PhotoThumbnail`, `PrivateImage` y `PhotoViewer`, como las fotos de Formularios (`ImageThumbnails` es de las que se eligen, con su ×) |
| La respuesta | `FormField` con la etiqueta fuera de la vista, `Textarea`, `Button pending` y `DisabledReason` sobre «Responder». Va al pie del cuerpo de `SidePanelFrame`, debajo de la conversación y sobre el renglón de la posición («3 de 4», que el tablero no dibuja), no en su `footer`, que es una fila de acciones |
| Cargando, error y no encontrado | `Spinner` y `EmptyState` |
| El aviso cuando Jira no contesta | `notify` (`error`) |

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado con AB-173 (back) y AB-174 (front) el
2026-12-02, con sus escenas en `src/test/visual/helpdesk.spec.ts`, también a 390 y 320 px. En el celular, el × del panel
mide 30 px, como ↑ y ↓, y no los 44 del tablero: se arregla en `SidePanelFrame` (`shared/ui`). Falta pasar los tableros
al lienzo del sistema visual.
