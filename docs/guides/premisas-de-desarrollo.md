# Premisas de desarrollo del front

La conexión IA implementada el 2026-10-02 mantiene tres Surface y un guardado común,
permisos propios y prueba temporal por borrador. Su clave candidata permanece sólo en el
editor, nunca en cachés persistidas/MutationCache/URL. Guardado incierto conserva UUID/cuerpo:
consultar comprobante; 404 no confirma fallo. Un conflicto se revisa antes de otro guardado.
Fuente: [inteligencia artificial](../../../ArquitecturaBase/docs/features/inteligencia-artificial.md).

El buscador de lugares del 2026-10-04 usa `Autocomplete` compartido: teclado/puntero,
cancelación de búsquedas obsoletas y espera sin reintento automático al vencer un 429.
Etiquetas de Google sólo en memoria del editor, con atribución; la clave queda en servidor.
Elegir prepara el Place ID del borrador; el guardado común lo confirma sin copiar etiquetas.

Estado: **vigente**. Aprobadas por el usuario el **2026-09-30**.

Estas reglas valen para todas las pantallas actuales y futuras, y para cada proyecto que salga de
esta plantilla. Una feature aporta sus datos, permisos y reglas de negocio; los componentes de
`shared/ui`, los hooks comunes y los layouts definen cómo se presenta y se usa la interfaz.
El [fundamento visual](../design/visual-baseline.md) define el diseño aprobado; [architecture.md](../architecture.md) define
la arquitectura y las convenciones. Los contratos del backend y la accesibilidad prevalecen.

## Una sola base visual

El [estándar aplicado](estandar-visual.md) describe composiciones, variantes, catálogo y controles.
`npm run lint` y `npm run test` verifican los límites del sistema; `npm run test:visual` comprueba
las capturas y la geometría. Los listados y las superficies con banda se construyen con `Surface`.

- La paleta es **Campo**, elegida el 2026-10-02 solo para colores, en los tokens de `src/index.css`: menú profundo, barra superior
  suave, cabecera de pantalla clara, cabecera de tabla más marcada, filtros y campos con sus tonos.
  Public Sans, tamaños, radios, bordes y foco se resuelven desde el sistema común.
- Usar los layouts comunes. Dentro de `AppLayout`, `Page` aporta título, acciones y margen del
  contenido; `AuthLayout` conserva la composición pública aprobada. Los layouts gestionan
  navegación, migas, menú móvil y desplazamiento. Una feature no vuelve a dibujar esas piezas.
- Confirmación del usuario del 2026-10-01: el aspecto actual le gusta y se conserva. Los ajustes
  y formularios futuros siguen las mismas formas en todas las pantallas. Multitenant sirve
  como referencia de organización, sin trasladar su paleta, medidas o caparazón.
- Los íconos de navegación salen de `layouts/navigation.ts`, con el set común. Administración y
  sus destinos muestran íconos decorativos de 16 px junto al texto, también en móvil. Los botones
  del borde del menú tienen fondo blanco y flecha verde, en ambos estados.
  Inicio también muestra su ícono expandido. WhatsApp se separa de Inicio con una línea del mismo
  estilo que la de Administración, en escritorio, contraída y en el cajón móvil (2026-10-03).
- El contenido principal y los diálogos conservan superficie blanca; selección, foco, peligro,
  atención y éxito tienen roles propios. Un estado también se explica con texto o un nombre accesible.
- Pedido del 2026-10-01: delimitar las zonas de campos con `Surface padded`, con borde y margen
  interno. Filtros (`FilterBar`) y tabla (`Surface`) conservan sus contenedores separados.
  No repetir el título de Page ni agregar bandas solo para enmarcar un formulario.
- Todo tono nuevo se define como token. Una variante reutilizable se agrega al componente común;
  no se agregan valores hex, alturas alternativas ni selectores por URL en una pantalla.
- Lo que usan dos features sube a `shared`. No importar componentes de una feature desde otra.
  Las opciones y consultas de un filtro son de la feature; la presentación reutilizable es del sistema.

## Estructura de una pantalla

Criterio pedido por el usuario el 2026-09-30: pantallas breves, ordenadas por tarea y con una
cabecera clara. No acumular opciones y explicaciones de temas independientes en un formulario largo.

