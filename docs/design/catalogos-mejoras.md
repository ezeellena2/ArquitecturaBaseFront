# Mejoras de catálogos: tableros elegidos

Fecha: **2026-10-21**. **Elegidos CA1-A y CA2–CA6** de la versión 102 del lienzo; la 110 suma el ajuste de claridad de
la vista previa (abajo). E1 implementado y verificado localmente, con code review cerrado; el piloto real se reúne con E2 después de su review.

Origen: la sección «Catálogos» de la página «Formularios por WhatsApp» del Artifact
[Sistema visual — ArquitecturaBase](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ). Como el Artifact es privado
y puede cambiar fuera de Git, este documento y sus capturas congelan lo elegido. El alcance y las decisiones están en las
[reglas vigentes](../../../ArquitecturaBase/docs/features/formularios.md#catálogos-base-de-la-etapa-e1--2026-10-21); las pantallas, los textos y
los estados salen de acá. Para recorrerlo tocando, el [prototipo navegable](https://claude.ai/artifact/2noVifPc2MX33UnNvT2jhY)
tiene siete recorridos en su sección «Catálogos».

## Los tableros

CA1 tenía dos conceptos de dónde viven las acciones nuevas: A, todo a la vista; B, un menú «Cargar de una vez» y una
vista de planilla. **Se eligió CA1-A**; B queda en el lienzo como la alternativa que no se eligió. CA2–CA6 valen para el
concepto elegido.

| Captura | Qué define |
| --- | --- |
| [CA1-A · Todo a la vista](evidence/catalogos-mejoras/ca1-a-todo-a-la-vista.png) | **Elegido el 2026-10-21.** El editor de un catálogo escrito a mano. Agregar opción y el lápiz, que abre la opción entera debajo de su fila, quedan como hoy. En la barra de Opciones, a la vista: Pegar desde Excel, Importar, Exportar y «⋯» (descargar la plantilla, ordenar de la A a la Z, que se aplica al guardar, y generar los códigos que faltan desde el texto). En pantallas anchas la tabla se edita en el lugar: el texto cuenta hasta 30 y avisa si se repite; un código repetido no deja guardar y dice dónde está el otro. En la opción abierta, «Generar desde el texto» queda en su lugar y se apaga si ya hay código o mientras se guarda, sin aparecer ni desaparecer al escribirlo ni al guardar (2026-10-23). Una casilla por fila y otra para las de la página: la barra da de baja o reactiva las elegidas, solo de esa página; los cambios grandes se hacen exportando e importando. Al costado, «Así lo ve el empleado», con lo que se está editando: por defecto, el campo cerrado, con «Elegí una opción»; al tocarlo, la lista con los círculos de una sola opción, que se cierra al elegir o con «Volver», y el campo muestra lo elegido. Arriba, «Una opción / Varias»: lo decide cada pregunta del formulario. En la cabecera, «Usado en N formularios», solo el número, y el estado del catálogo; desde el 2026-10-23, sin «Cambios sin guardar»: Guardar habilitado ya dice que hay cambios; se apaga sin cambios, mientras guarda y con una revisión pendiente, y sin permiso para editar no aparece. Un error no lo apaga: al intentar guardar no se envía nada, se marcan los vacíos y se abre la primera opción con un problema, con el foco en lo marcado. Tras un conflicto, «Revisar» va en el encabezado de «Revisión del catálogo». En un catálogo nuevo, pegar, importar y exportar aparecen apagados; desde el 2026-10-23 el motivo aparece al pasar el mouse o con el foco y lo lee el lector de pantalla, sin texto debajo de los botones, y en el menú «⋯» sigue dentro del ítem. En el celular no hay tabla editable: se edita por opción, y pegar, importar y exportar están en «⋯». Exportar y la plantilla piden «Ver catálogos»; lo demás, «Administrar catálogos». |
| [CA2 · Importar y pegar](evidence/catalogos-mejoras/ca2-importar-y-pegar.png) | **Elegido el 2026-10-21.** Pegar desde Excel e importar un archivo son el mismo recorrido, en tres pasos: el archivo, hecho con la plantilla del catálogo (una columna por campo, si es obligatoria y una fila de ejemplo), o las filas pegadas; revisar; y aplicar. La revisión dice cuántas filas leyó y muestra, en pestañas, las altas, los cambios, las bajas y las filas con errores, por fila y columna («Fila 37 · Código: repetido»); las filas con errores no entran. Lo que no viene en la planilla se da de baja, no se borra, y vuelve si aparece en otra. Piden confirmar una planilla vacía, una que daría de baja una parte grande o una con muchos errores; la misma planilla no se aplica dos veces. Si otra persona guardó mientras se revisaba (409), se revisa de nuevo. Solo sobre un catálogo guardado y sin cambios pendientes. Exportar baja todas las opciones, activas y dadas de baja, con las columnas de la plantilla. |
| [CA3 · Tipo de valor](evidence/catalogos-mejoras/ca3-tipo-de-valor.png) | **Elegido el 2026-10-21.** El tipo de valor se elige al crear un catálogo escrito a mano (texto por defecto, entero, decimal o fecha) y no se cambia; los de la base son siempre de texto. Un catálogo tipado suma la columna «Valor», obligatoria y validada al escribir, al pegar y al importar; el código sigue siendo la identidad. El editor de formularios muestra el tipo del catálogo. La respuesta guarda el texto, el valor y su tipo: el Excel suma una columna con el valor, como número, y el PDF lo muestra junto al texto. CA3 se dibujó sobre la lista de hoy; con CA1-A, la columna Valor va en la tabla que se edita en el lugar. Desde el 2026-10-23 (decisión del usuario), la sección «El catálogo» tiene sólo Nombre y Descripción, que es opcional; el origen y el tipo van como una línea de sólo lectura arriba de Nombre («Escritas a mano · Texto»), sin caja ni explicación de que no se cambian. |
| [CA4 · Elegir varias](evidence/catalogos-mejoras/ca4-elegir-varias.png) | **Elegido el 2026-10-21.** «Elegir de un catálogo» y «Elegir una opción» suman «Permitir elegir varias», con mínimo (1 si es obligatoria) y máximo (hasta 20); por dentro es otro tipo de pregunta. Activarlo en una pregunta publicada crea una pregunta nueva, como cambiar de catálogo, y se avisa antes. WhatsApp muestra hasta 20 opciones en una pregunta de varias (200 en una de una sola): la comprobación de publicar lo frena y dice qué hacer, filtrar por persona o esperar la búsqueda en vivo; con un catálogo de la base, el envío se bloquea con un aviso si a una persona le tocarían más. La lista de preguntas dice «varias, hasta 3» y la vista previa muestra casillas, con «Elegí hasta 3». En el primer corte, sin prellenado del asistente. |
| [CA5 · Las respuestas con varias](evidence/catalogos-mejoras/ca5-respuestas.png) | **Elegido el 2026-10-21.** Una pregunta de varias se lee igual en todos lados, en el orden en que se eligieron: «Frío, Ruido» en la celda de la planilla, que sigue en la línea de abajo si no entra (la columna no se ordena); el filtro «alguna de» arriba, con su chip, y en Más filtros con la cantidad de cada opción (una respuesta con dos cuenta en las dos; desde el 2026-11-02 se elige sólo en «Filtros» y conserva su chip, según [PL1-A](formularios-whatsapp.md#respuestas-dos-solapas-y-un-solo-filtros-pl1-a--2026-11-02), y desde el 2026-11-03 se elige una en un combo, sin la cantidad, según [PL2-A](formularios-whatsapp.md#el-filtro-de-una-pregunta-con-opciones-un-combo-pl2-a--2026-11-03)); una opción por renglón en el detalle D2; «Frío, Ruido» en la tarjeta del chat y en el PDF; y «Frío; Ruido» en una celda del Excel. |
| [CA6 · El circuito de punta a punta](evidence/catalogos-mejoras/ca6-circuito.png) | **Elegido el 2026-10-21.** Pegar un catálogo de proveedores desde Excel, usarlo en «Pedir repuesto» con elegir varias, la respuesta en WhatsApp, y la planilla con el Excel, con lo que hacen la persona y el sistema. |

## Lo que se fijó al dibujar

El plan no lo decía; se resolvió con la opción más simple y quedó confirmado al elegir:

- el archivo: XLSX o CSV, hasta 10.000 filas, el tope de un catálogo;
- pegar e importar se apagan en un catálogo nuevo y con cambios sin guardar; el motivo aparece al pasar el mouse o con
  el foco y lo lee el lector de pantalla, no escrito debajo; en el menú «⋯» sigue dentro del ítem, y las acciones de
  Opciones quedan al borde derecho, a la altura del título (decisión del usuario, 2026-10-23);
- un texto de más de 30 y un código repetido no dejan guardar y dicen la fila; un texto repetido solo avisa;
- exportar y bajar la plantilla piden «Ver catálogos»;
- en el Excel, el valor de un catálogo tipado va en su propia columna, como número; el PDF lo muestra junto al texto;
- en una pregunta de varias, el mínimo es 1 si es obligatoria y el máximo, hasta 20;
- la planilla filtra una pregunta de varias con «alguna de» y un chip.

## Ajuste de claridad, 2026-10-21

La vista previa «Así lo ve el empleado» mostraba solo la lista abierta y parecía de elegir varias. La elección no cambia;
el tablero CA1-A (versión 110 del lienzo) y el navegable ya lo muestran, y la captura de arriba es la ajustada:

- por defecto se ve el campo cerrado, como en el formulario: la etiqueta, «Elegí una opción» y la flecha del desplegable;
- al tocarlo, la lista con los círculos de una sola opción; «Volver» o elegir una la cierran, y el campo muestra lo elegido;
- arriba, «Una opción / Varias»: «Una opción» es el desplegable; «Varias», las casillas cuadradas con «Elegí hasta N», como
  en CA4. El selector cambia solo la vista previa, no el catálogo. Desde el 2026-10-27 (decisión del usuario) va centrado
  sobre el celular, sin texto debajo ni la nota del límite de WhatsApp, y en escritorio el celular termina donde termina
  «En WhatsApp».

En el navegable, la vista previa se toca: el campo abre la lista, una opción la cierra elegida y el selector cambia de una a
varias.

## Lo que no entra

- Filtrar por persona con «Proveedores de mi zona» no entraba en E1. Se implementó después en E2, según los
  tableros elegidos de [campos extra](catalogos-campos-extra.md) (CE4-A), donde el filtro va en la pregunta.

## Recorrido local de E1 — 2026-10-22

El navegador recorrió las piezas CA1-A y CA2–CA6 en español e inglés, a 1440, 390 y 320 × 900 px, con componentes y rutas productivos sobre transporte y datos sintéticos. Se comprobaron tabla con desplazamiento contenido, editor por opción, revisión de filas y confirmaciones, foco con teclado, formato decimal, identidad nueva al cambiar la multiplicidad, rango, casillas propias, filtro «alguna de» y listas históricas en detalle y chat. El texto de cancelación de Descartar se corrigió usando la traducción compartida existente, con regresión es/en que conserva borrador, ruta y foco.

CA6 encadena piezas de escenas independientes; este recorrido no prueba propagación de datos entre ellas, persistencia ni entrega a Meta. Los XLSX/PDF múltiples se comprueban con la integración y los cuerpos HTTP reales del backend, no con el PDF de muestra del navegador. La [verificación local de E1](../../../ArquitecturaBase/docs/features/formularios.md#verificación-local-de-catálogos-e1--2026-10-22) quedó completa; el [piloto real](../../../ArquitecturaBase/docs/plans/verificacion-y-produccion.md#formularios-catálogos-e1) queda para después del code review.

Las capturas son JPEG nativos, con dimensiones comprobadas y sin procesar. Las referencias elegidas de arriba conservan sus archivos originales.

El recorrido móvil se repitió después del reinicio, en es/en a 390 y 320 px: se renovaron sus treinta JPEG. Las doce capturas de escritorio conservaron sus bytes; las referencias elegidas CA1-A y CA2–CA6 permanecen intactas.

| Vista | es · 1440 | en · 1440 | es · 390 | en · 390 | es · 320 | en · 320 |
| --- | --- | --- | --- | --- | --- | --- |
| CA1-A · tabla y editor | [Ver](evidence/catalogos-mejoras/e1-ca1-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca1-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca1-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca1-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca1-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca1-en-320.jpg) |
| CA2 · revisión de importación | [Ver](evidence/catalogos-mejoras/e1-ca2-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca2-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca2-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca2-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca2-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca2-en-320.jpg) |
| CA3 · valor decimal | [Ver](evidence/catalogos-mejoras/e1-ca3-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca3-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca3-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca3-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca3-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca3-en-320.jpg) |
| CA4 · mínimo y máximo | [Ver](evidence/catalogos-mejoras/e1-ca4-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca4-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca4-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca4-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca4-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca4-en-320.jpg) |
| CA5 · respuesta completa | [Ver](evidence/catalogos-mejoras/e1-ca5-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca5-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca5-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca5-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca5-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-ca5-en-320.jpg) |
| CA5 · tarjeta del chat | [Ver](evidence/catalogos-mejoras/e1-chat-es-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-chat-en-1440.jpg) | [Ver](evidence/catalogos-mejoras/e1-chat-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-chat-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-chat-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-chat-en-320.jpg) |

La vista previa de opciones propias en inglés: [390 px](evidence/catalogos-mejoras/e1-ca4-preview-en-390.jpg) y [320 px](evidence/catalogos-mejoras/e1-ca4-preview-en-320.jpg). El catálogo conserva el aviso de preparación por destinatario, sin inventar opciones: [390 px](evidence/catalogos-mejoras/e1-ca4-preview-es-390.jpg) y [320 px](evidence/catalogos-mejoras/e1-ca4-preview-es-320.jpg). La planilla filtrada conserva el scroll dentro de su tabla: [390 px](evidence/catalogos-mejoras/e1-ca5-sheet-es-390.jpg) y [320 px](evidence/catalogos-mejoras/e1-ca5-sheet-es-320.jpg).

## Cierre del review E1 — 2026-10-22

El [review de E1](../../../ArquitecturaBase/docs/reviews/2026-10-22-code-review-catalogos-e1.md#cierre-local) queda cerrado sobre `e78a946`: 2.959 tests, build productivo sin advertencias, lint limpio, 49 controles de arquitectura y 677 visuales. Las 127 referencias y los seis tableros elegidos conservan sus SHA. Se inspeccionaron las 114 capturas E1, incluidos los valores de Altas/Cambios y Error/Aviso con encabezado real y fila relacionada. El título de importación reserva el espacio del cierre; la geometría se verifica en las seis combinaciones de idioma y ancho.

El recorrido visible verificó CA1-A, CA2, CA3 y la tarjeta CA5 en es/en a 390 y 320 × 900 px: tabla con scroll contenido y editor por opción; límite 20 para Varias; valores localizados, encabezados, confirmaciones, pie fijo y título sin superposición; decimal inválido con mensaje y Guardar apagado, y formato válido por idioma; elecciones históricas en el chat. Los cambios locales del editor se descartaron. Son 28 JPEG de la matriz y dos de contraste es320, todos nativos, sin procesar y con dimensiones comprobadas.

| Vista | es · 390 | en · 390 | es · 320 | en · 320 |
| --- | --- | --- | --- | --- |
| CA1-A · vista previa hasta 20 | [Ver](evidence/catalogos-mejoras/e1-review-ca1-preview-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca1-preview-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca1-preview-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca1-preview-en-320.jpg) |
| CA2 · altas con valor | [Ver](evidence/catalogos-mejoras/e1-review-ca2-added-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-added-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-added-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-added-en-320.jpg) |
| CA2 · cambios con valor | [Ver](evidence/catalogos-mejoras/e1-review-ca2-changed-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-changed-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-changed-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-changed-en-320.jpg) |
| CA2 · errores y fila relacionada | [Ver](evidence/catalogos-mejoras/e1-review-ca2-error-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-error-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-error-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-error-en-320.jpg) |
| CA2 · aviso y encabezado real | [Ver](evidence/catalogos-mejoras/e1-review-ca2-warning-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-warning-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-warning-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca2-warning-en-320.jpg) |
| CA3 · validación decimal | [Ver](evidence/catalogos-mejoras/e1-review-ca3-invalid-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca3-invalid-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca3-invalid-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca3-invalid-en-320.jpg) |
| CA5 · tarjeta histórica | [Ver](evidence/catalogos-mejoras/e1-review-ca5-chat-es-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca5-chat-en-390.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca5-chat-es-320.jpg) | [Ver](evidence/catalogos-mejoras/e1-review-ca5-chat-en-320.jpg) |

Los PNG es320 con letras recortadas se contrastaron en el navegador: [planilla](evidence/catalogos-mejoras/e1-review-ca5-sheet-es-320.jpg) y [detalle](evidence/catalogos-mejoras/e1-review-ca5-detail-es-320.jpg) muestran sus cabeceras completas y la tabla desplaza su contenido dentro del contenedor. La validación de Valor se llevó al viewport para ver el campo y su mensaje completos.

El transporte y los datos son sintéticos; CA6 encadena escenas independientes y no acredita propagación ni entrega a Meta. La escena del chat no contiene catálogo ni detalles: la presentación de esos metadatos se acredita con sus tests unitarios. El piloto real sigue pendiente. Se cerraron la pestaña y el servidor propios, se restableció el viewport y se ejecutó aspire stop.


## Convivencia con E2 — 2026-10-23

E2 conserva CA1-A y CA2–CA6 y suma los [campos extra, la presentación y el filtro por persona](catalogos-campos-extra.md#cierre-local-de-e2--2026-10-23). La última VRT conjunta aprobó 719/719 pruebas, incluidos los recorridos de E1, sin reescribir sus referencias elegidas. La evidencia física pendiente de ambos se reúne en el [único piloto posterior al review de E2](../../../ArquitecturaBase/docs/plans/verificacion-y-produccion.md#formularios-piloto-único-con-meta-después-de-e2).

## Las opciones en un modal, 2026-10-31

Probando la app, el usuario pidió que «Agregar opción» abra un modal como el de [«Campos de…»](catalogos-campos-extra.md#los-campos-en-un-modal-desde-opciones-2026-10-27),
en lugar de la fila vacía al pie de la tabla con el panel debajo. Se dibujaron tres formas en el lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila «Catálogos · agregar una opción en un
modal», porque el lienzo del sistema visual no se abre desde esta cuenta: CO1-A, una opción por vez (la recomendada);
CO1-B, igual al de campos; y CO1-C, por zonas, con la lista de WhatsApp al costado. **Se eligió B**; A y C quedan como las
alternativas que no se eligieron. La tabla sigue editable en el lugar en escritorio.

- **El modal.** «Agregar opción» lo abre con las opciones agregadas en él («Opciones nuevas de «Tipos de producto»»), y el
  lápiz con las de la página («Opciones de «…»»). Lista a la izquierda (número o «—», texto, «Nueva», código o «Sin
  código») y la opción elegida a la derecha, con su posición («Opción 2 de 5» o «Nueva opción») y «Quitar opción» en rojo
  en la banda. Las filas, con las etiquetas a la izquierda y una línea entre ellas: Texto con su contador, Código con
  «Generar desde el texto», los campos del catálogo, Valor, Detalle y, sólo en una guardada, Estado «Activa | De baja».
  La ayuda de texto, código, detalle y estado va en la (i), sin textos debajo. «Agregar opción» al pie de la lista suma
  otra.
- **Listo y Cancelar.** El modal escribe en el borrador mientras se tipea y se guarda con «Guardar» de la página, como
  hasta ahora. «Cancelar» o Esc devuelven todo como estaba al abrirlo; «Listo» deja todo menos una opción nueva sin nada
  escrito, como un campo nuevo sin tocar.
- **Lo que se completó al elegir** (errores, quitar y celular, en el mismo tablero). Si «Guardar» encuentra algo mal, se
  abre el modal en la primera opción con problemas, con el cursor en su primer campo marcado, y la lista marca con un
  triángulo las que tienen errores. Quitar una nueva no pregunta; una guardada pide confirmación, como el tacho de la
  tabla, y queda en la lista con «Se elimina al guardar» y «Restaurar». En el celular ocupa la pantalla: primero la lista
  y, al tocar una opción, la opción con «Volver a la lista»; «Cancelar» y «Listo» están en la lista.

## Ajustes de «Campos de…» y de la tabla, 2026-10-31

Probando el catálogo «Proveedores», el usuario pidió cinco ajustes con un mismo criterio: nada de leyendas que expliquen
cosas por todos lados, porque para eso están la (i) y su tooltip. Son ajustes sobre piezas ya elegidas de la biblioteca;
no se dibujaron.

- **El catálogo de un campo es un combo desplegable.** «Catálogo», en un campo «Elegir de un catálogo», lleva la flecha
  de un desplegable: al tocarlo muestra los primeros catálogos escritos a mano y activos («Proveedores · 6 opciones») y
  al escribir los filtra, como antes. Es el `Autocomplete` común con su flecha (`dropdown`).
- **La clave se completa sola.** Mientras se escribe el nombre de un campo nuevo, la clave lo sigue en snake_case
  minúscula y sin tildes («Proveedor desde» → `proveedor_desde`): lo que no es una letra o un número pasa a `_`, sin
  repetirse ni quedar en las puntas; empieza con letra, tiene hasta 40 caracteres y no repite la de otro campo del
  catálogo (`_2`, `_3`…), como pide el servidor. Deja de seguir el nombre en cuanto se edita a mano, y una clave guardada
  no cambia. Hasta ahora la clave viajaba tal como se escribía y el servidor rechazaba lo que no cumplía su patrón.
- **«Papel» sin leyenda.** «Filtro | Dato» ya no repite debajo lo que explica la (i).
- **Guardar para cargar los campos nuevos.** Los encabezados de las columnas nuevas ya no dicen «Guardá para cargar
  valores»: siguen apagadas hasta guardar, con ese motivo en el tooltip de cada celda. En su lugar, mientras el catálogo
  tenga campos nuevos, «Listo» avisa con un warning del Toaster «Guardá el catálogo para cargar los valores de los campos
  nuevos.»; guardar o salir del catálogo lo retiran. La regla de no dejar notas de guardado cede acá por pedido del
  usuario.
- **La tabla sin «hay más columnas a la derecha».** La barra de desplazamiento alcanza; `WideTable` ya no tiene ese texto.

Con el mismo criterio, **«Agregar dato» y «Editar dato»** de Datos de las personas usan el combo del catálogo de un campo:
sin el buscador ni la lista paginada de abajo, sin la descripción del catálogo elegido y sin las leyendas del diálogo («Los
datos que tiene cada persona…» y la de la clave, que pasa a su (i)). La clave de un dato nuevo se completa sola desde el
nombre, con el mismo generador y el mismo patrón que la de un campo, sin repetir la de otro dato.

También **«Catálogo» de una pregunta «Elegir de un catálogo»** en el editor de formularios es ese combo: sin el desplegable
con «Sucursales · Texto · Escritas a mano · 193 opciones.», sin el buscador con su paginado y sin «Ver el catálogo». Ofrece los
catálogos de los dos tipos y muestra apagados, con su motivo, los dados de baja y los que no se pueden usar. «Las opciones se
preparan al mandar el formulario.» pasa a la (i) de «Catálogo», y la leyenda de «Qué opciones ve cada persona» («Los filtros se
suman…»), a la (i) de su banda, como la de «Papel».

El mismo día sumó la barra de Opciones: **sólo «Importar»**. «Pegar desde Excel» deja la barra y el «⋯» del celular, e
«Importar» abre el diálogo de importación, que se rediseñó a continuación.

## El diálogo de importación, 2026-10-31

Con el mismo criterio, el usuario pidió rediseñar «Importar opciones a «…»»: sin la descripción, sin los pasos numerados
ni los siete chips de cantidades, con carga visible y lo pegado en una grilla. Se dibujó antes de programarlo, en IM1, IM2
e IM3 del lienzo provisorio [Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M) (fila «Catálogos
· importar opciones»), y eligió las tres opciones A:

- **IM1-A · Las dos zonas a la vista.** Un solo diálogo, de arriba abajo, como «Campos de…». «Origen» tiene «Desde»
  («Subir un archivo | Pegar desde Excel») y, para un archivo, «Archivo» con su nombre y «Elegir archivo» o «Cambiar»; la
  plantilla va en la banda. Qué acepta el archivo, qué hace cada origen y qué es dar de baja van en sus (i). Después de
  «Revisar», «Revisión» queda debajo: la banda dice el archivo, la hoja, las filas leídas y las que no cambian, y cada
  pestaña lleva su cantidad. «Antes de aplicar» aparece sólo con algo para confirmar, una casilla por confirmación.
- **IM2-A · El botón y un esqueleto.** «Revisar» pasa a «Revisando…» con su ruedita, el origen se apaga y la revisión
  aparece enseguida como un esqueleto; Cancelar sigue andando. Al aplicar, «Aplicando…», la revisión atenuada y Cancelar y
  la × a la vista pero apagados, con «Esperá a que termine de aplicar.» en su tooltip.
- **IM3-A · Una grilla con las columnas del catálogo.** Pegar desde Excel muestra una grilla con los encabezados del
  catálogo en el orden de la plantilla, con el cursor en la primera celda («Pegá con Ctrl+V»). Sin encabezados, las filas
  van en ese orden; si lo copiado los trae (nombre o clave), ubican cada columna y esa fila no se importa. Una columna que
  no es del catálogo queda al final, en rojo, con el motivo debajo. La banda dice cuántas filas hay y tiene «Limpiar»;
  pegar sobre la grilla llena la reemplaza. Se revisa como un archivo, pero sólo con las columnas pegadas: una que no vino
  conserva sus valores.

Es `CatalogImportDialog` con la grilla común `PasteGrid` (biblioteca compartida); la lectura de lo pegado es
`readCatalogPaste` y el CSV que se revisa, `catalogPasteCsv`. La evidencia está en las escenas CA2 de `catalogLoading` (grilla vacía, columna ajena, revisando y
aplicando).

## Ordenar por una columna, 2026-11-11

Con «Artículos» (331 opciones en 17 páginas, cargado desde una planilla) el usuario pidió dejar las opciones ordenadas por
otra columna sin moverlas una por una, como ya hacía «Ordenar A–Z». Se dibujó en el lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila «Catálogos · ordenar las opciones por
una columna», y eligió **OR1-A** («Apruebo OR1-A»). OR1-B, que además ordenaba tocando el encabezado de la columna, quedó
descartada: el encabezado mostraría un orden que la tabla no tiene hasta guardar, o pediría ordenar el listado en el
servidor con las mismas reglas.

- **El ítem.** «Ordenar por…» reemplaza a «Ordenar A–Z» en el ⋮ de Opciones, en el mismo lugar. Apagado, con el motivo
  adentro, en un catálogo sin guardar («Guardá el catálogo antes.») y con movimientos de las flechas pendientes («Primero
  descartá los cambios de posición.»). Sin «Administrar catálogos» no aparece.
- **El diálogo «Ordenar las opciones».** «Columna» es un selector con Texto, Código y cada campo activo ya guardado, en el
  orden de la tabla; un campo recién agregado no aparece hasta guardarlo. «Orden» son dos radios que nombran el sentido
  según el dato: «De la A a la Z» / «De la Z a la A» en un texto, un código o un campo de otro catálogo; «De menor a mayor»
  / «De mayor a menor» en un número; «De la más antigua a la más reciente» / «De la más reciente a la más antigua» en una
  fecha; «Primero «No»» / «Primero «Sí»» en un sí o no. La (i) de «Orden» dice que los empates quedan como están y lo
  vacío va al final. Abre en Texto, de la A a la Z, o con el orden pendiente; «Ordenar» lo deja pendiente y «Cancelar» no
  cambia nada. Al cerrarse, el foco vuelve a ⋮.
- **Pendiente hasta guardar.** Como A–Z, la tabla no cambia: arriba de Opciones queda «Se ordenará por «Rubro», de la A a
  la Z, al guardar.» con «Cancelar orden», y se apagan las flechas y eliminar. «Ordenar por…» vuelve a abrir el diálogo para
  cambiarlo. Si en «Campos» se da de baja el campo elegido, el orden pendiente se cancela con él.
- **Al guardar** el servidor ordena todas las opciones, también las de otras páginas y las dadas de baja, y las numera de
  nuevo: los empates conservan el orden de antes (por «Rubro» se agrupa sin desarmar el orden de adentro), lo vacío va al
  final en los dos sentidos, los números de un texto o un código se comparan por su valor (117 antes que 10030) y un campo
  de otro catálogo se ordena por el texto de su opción. «Texto» usa el texto del idioma original, como antes A–Z.

Es `CatalogSortDialog`, con `catalogSort.ts` para las columnas y las palabras del sentido; el borrador guarda `sort`
(`catalogDraft.ts`) y el PUT lo manda como `sort` (`column`, `descending`) en lugar de `sortAlphabetically`. La escena
`catalogSort` de `src/test/visual` recorre el diálogo, el aviso y el PUT en los dos idiomas, a 1440, 390 y 320 px.

## Borrar un catálogo que nunca se usó (BC1-A, 2026-12-08)

Elegida por el titular en el tablero «BC1 · A · borrar un catálogo sin uso» del [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#artboard-FWA-BC1-Borrar).
El alcance y las tareas están en la [hoja de ruta de catálogos](../../../ArquitecturaBase/docs/plans/2026-10-21-catalogos-con-origenes-externos.md#borrar-un-catálogo-que-nunca-se-usó-bc1-a-2026-12-08).

- **Editor del catálogo:** en el menú ⋮, debajo de «Dar de baja» y separado por una línea, «Borrar» en rojo, con el ícono del tacho.
- **Lista de catálogos:** un tacho rojo en las acciones de la fila, después de carpetas, con el tooltip «Borrar».
- **Con uso:** los dos aparecen apagados y el motivo va en el tooltip, con el primer uso y las cantidades: «No se puede borrar: lo
  usa «Visita a clientes» (2 versiones y 14 respuestas). Podés darlo de baja.». El servidor decide; la pantalla sólo lo muestra.
- **Confirmación:** «¿Borrar «Clientes»?», con la cantidad de opciones, que no lo usó nada y «No se puede deshacer»; «Cancelar» y
  «Borrar catálogo» en rojo.
- **Lo empezaron a usar mientras tanto:** el 409 queda en el diálogo, en rojo, con el uso nuevo, y «Borrar catálogo» se apaga;
  no se borra nada.
- **Después de borrar:** vuelve a la lista con el aviso «Borramos el catálogo «Clientes».».
