# Soporte: los tableros elegidos (SO1, SO2, SO3, SO5, SO6-A, SO7-A, SO8 y los de las fases 3, 4 y 6)

Fecha: **2026-11-29**. Una persona de cualquier empresa le cuenta un problema o le pide una mejora al soporte de quien
provee la app, desde una sección «Soporte». Cada pedido termina siendo un ticket en el Jira del proveedor, con la
etiqueta de su empresa. El titular aprobó estos tableros el 2026-11-29. El alcance y las decisiones (JT8 a JT12 y lo
decidido en el diseño) están en [G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29);
esta es su fase 1, «El pedido».

Origen: el lienzo aparte [Soporte](https://claude.ai/artifact/6r6nDpTdQ5MuBwBaFqtUen), tableros `SO1-Pedidos`,
`SO2-Nuevo`, `SO3-Enviado` y `SO5-Celular`. El lienzo es privado y puede cambiar fuera de Git: este documento congela lo
elegido. SO4, el pedido desde el asistente, espera la primera etapa del motor del
[ADR 0034](../../../ArquitecturaBase/docs/decisions/0034-acciones-del-asistente.md). SO6-A, SO7-A y SO8 son la fase 2,
elegidos el 2026-12-02: están en [la fase 2](#la-fase-2-ver-la-respuesta-so6-a-so7-a-y-so8). SO30-B, SO31-A y SO32 a
SO35 son la fase 3, elegidos el 2026-12-02: están en [la fase 3](#la-fase-3-video-y-borrar-pedidos-so30-b-so31-a-y-so32-a-so35),
y SO30-B reemplaza el diálogo de SO2 por una pantalla propia. SO40-A, SO41, SO42 y SO43 son la fase 4,
elegidos el 2026-12-02: están en [la fase 4](#la-fase-4-pedidos-parecidos-so40-a-so41-so42-y-so43).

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
| Pidió | El nombre de quien lo pidió; sólo con «De todos» (desde la fase 4, siempre: [SO42](#mis-pedidos-con-los-que-seguís-so42)) | Por el texto |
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

## La fase 3: video y borrar pedidos (SO30-B, SO31-A y SO32 a SO35)

Fecha: **2026-12-02**. Un video por pedido, grabado en el navegador o adjuntado, que llega a Jira como adjunto, y el
borrado de los pedidos cerrados. El titular eligió **SO30-B** y **SO31-A** el 2026-12-02 y aprobó SO32 a SO35. Descartó
SO30-A, el diálogo con zonas (el diálogo de hoy no le convencía, con los datos sueltos sobre blanco), y SO31-B, la barra
en la banda. Las decisiones son JT30 a JT38 de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29) y la
[enmienda del ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md#enmienda-2026-12-02-la-fase-3-video-y-borrar-pedidos).

Origen: el lienzo aparte [Soporte · fase 3: video](https://claude.ai/artifact/91UVP98H4S113iSqaWbY1f), tableros
`SO30-Nuevo` (forma B), `SO31-Grabando` (forma A), `SO32-Pedido`, `SO33-Configuracion`, `SO34-Celular` y `SO35-Borrar`.

| Tablero | Qué define |
| --- | --- |
| **SO30-B · Nuevo pedido** | La pantalla propia, con sus zonas, y el video con sus estados |
| **SO31-A · Grabar la pantalla** | El pedido del navegador, la barra «Grabando» abajo y el corte en el tope |
| **SO32 · El pedido con su video** | El video en el primer mensaje y el visor |
| **SO33 · Configuración › Soporte** | Las zonas «Video» y «Pedidos cerrados», en la página de SO63 (fase 6) |
| **SO34 · Celular** | «Nuevo pedido» y el pedido a 390, sólo con «Adjuntar video» |
| **SO35 · Borrar un pedido** | El tacho, lo apagado, la confirmación y «Eliminado en Jira» |

### Nuevo pedido, una pantalla propia (SO30-B)

Reemplaza el diálogo de SO2, también para el pedido sin video (JT38).

- **La ruta** es `/soporte/nuevo`, y las migas dicen «Inicio / Soporte / Nuevo pedido». La abren tres botones:
  - «Nuevo pedido», en la banda de «Mis pedidos» y en su vacío;
  - «Reportar el problema», en el aviso (JT60), que la llena con «Problema», la pantalla y el código.
- **La banda:** «Nuevo pedido al soporte» y, a la derecha, Cancelar y Enviar.
  - Los dos vuelven a la pantalla de antes: a «Mis pedidos», o a la del aviso.
  - Al enviar sale el aviso de SO3: «Enviamos el pedido SOP-132.» o «Guardamos el pedido…».
- **Las zonas** son `Surface` con su banda, con un renglón por dato y una línea entre renglones, en este orden:
  1. «El pedido»: Tipo, Título y «Qué pasó» o «Qué necesitás», como en SO2.
  2. Los parecidos de la fase 4 (SO40-A), cuando los hay.
  3. «Capturas»: «Adjuntar» en la banda y las miniaturas con su ×, como en SO2.
  4. «Video»: «Grabar la pantalla» y «Adjuntar video» en la banda.
  5. «Lo que le llega al soporte»: el `DataList` de SO2, con «Lo ordena» de la fase 5 (SO50-A).
- **Lo cargado** queda en memoria mientras se graba y al pasar a otra pantalla de la app. Se pierde al recargar.
- **Los errores** van como en SO2, en el aviso de abajo. Sin el permiso de pedir ayuda, se ve `ForbiddenPage` con el
  título «Soporte» (SP1-B).

### La zona «Video»

| Estado | Qué se ve |
| --- | --- |
| Vacío | Sólo la banda, con «Grabar la pantalla» (con el punto rojo) y «Adjuntar video» |
| Con video | La miniatura 16:9 (126 × 70 px a la escala del escritorio), con el primer cuadro, ▶, la duración y su ×. Debajo, el nombre: «Grabación de la pantalla» o el del archivo. Los dos botones, apagados con «Ya hay un video en el pedido.» |
| Pesa más que el tope | Debajo de la banda, en rojo: «El video pesa 140 MB y el tope es de 100 MB.». No se agrega |
| Subiendo | Al tocar Enviar: una barra en la miniatura y «Subiendo el video… 45 %» en Enviar (`Button pending`); después, «Enviando…» |
| No se pudo subir | El aviso de abajo: «No pudimos subir el video.» y «Al volver a enviar, sigue desde donde quedó.». Lo cargado queda |
| Sin almacenamiento privado | La zona no aparece |

- **Un video por pedido,** de hasta el tope de Configuración (SO33), en MP4, MOV o WebM. «Adjuntar video» abre el
  selector de videos (`accept="video/*"`). Quitarlo no pregunta.
- **Sube al tocar Enviar,** antes del alta: pide el permiso, sube en partes y después manda el alta con la clave.

### Grabar la pantalla (SO31-A)

- **Aparece** sólo si el navegador puede grabar (`getDisplayMedia` y `MediaRecorder`), así que no en el celular (JT33).
- **Al tocarlo,** el navegador pregunta qué compartir y ofrece primero la pestaña de la app. Si la persona cancela, todo
  queda como estaba.
- **Mientras graba,** la persona va a la pantalla donde pasa el problema. Abajo al centro, en toda la app, se ve una
  barra oscura con «● Grabando 0:42 de 5:00» y «Detener». No graba audio.
- **Se corta** en cuatro casos: al tocar «Detener», al dejar de compartir desde el navegador, o al llegar al tope de
  duración o de tamaño. Vuelve a «Nuevo pedido» con el video en su zona. Si cortó un tope, el aviso dice «La grabación
  llegó a los 5 minutos.».
- **El formato:** MP4 si el navegador lo graba, y si no WebM.

### El pedido con su video (SO32)

En la conversación (SO6-A), el primer mensaje suma la miniatura del video después de las capturas, con ▶ y la duración.
La miniatura abre el visor de fotos con el video: pausa, la barra de avance, pantalla completa y × para cerrar.

### Configuración › Soporte (SO33)

La página de SO63 (fase 6) pide el permiso «Configuración» y suma dos zonas como las de WhatsApp, cada dato con su (i):

| Zona | Dato | Valores |
| --- | --- | --- |
| Video | Tamaño máximo de un video | MB, de 1 a 100; 100 por omisión |
| Video | Duración máxima de una grabación | Minutos, de 1 a 10; 5 por omisión |
| Pedidos cerrados | Borrar los pedidos cerrados después de | Días, de 1 a 3.650; 90 por omisión |

Un valor fuera de rango marca su cuadro con «Ingresá un número entre 1 y 100.» y no se manda.

### Borrar un pedido (SO35)

- **El tacho** va en el encabezado del pedido (SO6-A), a la izquierda de ↑ ↓ ×, separado por una línea. Para el lector
  dice «Borrar el pedido». Aparece en los pedidos propios y, con «Borrar pedidos de la empresa», en todos.
- **Habilitado** con el pedido «Resuelto» o «Eliminado en Jira». Si no, queda apagado con «Se puede borrar cuando el
  pedido está cerrado en Jira.» (`DisabledReason`).
- **La confirmación,** abierta hasta la respuesta:
  - el título «¿Borrar el pedido SOP-99?»;
  - el texto «Se borran de la app el pedido, sus capturas, su video y la conversación. El ticket sigue en Jira.»;
  - Cancelar y «Borrar», en rojo.
- **Después,** el panel se cierra, la fila sale de la lista y el aviso dice «Borramos el pedido SOP-99.».
- **«Eliminado en Jira»** es un estado más: va en `Badge outline` y último en el filtro «Estado».

### En el celular (SO34)

- «Nuevo pedido» ocupa la pantalla, con las zonas una debajo de otra y Cancelar y Enviar al pie, los dos del mismo
  ancho.
- No tiene «Grabar la pantalla»: «Adjuntar video» abre la galería o la cámara.
- El pedido a pantalla completa (SO8) lleva la miniatura del video en el primer mensaje.

### Lo que se fijó al registrar la fase 3

- **Un video por pedido, sin audio:** lo que pasó se cuenta en «Qué pasó».
- **Sube al enviar, no al elegirlo,** así no sube nada que después se descarte.
- **El navegador ofrece la pestaña de la app,** para no grabar otras ventanas.
- **El motivo de los botones apagados** va sobre ellos (MA1-A), no al lado.

### Correspondencia con `shared/ui` (fase 3)

| Parte | Pieza |
| --- | --- |
| La pantalla y su banda | `Page` con `actions`: Cancelar y Enviar, con `Button pending` |
| Las zonas | `Surface` con el título y las acciones en la banda; `FormField`, `Picker`, `Input` y `Textarea` |
| Las capturas | `useFileChoice`, `ImageThumbnails`, `AttachButton` y `FileProblems`, como en SO2 |
| La miniatura del video | `VideoThumbnail` en `shared/ui/FileChoice`, junto a `ImageThumbnails`: 16:9, con ▶, la duración, la barra de avance y su × |
| La barra «Grabando» | `ScreenRecordingBar` en `layouts/components`, con el estado neutral en `shared/lib/screenRecording`, para que siga al cambiar de pantalla sin que `layouts` importe la feature |
| El visor | `PhotoViewer`, que suma `<video controls playsInline>` sobre bytes privados (`Blob`) |
| Lo apagado y la confirmación | `DisabledReason`, `SidePanelFrame.navigationActions` (con la línea vertical antes de ↑ ↓ × y `icon-touch` en el celular) y `ConfirmDialog` con `pending` |
| El estado | `Badge` (`deleted` en `outline`) |
| Configuración | `/configuracion/soporte` (`HelpdeskSettingsPage`), con el patrón de la de WhatsApp (`ComparisonTable`, revisión y 409) |

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado el 2026-12-03 con AB-226 (back) y AB-227
(front: subtareas AB-237 y AB-239 a AB-243), con sus escenas en `src/test/visual/helpdesk.spec.ts` en es/en a 1440, 390 y
320 px. Falta pasar los tableros al lienzo del sistema visual y hacer la prueba manual contra dev y en un celular real.

### Cómo quedó (fase 3)

- **«Nuevo pedido» en el celular (SO34):** como ahora es una pantalla propia (`/soporte/nuevo`, SO30-B) dentro de
  `AppLayout` y no un diálogo modal, arriba lleva la barra de la app con las migas «Inicio / Soporte / Nuevo pedido» en
  lugar de la × de cierre de un diálogo, y la salida es «Cancelar» en el pie adherido (junto a «Enviar», los dos del mismo
  ancho y de 44 px). «Lo que le llega al soporte» conserva todas sus filas también en el celular, como fijó SO5 en la fase
  1, en vez de resumirlas a dos renglones.
- **Zonas de fases siguientes en SO30-B y SO33:** «Pedidos parecidos» (SO40-A, fase 4), «Lo ordena: La IA de la app»
  (SO50-A, fase 5) y «Pedidos resueltos» en `/configuracion/soporte` (SO63, fase 6) quedan para sus respectivas fases.
- **Miniatura y visor del video (SO30-B, SO32 y SO34):** en «Nuevo pedido», `VideoThumbnail` muestra el primer cuadro y la
  duración cuando el navegador decodifica los metadatos del archivo (o la duración medida al grabar la pantalla); con bytes
  sintéticos de prueba sin pista de video queda el recuadro oscuro (`--color-sidebar`) con el círculo ▶ centrado. En el
  pedido abierto, la miniatura es siempre ese recuadro con ▶, sin el primer cuadro ni la duración: dibujarlos obligaría a
  bajar el video entero, de hasta 100 MB, antes de que alguien toque ▶ (AB-254). `PhotoViewer` pide el video recién al
  mostrarlo, lo conserva mientras el visor sigue abierto y lo suelta al cerrarse. Reproduce los bytes privados leídos con
  `Authorization: Bearer` (`URL.createObjectURL`), porque los tokens viven en memoria y un `<video src>` directo no mandaría
  credenciales.
- **El tacho en el panel (SO35):** va en `SidePanelFrame.navigationActions` con la línea divisoria vertical antes de ↑ ↓ ×
  y mide 44 × 44 px en el celular (`icon-touch`); al pie sigue la posición en la lista («4 de 4») de SO6-A.

## La fase 4: pedidos parecidos (SO40-A, SO41, SO42 y SO43)

Fecha: **2026-12-02**. Mientras alguien escribe un pedido nuevo, «Nuevo pedido» le muestra los pedidos abiertos de su
empresa que se parecen. Si el problema es el mismo, abre ese pedido y toca «A mí también me pasa»: suma un comentario al
ticket que ya existe, en lugar de otro ticket, y sigue el pedido como si fuera suyo. El titular eligió **SO40-A** el
2026-12-02 y descartó SO40-B (elegir el pedido en el mismo diálogo, que dejaba sumarse sin verlo). Las decisiones son
JT40 a JT42 de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29) y la
[enmienda del ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md#enmienda-2026-12-02-la-fase-4-pedidos-parecidos).

Origen: el lienzo aparte [Soporte · fase 4: pedidos parecidos](https://claude.ai/artifact/RWFkVST38aQVqayDkmyP7d),
tableros `SO40-Parecidos` (forma A), `SO41-Sumarse`, `SO42-Seguidos` y `SO43-Celular`.

**Desde la fase 3 (JT38, SO30-B), «Nuevo pedido» es una pantalla propia** (`/soporte/nuevo`): los parecidos son su
zona «Pedidos parecidos», entre «El pedido» y «Capturas», y lo cargado queda en memoria al abrir un parecido y volver.
SO40 los dibujó sobre el diálogo de SO2; donde esta sección dice «el diálogo» de «Nuevo pedido», vale esa pantalla.

| Tablero | Qué define |
| --- | --- |
| **SO40-A · Los parecidos** | La zona de pedidos parecidos en «Nuevo pedido» y cómo se abre cada uno |
| **SO41 · «A mí también me pasa»** | El pedido de un compañero en el panel, el diálogo para sumarse y lo que pasa después |
| **SO42 · Los que seguís** | «Mis pedidos» con los pedidos que se siguen y la columna «Pidió» siempre |
| **SO43 · Celular** | El diálogo con los parecidos y el pedido de un compañero, a 390 px |

### Los parecidos en «Nuevo pedido» (SO40-A)

- **Dónde:** la zona «Pedidos parecidos» de la pantalla «Nuevo pedido», entre «El pedido» y «Capturas» (SO30-B). Aparecen mientras se escribe el
  título, desde 3 letras y con una espera corta. Mientras busca, el aro ocupa su lugar; sin parecidos, la zona no se ve.
- **Cuáles:** hasta 3 pedidos abiertos de la empresa («Recibido» o «En curso»), los más parecidos primero, también los
  propios y los que ya se siguen. Los da `GET api/helpdesk/requests/similar`.
- **La tabla,** sin paginado ni orden:

| Columna | Qué va en la celda |
| --- | --- |
| N° | El número del ticket (`SOP-101`) |
| Título | El título, cortado con `CellText` si no entra. Es el enlace que abre el pedido |
| Estado | «Recibido» (`outline`) o «En curso» (`secondary`), en `Badge` |

- **Abrir uno:** el enlace abre el pedido en el panel de la fase 2 (`/soporte/<id>`). Lo cargado en «Nuevo pedido»
  queda en memoria, como al pasar a otra pantalla (SO30-B).
- El resto de «Nuevo pedido» es el de la fase 3 (SO30-B).

### El pedido de un compañero y sumarse (SO41)

- **El panel** es el de SO6-A, con el pedido entero: el encabezado con quién lo pidió, la descripción con sus capturas y
  la conversación. Si el pedido no está en la lista (no es propio ni se sigue), va sin ↑ ↓ ni la posición.
- **Al pie, en lugar de «Tu respuesta»,** el botón principal «A mí también me pasa», a la derecha. Está en un pedido
  abierto que no es propio ni se sigue, también para quien ve «De todos».
- **El diálogo «A mí también me pasa»** (32rem): «Contá lo tuyo (opcional)», un `Textarea` de hasta 4.000 caracteres, y
  lo que se envía en `DataList`: «Le llega a» (Soporte de la app, en SOP-101), «Tu nombre», «Tu correo», «Pantalla»,
  «Versión» y, si hubo uno, «Último error». Abajo, Cancelar y «Sumarme».
  - Mientras se envía, `Button pending` con «Sumándote…», sin atenuar.
  - Al terminar, el diálogo se cierra y el aviso dice «Te sumaste a SOP-101.». El panel muestra la adhesión al final de
    la conversación, con «· Enviando», y «Tu respuesta» en lugar del botón. La lista vuelve a leer y el pedido aparece en
    «Míos».
  - Un 5xx o una falla de red deja el diálogo abierto con lo escrito y el aviso de abajo con el texto común de lo
    incierto; el pedido vuelve a leer. Un 409 (ya se sumó, o el pedido dejó de estar abierto) cierra el diálogo, dice el
    motivo en el aviso y vuelve a leer el pedido. Un 403, como en SO2.
- **La conversación:** la gente de la empresa a la derecha, en verde, con su nombre debajo («Vos» para uno mismo), y el
  soporte a la izquierda, en blanco, como en SO6. Una adhesión dice «A mí también me pasa.» seguido de lo que se
  escribió.

### Mis pedidos con los que seguís (SO42)

- **«Míos»** trae los propios y los que se siguen; «De todos», como antes.
- **«Pidió» va siempre,** también en «Míos», con el nombre de quien pidió.
- **Lo nuevo** de un pedido que se sigue es de quien lo sigue: el punto aparece con un comentario del soporte o un cambio
  de estado desde la última vez que lo abrió, y se borra al abrirlo, sólo para él.
- Abierto, un pedido que se sigue se ve como uno propio: con ↑ ↓, la posición y «Tu respuesta».

### En el celular (SO43)

- «Nuevo pedido» ocupa la pantalla (SO30-B); la tabla de parecidos lleva las mismas columnas, con filas de 44 px.
- El pedido de un compañero ocupa la pantalla, con «A mí también me pasa» al pie, a todo el ancho.
- Desde 320 px, las mismas piezas.

### Lo que se fijó al registrar la fase 4

- **Sin botón con texto en las filas:** «A mí también me pasa» va en el pedido abierto, no en la tabla de parecidos.
- **La tabla lleva número, título y estado:** el tipo y la fecha no entran en el ancho del diálogo, y el título alcanza
  para reconocer el problema.
- **Sin texto cuando no hay parecidos:** la zona no aparece ([leyendas](visual-baseline.md#leyendas-y-carga--2026-11-01)).
- **«Contá lo tuyo» es opcional:** sumarse vale sin texto.
- **El panel sin ↑ ↓** cuando el pedido no está en la lista: no hay anterior ni siguiente.
- **«Pidió» siempre:** con pedidos que se siguen, «Míos» mezcla los propios y los de otros.
- **Los datos del caso** (pantalla, versión y último error) llegan sólo a Jira, como los del pedido: en la app, la
  adhesión es un mensaje más.

### Correspondencia con `shared/ui` (fase 4)

| Parte | Pieza |
| --- | --- |
| Los parecidos | Una zona `Surface` con su banda, como las de SO30-B, con `DataTable` sin paginado ni orden, con `CellText` y el enlace en Título y `Badge` en Estado; `Spinner` mientras busca |
| Abrir el pedido | El enlace a `/soporte/<id>`; `SidePanelFrame` sin navegación cuando el pedido no está en la lista |
| «A mí también me pasa» | `Button` al pie del cuerpo de `SidePanelFrame`, donde va «Tu respuesta» |
| El diálogo | `Dialog`, `DialogContent` (`mobileFullscreen`), `FormField`, `Textarea`, `DataList` y `Button pending` |
| Los avisos | `notify` (`success`, `error`) |
| La conversación | `MessageBubble`, con el nombre de quien escribió |

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado el 2026-12-04 con AB-189 (back) y AB-205
(front: subtareas AB-206 a AB-210), con sus escenas en `src/test/visual/helpdesk.spec.ts` en es/en: SO40-A a SO42 a 1440 y
SO43 a 390 y 320 px. Faltan la prueba manual contra dev y en un celular real, y pasar los tableros al lienzo del sistema
visual.

### Cómo quedó (fase 4)

- **Los parecidos callan sus fallas (SO40-A):** la búsqueda es dueña de su error y no reintenta; si falla, la zona no
  aparece y no hay aviso, como cuando no hay parecidos. Busca con el título asentado (400 ms) y dentro de su tope.
- **El panel sin ↑ ↓ (SO41)** es `SidePanelFrame` con `navigation.unlisted`: tampoco lleva la posición ni responde a las
  flechas del teclado. Al sumarse, el foco va a «Tu respuesta».
- **Quien sigue responde como quien pidió (SO42):** después de una falla incierta, la caja se vacía sólo si la respuesta
  que llegó es propia (`isMine`), no la de otra persona con el mismo texto.
- **Las filas de 44 px en el celular (SO43)** son `DataTable size="touch"`. El título va en un renglón y, a 390 y 320, la
  tabla se desplaza de costado dentro de su zona, como «Mis pedidos» (SO5), en lugar del «…» del tablero: las celdas de
  `DataTable` no cortan con puntos suspensivos, y cortar el título en renglones (`CellText`) llevaba las filas a 60 y 80 px.
  La página nunca se desplaza de costado. El titular lo confirmó el 2026-12-05.
- **El diálogo «A mí también me pasa» en el celular** ocupa la pantalla (`mobileFullscreen`) con «Sumarme» y Cancelar
  apilados al pie, a todo el ancho y de 44 px, como los demás diálogos a pantalla completa; SO43 no lo dibuja.
- **Una cuenta sin nombre (AB-259):** el back no manda su nombre, y la app dice «Sin nombre» («Unnamed»), el rótulo de
  una persona sin nombre en «Datos de personas»: en «Pidió», en el renglón gris del pedido y debajo de sus mensajes, en
  lugar del nombre de quien pidió. «Vos» sigue para uno mismo.

## La fase 5: la IA en «Lo que se envía» (SO50-A)

Fecha: **2026-12-02**. Al enviar un pedido, la IA de la instalación elige el componente y la prioridad del ticket en el
Jira del proveedor, y la persona nunca ve la clasificación (JT50 a JT53 de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29)). En
pantalla sólo cambia «Nuevo pedido». Origen: el lienzo aparte
[Soporte · fase 5: clasificación](https://claude.ai/artifact/4Xhw4ARzHEovFpvNmmDJxf), tablero SO50, con «Hoy», A y B.

**SO50-A, elegido:** cuando la instalación clasifica (`classifies` en `GET api/helpdesk/limits`), «Lo que se envía» suma
una fila justo después de «Le llega a»:

| Etiqueta | Valor | En inglés |
| --- | --- | --- |
| Lo ordena | La IA de la app | Sorted by · The app's AI |

- Es una fila más del mismo `DataList`, con la etiqueta en gris como las demás, sin ayuda ni leyenda.
- Sin `classifies` (sin IA, o con la IA no disponible), el diálogo queda como en SO2.
- No cambian el envío (SO3) ni la lista. Como el ticket espera a la IA, el número suele llegar después de la espera del
  diálogo y se completa solo, como cuando Jira tarda.
- Descartada **B**, «También lo lee: La IA de la app»: dice lo mismo, pero suena más alarmante.

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado en el front con AB-188 (subtareas AB-200 y
AB-201, 2026-12-04), con sus escenas en `src/test/visual/helpdesk.spec.ts` (escenario `helpdesk-classifies`) en es/en a
1440, 390 y 320 px. El back manda `classifies` desde AB-197 y la cohorte trae su ejemplo, `helpdesk-limits-classifies`
(2026-12-05). Faltan la prueba manual contra dev con la IA prendida y pausada, y pasar el tablero al lienzo del sistema
visual.

### Cómo quedó (fase 5)

- **En la pantalla, no en el diálogo:** SO50 se dibujó sobre el diálogo de SO2; desde la fase 3 «Nuevo pedido» es la
  pantalla de SO30-B, y la fila va en su zona «Lo que le llega al soporte», también en el celular.

## La fase 6: reportar el problema y el cierre (SO60-A, SO61-A, SO62-A, SO63 y SO64)

Fecha: **2026-12-02**. Un error con código ofrece «Reportar el problema»; quien pidió confirma si se arregló o lo
reabre; y una falla que nadie vio llega sola como un pedido «Sistema». El titular eligió **SO60-A**, **SO61-A** y
**SO62-A** el 2026-12-02. Descartó SO60-B (acortar el texto del aviso), SO61-B (escribir lo que sigue pasando en un
diálogo) y SO62-B (los datos de la falla arriba, en una lista de datos). Las decisiones son JT60 a JT65 de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29) y la
[enmienda del ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md#enmienda-2026-12-02-la-fase-6-reportar-el-problema-y-el-cierre).

Origen: el lienzo aparte [Soporte · fase 6: reportar y cerrar](https://claude.ai/artifact/LuxrTCtjNM8AJfAmVcgKf4),
tableros `SO60-Reportar` (forma A), `SO61-Arreglo` (forma A), `SO62-Sistema` (forma A), `SO63-Configuracion` y
`SO64-Celular`, sobre la lista de base `Lista`.

| Tablero | Qué define |
| --- | --- |
| **SO60-A · «Reportar el problema»** | El botón en el aviso que trae código y el diálogo que abre |
| **SO61-A · «¿Se arregló?»** | La pregunta al pie del pedido resuelto, «Sigue pasando» y sus estados |
| **SO62-A · El pedido «Sistema»** | Su fila en «De todos» y su panel |
| **SO63 · Configuración › Soporte** | El plazo para confirmar |
| **SO64 · Celular** | El aviso y la pregunta a 390 px |

### «Reportar el problema» (SO60-A)

- **Dónde:** en el aviso de abajo (`notify`, `error`) cuyo texto trae un código con la forma W3C (`00-…-…-01`). Son el
  5xx de una lectura («Ocurrió un error inesperado. Si el problema continúa, informá el código …») y el guardado
  incierto («No pudimos confirmar… Referencia: …»). Va como la acción del aviso, a la derecha del texto y antes del ×.
  El texto no cambia.
- **Dónde no:** sin código (sin conexión o «El servicio no responde»), en el error de una regla (el que trae su
  `detail`), en «No se pudo cargar la pantalla», sin Soporte prendido o sin `helpdesk.request`. Tampoco en el aviso del
  envío de «Nuevo pedido»: ese error es del propio Soporte.
- **El aviso con el botón** queda hasta que se cierra, como todo aviso con acción, en vez de irse a los 10 s.
- **Al tocarlo,** se cierra el aviso y la app lleva a «Nuevo pedido», que desde la fase 3 es una pantalla propia
  (JT38, SO30-B), con «Problema», el título y «Qué pasó» vacíos. En «Lo que se envía», «Pantalla» es la del error (en
  el tablero, «Respuestas») y «Último error», el código de ese aviso. Al cancelar o enviar, vuelve a la pantalla del
  error. SO60 dibujaba el diálogo encima de la pantalla: lo reemplazó JT38.
- **El envío,** sus errores y el aviso de éxito, como SO2 y SO3.

### «¿Se arregló?» (SO61-A)

- **Cuándo:** en el panel de un pedido «Resuelto», para quien lo pidió y sólo en un «Problema», mientras no contestó
  desde que se resolvió y no venció el plazo de SO63. Lo dice el servidor: el panel no calcula fechas.
- **Dónde:** al pie del panel, en el lugar de «Tu respuesta»: «¿Se arregló?» a la izquierda y, a la derecha, «Sigue
  pasando» (`outline`) y «Se arregló» (primario).
- **«Se arregló»** manda «Se arregló.» como un mensaje de quien pidió. Aparece abajo con «· Enviando» hasta que llega a
  Jira, y vuelve «Tu respuesta». El pedido sigue «Resuelto».
- **«Sigue pasando»** cambia el pie, ahí mismo, por «Qué sigue pasando» (la etiqueta a la vista), la caja de texto con
  el foco, «Cancelar» y «Enviar». Es obligatorio («Completá este dato.») y admite hasta 4.000 caracteres. Al enviar, el
  mensaje «Sigue pasando. …» aparece abajo con «· Enviando» y vuelve «Tu respuesta». Cuando Jira lo confirma, el pedido
  pasa a «Recibido», en el panel y en su fila. «Cancelar» vuelve a la pregunta.

| Estado | Qué se ve |
| --- | --- |
| Resuelto, sin contestar | La pregunta con sus dos botones |
| Escribiendo lo que sigue pasando | La etiqueta, la caja, «Cancelar» y «Enviar» |
| Enviando | El mensaje con «· Enviando» y «Tu respuesta» |
| Reabierto | «Recibido» en el encabezado y en la fila |
| Se arregló | El mensaje «Se arregló.» y «Tu respuesta» |
| Venció el plazo | «Tu respuesta», sin la pregunta |
| Una mejora resuelta | «Tu respuesta», sin la pregunta |

### El pedido «Sistema» (SO62-A)

- **En la lista,** sólo con «De todos»: «Sistema» en «Pidió», en gris, y el título «Falla en ‹dónde›: ‹tipo›». No
  lleva el punto de lo nuevo, porque nadie lo pidió.
- **El panel:** el encabezado de siempre, con «Sistema» en el renglón gris («SOP-140 · Problema · Sistema ·
  02/12/2026, 03:14»). El primer mensaje va a la derecha y en gris, con un renglón para «Dónde», «Falla», «Código» y
  «Versión», y «Sistema · 03:14» debajo. Lo del soporte va a la izquierda, como siempre.
- **Si vuelve a pasar** después de «Resuelto», suma a la derecha «Volvió a pasar. Código: …» y el pedido pasa a
  «Recibido».
- **Sin «Tu respuesta» ni «¿Se arregló?»,** porque nadie lo pidió.

### Configuración › Soporte (SO63)

- Una página del módulo, `/configuracion/soporte`, como las de WhatsApp y Formularios: «Soporte» en el menú de
  Administración, con `settings.manage` y sólo con el módulo prendido. Las migas dicen «Inicio / Configuración /
  Soporte».
- La banda: «Soporte», con «Descartar» y «Guardar cambios», apagados mientras no hay cambios.
- Una zona, «Pedidos resueltos», con «Esperar la confirmación», el número (7 por omisión) y «días después de resuelto».
  Debajo, en gris: «De 1 a 90 días. Pasado el plazo, «¿Se arregló?» deja de aparecer y el pedido queda como
  arreglado.». Fuera del rango, «Tiene que ser de 1 a 90.» en rojo.
- Guardar, el 409 y «Revisar cambios», como en la configuración de Formularios.

### En el celular (SO64)

- El aviso ocupa el ancho, con el texto arriba y «Reportar el problema» abajo a la derecha, de 44 px.
- En el pedido a pantalla completa, «¿Se arregló?» va al pie, con los dos botones del mismo ancho y de 44 px.
- Desde 320 px, las mismas piezas.

### Lo que se fijó al registrar la fase 6

- **El texto del aviso no cambia** (SO60-A): sirve igual en una instalación sin Soporte.
- **La pantalla es la del error,** la anterior a «Nuevo pedido», como en cualquier pedido.
- **«Se arregló» es el botón principal,** porque es lo que se espera después de una corrección.
- **Lo que sigue pasando es obligatorio:** sin eso, el soporte no sabe qué mirar.
- **«Se arregló.» y «Sigue pasando. …» se ven como mensajes** de quien pidió: lo que se ve es lo que le llega al
  soporte.
- **El gris del mensaje «Sistema»** lo distingue del verde de una persona.
- **Sin leyendas:** ni un recorrido guiado, ni una guía, ni un texto que explique la pregunta (JT65).

### Correspondencia con `shared/ui` (fase 6)

| Parte | Pieza |
| --- | --- |
| El botón del aviso | `notify` con `action`. Un registro en `shared/lib`, como `supportContext`, que Soporte llena cuando está prendido y la persona puede pedir ayuda: así `shared` no importa la feature |
| Ir a «Nuevo pedido» desde el aviso | La navegación a la pantalla «Nuevo pedido» de la fase 3, con el tipo y el código del aviso, y la vuelta a la pantalla del error |
| La pregunta y sus botones | `Button` (`outline` y el primario), al pie del cuerpo de `SidePanelFrame`, donde va «Tu respuesta» |
| Lo que sigue pasando | `FormField` con la etiqueta a la vista, `Textarea` y `Button pending` |
| El pedido «Sistema» | `MessageBubble` del lado de quien pidió, con un tono gris (si la pieza no lo tiene, se suma) |
| Configuración › Soporte | Las piezas de la página de Formularios: `Page`, `Surface`, `Input type="number"`, `DisabledReason` y «Revisar cambios» |

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado el 2026-12-05 con AB-211 (back: subtareas
AB-213 a AB-219) y AB-212 (front: subtareas AB-220 a AB-225), con sus escenas en `src/test/visual/helpdesk.spec.ts` en
es/en a 1440, 390 y 320 px. Faltan la prueba manual contra dev (antes, la cuenta del soporte necesita «Transicionar
incidencias» en `SOP`) y en un celular real, y pasar los tableros al lienzo del sistema visual.

### Cómo quedó (fase 6)

- **Los textos que escribe el back se muestran tal cual,** también en inglés: «Se arregló.», «Sigue pasando. …»,
  «Volvió a pasar. Código: …» y el título y la descripción de un «Sistema» («Falla en …», con sus renglones «Dónde»,
  «Falla», «Código» y «Versión»). Es lo que le llega al soporte.
- **«Sigue pasando» corta en 3.985 caracteres,** el tope del back (con «Sigue pasando. » adelante entra en los 4.000 de una
  respuesta), y no en los 4.000 que decía el diseño.
- **«Se arregló» dice «Enviando…»,** con su aro, mientras espera la respuesta, como «Enviar» en «Sigue pasando» (LC1-A).
- **El gris del «Sistema»** (`MessageBubble tone="neutral"`, `--color-message-neutral`) sigue a `--color-surface-muted`, que
  la apariencia por empresa cambia con su pieza `mutedSurface`, y su texto es el de la página (`--color-message-neutral-content`,
  la pieza `text`), no el del chat: lo cubre el par `text` sobre `mutedSurface` que Apariencia ya controla, y un chat oscuro,
  con su texto claro, se sigue pudiendo guardar (AB-262).
- **«Reportar el problema»** lleva el estilo aprobado de la acción de un aviso (AV1-A, relleno oscuro), no el contorno que
  dibujó SO60-A.
- **«Reportar el problema» con un borrador a medias** (AB-262): si «Nuevo pedido» ya tiene algo escrito o adjunto, el
  borrador se conserva tal cual, sin cambiarle el tipo, y sólo se le suman el código y la pantalla del error, así no se
  pierde lo escrito. Sin borrador, como SO60-A: «Problema», con el título y el texto vacíos.
- **El código se busca sólo en el mensaje del aviso:** uno que viene en la descripción, como el de una regla debajo de su
  detalle, no ofrece el botón.
- **El aviso con una acción en el celular (SO64):** por debajo de 640 px, el texto va arriba, junto al ícono y la ×, y la
  acción abajo a la derecha, de 44 px. Es la regla de `src/index.css` para todo aviso con acción, no sólo para «Reportar el
  problema».
- **Configuración › Soporte (SO63):** «Pedidos resueltos» va entre «Video» y «Pedidos cerrados», en el orden en que vive un
  pedido, con la etiqueta arriba del cuadro como las otras zonas de la página. Su mensaje es «Tiene que ser de 1 a 90.», como
  lo dibujó SO63; los números de la fase 3 dicen «Ingresá un número entre …». En el menú, «Soporte» va después de
  «Formularios» y antes de «Consumo», que sigue último (CO1-B), como lo muestra SO63.
- **La explicación de «Esperar la confirmación» va en su (i)** (el rango y qué pasa al vencer el plazo), como la de los
  números de la fase 3, y no en gris debajo del cuadro: lo decidió el titular el 2026-12-05 por la regla «sin leyendas»
  (AB-262), y se aparta de SO63.

## La fase 7: pedidos por WhatsApp (SO70, SO71-A y SO72-A)

Fecha: **2026-12-02**. Una persona le pide ayuda al soporte por el WhatsApp de su empresa, con un audio, una foto o un
texto, y lo confirma en el chat (JT70 a JT74 de
[G.0](../../../ArquitecturaBase/docs/plans/integraciones/estudio-2026-10-22.md#g0-el-soporte-de-la-app-2026-11-29) y la
[enmienda del ADR 0036](../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md#enmienda-2026-12-02-la-fase-7-pedidos-por-whatsapp)).
El titular eligió **SO71-A** y **SO72-A** el 2026-12-02. Descartó SO71-B (el caso primero entre los casos propios) y
SO72-B (una columna «Desde» en «Mis pedidos»).

Origen: el lienzo aparte [Soporte · fase 7: WhatsApp](https://claude.ai/artifact/A194PUxaCD9ZVJd5UeBvGS), tableros
`SO70-Conversacion`, `SO71-Casos` (forma A) y `SO72-Pedido` (forma A).

| Tablero | Qué define |
| --- | --- |
| **SO70 · La conversación** | Lo que ve la persona en WhatsApp: el pedido propuesto con «Crear pedido» y «Cambiar algo», la pregunta del dato que falta, la respuesta con el número y los textos de lo que no sale. Son textos del asistente: los programa el back |
| **SO71-A · El caso en «Asistente»** | La sección «De Soporte» en la pestaña «Casos» y «Pedir al soporte» en «Qué hacer» |
| **SO72-A · El pedido en la app** | «Por WhatsApp» en el renglón gris del pedido |

### El caso en «Asistente» (SO71-A)

- **La sección «De Soporte · 1»** va entre «De los formularios» y «Siempre al final», sólo con Soporte instalado. Su
  fila lleva el candado de lo fijo, «Cuenta un problema con la app o pide una mejora.» y «Cualquier entrada → Pedir al
  soporte», y a la derecha «Activo». No se edita, no se mueve y no se quita. «Activo» se guarda con «Guardar», como los
  demás casos, y el caso suma en la cuenta de la pestaña.
- **«Pedir al soporte»** es la última opción de «Qué hacer» al armar un caso propio, sólo con Soporte instalado. No
  lleva campos.
- El chip de la acción lleva el ícono de Soporte del menú.

### El pedido en la app (SO72-A)

- Un pedido que llegó por WhatsApp suma «Por WhatsApp» al renglón gris del panel, después del tipo: «SOP-133 ·
  Problema · Por WhatsApp · 02/12/2026, 10:05». «Mis pedidos» no cambia.
- Lo demás es lo de cualquier pedido: la conversación arranca con lo que pasó y sus fotos, y se responde desde la app.

### Lo que se fijó al registrar la fase 7

- **Sin leyendas:** el caso fijo no explica que viene con Soporte; lo dice el candado, con su nombre para el lector.
- **El origen** llega en el detalle del pedido (`origin`, `whatsapp`) y se omite cuando es de la app, como `hasNews`, así
  el front de hoy no se rompe.
- **El caso de Soporte** llega en la lectura del agente sólo con Soporte instalado, con su «Cuándo» en el idioma de quien
  lee y si está activo; el `PUT` del agente guarda sólo si está activo.

| Parte | Pieza |
| --- | --- |
| La sección y su fila | Las de «De los formularios» en la pestaña «Casos» (`AssistantCasesTab`), con el candado de «Cualquier otra cosa» y el `Checkbox` de «Activo» |
| «Pedir al soporte» en «Qué hacer» | El `Picker` de acciones del editor del caso, con `HelpIcon` de `shared/ui/icons` |
| «Por WhatsApp» | `RequestPanel` en el renglón gris (`subtitle`) de `SidePanelFrame` |

Estado: elegido y registrado el 2026-12-02, antes de programar, y programado con AB-236 (back, 2026-12-03) y AB-238
(front: subtareas AB-251 y AB-252, 2026-12-04), con sus escenas en `src/test/visual/assistantAgent.spec.ts` y
`src/test/visual/helpdesk.spec.ts` en es/en a 1440, 390 y 320 px. Faltan pasar los tableros al lienzo del sistema
visual, la calificación con el modelo real y la prueba manual en WhatsApp.

### Cómo quedó (fase 7)

- **El encabezado del pedido (SO72-A):** conserva el tacho en `SidePanelFrame.navigationActions` antes de ↑ ↓ × (apagado
  con su motivo mientras el pedido sigue abierto) y la posición al pie («2 de 4»), que sumaron las fases 2 y 3 (SO6-A y
  SO35) sobre la base sin tacho con que se dibujó SO72-A. «Por WhatsApp» (`Via WhatsApp` en inglés) va después del tipo y
  antes de quién pidió (cuando se abre un pedido ajeno en «De todos») y de la fecha; «Mis pedidos» conserva sus seis
  columnas.
- **«Pedir al soporte» en «Asistente › Casos» (SO71-A):** usa `HelpIcon` de `shared/ui/icons`, sin que `features/whatsapp`
  importe `features/helpdesk`.