- Una pantalla resuelve una tarea. Los temas independientes tienen destinos propios dentro del
  menú de su área; el menú expresa la estructura, sin agregar otra navegación dentro del contenido.
  Por elección explícita del 2026-10-01, Configuración general reúne los cuatro ajustes iniciales
  de la instalación en tres secciones breves, con una cabecera y un guardado atómico. Esta elección
  reemplaza sus cuatro destinos anteriores y conserva la biblioteca común.
- La cabecera de Page tiene el nombre del tema, el estado necesario y la acción principal.
  Las migas muestran el contexto. No repetir el título en una tarjeta ni llenar la cabecera de ayudas.
- La información se ordena como etiqueta → valor/control. Sin leyendas explicativas (decisión del
  usuario, 2026-10-31): una explicación que sirve va en la (i) con su tooltip, junto a la etiqueta o el
  título (`help`), y lo demás se saca. No agregar datos técnicos, auditoría, instrucciones largas ni
  resúmenes que no ayudan a decidir.
- Elegir el componente según el dato: una colección administrable usa tabla; una o varias opciones de
  una lista usan la pieza para elegir (`Picker`), también dos a cuatro opciones fijas y varias entre pocas
  (2026-11-22); un sí o no suelto, una casilla; un dato libre usa un campo. No usar una tabla para presentar un
  único ajuste.
- Un formulario puede tener varios campos cuando resuelven la misma tarea. La relación entre ellos,
  no la cantidad de controles, decide si van juntos. Los temas independientes no se agrupan para
  llenar espacio y las superficies no se agregan como decoración.
