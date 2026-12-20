# Carga desde la app: tableros elegidos

Fecha: **2026-10-29**, con las reglas de cómo se arma un formulario (CW12, CW13-A y CW16) agregadas el **2026-10-30**.
Estado al **2026-11-18**: las cinco etapas están programadas en el backend y el front (la 1 el 2026-10-30 y las demás hasta el 2026-11-05, con su fecha en cada sección), también AR1-A, AR2-A y LD1-A a LD3-A. Las reglas vigentes están en
[formularios](../../../ArquitecturaBase/docs/features/formularios.md#carga-desde-la-app--etapa-1-2026-10-30) y el alcance y las
decisiones, en el [plan](../../../ArquitecturaBase/docs/features/formularios.md#carga-desde-la-app--etapa-1-2026-10-30).

Origen: el lienzo provisorio [Cargar formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M). Se armó
aparte porque el [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ) no se abre desde la cuenta de Claude Code;
según el plan, los tableros elegidos pasan a ese lienzo al cerrar la Etapa 1. Como el lienzo es privado y puede cambiar fuera
de Git, este documento congela lo elegido. Las pantallas, la navegación y los textos salen de acá; el alcance, del plan.

## Cómo leer los tableros

- Están dibujados a mano con los tokens de `src/index.css` y la escala de escritorio al 75 %. Cada parte se arma con su pieza
  de `src/shared/ui` (tabla abajo), no copiando el dibujo.
- Los círculos naranjas numerados son notas del tablero, explicadas en la columna de la derecha. No son UI.
- Los datos (Ana Pérez, Marcos Gil, Visita, Lectura, Pedido, LEC-000321) son ficticios.
- CW16 manda sobre el dibujo de las preguntas en CW2: grilla de tres, zonas plegables y la unidad en la etiqueta.

## Los tableros de la Etapa 1

| Tablero | Qué define |
| --- | --- |
| **CW1-B · Desde «Formularios»** (elegida) | «Cargar» al final de cada fila de MF1 para quien tiene «Completar formularios», salvo en los dados de baja. Quien sólo completa ve «Formularios» sin «Por aprobar», «Respuestas», «Última respuesta» ni el segmento de estado; desde la Etapa 2, con «Mis cargas», «Mi última carga» y el nombre que abre su planilla ([lo propio](#lo-propio-etapa-2--2026-11-04)). En el celular, «Cargar» queda al final de la tabla, con su desplazamiento contenido. |
| **CW2-A · En su propia página** (elegida) | «Nueva respuesta» en `/formularios/{id}/cargar`, con el formulario en las migas. «Volver» lleva a «Formularios» o a la planilla, según de dónde vino. Cancelar y Enviar en la banda; en el celular, Enviar fijo al pie. Se valida al enviar: cada error en su pregunta y el foco en la primera; después, en vivo. Salir con algo cargado pide confirmar. Mientras sube, el botón dice «Enviando… 64%». Desde el 2026-11-02 tiene también «Mantener las respuestas para la siguiente» ([AR2-A](#mantener-lo-cargado-en-la-página-ar2-a--2026-11-02)). |
| **CW2-B · En un panel junto a la planilla** (elegida) | «Agregar respuesta» en el encabezado de la planilla abre el panel al costado, como D2, sólo en escritorio; en el celular abre la página. Una columna; al enviar, el aviso dice el número y la planilla se relee con la respuesta marcada. «Mantener las respuestas para la siguiente» conserva todo menos los archivos. «Pantalla completa» pasa lo cargado a la página. |
| **CW3 · Las listas** | Una pregunta de catálogo es siempre una lista con búsqueda en el servidor, de 20 en 20 (R5 de la revisión del 2026-12-12; antes, de 50), con los filtros fijos y por persona de quien carga. Muestra el total, la descripción de cada opción y «Mostrar 20 más». La única opción que dejan los filtros viene elegida. En el celular, la lista ocupa la pantalla, con la búsqueda arriba y «Listo» al pie al elegir varias. Sin el dato de la persona, la página lo dice y Enviar queda apagado con el motivo. |
| **CW4 · Fotos y documentos** | Miniaturas o archivos con «Agregar» y el contador; viajan con el envío, así que quitar no pide confirmación. Tipo, tamaño y cantidad se revisan antes de enviar. En el celular, «Tomar foto» primero y «Quitar» en rojo. Una foto «solo cámara» ofrece sólo «Tomar foto», sin la galería; en la compu se elige el archivo. Las fotos se piden en JPG o PNG (`accept`), así el iPhone convierte las suyas al elegirlas. |
| **CW5 · Después de enviar** | La página muestra «Enviada» con lo que se mandó, el número y el estado, con «Cargar otra», «Volver a Formularios» y «Ver en la planilla» (desde la Etapa 2, también para quien sólo completa, que ve la de lo suyo). Una versión nueva se ofrece con «Pasar a la versión nueva», conservando lo cargado; un formulario dado de baja ya no se carga. Con «Mantener las respuestas para la siguiente» marcada no se muestra: el formulario queda listo para la siguiente ([AR2-A](#mantener-lo-cargado-en-la-página-ar2-a--2026-11-02)). |
| **CW6-A · La planilla de siempre** (elegida) | La respuesta cargada es una fila más: «Cargó» es quien la cargó y «Canal» dice App o WhatsApp, con su filtro rápido, el chip y «Limpiar todo». El detalle dice «Recibida · … · en la app, la cargó Ana Pérez» en el lugar del origen de WhatsApp. El Excel no cambia: el canal ya salía siempre. |

Cómo se arma un formulario (2026-10-30):

| Tablero | Qué define |
| --- | --- |
| CW12 · Cómo se arma un formulario | El autor decide el contenido y la app la forma, con una tabla fija por tipo de pregunta: texto corto con el ancho de su largo máximo, texto largo de 2 a 6 renglones, número y fecha angostos, «Sí \| No» sin nada marcado, hasta cinco opciones cortas en fila (si no, lista desplegable), elegir varias con una casilla por renglón y «Elegí hasta N», catálogo con la lista de CW3 y archivos con CW4. Desde el 2026-11-02, [AR1-A](#dos-anchos-ar1-a--2026-11-02) pone las casillas en columnas y las opciones en fila sin mirar su largo. Desde el 2026-11-22, por decisión del usuario, el «Sí \| No», elegir una y elegir varias van en la pieza única para elegir (`Picker`, DS1-A), como el catálogo. |
| **CW13-A · Unidades en la etiqueta** (elegida) | La unidad la escribe el autor en la etiqueta, «Consumo (kWh)», igual en todos lados; el campo no la muestra adentro. |
| **CW16 · Hasta tres por renglón y zonas plegables** (elegida) | Cada zona es una grilla de tres columnas en escritorio, dos en tableta y una en el celular y en el panel, en el orden del editor; una pregunta que no entra baja de renglón, con una línea entre renglones. Una columna: número, fecha, sí o no, texto corto de hasta 30 y lista desplegable; dos: catálogo, opciones en fila y texto corto de hasta 80; el renglón entero: texto largo, texto corto de más de 80, elegir varias, fotos y documentos. Las zonas se pliegan, arrancan abiertas y, plegadas, dicen cuántas preguntas se respondieron; al enviar, una zona plegada con algo para corregir se abre sola. Desde el 2026-11-02, [AR1-A](#dos-anchos-ar1-a--2026-11-02) deja dos anchos, una columna o el renglón entero, y el panel con sus zonas. Desde el 2026-11-22, elegir varias con opciones propias, en la pieza única para elegir, ocupa una columna. |

Las etapas siguientes, con su tablero en el mismo lienzo, también quedaron programadas: la vista propia de quien sólo completa (Etapa 2, [hecha](#lo-propio-etapa-2--2026-11-04)), corregir
(CW10-A) y anular (CW11-A) en la Etapa 3, las listas dependientes (CW7) en la Etapa 4 y los títulos de sección (CW15-B) en la
Etapa 5 ([hechos](#títulos-de-sección-cw15-b--2026-11-05)).

## Cómo se arma cada pregunta

Reglas elegidas por el usuario el 2026-10-30, con CW16 como referencia y las reglas fijas de CW12. CW16 manda sobre cómo están
dibujadas las preguntas en CW2-A y CW2-B.

1. **Zonas plegables.** Las preguntas van en «Datos», en el orden del editor, y las fotos y los documentos al final, en «Fotos y
   documentos». Cada zona es un `CollapsibleSection`, con la flecha en la banda; todas arrancan abiertas y, plegadas, dicen
   «N de M respondidas». Al enviar con errores, una zona plegada que los tiene se abre sola y el foco va a la primera pregunta
   con error.
2. **Grilla de hasta tres por renglón.** Tres columnas en escritorio, dos en tableta y una en el celular y en el panel de CW2-B.
   Las preguntas no se reordenan: una que no entra baja de renglón, y hay una línea entre cada renglón visible. Los renglones se
   arman con las columnas en uso y el ancho de cada pregunta se recorta a ellas, así en el celular cada pregunta es un renglón.
3. **El ancho sale del tipo; el autor no lo elige.**

   | Ocupa | Tipos de pregunta |
   | --- | --- |
   | Una columna | Número, fecha, sí o no, texto corto con largo máximo de hasta 80, elegir una, elegir varias y elegir de un catálogo (una o varias) |
   | El renglón entero | Texto largo, texto corto de más de 80 o sin largo máximo, foto, documento y el bloque de renglones |

   Son los dos anchos de [AR1-A](#dos-anchos-ar1-a--2026-11-02) (2026-11-02): las dos columnas que tenían el catálogo, las
   opciones en fila y el texto corto de hasta 80 pasaron a una; elegir varias con opciones propias, el 2026-11-22, al pasar a la
   pieza única para elegir. El bloque de renglones (RG2-A, 2026-11-07) es una tabla con
   un ítem por fila donde la zona tiene columnas y un recuadro por ítem en una columna (el panel y el celular), como dice su
   [diseño](renglones-en-formularios.md).

4. **Controles por tipo (CW12, AR1-A y DS1-A).** Número y fecha, angostos: en la página, dentro de su celda y a lo ancho en
   una columna; en el panel, como en CW2-B, salvo en el celular. Desde el 2026-11-22, por decisión del usuario, sí o no,
   elegir una y elegir varias van en la pieza única para elegir (`Picker`), en el orden del editor, con «Elegí una opción»
   mientras no hay nada elegido y 44 px en el celular: sí o no arranca sin valor; elegir una, con cualquier cantidad de
   opciones, ofrece primero «Sin respuesta», que la deja vacía; elegir varias marca sin cerrar la lista hasta su tope, con
   «hasta N» en la etiqueta y en la lista. Antes eran un `SegmentedControl`, hasta cinco opciones en fila y casillas en las
   columnas de la zona. Catálogo, la misma pieza con la búsqueda de CW3; fotos y documentos, como en CW4. El texto largo crece
   de 2 a 6 renglones con su largo máximo.
5. **Unidades en la etiqueta (CW13-A).** «Consumo (kWh)»: sin sufijo dentro del campo ni dato «Unidad» nuevo.
6. **Títulos de sección (CW15-B, desde el 2026-11-05).** Un elemento del editor que no es una pregunta: en la app, una zona
   por título; en WhatsApp, un subtítulo. `entryZones` arma la lista de zonas y la página dibuja la que recibe
   ([detalle](#títulos-de-sección-cw15-b--2026-11-05)).

## Decisiones de diseño

- **Una sola forma de armar las preguntas.** `entryZones` arma las zonas, `entryQuestionSpan` da el ancho por tipo y
  `entryRows`, los renglones con las columnas en uso, sin reordenar. Las columnas salen del ancho de la zona y no del de la
  pantalla (`entryColumns`: tres desde 46 rem, dos desde 30 rem y una debajo), porque en una tableta los paneles del menú
  ocupan parte del ancho: con el panel de Formularios abierto, una tableta tiene lugar para una columna. En una columna de la
  página, número y fecha también van a lo ancho. El panel usa las mismas zonas y controles en una columna, con número y
  fecha angostos salvo en el celular, como en CW2-B. El largo de las
  opciones no cuenta desde AR1-A; el texto largo suma un renglón cada 100 caracteres de largo máximo, entre 2 y 6.
- **Lo cargado vive en su dueño.** El borrador es de la página o del panel: nunca va a la URL, el storage ni la caché de
  consultas. «Pantalla completa» lo pasa en memoria. Repetir un envío con las mismas respuestas conserva su identificador, así
  que un reintento tras un corte devuelve el primer número; cualquier cambio arma otro envío.
- **Los errores se leen donde se corrigen.** Un faltante o un formato marca su pregunta; si una opción se dio de baja entre
  abrir y enviar, su pregunta dice que «Sucursal 4» ya no está disponible; un corte deja un aviso que pide volver a tocar Enviar.
  La versión nueva y la baja llegan como aviso arriba, sin perder lo cargado. Los ítems del bloque de renglones siguen
  mientras siga el bloque, con las respuestas de sus preguntas que siguen con el mismo tipo (RG2-A).
- **«Enviada» se arma con lo enviado.** Lo que la persona cargó y el número, estado y hora del envío, sin pedir la respuesta
  guardada. Las migas llevan a la planilla del formulario; para quien sólo completa, la de lo suyo (Etapa 2).
- **Las migas miden la barra.** En «Nueva respuesta» y en el detalle de una respuesta, con la barra superior de menos de
  40 rem (el celular, o una tableta con un panel del menú abierto) quedan sólo el formulario y la hoja: «Visita / Nueva
  respuesta». Decide el ancho de la barra (`@container` en `Topbar`) y no el de la pantalla, así no quedan segmentos vacíos
  ni la hoja cortada.

## Diferencias con el dibujo

- Los textos de las listas son genéricos («58 opciones», «Ninguna opción coincide con «Oeste».») en lugar del sustantivo del
  tablero («58 sucursales»): el catálogo no guarda cómo se llaman sus opciones.
- Los mensajes de validación son los del tipo de pregunta («Completá esta respuesta.», «Elegí una opción.») y no los propios
  del dibujo («Elegí una sucursal.», «Escribí la lectura.»), que el formulario no tiene.
- Plegada, la banda de «Fotos y documentos» dice las fotos y archivos agregados («1 foto»), como la dibuja CW16; sin archivos,
  «0 de 1 respondidas», como las demás zonas.
- El aviso «Se guardó» del panel sale en la posición común de los avisos y puede tapar un momento el pie del panel.

## Correspondencia con `shared/ui`

| En el tablero | Pieza |
| --- | --- |
| Banda con volver, Cancelar y Enviar | `Page` con `backTo` y `actions` |
| Zonas «Datos» y «Fotos y documentos» | `CollapsibleSection` |
| Número, fecha y texto con etiqueta y ayuda | `FormField` con `Input` o `Textarea` |
| Sí o no, elegir una y elegir varias | `Picker`, con `multiple` para varias (2026-11-22) |
| Lista de catálogo en escritorio | `Autocomplete` con `header`, `status` y `multiple` |
| Lista de catálogo en el celular | `Dialog` a pantalla completa (`placement="right"`) |
| Elegidas de un catálogo | `FilterChip` |
| Fotos y documentos | `Input` de archivo oculto, `Button` e `IconButton` |
| Avisos de versión, baja y dato faltante | `Banner` |
| Se guardó, no se guardó | `notify` |
| Enviar apagado con su motivo | `DisabledReason` |
| Salir o cerrar sin enviar | `ConfirmDialog` con `useUnsavedChangesGuard` |
| Envío con avance | `api.upload` de `shared/api/httpClient` |

## Cierre local de la Etapa 1 — 2026-10-30

CW1-B, CW2-A, CW2-B, CW3, CW4, CW5 y CW6-A están implementadas con las reglas de armado de CW12, CW13-A y CW16. La
verificación final aprobó 3.560/3.560 tests del front en 327 archivos, el lint con 51/51 reglas de diseño, el build sin
advertencias y 775/775 pruebas visuales; las 30 escenas `formEntries` se compararon con sus tableros en es/en a 1440, 390 y
320. Los contratos se calificaron con los 17 cuerpos de `forms-entries-http`, de la corrida conjunta del backend que aprobó
6.548/6.548 tests y exportó las 24 cohortes.

El recorrido en el navegador integrado se hizo sobre el catálogo visual y, con un arnés local que no quedó en el repositorio,
con la API real y PostgreSQL y Azurite de prueba: la búsqueda en un catálogo de 58 sucursales, una foto que viajó con el envío,
«Enviada», la planilla con «Canal: App» y el origen en D2, el panel con «Mantener las respuestas para la siguiente» y quien
sólo completa, en el celular y en inglés. Quedan la cámara de un celular real y pasar los tableros al lienzo del sistema
visual.

## Dos anchos, AR1-A — 2026-11-02

Mirando «Registro de servicio», el usuario preguntó si había que estandarizar los formularios: como son dinámicos, le
daba la sensación de que no iban a quedar todos bien. Ya están estandarizados: el autor decide el contenido y el orden, y la
app decide la forma por el tipo de cada pregunta. Lo que se ajusta es esa regla. En el lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M) (fila «Formularios · armado»), AR0 dibuja tres
formularios con las reglas de hoy (uno largo con muchas preguntas de elegir, uno corto y uno con fotos y documentos) y marca
dónde quedan mal:

- renglones a medias: cuatro de nueve en el largo;
- casillas apiladas en una columna alta;
- preguntas parecidas que caen en fila o en lista desplegable según el largo de sus opciones;
- una sola zona larga;
- el panel sin zonas.

De tres opciones eligió **A**: B dejaba los tres anchos de hoy con las piezas arregladas y C volvía a una columna. Quedó
programada el mismo día; la escena `formEntries` suma a «Visita» una pregunta de elegir varias con siete opciones para
mostrar las casillas en columnas.

- **Dos anchos.** Lo que tiene un solo valor ocupa una columna: número, fecha, sí o no, texto corto de hasta 80, elegir una
  y elegir de un catálogo, de una o de varias. Lo que necesita espacio ocupa el renglón entero: texto largo, texto corto sin
  largo máximo o de más de 80, elegir varias con opciones propias, fotos y documentos. Se van las «dos columnas» de la tabla
  de la regla 3: un catálogo, las opciones en fila y el texto corto de hasta 80 pasan a una. La grilla sigue siendo de tres
  en la compu, dos en la tableta y una en el celular y en el panel, sin reordenar.
- **Casillas en columnas.** Elegir varias reparte sus casillas en tres columnas en la compu, dos en la tableta y en el panel
  y una en el celular, de arriba abajo, con «hasta N» en la etiqueta. Desde el 2026-11-22, por decisión del usuario, va en la
  pieza única para elegir (`Picker multiple`) y ocupa una columna.
- **Opciones en fila, siempre.** Elegir una con hasta cinco opciones las muestra en fila aunque sean largas; las que no
  entran siguen abajo, dentro de su columna. Con más de cinco, una lista desplegable. Deja de contar el largo de cada opción
  (los 20 caracteres de hoy). Desde el 2026-11-22, por decisión del usuario, elegir una va siempre en la pieza única para
  elegir (`Picker`), con cualquier cantidad de opciones, y el «Sí | No» también.
- **El panel con sus zonas.** Junto a la planilla (CW2-B), «Datos» y «Fotos y documentos» se pliegan como en la página, en una
  columna, con las fotos y los documentos al final y no donde los puso el autor. Número y fecha siguen angostos.

Con A, los tres formularios del tablero llenan sus renglones, salvo uno en el de fotos y documentos: la cuarta pregunta de un
valor antes de un texto largo queda sola. Para ordenar un formulario largo están los títulos de sección (CW15-B), programados
en la Etapa 5 (2026-11-05).

## Mantener lo cargado en la página, AR2-A — 2026-11-02

Cargando «Recepción de insumos» desde «Cargar», el usuario no encontró «Mantener las respuestas para la siguiente» en la
página «Nueva respuesta»: sólo estaba en el panel junto a la planilla (CW2-B). Cargó un renglón del remito y no pudo seguir
con los otros con lo mismo. De dos tableros del lienzo provisorio (fila «La carga en la página · mantener lo cargado para la
siguiente»: A la misma casilla que el panel, B «Cargar otra con lo mismo» en «Enviada») eligió **A**. Se suma a AR1-A y quedó
programada el mismo día.

- **La misma casilla que el panel,** con el mismo texto, en la banda de «Nueva respuesta», antes de Cancelar y Enviar. En el
  celular va en el pie fijo, arriba de Enviar.
- **Marcada, el formulario sigue.** Al enviar, el aviso común dice el número («Se guardó REC-000123.») y el formulario queda
  con las respuestas para la siguiente, sin pasar por «Enviada»; el foco vuelve a la primera pregunta. Sin marcar, se ve
  «Enviada», como hoy (CW5).
- **Los archivos no se mantienen,** como en el panel: las fotos y los documentos arrancan vacíos. Los ítems del bloque de
  renglones, sí, en su orden (RG2-A).
- **No se recuerda:** vale mientras se carga. Al volver a entrar, la casilla arranca sin marcar y el formulario, vacío. Cada
  envío arma un pedido nuevo, así que no repite el número del anterior, y salir con algo cargado sigue pidiendo confirmación.
  Programándolo apareció que, con las mismas respuestas mantenidas y sin archivos, el envío siguiente repetía el pedido del
  anterior y recibía su número; ahora un envío que llegó suelta su pedido, en la página y en el panel, y sólo un reintento
  después de un corte lo repite.

## Lo propio, Etapa 2 — 2026-11-04

Quien sólo tiene «Completar formularios» lee lo que cargó, por la app o por WhatsApp, como dibujan **CW6-C** y CW9: la misma
planilla de siempre, recortada a lo suyo. El servidor acota cada lectura, así que una respuesta ajena no se ve ni por su
dirección.

- **«Formularios»** suma «Mis cargas» y «Mi última carga» (número y fecha, sin estado; sin cargas, «Todavía no cargaste»). El
  nombre abre su planilla y «Cargar» sigue al final de la fila. No tiene el segmento de los dados de baja.
- **La planilla** es la de PL1-A y PL2-A, sin la columna «Cargó», sin «Cargó» en «Filtros» y sin «Exportar a Excel», con
  «Agregar respuesta» como siempre: el panel en la compu y la página en el celular.
- **El detalle dice en qué quedó:** los momentos de TL1-A (cuándo llegó y por dónde, «Por WhatsApp» o «En la app», sin su
  nombre; si la rechazaron, el motivo, sin el rol ni quién decidió), la respuesta, las fotos y el PDF. No tiene la pestaña
  Actividad. La pantalla completa, a la que lleva la fila en el celular, muestra los mismos momentos arriba de la respuesta y
  no tiene la sección Actividad.
- **Después de enviar,** «Ver en la planilla» y las migas de «Nueva respuesta» llevan a su planilla.

Diferencias con el dibujo, por elecciones posteriores que valen para toda la app: no hay «42 respuestas tuyas» arriba de la
tabla (PL1-A deja la cantidad al pie, en la paginación); «Más filtros» es «Filtros» (PL1-A); y el detalle se arma con los
momentos de TL1-A, que ponen la fecha a la derecha.

## Listas dependientes, CW7 — 2026-11-04

Una pregunta de catálogo filtra sus opciones por la respuesta de otra pregunta del mismo formulario, como dibuja **CW7** («Una
sucursal según el cliente elegido»), sólo en la app. La regla está en
[formularios](../../../ArquitecturaBase/docs/features/formularios.md#listas-dependientes--etapa-4-2026-11-04).

- **En el editor,** «Qué opciones ve cada persona» suma «Agregar filtro según otra respuesta» después de los otros dos, en la
  banda de la zona. Apagado, su motivo (`DisabledReason`) dice que no hay un campo de catálogo libre con una pregunta anterior
  de su catálogo («Ninguna pregunta anterior de elegir una elige del catálogo de estos campos.»). La condición dice «Según otra
  respuesta» y tiene «Campo» (sólo los de tipo catálogo) y «Respuesta de»: un combo desplegable (`Autocomplete` con `dropdown`)
  con las demás preguntas de catálogo, «Cliente (pregunta 1)», y debajo lo que eligen («Elige de Clientes») o, apagadas, por qué no
  sirven: «Elige de Artículos: otro catálogo», «Elige varias» o «Va después de Sucursal». Plegada, la banda dice «Cliente según la
  respuesta de «Cliente»». La (i) de la zona suma que la respuesta tiene que ser de una pregunta anterior de elegir una del mismo
  catálogo que el campo. «Como si lo recibiera» queda apagado con «Depende de otra respuesta: se prueba cargando el
  formulario.» y no hay línea del máximo por persona.
- **En la app,** la lista espera: apagada, dice en su campo «Elegí primero «Cliente»» (en el celular, en su botón). Con
  el cliente elegido trae sólo sus sucursales y la cuenta lo nombra, «15 opciones de Almacén La Esquina»; elegir otro
  cliente limpia la sucursal. Si al enviar el servidor rechaza una sucursal que ya no corresponde, se marca en su pregunta
  como una opción dada de baja.
- **Al publicar,** el aviso va en «Avisos», con la pregunta como título: «Por WhatsApp, Visita no se puede mandar mientras
  «Sucursal» dependa de «Cliente». En la app se carga igual.» Publicar sigue habilitado.
- **En el chat de WhatsApp,** «Enviar formulario» muestra la tarjeta apagada, con ««Sucursal» depende de otra respuesta: se carga
  desde la app» en lugar de la versión y las preguntas. El asistente no lo ofrece.

Diferencias con el dibujo:

- La cuenta de la lista dice «opciones» y no «sucursales», como las demás listas, porque el catálogo no guarda cómo se llaman sus
  opciones; y la lista apagada nombra la pregunta («Elegí primero «Cliente»») en lugar de «el cliente».
- La insignia «Nuevo» de la condición es una nota del tablero, como sus círculos naranjas.
- El aviso de publicar y la tarjeta del chat siguen los diseños posteriores al tablero: PU1-A, con la pregunta como título del
  aviso, y las tarjetas de «Enviar formulario» con el elegido de otra página primero (LR3-A), en lugar de la lista con búsqueda
  dibujada.
- Las condiciones van en el orden de sus campos, como las demás, y no en el orden en que se agregaron.

Con renglones, de qué renglón sale la respuesta lo decide LD3-A, en
[elegir primero por un campo](#elegir-primero-por-un-campo-ld1-a-a-ld3-a--2026-11-07).

## Corregir y anular, Etapa 3 — 2026-11-05

Lo guardado no se edita: «Corregir» guarda otra respuesta que reemplaza a la anterior con el mismo número (**CW10-A**) y
«Anular» la deja con su número, marcada «Anulada» (**CW11-A**), venga de WhatsApp o de la app. Las acciones aparecen sólo
cuando el servidor dice que esa persona puede cambiarla ahora (`canAmend`): quien la cargó mientras nadie la decidió, o
cualquiera con «Corregir y anular respuestas». La regla está en
[formularios](../../../ArquitecturaBase/docs/features/formularios.md#corregir-y-anular--etapa-3-2026-11-05).

- **Las acciones.** «⋯ Más acciones» va en la fila del título de la vista rápida (D2) y de la pantalla completa (DC1),
  junto a los demás íconos (TL3-A), también en la planilla de lo propio, con «Anular» en rojo. Desde VF1-A (2026-11-22),
  «Corregir» va a la vista: un botón con texto en la banda de DC1 y el lápiz, primero entre los íconos del título, en D2.
  Entre AC1-A (2026-11-11) y VF1-A iba en ⋮, arriba de «Anular».
- **Corregir, en la computadora,** abre el panel «Corregir TEST-000002» donde estaba D2, del ancho del panel de carga, con la
  respuesta como estaba llevada a la versión activa: las mismas zonas y anchos de la carga (AR1-A), y debajo de cada pregunta
  que cambió, en gris, «Antes: 1250,5» («Antes: sin respuesta» si no tenía). El bloque de renglones vuelve con sus ítems en
  orden y sin «Antes» adentro (RG2-A). Los archivos que ya estaban se ven como renglones
  «Ya cargado · 86 KB» con «Quitar», y se suman otros como en la carga, dentro de los mismos topes. Al final, después de una
  línea, «Motivo de la corrección *». Abajo, «Cancelar» y «Guardar corrección», que muestra el avance al subir archivos.
  Cerrar con cambios pregunta «¿Descartar la corrección?»; sin cambios, cierra. Sin motivo, «Escribí el motivo.» y el foco va
  ahí. Las listas de catálogo son las de quien la cargó.
- **Corregir desde DC1 y en el celular** es en el lugar desde VF1-A (2026-11-22, [diseño](respuesta-como-formulario.md)): la
  pantalla completa pasa a la carga con el mismo contenido, sin otra página, y `/formularios/:formId/respuestas/:recordId/corregir`
  lleva a la pantalla completa. En el celular, «Guardar corrección» queda fijo abajo, del tamaño táctil. Si la respuesta ya no
  se puede corregir, lo dice («Esta respuesta ya no se puede corregir.») con «Ver la actual», que la relee y, si otra
  corrección la reemplazó, abre la actual: al abrirla, en el lugar de la corrección; al guardar (la corrigió otra persona, la
  decidieron o la anularon), vuelve a la lectura como estaba, con el aviso arriba (O52).
- **Después de corregir,** el aviso dice «Se corrigió TEST-000002», la planilla se relee y D2 abre la corrección. La fila lleva
  «Corregida» junto al número; el detalle, «Corregida» junto al estado y el momento «Corregida» con «Ana Pérez · «motivo»» y
  «Ver la versión anterior» («… y su PDF» si la anterior tenía uno). Si estaba aprobada, antes va «Aprobada» con quién la
  aprobó y «PDF del …», y después «Por aprobar otra vez» con «el PDF nuevo sale al aprobarla».
- **La versión anterior** se lee en la pantalla completa como estaba, con «Reemplazada» en lugar del estado, «Versión anterior»
  en las migas y el aviso «Versión anterior de TEST-000002: la reemplazó la corrección del …» con «Ver la actual». No tiene
  acciones.
- **Anular** pide confirmar en «¿Anular TEST-000002?», que explica que queda en la planilla como anulada, con su número, deja
  de contar y no sale en el Excel; «Motivo *» es obligatorio y el botón es «Anular respuesta», en rojo. Al anular, el aviso
  dice «Se anuló TEST-000002», D2 se cierra y la fila sale de la planilla; desde DC1 vuelve a la planilla.
- **Ver las anuladas.** «Estado» suma «Anulada» y se muestra siempre: con la aprobación, junto a los demás estados; sin ella,
  sólo con «Anulada». Con ese filtro las anuladas vuelven, con la columna «Estado», y su detalle dice «Anulada» y el momento
  «Anulada» con «Ana Pérez · «motivo»», sin acciones.
- **El Excel** suma «Incluir las anuladas», sin marcar, debajo de las columnas; con un estado elegido no aparece, porque el
  estado ya dice cuáles van.
- **En el chat de WhatsApp,** la tarjeta de la respuesta conserva lo que llegó y suma al pie, en gris y con el ícono de
  información, «Después se corrigió: APL-000124 quedó reemplazada por su corrección» o «Después se anuló APL-000124».

Diferencias con el dibujo:

- El ⋮ tiene «Corregir» y, después de una línea, «Anular» en rojo (AC1-A, 2026-11-11). El tablero dibujó también
  «Descargar el PDF», pero el PDF ya se baja desde los íconos del título (TL3-A) y desde la actividad, así que el menú no
  lo repite.
- El ⋮ va en la fila del título, después de los íconos, y no debajo como en el dibujo (TL3-A).
- El panel de la corrección conserva las zonas «Datos» y «Fotos y documentos» de la carga (AR1-A), con los archivos que ya
  estaban; el tablero sólo dibujó los datos.
- «Anulada» está en el desplegable «Estado» de siempre (PL1-A y PL2-A), en lugar de un «Más filtros».
- Las migas de la versión anterior terminan en «Formularios / Informe de entregas / Versión anterior», sin el número como
  nivel aparte, como las de la pantalla completa: el número está en el título. Las de la página de corrección terminan en
  «Corregir TEST-000002».
- La marca del chat no tiene tablero: es un renglón al pie de la tarjeta que ya existía, que dice qué pasó después con lo
  que llegó.
- El cuadro «Quién puede corregir y anular» y los círculos naranjas son notas del tablero, no pantallas.

## Títulos de sección, CW15-B — 2026-11-05

El autor ordena un formulario largo con títulos entre las preguntas, como dibuja **CW15-B** («Cada sección en su zona»): la app
arma una zona por título y WhatsApp lo muestra como subtítulo. La regla está en
[formularios](../../../ArquitecturaBase/docs/features/formularios.md#títulos-de-sección--etapa-5-2026-11-05).

- **En el editor,** la banda de «Preguntas» suma «Agregar título» antes de «Agregar pregunta»: agrega un título vacío al final
  de la lista y lo abre con el foco en «Título». El título es un renglón más de la lista, sin número, en negrita sobre el tono
  de las bandas y con «Título de sección» debajo, y tiene ↑ ↓, lápiz y tacho como una pregunta. ↑ ↓ lo mueven entre preguntas,
  y una pregunta que lo cruza pasa a la otra sección; el título salta el bloque de renglones entero y nunca queda adentro.
  Quitarlo no pide confirmación. Abierto, edita el título en el idioma del menú, con el original como referencia al traducir;
  sin traducción, el renglón dice «Sin traducir». Las preguntas se numeran sin contar los títulos y, con 40 títulos, «Agregar
  título» se apaga con su motivo.
- **En la vista previa,** cada título es un subtítulo justo arriba de la primera pregunta de su sección, en la pantalla de esa
  pregunta, como en WhatsApp; una sección que empieza con el bloque lo lleva arriba de su primera pantalla.
- **Al publicar,** un título sin preguntas debajo es un problema con el título como nombre y «Ir al título», que lo abre; un
  título sin traducir figura entre lo que le falta a ese idioma («Cierre · el título»).
- **En la app,** la página y el panel abren una zona plegable por título, con el título en su banda y en el orden del editor.
  Lo que va antes del primer título queda en «Datos», y las fotos y los documentos van al final, en «Fotos y documentos», como
  pide AR1-A: una sección de sólo archivos no arma zona.
- **En WhatsApp,** el subtítulo va antes de la primera pregunta de su sección, sin pantallas nuevas.

Diferencias con el dibujo:

- En la lista de preguntas, el tipo va debajo del nombre, como en las preguntas de siempre, y no a la derecha; el renglón del
  título lleva ↑ ↓, lápiz y tacho como una pregunta.
- La primera zona del dibujo se llama «Sucursal y servicio» porque el formulario arranca con ese título; sin un título al principio, lo de
  antes del primero queda en «Datos».

## Elegir primero por un campo, LD1-A a LD3-A — 2026-11-07

El editor y la carga, también en la tabla de ítems, quedaron programados el 2026-11-07, y LD3-A el mismo día, con la Etapa 2
de renglones; por WhatsApp (LD2-A), en el backend el 2026-11-07 y el 2026-11-08. Una pregunta de catálogo pide primero el valor de un campo del mismo catálogo y después lista sólo las opciones
con ese valor, como dibujan
**LD1-A** («Elegir primero por un campo»), **LD2-A** («Las dos listas en la misma pantalla») y, para las listas
dependientes con renglones, **LD3-A** («Cada renglón, con su respuesta»). Están al final del
[lienzo provisorio](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), en las filas «Formularios · un combo que filtra el
siguiente · 1» a «· 3» (versiones 93 y 94). El alcance, los cortes y lo que dio la prueba con Meta están en el
[plan](../../../ArquitecturaBase/docs/features/formularios.md#elegir-primero-por-un-campo--ld1-a-2026-11-07).

- **En el editor,** debajo de «Permitir elegir varias», la casilla «Elegir primero por un campo» (`CheckboxField` con su
  `InfoTip`) y, marcada, «Campo»: un combo con los campos activos del catálogo de texto u opción de un catálogo, de cualquier
  papel. Con «Permitir elegir varias» marcada queda apagada con su motivo, y al revés; un catálogo sin esos campos no la
  muestra. La línea de la pregunta dice «Elegir de un catálogo, primero por Rubro». El resumen de «Qué opciones ve cada
  persona» cuenta por valor: «Todos ven las mismas 125, en 3 valores de «Rubro». El más grande tiene 75: entra en el desplegable
  (200).» El nombre del campo no se pasa a plural («en 3 rubros» no sale de cualquier nombre); con un solo valor, la línea de siempre.
- **En la app,** la pregunta son dos combos: el del campo, con su nombre de etiqueta («Rubro»), y el de la pregunta. El de la
  pregunta espera apagado con «Elegí primero «Rubro»»; con el valor elegido trae sólo sus opciones y la cuenta lo nombra:
  «75 opciones de Limpieza». Si el valor cambia, la opción elegida se limpia, como en CW7. Si queda un solo valor, viene
  elegido, y las opciones sin valor van al final, en «Sin rubro». En la grilla, el par ocupa dos columnas.
- **En los renglones,** el par son dos columnas de la tabla de RG2-A, «Rubro» y la pregunta, y cada renglón elige el suyo; en
  el panel y el celular, los dos combos van en el recuadro del renglón.
- **En WhatsApp,** en la pantalla de la pregunta o del renglón va primero el desplegable del campo y, al elegir, aparece el
  de la pregunta con sólo sus opciones, hasta 200 por valor. Si el valor cambia, WhatsApp limpia la opción elegida. Se probó
  con Meta el 2026-11-07, en la vista oficial y en el celular, con los 331 artículos de ejemplo.
- **Lo que se guarda** es la opción. El valor del campo es un dato de la opción y se ve en «Columnas» de la planilla, como
  los demás campos. Al corregir, el primer combo arranca con el valor de la opción guardada.
- **Listas dependientes con renglones (LD3-A).** «Respuesta de» dice de dónde sale: en una pregunta del bloque, «Elige de
  Rubros · del mismo renglón» o «Elige de Campos · para todos los renglones»; en una pregunta de afuera, las del bloque salen
  apagadas con «Está en el bloque», y publicar frena si una quedó así. En la carga, cada renglón usa la respuesta de su mismo
  renglón, o la de afuera.

Diferencias con el dibujo:

- Donde los tableros dicen «renglón» en un texto de la app («Detalle · renglón 1» en WhatsApp, «Agregar renglón», «4
  renglones»), vale «ítem», como pide RG12-A en [renglones](renglones-en-formularios.md).
- El grupo «Sin rubro» y el orden de los valores no se dibujaron: los fija el plan.
- La (i) de la casilla y los motivos de las dos casillas apagadas no se dibujaron: «No se combina con «Permitir elegir
  varias».» y, en «Permitir elegir varias», «No se combina con «Elegir primero por un campo».». «Campo» ocupa media fila,
  como «Pregunta» y «Tipo».
- En la carga, la lista del campo es un combo con búsqueda, como la de la pregunta, y dice «Elegí una opción» hasta elegir;
  en una sola columna (el panel y el celular) el par va uno debajo del otro.
- Los círculos naranjas y el renglón punteado de WhatsApp («Artículos: aparece al elegir el rubro») son notas del tablero,
  no UI.