- Una pantalla de ajustes, propia o de la instalación (Mi perfil, Configuración), se arma igual (PF1-A,
  2026-11-03): zonas a todo el ancho, una debajo de la otra; campos del ancho de lo que llevan y, en el
  celular, de todo el ancho; Guardar en la banda, apagado sin cambios. Lo que se lee de una cuenta (sus
  medios de ingreso, el chat de su número, su último ingreso) va en `AccountRows`, y un dato que sirve para
  dos cosas dice el estado de cada una ([detalle](../design/visual-baseline.md#mi-perfil-y-el-chat-de-whatsapp--2026-11-03)).
- El tablero previo debe definir menú/ruta, cabecera, datos, controles, acción, estados y mensajes.
  El diseño y el plan se revisan antes del desarrollo. Si eso no está resuelto, la maqueta sigue
  siendo propuesta; no se completa su estructura improvisando durante la implementación.

## Filtros y búsqueda

- **La barra de un listado es siempre `FilterBar`, separada de la tabla** (AB-447, 2026-12-22): la pantalla declara el buscador,
  sus filtros, el orden y qué limpiar, y la pieza dibuja la compu y el
  [celular](../design/visual-baseline.md#filtros-con-varias-opciones--2026-12-22), donde los filtros no se apilan. Ninguna pantalla
  arma la suya con desplegables sueltos ni con medidas propias para el celular.
- La búsqueda espera a que se deje de escribir (`SearchInput`, adentro de la barra). Todo filtro de opciones es un desplegable
  simple (abajo), también las pocas opciones excluyentes y frecuentes que iban en un segmentado (2026-11-22). Hasta tres van a
  la vista (`pinned`); los demás, en “Más filtros” o en «Filtros». Lo aplicado se muestra y se puede quitar individualmente.
- **Un filtro de opciones es un desplegable simple** (PL2-A y FO1-A, 2026-11-03), en toda la app:
  cerrado dice «Todas» (o «Cualquier …») o la elegida; abierto, una opción por renglón, sin la
  cantidad ni texto debajo, con la elegida tildada, y ninguna se apaga por no traer nada: si no hay
  coincidencias, el vacío lo dice y ofrece limpiar. Es la pieza para elegir (`Picker`), con su botón en
  la barra y con el campo adentro de «Filtros»; con muchas opciones o que vienen del servidor (las de
  un catálogo, las personas) se busca en el buscador de adentro de la lista, no escribiendo en el campo
  (DS1-A, 2026-11-19). Cada filtro declara si acepta una opción o
  [varias](../design/visual-baseline.md#filtros-con-varias-opciones--2026-12-22) (`several`; decisión del usuario,
  2026-12-22): varias cuando juntar dos responde una pregunta real, y el servidor trae lo que cumpla con alguna. Nada de listas de casillas, cajas de búsqueda sueltas ni
  «N respuestas» debajo de cada opción.
- En listados, usar `usePagination`, `useFilters` y `useQueryUpdate`. Búsqueda, página, tamaño, orden
  y filtros viajan en la URL con los nombres del backend, y uno de varias opciones se repite (`role=Admin&role=User`);
  no duplicarlos en estado de la pantalla.
  El borrador interno de `SearchInput` solo permite escribir antes de confirmar la búsqueda.
- «Ordenar por» (`sort` de `FilterBar`, que dibuja `SortMenu`) va último en la barra, separado de los filtros: no saca filas. «Limpiar todo» no lo toca, y
  cambiar el orden vuelve a la página 1.
- Cambiar búsqueda o filtros vuelve a la primera página. Actualizar filtro y página juntos; omitir
  página 1 y filtros ausentes, y conservar el orden al limpiar. `pageSize` se fija explícitamente
  después de resolver el tamaño general, para conservarlo durante la visita. Atrás y una URL
  compartida restauran la vista.
- Ningún filtro dice la cantidad de cada opción (decisión del usuario, 2026-11-22). Hasta entonces la
  decían los segmentados de pocas opciones fijas («Activos (8) · Dados de baja (2)»), contada por el
  backend; pasaron a la pieza, con el botón de la barra y sin cantidades.
- Cuántos resultados hay lo dice la paginación, al pie, y la barra no lo repite (PL1-A, 2026-11-02); con filtros
  activos, una acción para limpiarlos. Distinguir
  “todavía no hay datos” de “ninguno coincide”: el primero ofrece crear cuando hay permiso; el segundo,
  limpiar los filtros. `UsersFilterBar` es la referencia de cómo se declara la barra: las consultas y las
  opciones siguen en la feature.

## Tablas

- Usar `DataTable` y `Pagination` para listados. Cuando una tabla tiene secciones u otra estructura,
  componer los primitivos de `shared/ui/table`; usar siempre `TableHeader` y `TableHead` para conservar
  cabecera, tono, borde y tipografía comunes. No duplicar las clases de la cabecera en cada tabla.
- Con cero resultados, `Pagination` conserva el rango 0–0 de 0 y las flechas deshabilitadas,
  pero omite el contador de páginas: no presentar una página 1 de 0.
- **Un dato por columna** (decisión del usuario, 2026-11-09): cada columna muestra un solo dato y su
  encabezado lo nombra. Si dos datos importan, cada uno va en su columna; si uno no importa, se saca.
  Cuentan como un dato la fecha y la hora de un mismo momento, un valor con su unidad, varios valores
  de un mismo dato y un dato con su enlace. No van juntos en una celda un número con su fecha y su
  estado, «fecha · persona», un estado con su versión, una etiqueta junto al dato, el resumen de otra
  tabla ni, en un renglón debajo, un estado, una fecha o una persona; un encabezado o una banda nombran
  una sola cosa. Una columna que sólo tiene sentido en una vista aparece sólo en ella. Excepciones
  elegidas: un texto secundario en gris debajo del dato, como una descripción o un detalle; el punto de
  estado de usuarios, que no se copia a otros listados; y las listas que no son tablas, que siguen la
  regla de lecturas. Otra excepción requiere una elección explícita del usuario
  ([detalle](../design/visual-baseline.md#un-dato-por-columna--2026-11-09)).
- **Nada debajo de otro dato** (decisión del usuario, 2026-11-22, VF1-A): los datos de una opción, como el rubro de un
  artículo, van en una columna propia nombrada «Pregunta · Dato» o no van. Nunca se apilan debajo de su valor. La
  excepción del texto secundario en gris no vale para ellos. Siguen debajo sólo «Antes: …» al corregir, el error de un
  campo y la línea gris de quién y cuándo en los momentos ([detalle](../design/visual-baseline.md#nada-debajo-de-otro-dato--2026-11-22)).
- Declarar `rowKey` con la identidad estable de la fila. Toda columna declara `sortable`: con un dato, `true` y su
  `sortKind`; Acciones, un ícono o varios valores, `false`. El `id` de una columna que ordena es el campo de orden del
  backend. Una tabla paginada ordena con el servidor; una entera, con `useClientSort`. Conservar `aria-sort`.
- La tabla contiene su scroll horizontal en móvil; no desborda el documento. Las medidas de los
  componentes comunes son la referencia: no cambiar la densidad de filas en una feature.
- El cuerpo alterna blanco y el tono Campo suave (`table-row-alternate`); hover, selección y bandas de
  sección conservan prioridad. El alternado vive en la biblioteca, sin clases por listado. Una tabla con grupos que se
  leen como bandas (las áreas plegables de los permisos de un rol, RO3-D) deja blancas las filas de cada grupo y marca su banda con
  TableRow tone="section"; TableBody striped=false y highlightExpanded=false conservan esa jerarquía (aclaración del
  2026-10-03).
- Toda tabla lleva una línea fina entre columnas y cierra abajo con la de su última fila, que pone la biblioteca,
  sin clases por pantalla. Sus columnas de números (cantidades, medidas, importes, el número de fila) se marcan con
  `numeric` y van a la derecha, encabezado incluido. Una celda que se corta en renglones usa `CellText`, que no
  parte un código en sus guiones ([A, 2026-11-02](../design/visual-baseline.md#líneas-entre-columnas--2026-11-02)).
- Pasar los estados de carga, error, reintento y vacío al componente. No dejar una tabla en blanco
  mientras se carga ni presentar un fallo como si fuera un listado vacío.
- Las acciones de una fila usan `RowActions`: un grupo, acciones inocuas primero y destructiva al
  final. Cada una tiene nombre accesible con el dato de la fila y tooltip. Sin permiso, se oculta.
- Las fechas usan `formatDateInZone` o `formatDateTimeInZone`, según necesiten hora, con el idioma
  y la zona de la cuenta, y un día sin hora usa `formatDateOnly`. No crear formateadores locales por pantalla.
  Se escriben sólo con números, `dd/MM/yyyy` (`03/11/2026`) en español y `MM/dd/yyyy` en inglés, nunca con el
  mes en letras ([fechas](../design/visual-baseline.md#fechas-sólo-con-números--2026-11-10)). La excepción es el selector de
  fecha de un formulario de WhatsApp, que dibuja Meta («22 Nov. 2026», O48).
- Los números usan `formatNumber` o `numberFormat` de `shared/lib/numberFormat`, con el estándar CLDR de la región de
  cada idioma: es-AR (`1.210`, `1.234,5`) y en-US (`1,210`, `1,234.5`). No crear un `Intl.NumberFormat` ni un
  `toLocaleString` por pantalla: con el idioma de la interfaz, el español no agrupa «1210». Los números de un texto se
  formatean solos, un porcentaje sale de `formatPercent`, pegado al número («21%»), y un identificador se pasa como texto ([números](../design/visual-baseline.md#números-con-la-región-de-cada-idioma--2026-11-12)).

## Formularios y selección

El compositor de Inicio conserva la forma del chat assistant-ui elegida por el usuario:
ComposerPrimitive.Input con etiqueta accesible, ayuda de teclado oculta y error asociado.
No es un editor administrativo con FormField visible. La excepción queda encapsulada en
shared/ui/assistant y sus tokens; los demás campos conservan las reglas siguientes.

- Cada campo usa `FormField` con una etiqueta visible, su control y su error asociado. El renglón de
  abajo es para el error o para un dato (`hint`: el texto original en el otro idioma, un valor), nunca
  para explicar; la explicación que sirve va en `help`, la (i) junto a la etiqueta, y es parte de la
  descripción accesible del control. El placeholder muestra un ejemplo; no reemplaza la etiqueta. Usar `Input`, `Textarea`
  y, para elegir, `Picker`. Teléfonos y códigos usan `PhoneField` y `OtpInput` cuando corresponda.
- **Para elegir de una lista hay una sola pieza, `Picker`** (DS1-A y DS2-A, 2026-11-19): una o varias opciones, en un
  campo o en el botón de la barra, con el buscador adentro si son más de diez o vienen del servidor. Nunca un select, un
  combo que se escribe, un menú propio, una lista de casillas ni un modal que sólo sirve para elegir: elegir varios es la
  pieza en modo múltiple, también adentro de un diálogo que guarda (2026-11-22). Todo lo que se elige va en la
  pieza (decisión del usuario, 2026-11-22, en toda la app): dos a cuatro opciones fijas, un Sí o No, los filtros de los
  listados, sin cantidades, y la carga de un formulario, nunca radios ni un segmentado; una casilla es sólo un sí o no
  suelto. Quedan afuera las vistas previas que imitan WhatsApp, las pestañas, los menús de acciones, «Ingresar con» del
  acceso, que conserva su segmentado con subrayado a pedido del usuario (2026-11-24,
  [la excepción](../design/visual-baseline.md#ingresar-con-con-su-subrayado--2026-11-24)), y el emoji de una carpeta, un
  formulario o un catálogo, que se elige en «Elegir ícono» con los dibujos a la vista (`EmojiDialog`, 2026-12-22,
  [la excepción](../design/visual-baseline.md#elegir-ícono-con-los-dibujos-a-la-vista--2026-12-21)).
- Un texto nombra su idioma sólo cuando no es el del menú (decisión del usuario, 2026-11-03; tablero NI1-A): «Original
  (Español): …», «En inglés: …», «· Inglés», la fila «Idioma» con «Inglés» al mandar un formulario. Lo que está en el idioma del menú (un error, un
  problema al publicar, un cambio, un PDF, la vista previa) no lo dice, y un formulario en un solo idioma, el del menú,
  no habla de idiomas ([detalle](../design/visual-baseline.md#el-idioma-sólo-cuando-es-el-otro--2026-11-03)).
- Los campos heredan fondo, borde, foco y validación. Conservar `aria-invalid`, `aria-describedby`,
  límites del contrato y autocompletado pertinente. No cambiar los controles solo para esconder
  una validación o un estado deshabilitado.
- Una casilla con texto usa `CheckboxField`; una celda de tabla usa `Checkbox` con nombre accesible.
  La etiqueta permite marcar la casilla. Si la consecuencia no es obvia, va en la (i) al final de su
  texto (`help`); el error explica qué corregir. Lo mismo vale para una opción de `RadioGroupField`.
- Un grupo de checks admite ninguno, algunos (`indeterminate`) y todos. El alcance de “todos” debe
  ser explícito: sección, resultados filtrados o página. No cambiar otras secciones ni seleccionar
  datos que la persona no puede administrar.
- Usar `Picker` para una opción entre pocas o muchas y `Picker` con `multiple` para varias (2026-11-22). Desde el
  mismo día, tampoco los filtros usan un segmentado. «Ingresar con» del acceso conserva el suyo, con subrayado, a pedido
  del usuario (2026-11-24). `Switch` corresponde a un
  ajuste que se aplica de inmediato y debe recuperar el valor ante un fallo. Configuración usa guardado explícito:
  Registro, Idioma, Listados y Zona horaria, `Picker`.
  No convertir esos borradores en guardados automáticos.
- Lo elegido se distingue sin dudas, nunca sólo con un tinte (decisión del usuario, 2026-11-03; tablero OE1-A). Lo
  elegido en la pieza, también un Sí o No o un filtro de estado (2026-11-22), lleva la tilde a la izquierda y, en
  varias, la casilla (`Picker`); una elección dentro de un menú de acciones, `DropdownMenuRadioItem` dentro de su
  `DropdownMenuRadioGroup`, con su tilde; la fila abierta de una tabla, `DataTable selectedRowKey`, y lo abierto en una
  lista con detalle, el tinte de la marca con una barra al inicio. `SegmentedControl` (rellena) y `RadioGroupField`
  quedan sólo en las vistas previas que imitan WhatsApp. No armar botones sueltos que se rellenan para elegir: eso es
  la pieza ([detalle](../design/visual-baseline.md#opción-elegida--2026-11-03)).
- Un control deshabilitado mantiene el valor legible. Si el motivo no es evidente, `DisabledReason`
  lo muestra sobre el mismo control, como tooltip y descripción accesible, sin íconos ni textos al
  lado ni debajo. Se abre al pasar el mouse, con el foco, con un clic o con un toque, y el clic no
  hace la acción (MA1-A, 2026-11-09; [detalle](../design/visual-baseline.md#el-motivo-de-lo-apagado--2026-11-09)).
  Los estados de validación no dependen solo del color.
- Una mutación conserva el borrador ante un fallo. Toda acción que tarda muestra que trabaja (decisión
  del usuario, 2026-10-31; tableros LC1-A y LC2-A): el botón con `pending` pone el aro y su gerundio
  («Guardando…») sin atenuarse ni aceptar otro clic; una confirmación con `pending` queda abierta hasta
  la respuesta; un listado que vuelve a leer pasa `refreshing` a su tabla. Anunciar éxito solo después
  de la respuesta. Invalidar las consultas afectadas,
  incluidos los conteos, el detalle y los permisos del usuario actual cuando corresponda.

## Botones y acciones

- Usar `Button`: acción principal `default`, secundaria `outline`, terciaria `ghost` o `link`,
  y `destructive` para confirmar una consecuencia destructiva. Los tamaños son los de la biblioteca.
- El texto nombra la acción: “Guardar”, “Crear usuario”, “Eliminar rol”. Dentro de un formulario,
  solo su envío usa `type="submit"`; el resto usa `type="button"`.
- Una acción que navega es un enlace (`Button asChild` cuando necesite aspecto de botón).
  Una acción que modifica o abre un diálogo es un botón.
- Un botón solo con ícono usa `IconButton` con nombre accesible. Los tooltips usan `ActionTooltip`
  y funcionan con foco de teclado y portales; no usar el atributo `title` como única explicación.
- Un control con texto deshabilitado por un motivo que no es obvio se envuelve en `DisabledReason`.
  No se usa mientras la acción trabaja ni en ítems de menú, que muestran su motivo adentro.
- «Exportar» es siempre `ReportExport` (`shared/reports`), en las acciones de `Page`, y saca lo que se ve, con sus filtros y su orden
  ([diseño](../design/visual-baseline.md#exportar-a-excel-y-pdf--2026-12-23)). Los archivos los arma el servidor: el navegador no genera planillas ni PDF.
- En un encabezado, a la vista va la tarea de la pantalla y lo que lleva a otro lado; lo demás que se hace con el objeto
  (anular, dar de baja, eliminar, ordenar) va en ⋮ con `ActionsMenu`, con lo destructivo al final, en rojo
  ([AC1-A](../design/visual-baseline.md#íconos-y-acciones)). «Corregir» una respuesta va a la vista: se corrige en el lugar (VF1-A).
- Los permisos se piden en la ruta y se reflejan en las acciones y el menú. La seguridad la decide
  el backend; la interfaz no inventa permisos ni usa roles como sustituto de ellos.

## Modales y formularios con ruta propia

- Un formulario corto sobre un listado usa `Dialog`; uno largo o con muchas secciones usa su
  propia ruta. No meter un editor extenso en un modal ni crear un modal con posición y overlay propios.
- Una tarea secundaria de una pantalla (los campos o las opciones de un catálogo, un mapeo dentro de una regla, elegir
  proyecto y tipo) va en un diálogo que abre un botón, y la pantalla muestra su resumen en una línea; no se despliega
  entera en la pantalla (2026-11-12).
- Componer `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription` cuando aporte contexto
  y `DialogFooter`. El pie tiene Cancelar y la acción concreta. Conservar navegación por teclado,
  cierre y tamaño adaptable; el contenido extenso debe poder desplazarse sin ocultar sus acciones.
- Montar el formulario solo mientras esté abierto, para inicializarlo con sus datos. Restaurar el
  foco con `useRestoreFocusOnClose` cuando lo abra un botón ajeno a `DialogTrigger`.
- Usar `ConfirmDialog` para eliminar, cambiar acceso o descartar cambios. Decir qué se afecta y
  nombrar la confirmación; no usar “Aceptar” sin explicar la acción.
- En un formulario con ruta propia, usar `Page.backTo`, `useBreadcrumbLeaf` y
  `useUnsavedChangesGuard`. La confirmación de salida permite seguir editando o descartar;
  se desactiva la guarda durante el guardado y se vuelve al listado después del éxito.

## Mensajes de error y notificaciones

El [contrato único de mensajes y estados](mensajes-y-estados.md) es obligatorio en todas las
pantallas públicas y privadas, incluidos formularios y diálogos. Define canales, duración,
cierre, acciones, dueño del aviso, fallbacks, accesibilidad y pruebas. No se redefine por feature.

- Resultados operativos, errores generales, warning e info: único Toaster abajo a la derecha.
- Validación de un dato: junto al campo/grupo, con asociación accesible; no repetirla en un toast.
- Decisión previa: ConfirmDialog. Condición duradera: dato, ayuda o estado del flujo.
- Carga inicial fallida: estado con Reintentar y causa en un único aviso. Refetch con datos previos:
  conservar el contenido y el borrador; no convertirlo en un vacío o borrar el editor.
- Un hecho tiene un dueño y no se anuncia dos veces. Una escritura incierta se revisa antes de repetirla.

Este contrato sustituye los errores generales encima de los botones y los Banner de operaciones.
El código existente tiene desvíos: el [plan de unificación](../plans/2026-09-30-unificacion-mensajes.md)
los releva por superficie y define el mecanismo y las pruebas que faltan. No se declara
uniformidad por haber escrito la regla ni por aprobar un test que solo comprueba el texto.

## Cómo se agrega una pantalla

1. Definir tarea, menú/ruta, cabecera, datos, controles, canal, dueño y recuperación de cada mensaje. Revisar el contrato
   funcional, permisos y esta guía; dibujar el tablero completo y obtener la elección
   del usuario según el fundamento visual antes de programar una pantalla nueva.
2. Componer los layouts y componentes existentes. Si falta una pieza reutilizable, agregarla a `shared`
   y documentar su contrato; conservar un único lugar donde se definen su aspecto y su comportamiento.
3. Cubrir carga, datos, vacíos, error/reintento, validaciones, éxito y falta de permiso según el caso.
   Probar teclado, retorno del foco, menú y tablas desde 320 px, y ambos idiomas.
4. Verificar lógica y recorridos con tests significativos, usando TDD donde haya lógica. Para mensajes,
   comprobar canal, cantidad, conservación del borrador y recuperación según el contrato común. No escribir
   pruebas que solo repitan clases CSS. Correr `npm run build`, `npm run lint` y `npm run test`.
5. Actualizar el fundamento visual cuando cambie una decisión común. Las propuestas se retiran al
   elegir; la sincronización pendiente de la biblioteca externa se registra sin presentar el Artifact
   como si ya hubiera sido actualizado.

## Apariencia global (2026-10-01)

La paleta de cuatro colores se edita en Configuración → Apariencia y se guarda en el
backend para todas las personas. La vista previa y Restaurar colores iniciales (Campo) trabajan sobre el
borrador; Guardar aplica el conjunto. Una sola composición de tema afecta pantallas
públicas, privadas y portales. Colores semánticos independientes; texto/foco/hover
legibles con paletas claras y oscuras. El guardado conserva revisión y relectura ante
conflictos o resultados inciertos. No inventar temas locales por feature.

## Historial de mensajes (2026-10-02)

La biblioteca define dirección, burbuja, metadatos y viewport mediante MessageHistory,
MessageBubble y MessageDateDivider. Los colores son tokens globales con contraste probado;
la feature adapta los estados reales y ofrece acciones según permisos, sin inventar entrega.
La fecha agrupa el día del perfil; hora y estado quedan fuera del cuerpo. Los formatos son
compartidos, sin cálculos por offset fijo. Cargar historial o recibir mientras se lee conserva
la posición; al cambiar de conversación se conserva el borrador. Recuperar texto nunca envía
ni sobrescribe un borrador; incertidumbre y revisión no se representan como entrega.

Los eventos de acceso reutilizan el historial aprobado con etiqueta y resumen traducido,
fecha y estado confirmados. Se deciden por metadata del servidor: el cuerpo sensible no se
renderiza ni se ofrece para recuperar como borrador. Sin metadata la historia es Unclassified;
ninguna frase determina autenticación. La atención Manual no afecta el acceso por código web.

## Inicio con consultas asistidas (2026-10-04)

`app/AuthenticatedHome` compone el Inicio base y el módulo opcional según capacidad instalada y
permiso actual; las features no se importan entre sí. La feature artificial-intelligence adapta
el estado confirmado del servidor a assistant-ui, con primitivas reutilizables en shared/ui/assistant.
El borrador permanece en memoria. La URL contiene sólo el identificador de conversación; preguntas,
respuestas e historial privado se limpian al cambiar de cuenta, perder permisos o cerrar la superficie.

Una pregunta explícita fija un UUID y un cuerpo inmutable. Tras una aceptación incierta se consulta
ese UUID; un 404 no habilita otra generación automáticamente. Recargas, GET, avisos en vivo, foco y Abort
de lecturas no generan ni cancelan operaciones durables. La cancelación solicitada es metadata
confirmada, y Running sigue vigente hasta el estado terminal del servidor.

Respuesta completa y fuentes tipadas se publican sin transportar claves, protocolos o URLs del
modelo al navegador. Enlaces lógicos se resuelven por lista local y permiso actual. Fechas usan
UTC y el formateador de la zona del perfil. El [contrato funcional](../../../ArquitecturaBase/docs/features/inteligencia-artificial.md)
conserva límites/calificación y el [registro de entrega](../../../ArquitecturaBase/docs/reviews/2026-10-04-inicio-asistente.md)
separa handlers falsos, persistencia real y piloto pendiente.
