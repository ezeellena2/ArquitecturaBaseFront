# Fundamento visual de ArquitecturaBaseFront

## Refinamiento de contornos y navegación — 2026-12-14

El titular aprobó una mejora general sobre la composición existente: superficies y filtros separados con
contornos suaves, divisiones visibles entre columnas, íconos de trazo delicado y los roles de usuarios como
texto, sin etiquetas. Los submenús desplegados conservan su sangría y llevan una guía corta y tenue por grupo;
el foco de teclado se distingue de la selección. Se mantienen la paleta Campo, la densidad y los controles.
La comparación de Usuarios, Configuración y WhatsApp fue una ilustración para elegir la dirección, no una
especificación de textos o funcionalidades nuevas.

Estado: **vigente**. Contrato visual versionado que comparten Codex y Claude. No repite las
[premisas](../guides/premisas-de-desarrollo.md) (interacción), el [estándar aplicado](../guides/estandar-visual.md)
(piezas, medidas, catálogo y controles) ni el [contrato de mensajes](../guides/mensajes-y-estados.md).

- Procedencia: [Sistema visual — ArquitecturaBase](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ) (Artifact privado de Claude).
- Biblioteca: [ArquitecturaBase UI](https://claude.ai/artifact/Ew763kqorVHSYeUqE8CZ7h) (Artifact privado, instalada en el lienzo).
- Revisión registrada del Artifact: **2026-09-24** (veintiún tableros), más la página «Formularios por WhatsApp»
  (2026-10-08/10), con los ajustes G2/G5 elegidos en la versión 75 el 2026-10-16. Reconciliación general con el código: **2026-10-02**; las actualizaciones de formularios se registran en su [diseño](formularios-whatsapp.md) y no implican sincronización del Artifact.
- Evidencia: [`src/test/visual/screenshots/`](../../src/test/visual/screenshots/), [`evidence/`](evidence/) y
  [`docs/verification/`](../verification/).

## Cómo se usa esta base

El Artifact requiere sesión y cambia fuera de Git: este documento congela lo aplicable. Precedencia:

1. Contratos funcionales y de seguridad del backend, permisos, accesibilidad, i18n y manejo de errores.
2. Este fundamento y lo codificado en `src/index.css` y `src/shared/ui`.
3. El Artifact como referencia visual, historial y fuente de propuestas.

Una propuesta dibujada no está implementada: necesita revisión, elección explícita y terminar en tokens,
componentes compartidos y tests. No se copia un valor aislado en una pantalla.

Un cambio pedido sobre una captura vale para toda la app (RF3; lo decidió el usuario el 2026-11-03 y quedó escrito el
2026-11-11): se buscan las pantallas y los diálogos parecidos, no sólo los que usan el mismo patrón, y la regla se escribe
general, en su sección de este documento.

## Pantalla nueva: primero el tablero

Una pantalla nueva arranca como tablero en el Artifact [Sistema visual — ArquitecturaBase](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ),
el que agrupa “Gestión de usuarios”, “Filtros”, “Formularios” y “Anatomía”. Un tablero por pantalla y siempre en ese
Artifact, nunca uno nuevo por pantalla o fase. Desde el 2026-10-10 el lienzo tiene una página por módulo con un índice arriba.

El orden no se invierte:

1. Se agrega el tablero con la funcionalidad completa, **arrancando de una plantilla** (hoy, “Plantilla · Listado”)
   y **armado con las piezas de la biblioteca**, no dibujado a mano (ver “La biblioteca de piezas”).
2. El usuario lo mira y elige. Sin elección explícita no se programa.
3. Recién ahí se programa; lo elegido termina en tokens, componentes compartidos y tests.

El tablero dice cómo se comporta la pantalla. Muestra, cuando corresponda:

- el layout con datos y la acción primaria;
- carga, vacío de “no hay datos” y vacío de “no hay coincidencias”;
- el error del listado o del formulario, con reintento cuando aplica;
- qué se ve y qué no sin permiso;
- el recorrido completo: diálogos, confirmaciones y a dónde vuelve cada salida;
- qué vive en la URL (página, tamaño, búsqueda, orden, filtros).

Es la lista del “Criterio de finalización de una pantalla”: si el tablero la cubre, cerrar es implementar, no
rediseñar. Al terminar, la pantalla suma su fila al “Mapa Artifact → proyecto” y se actualiza la revisión del encabezado.

Un plan, un ticket o una subtarea que programa una pantalla la ancla a su tablero elegido y al documento de `docs/design`
que lo registra («queda igual al tablero X»), y enumera su estructura: columnas, orden y qué va en cada celda. Una lista
de atributos sueltos («filas de 44 px, estado como punto») se puede cumplir entera y dar una pantalla que no se parece al
dibujo (2026-09-22). Al cerrar, la pantalla se compara con el tablero elemento por elemento
([revisión del cambio](../../../ArquitecturaBase/docs/guides/validar-un-cambio.md#antes-de-cerrar-lo-que-más-se-repite-en-las-revisiones)).

## Lista de chequeo de diseño

Todo tablero, toda pantalla y todo diálogo nuevo pasan esta lista antes de mostrarse para elegir y otra vez antes de
programarse (pedido del usuario, 2026-11-09). También lo que se suma a lo que ya existe: un control, un dato o un estado
nuevo en una pantalla o un diálogo se dibuja con la pantalla entera y se pasa la lista otra vez, no sólo por lo nuevo
(RF1, 2026-11-11). No agrega reglas: junta las de este documento, las
[premisas](../guides/premisas-de-desarrollo.md) y el [contrato de mensajes](../guides/mensajes-y-estados.md), y enlaza
cada una. Contestá las que apliquen y anotá en la nota del tablero cada diferencia aceptada, con su motivo; lo que no
pasa se corrige antes de mostrarlo o se muestra como una pregunta. Al programar, la
[revisión del cambio](../../../ArquitecturaBase/docs/guides/validar-un-cambio.md#antes-de-cerrar-lo-que-más-se-repite-en-las-revisiones)
compara la pantalla con ese tablero. Por qué hizo falta: [diálogos con la lista de chequeo](dialogos-con-la-lista-de-chequeo.md#por-qué-pasa).

1. **Entero y armado:** ¿el tablero muestra la pantalla o el diálogo entero, con sus estados y su recorrido, armado con
   las piezas de la biblioteca y no dibujado a mano? ¿Es un diálogo sólo si es breve y contextual?
   ([tablero](#pantalla-nueva-primero-el-tablero), [diálogos](#formularios-y-diálogos))
2. **Una tarea, zonas que se entienden solas:** ¿resuelve una tarea? ¿Cada zona es una cosa, en el orden en que se usa,
   sin partirla por tipo de control ni sumar superficies de adorno?
   ([una cosa, una zona](#una-cosa-una-zona--2026-11-08), [estructura](../guides/premisas-de-desarrollo.md#estructura-de-una-pantalla))
3. **El control según el dato:** ¿una colección va en una tabla; todo lo que se elige, en la pieza para elegir: una o
   varias opciones de una lista, aunque sean dos a cuatro fijas (también el idioma, «Filas por página» y un Sí o No), un
   filtro de un listado y la carga de un formulario, nunca en radios, un segmentado, una lista de casillas ni un modal
   que sólo sirve para elegir; una casilla, sólo para un sí o no suelto? ¿Un filtro de opciones va sin cantidades?
   «Ingresar con» del acceso es la excepción y conserva su segmentado con subrayado ([la excepción](#ingresar-con-con-su-subrayado--2026-11-24)),
   y el ícono de una carpeta del menú se elige en «Elegir ícono», con los dibujos a la vista ([la otra](#elegir-ícono-con-los-dibujos-a-la-vista--2026-12-21)).
   ([estructura](../guides/premisas-de-desarrollo.md#estructura-de-una-pantalla),
   [elegir de una lista](#elegir-de-una-lista), [filtros](#listados-y-filtros))
4. **Lo que se lee, en su lugar:** ¿cada dato va en un lugar fijo: los datos de algo en `DataList`, lo que pasa en orden
   en `StepList` y dos versiones en `ComparisonTable`, sin rótulos sueltos ni «Rótulo: valor» corrido? ¿Nada va debajo de
   otro dato: los datos de una opción en su campo o su columna («Artículo · Rubro»), y una respuesta con la forma de su
   formulario? ([lecturas](#lecturas), [nada debajo de otro dato](#nada-debajo-de-otro-dato--2026-11-22))
5. **Un dato por columna, que ordena:** ¿cada columna de una tabla o de una lista con columnas muestra un solo dato? En un
   listado, ¿toda columna con un dato ordena desde su encabezado y desde «Ordenar por», salvo Acciones, un ícono o varios
   valores? ([un dato por columna](#un-dato-por-columna--2026-11-09), [ordenar](#ordenar-por-columnas--2026-11-22))
6. **Sin leyendas:** ¿ningún texto debajo o al costado de un control, una sección o un título explica cómo funciona algo?
   ¿Lo que sirve está en la (i), y `hint` y `description` llevan sólo datos?
   ([diálogos](#formularios-y-diálogos), [leyendas y carga](#leyendas-y-carga--2026-11-01))
7. **Textos ciertos, una sola vez:** ¿cada texto sigue siendo cierto sin datos, con filtros, sin permiso, después de un
   error y al cambiar una opción de la misma pantalla, y nombra lo que pasa de verdad? ¿Nada se dice dos veces ni sobra:
   el estado del encabezado no se repite debajo, el idioma del menú no se nombra y no hay resúmenes que no ayuden a
   decidir? ([estructura](../guides/premisas-de-desarrollo.md#estructura-de-una-pantalla),
   [el estado, una vez](#el-estado-una-vez--2026-11-06), [el idioma](#el-idioma-sólo-cuando-es-el-otro--2026-11-03))
8. **Botones y lo apagado:** ¿cada botón nombra su acción; Cancelar va junto a la principal, que va última, y una
   destructiva, separada a la izquierda? ¿Lo apagado no lleva texto al lado, no cambia de lugar ni de forma y, si el
   motivo no es obvio, lo da sobre el control? ¿A la vista va sólo la tarea de la pantalla y lo que lleva a otro lado, y lo
   demás que se hace con el objeto va en ⋮, con lo destructivo al final? ([diálogos](#formularios-y-diálogos),
   [íconos y acciones](#íconos-y-acciones), [el motivo de lo apagado](#el-motivo-de-lo-apagado--2026-11-09))
9. **Lo elegido y la espera:** ¿lo elegido se distingue por algo más que un tinte? ¿Toda acción que tarda muestra el aro
   y su gerundio, y lo que carga ocupa el lugar de lo que va a llegar sin mover lo que ya se ve?
   ([opción elegida](#opción-elegida--2026-11-03), [leyendas y carga](#leyendas-y-carga--2026-11-01),
   [esqueletos](#esqueletos-de-carga--2026-11-06))
10. **Estados y mensajes:** ¿están la carga, los dos vacíos, el error con reintento, la
    [falta de permiso](#la-falta-de-permiso--2026-11-24), la espera de un 429 y el conflicto? ¿Cada mensaje tiene su canal
    y un solo dueño: el resultado en el aviso de abajo, la validación junto al campo y la decisión en una confirmación?
    ([tablero](#pantalla-nueva-primero-el-tablero), [mensajes](../guides/mensajes-y-estados.md))
11. **Lo mismo, igual en toda la app:** ¿lo que ya tiene forma en otra pantalla se ve con la misma pieza (los filtros
    aplicados, como chips; los datos de una cuenta, en `AccountRows`)? ¿Usa sólo tokens, los cinco niveles de letra y
    los seis pasos de espacio, en `rem`? ¿Toda fecha, sólo con números (`03/11/2026`)? ¿Todo número, con los miles y
    los decimales de su idioma (`1.210`, `1,210`)?
    ([principios](#principios-del-sistema), [escala y forma](#escala-y-forma), [fechas](#fechas-sólo-con-números--2026-11-10),
    [números](#números-con-la-región-de-cada-idioma--2026-11-12))
12. **Celular, teclado e idiomas:** ¿funciona desde 320 px sin desplazar la página de costado, con 44 px para tocar, con
    teclado y lector de pantalla, en español y en inglés, y una colección guarda su estado en la URL?
    ([responsive y accesibilidad](#responsive-y-accesibilidad-mínimos), [criterio de finalización](#criterio-de-finalización-de-una-pantalla))

## La biblioteca de piezas

Desde el 2026-09-23 el lienzo tiene [ArquitecturaBase UI](https://claude.ai/artifact/Ew763kqorVHSYeUqE8CZ7h): las piezas
de `src/shared/ui` y `src/layouts`, con los mismos nombres, medidas y tokens, que un tablero monta
(`<x-import component-from-global-scope="AB.Button" variant="outline">`).

- **Una pantalla nueva se arma, no se dibuja.** Se duplica la plantilla y se cambian entidad, columnas y filtros; lo que
  la plantilla resuelve (acción primaria, vacíos, error, sin permiso, diálogos) no se vuelve a decidir.
- **Cada pieza tiene su gemela en el código** y su ficha lo dice (“En el código: `shared/ui/button.tsx`”).
- **Un cambio de aspecto se hace en la biblioteca y en `shared/ui` a la vez.** Nunca en uno solo.
- **Fuentes en el Artifact de la biblioteca**, `components/src/` (un `.jsx` por grupo, `css/` y `build.mjs`).
  `node build.mjs <carpeta del front>` regenera el paquete con el rolldown del front; después se copian `bundle.js`,
  `bundle.css`, `index.d.ts` y `tokens.json` al lienzo, en `project/ds/ab/`. Pasos: `components/src/COMO-SE-ARMA.txt`.

La barra de un listado, con “Más filtros” y la selección por catálogo (`FilterSelect`/`MoreFilters` en el Artifact), es `FilterBar`.
Composiciones que siguen en sus consumidores: punto de estado (`StatusDot`) en `identityCell`
de `features/users/columns.tsx`; avatar de cuenta en `Sidebar.tsx` y `UserMenu.tsx`, con `initialOf`. `Surface` y
`FilterChip` ya están en `shared/ui`. `FormError` general no se promueve: es un desvío a migrar al aviso común.

**Deuda de sincronización** (está en `shared/ui` y no en la biblioteca; abrir el Artifact requiere autorización
explícita): tokens Campo, contextos y cabeceras; `FilterBar`, `Picker` (DS1-A y DS2-A), `Surface`, `FilterChip`,
`TableSectionToggle`, `TableRowHeader`, `EmptyState embedded`, `Button inline/touch`, `Banner`, `RadioGroupField`, `VerificationBadge`, `PhoneField`, `OtpInput`, `CheckboxField` con
`error`, `Spinner decorative`, `DisabledReason`, `InfoTip` y las props `help`, `Button`/`IconButton` con `pending`,
`ConfirmDialog` con `pending`, `Table`/`DataTable` con `refreshing` y `numeric`, la línea entre columnas, la opción elegida
(OE1-A), `StepList` y `DataList` (LR1), `ComparisonTable` (LR2-A), `AccountRows` y `VerificationBadge hint` (PF1-A), `FormField beside` y `FormSkeleton stacked` (IA1-A), el tooltip que conserva sus renglones (RO1-A), `Page` con `backTo`/`status`, `ConfirmDialog` con `cancelLabel`, caparazón `h-svh`, migas
de cuatro niveles; íconos `Mail`, `Smartphone`, `Check`, `Info`, `AlertCircle`, `AlertTriangle`, `Clock`, `Ban`, `Eye`,
`CheckCheck`, `Send`, `Link`, `Bell`, `ExternalLink`; tokens `success-*`, `warning-*`, `danger-700`; y las piezas posteriores al 2026-10-02.

## Principios del sistema

- **Un sistema, no una colección de pantallas.** La coherencia nace de piezas compartidas.
- **Superficies comunes.** `Surface` y `DialogContent`: fondo blanco, borde de 1 px, radio de 6 px. Sin tarjetas que
  la tarea no necesita; `EmptyState embedded` evita otro borde dentro de la tabla.
- **Una banda de superficie.** `Surface` y tablas usan `--color-surface-header`; `Page`, `--color-page-header`; el
  diálogo conserva su encabezado blanco.
- **Cuatro estados:** normal, hover, seleccionado y foco, con los mismos roles en navegación, tablas y listas.
- **Lo elegido se distingue sin dudas** ([OE1-A, 2026-11-03](#opción-elegida--2026-11-03)): un relleno, una tilde, un
  punto, un subrayado o una barra, nunca sólo un tinte; da 3:1 contra lo no elegido y su texto, 4,5:1, en cualquier
  paleta de Apariencia.
- **Nada debajo de otro dato** ([VF1-A, 2026-11-22](#nada-debajo-de-otro-dato--2026-11-22)): cada dato va en su campo,
  su columna o su renglón. Los datos de una opción van en un campo o una columna propios, «Pregunta · Dato», o no van.
- **Cinco niveles tipográficos:** título de pantalla, de sección, cuerpo/dato, secundario y rótulo. Un sexto requiere
  ampliar el sistema. Título de pantalla con peso 600.
- **Seis pasos de espacio:** 4, 8, 12, 16, 24 y 40 px (8 entre controles, 16 dentro de superficies, 24 entre secciones).
- **La marca significa acción:** `brand` para acciones, selección y foco. Éxito, atención y peligro tienen roles
  propios; peligro solo para consecuencias destructivas.
- **El idioma, sólo cuando es el otro** ([NI1-A, 2026-11-03](#el-idioma-sólo-cuando-es-el-otro--2026-11-03)): un texto
  nombra su idioma («· Inglés», «En inglés: …», «Le llega en inglés.») sólo cuando no es el del menú. Lo que está en el
  idioma del menú no lo dice, y un formulario en un solo idioma, el del menú, no habla de idiomas.
- **Un dato que sirve para dos cosas dice el estado de cada una** ([PF1-A, 2026-11-03](#mi-perfil-y-el-chat-de-whatsapp--2026-11-03)):
  el número dice si sirve para entrar («Verificado») y, aparte, si su chat está vinculado y hasta cuándo llegan los
  avisos, con la acción que lo arregla.
- **Lo que carga no mueve lo que ya se ve** (2026-11-05): un bloque de carga ocupa el lugar y la medida de lo que
  reemplaza, como un renglón del menú o el avatar con el lugar de su flecha, y un dato que se suma a algo visible, como
  el número de «Formularios» en el menú, carga en su mismo renglón. No se agrega un renglón debajo que desaparezca al
  llegar el dato y haga subir al resto.
- **Un bloque de carga se distingue de la superficie donde está** (2026-11-05), como en la página. En el panel claro
  del menú y en el avatar de la barra superior, donde el tono apagado de la página no se distinguía, es un tinte del
  texto sobre lo que tenga detrás: se ve sobre la superficie y sobre el renglón señalado.
- **El estado, una vez** ([EP1-A, 2026-11-06](#el-estado-una-vez--2026-11-06)): lo que dice la etiqueta del encabezado no
  se repite debajo. Una zona aparece sólo si aporta algo que la etiqueta no dice (qué corregir, quién y cuándo) y su
  título no la repite; la acción que destraba ese estado va con las acciones del encabezado, y por qué la principal está
  apagada, en su motivo (`DisabledReason`).
- **Una cosa, una zona** ([IA1-A, 2026-11-08](#una-cosa-una-zona--2026-11-08)): lo que se configura y se guarda junto
  —una conexión, un registro— va en una sola `Surface`: sus campos en el cuerpo, en el orden en que se completan, cada
  botón al lado del dato que toca y lo que actúa sobre todo el conjunto, en la banda. Se parte en zonas sólo cuando son
  cosas distintas, que se entienden por separado, o pasos de un recorrido; nunca por tipo de control (los desplegables
  en una, los botones en otra, las opciones en otra).
- **Lo apagado se explica en el mismo control** ([MA1-A, 2026-11-09](#el-motivo-de-lo-apagado--2026-11-09)): si el
  motivo no es obvio, aparece arriba del control apagado, como tooltip, al pasar el mouse, con el foco, con un clic o
  con un toque, y el clic no hace la acción. Al lado no va nada: ni ícono, ni texto, ni candado. Responde el control
  entero, y el control no cambia de lugar ni de forma al apagarse o encenderse.
- **El color nunca comunica solo:** todo estado lleva texto, ícono accesible o ambos.
  - **Excepción:** en Usuarios el estado es un punto delante del correo (verde activo, rojo inactivo) con la palabra en
    `sr-only`. Habilitar (check) y deshabilitar (encendido) son íconos con nombre y tooltip, y piden confirmación. No se
    repite en otro listado sin compararlo antes.

## Paleta Campo aplicada, solo colores — 2026-10-02

Solo colores, sin cambiar componentes: acciones `#285A3D`, navegación `#24352B`, encabezados
`#DFE8D9` y filas `#F4F6F0`, con tonos derivados y texto oscuro. Reemplaza a Jade. No se promovieron las pantallas de
campo, la escala de 44 px ni la simulación offline. `initialAppearance`, la vista previa y los tokens expresan la misma
base. El backend migra solo una instalación con los cuatro colores Jade originales; una personalizada se conserva entera.

Tonos en `@theme` y alias de controles en `:root` de `src/index.css`, por función y sin selectores por ruta (prefijo `--color-`):

| Zona | Tokens |
| --- | --- |
| Menú principal y panel secundario | `nav-surface`, `nav-foreground`, `nav-muted`, `nav-hover`, `nav-accent`; `subnav-surface`, `subnav-hover` |
| Barra superior, también en acceso | `topbar-surface`, `topbar-foreground`, `topbar-muted`, `topbar-border` |
| Encabezados | `page-header`; tabla y bandas: `surface-header`, `content-heading` |
| Filtros y campos | `filter-surface`; `control-surface`, `control-border` |
| Superficies y texto | `canvas`, `surface`, `surface-muted`, `border`, `content`, `content-muted` |
| Acciones | `brand-500`, `brand-600`, `brand-ink` |
| Filas | `table-row-alternate`, `table-row-hover`, `table-section`, `table-section-foreground` |

Los contextos `navigation-surface`, `subnavigation-surface` y `topbar-surface` se aplican una vez en los layouts; los
portales usan el tema global. Los campos comparten fondo y borde; foco, validación y deshabilitado conservan sus señales.
`shared/ui/theme.test.ts` comprueba contraste.

## Escala y forma

Escala compacta para administración; el acceso público usa controles de 44/46 px.

- **Escala de escritorio al 75 %** (elegida el 2026-10-28). Las medidas de este documento son nominales, sobre una
  raíz de 16 px. En escritorio (≥ 1024 px y puntero fino) `src/index.css` pone la raíz en 75 % y la app entera se ve
  como con el zoom del navegador en 75 %: 14 px se leen 10,5 y un control de 30 mide 22,5. Celular y tablet quedan en
  16 px. Por eso toda medida va en `rem` o en la escala de Tailwind (`w-55`, no `w-[220px]`); en px quedan solo los
  bordes y contornos de 1 y 2 px, los anillos de foco y los breakpoints.
- **Clara y verde.** Canvas y superficies blancos; `surface-muted` y líneas delimitan. `<html>` sin `class="dark"`; `color-scheme: light`.
- **Acción verde:** `-50`/`-100` fondos suaves, `-700` texto encima, `-600` relleno con `--color-brand-ink` blanco.
- **Texto una talla abajo** (`--text-*` en `@theme`): la interfaz se lee en 14 px (`text-sm`), también en el ingreso.
- **Medidas del caparazón:** barra superior 48, menú 220 (56 contraído), panel de Administración 224, ítem de menú 30
  mínimo (los nombres largos pueden ocupar varias líneas). Controles, filas y cabeceras: ver el estándar.
- **Esquinas:** 5 px en controles (`--radius-control`) y 6 px en tarjetas (`--radius-card`).
- **Sin sombras**, salvo los popovers: profundidad por escalón de luz y línea de 1 px.
- **Marca de la instalación** ([ME1-A, 2026-11-27](marca-por-empresa.md)): el logo que sube cada empresa va en la banda de arriba
  del menú y, sin logo, su nombre en texto; contraído, su ícono o nada. Nunca un cuadrado de color en su lugar.
- **Quitados:** cuadrado de logo, ícono de sección en `Page` (la prop `icon` no existe),
  versalitas espaciadas en rótulos, pastillas redondas de estado y avatares circulares.
- **Ítem activo del menú:** barra de 2 px y peso tipográfico, no una pastilla. En el menú principal, la barra y el texto
  son del acento del menú que elige cada instalación (ME3-B); con la paleta inicial, el texto sigue blanco.
- **Public Sans** (`@fontsource-variable/public-sans`) por defecto; cada instalación puede elegir otra de una lista cerrada
  (ME4), con la misma escala y los mismos pesos. Tablas con figuras tabulares por CSS.

## Encabezados

Tres niveles: **pantalla** (uno por ruta, título y acción primaria, sin ícono), **superficie** (abre tabla, formulario,
diálogo o panel) y **grupo** (rotula una lista sin caja, como una sección del menú). La pantalla usa `Page`:

- Banda de **48 px mínimos**, `--color-page-header` y borde inferior, adherida en escritorio. Si título y acciones no
  entran en un renglón, las acciones bajan al borde derecho y el título queda entero. En móvil no se adhiere y
  título, estado y acciones pueden ocupar varias filas. Sin estado expandido, antetítulo, descripción ni ícono.
- Título de la pantalla abierta y su acción primaria a la derecha.
- Pantalla hija: `backTo`, caja de 24 px con flecha de 14 px, tooltip, sin borde permanente y nombre accesible que dice
  a dónde vuelve. `status` acompaña al título sin formar parte del nombre y muestra solo el estado del objeto, como
  «Activo» o «Dado de baja», que no se repite debajo ([EP1-A](#el-estado-una-vez--2026-11-06)). No muestra «Cambios sin
  guardar» ni números de revisión: que Guardar esté habilitado ya dice que hay cambios. Una prueba de arquitectura impide que un locale vuelva a ofrecer ese estado.
- Migas en la barra superior, tres niveles (`Inicio / Gestión de usuarios / Usuarios`); una ruta hija suma la hoja
  (`… / Roles y permisos / Soporte`) con `useBreadcrumbLeaf`. Hasta que la pone, el padre queda último sin marcar como actual.

## Navegación

- Arriba, las pantallas del día a día; abajo, **Administración**, separada por una línea. Un submenú tiene un padre
  `button` con `aria-expanded` e hijos indentados con guía vertical, ícono y sangría; vive en el menú lateral, no en
  pestañas del encabezado. Un grupo rotulado (`ADMINISTRACIÓN` en versalitas) sigue siendo posible para lo de todos los
  días; Administración ya no lo usa.
- **Administración abre un panel propio** (224 px, `subnavigation-surface`). Desde el 2026-12-16 agrupa los destinos por tema,
  con un ícono propio para cada ajuste. Después de Gestión de usuarios vienen Configuración (General, Apariencia y Tareas
  automáticas), IA y negocio (Inteligencia artificial e Información del negocio), Módulos (WhatsApp, Formularios y Soporte)
  e Integraciones (ARCA, Bases externas y Conexiones MCP). Consumo tiene acceso directo al final del panel.
  Se abre solo en sus rutas y se cierra al salir; adentro, con el mismo botón o la flecha del borde, que esconde la de
  contraer el menú. En el teléfono se despliega en el cajón. El cajón mide hasta 17 rem para que las palabras de los
  submenús entren enteras y deja al menos 2,75 rem a la derecha para cerrarlo con un toque.
- **Los grupos arrancan plegados y el activo se despliega solo**, calculado en el render; solo se abre el activo. El
  plegado manual no se recuerda; la barra contraída sí. `layouts/navigation.ts` abastece panel, cajón y barra contraída.
- **Agrupar no cambia rutas:** `/usuarios` y `/roles` no se anidan; enlaces guardados y `returnUrl` siguen igual.
- **Cada hijo conserva su permiso:** sin ninguno no se ve el grupo. Se pide en la ruta y se repite en la navegación.
- Contraída: íconos centrados en controles de 30 px, también los botones de los paneles y los bloques de carga
  (2026-11-05; antes medían 40 y el menú se corría al llegar los permisos); el aviso de error va en un recuadro de 40,
  separador corto en lugar del rótulo y control de plegar de 20 px sobre el borde. Sin submenús: los hijos suben como
  íconos sueltos; Administración sigue siendo un botón que abre el panel.
- **«Soporte» va al pie del menú** ([SO1, 2026-11-29](soporte.md)), antes de Administración y debajo de su línea, con el
  ícono de ayuda (`HelpIcon`, un círculo con un signo de pregunta), sólo con el módulo `helpdesk` instalado y el permiso de
  pedir ayuda. Es un enlace, no un panel: contraído, su ícono con el nombre en el tooltip, y en el cajón, un renglón más.
- **Cada carpeta del primer nivel es un menú** ([CM1 a CM6, 2026-11-20](carpetas.md#cm1-a-cm6-las-carpetas-son-menús-aprobado-y-programado-el-2026-11-20)):
  van después de WhatsApp y antes de Administración, en su sección con la línea de siempre, en orden alfabético y cada una con
  su ícono, y después de ellas, «Nueva carpeta» para quien administra formularios. Cada carpeta abre su panel como
  Administración: en la banda de 3 rem, el ícono, el nombre y su ⋮ de 1,5 rem sin recuadro; arriba, sus formularios activos;
  debajo, un grupo plegable por subcarpeta (nunca más de dos niveles), abierto sólo el del formulario abierto, con su ⋮ al
  pasar el mouse o con el foco y siempre en una pantalla táctil; al final, «Agregar formularios». Lo vacío lo ve sólo quien
  administra, en gris y en `text-xs`. Un formulario abierto desde el menú queda marcado, con su panel abierto, y las migas
  nombran la carpeta («Repartos / Control de carga»).
- **«Nueva carpeta» y «Agregar formularios» son renglones del menú con su +.** Es una diferencia aceptada con el resto del
  menú, que sólo lleva a otro lado: el menú es el único lugar de las carpetas, y lo escondido en un «…» fue lo que el usuario
  no encontró. Quien sólo carga ve las carpetas con algo que puede abrir, sin esos renglones ni los ⋮.
- **En el cajón** cada carpeta es un grupo, con sus subcarpetas adentro y el ⋮ en su renglón, y se abre una a la vez; **con la
  barra contraída**, su ícono con el nombre en el tooltip abre el panel, y «Nueva carpeta» es su +. **Mientras se lee** la
  sección no ocupa lugar, ni su línea: un bloque que desapareciera sin carpetas haría subir al resto. Si falla, el aviso del
  menú con «Reintentar».
- **Cada reporte está en el menú de su área** ([RM1-C, 2026-12-23](#reportes-en-el-menú--2026-12-23)), en la misma lista que las carpetas.

## Íconos y acciones

- 16 px en línea y navegación, 18 px en acciones de fila, 14 px el volver de `Page`.
- Grilla de 24, trazo aproximado de 1,5, puntas redondeadas. Sin emoji. Los controles de un video van rellenos, como en
  un reproductor: ▶, el punto rojo de «Grabando» y el cuadrado de «Detener»
  ([SO30-B, SO31-A y SO32](soporte.md#la-fase-3-video-y-borrar-pedidos-so30-b-so31-a-y-so32-a-so35)), que
  `icons.test.tsx` lista aparte.
- Configuración usa `SettingsIcon`; General, `PreferencesIcon`; Apariencia, `PaletteIcon`.
- SVG decorativo (`aria-hidden="true"`); el botón lleva el nombre contextual (“Eliminar a ana@ejemplo.com”).
- Toda acción sin texto usa `ActionTooltip`: hover y foco, Escape, el puntero puede pasar a la ayuda, se ajusta a los
  bordes y vive en un portal. Un solo `TooltipProvider`; se monta solo abierto; textos del namespace del módulo, también
  en botones deshabilitados. Un botón con texto visible no repite su nombre en un tooltip; si está apagado por un
  motivo que no es obvio, `DisabledReason` lo muestra sobre el mismo botón ([MA1-A](#el-motivo-de-lo-apagado--2026-11-09)).
- En una fila, inocuas primero y destructiva última; el rojo aparece al interactuar. Sin permiso, no se renderiza.
- **Una fila de tabla no lleva botones ni enlaces con texto** (2026-11-20, en toda la app). Lo que se hace con la fila
  (cargar, crear, revisar, agregar, restaurar, reactivar, descartar) es un ícono con su nombre en el tooltip y el dato de
  la fila en el nombre accesible, en la columna «Acciones», al borde derecho: en un listado, el grupo de `RowActions`;
  en una tabla que se edita en el lugar (las opciones de un catálogo, los renglones), `IconButton` como los demás de esa
  fila. Ir a otro lado sigue siendo un enlace (`RowActions` con `to`); una acción que tarda cambia su dibujo por el aro
  (LC1-A) y se apaga mientras otra fila guarda. Lo que es un dato de la fila (el nombre que la abre, el número de la
  última respuesta, lo que espera aprobación) sigue siendo texto. En el celular, la tarjeta de un listado puede llevar
  su botón con texto a todo el ancho, como la Biblioteca. Reemplazó a los botones con texto de Formularios («Cargar»),
  Formularios que faltan, la Biblioteca, «Por aprobar» («Revisar») y las opciones de un catálogo.
- **Qué va a la vista y qué en ⋮** (AC1-A, 2026-11-11, en toda la app). A la vista, con texto, la tarea de la pantalla:
  guardar y descartar en un editor, publicar, crear o agregar en un listado, exportar la planilla, aprobar o rechazar lo
  que espera una decisión; la principal, última. Ir a otro lado y bajar (pantalla completa, la conversación, el PDF): íconos
  con su nombre en un panel y texto en la banda de una pantalla (TL3-A). En ⋮ (`ActionsMenu`), lo demás que se hace con el
  objeto: anular, dar de baja, reactivar, eliminar, descargar la plantilla, ordenar; lo destructivo al final, en
  rojo y después de una línea, y un ítem apagado con su motivo adentro. Quedan fuera el pie de un diálogo y las filas de una
  tabla. El diseño y la tabla de las pantallas que cambiaron están en [acciones del encabezado](acciones-del-encabezado.md).

## Listados y filtros

Complementa las [premisas](../guides/premisas-de-desarrollo.md#filtros-y-búsqueda):

- Un buscador de texto libre, siempre visible. Hasta tres filtros frecuentes al lado; el resto en «Filtros»
  (`FilterPanel`), con su contador de aplicados, que aplica cada cambio enseguida, como «Columnas» (PL1-A, 2026-11-02). Con uno solo de
  resto, «Más filtros» abre su lista. Búsqueda y filtros rápidos también aplican sin botón. En el celular, todo va detrás de
  [un botón al lado del buscador](#filtros-con-varias-opciones--2026-12-22).
- **Un filtro de opciones es un desplegable simple**, en toda la app ([PL2-A y FO1-A](#los-filtros-de-opciones-en-toda-la-app--2026-11-03)):
  la [pieza para elegir](#elegir-de-una-lista), con su botón en la barra y con el campo adentro de «Filtros». Cerrado
  dice «Todas» (o «Cualquier …») o la elegida; abierto, «Todas» primero, una opción por renglón, sin la cantidad ni texto
  debajo, con la elegida tildada y ninguna apagada por no traer nada. Cada filtro declara si acepta una o
  [varias](#filtros-con-varias-opciones--2026-12-22). Si son muchas o vienen del servidor
  (las opciones de un catálogo, las personas), se escribe en el buscador de adentro de la lista, no en el campo: es el
  punto de PL2-A y FO1-A que cambió DS1-A (2026-11-19). Ningún filtro lleva cantidades (2026-11-22, por decisión del
  usuario: «los filtros también, todo en desplegable»): los segmentados que decían la cantidad de cada conjunto
  («Activos (8) · Dados de baja (2)») también pasaron a la pieza, con el botón de la barra
  ([FO1-A](#los-filtros-de-opciones-en-toda-la-app--2026-11-03)).
- Filtros activos como chips removibles y una única acción “Limpiar todo”. Sin coincidencias, el vacío dice cuántos
  filtros hay y permite limpiarlos. Cambiar el orden también vuelve a la página 1.
- **La cantidad, al pie** (PL1-A, 2026-11-02): cuántos resultados hay lo dice la paginación, y la barra no lo repite
  («5 respuestas»). Lo que espera una acción, como lo que falta aprobar, va en su propia solapa con la cantidad
  («Por aprobar (N)»), no en una banda arriba del listado.
- **Toda columna con un dato ordena** ([OT1-C, 2026-11-22](#ordenar-por-columnas--2026-11-22)), desde su encabezado y desde
  «Ordenar por», último en la barra. La flecha marca la columna; lo vacío va al final y un estado sigue el orden del circuito.
  Una tabla paginada ordena en la base; una entera, en el navegador con la misma pieza.
- El backend filtra, ordena y pagina; el front no simula resultados sobre una página parcial.
- Selección masiva con checkboxes nativos o equivalentes con nombre accesible.
- **Líneas entre columnas y números a la derecha** ([A, 2026-11-02](#líneas-entre-columnas--2026-11-02)). Toda tabla,
  planilla o lista, lleva una línea fina entre columnas, en el encabezado y en el cuerpo, del tono de las líneas entre
  filas, y sus columnas de números (cantidades, medidas, importes, el número de fila) van a la derecha, encabezado
  incluido. La tabla cierra abajo con la línea de su última fila, salvo cuando toca el borde de su superficie, que ya
  la cierra; un código o un número con guiones («30-71458236-9») no se parte en dos renglones.
- **Un dato por columna** ([UD, 2026-11-09](#un-dato-por-columna--2026-11-09)). Cada columna de una tabla, planilla o
  lista con columnas muestra un solo dato, y su encabezado lo nombra. Si dos datos importan, cada uno va en su columna;
  si uno no importa, se saca. Cuentan como un dato la fecha y la hora de un mismo momento, un valor con su unidad, varios
  valores de un mismo dato (los roles de una persona, las opciones elegidas) y un dato con su enlace. No van juntos en
  una celda un número con su fecha y su estado, «fecha · persona», un estado con su versión («Publicado · versión 3»),
  una etiqueta junto al dato («Corregida», «Sin verificar»), el resumen de otra tabla («3 · Resma A4 75 g, …») ni, en
  un renglón debajo, un estado, una fecha o una persona. Un encabezado o una banda nombran una sola cosa. Una columna
  que sólo tiene sentido en una vista aparece sólo en esa vista, como «Estado» en la planilla. Valen tres excepciones,
  que eligió el usuario: un texto secundario en gris debajo del dato, como una descripción o un detalle, que no se
  ordena ni se filtra; el punto de estado de Usuarios ([principios](#principios-del-sistema)); y las listas que no son
  tablas, que siguen la regla de [lecturas](#lecturas).

## Formularios y diálogos

Complementa las [premisas](../guides/premisas-de-desarrollo.md#formularios-y-selección):

- Etiqueta arriba. Ancho según el contenido; una columna salvo pares cortos relacionados.
- **Sin leyendas explicativas** (decisión del usuario, 2026-10-31): debajo o al costado de un control, de una sección o
  del título de un diálogo no va un texto que explique cómo funciona. Esa ayuda va en el ícono de información con su
  tooltip, como «Papel» en «Campos de…». El renglón debajo del campo queda para su error de validación, sin saltos.
  Ningún campo productivo fuera de `FormField` sin razón documentada.
- Se valida al enviar; después del primer error, en vivo mientras se corrige.
- Cancelar junto a la primaria, que va última; una destructiva, separada a la izquierda.
- **Toda acción que tarda muestra que está cargando** (decisión del usuario, 2026-10-31): no alcanza con apagar el
  botón, y no tapa la pantalla ni pierde lo escrito. La forma la eligió el usuario el 2026-11-01 (ver
  [Leyendas y carga](#leyendas-y-carga--2026-11-01)): el botón con el aro y el gerundio, sin atenuarse (`Button pending`,
  LC1-A); la confirmación abierta hasta la respuesta (`ConfirmDialog pending`); un listado que vuelve a leer, con una
  línea que corre bajo el encabezado y las filas anteriores atenuadas y fuera de alcance (`refreshing`, LC2-A).
- **Un botón está habilitado o deshabilitado, sin explicaciones al lado** (decisión del usuario, 2026-10-23):
  - no se agregan textos debajo ni al costado, como «No hay cambios para guardar», «Revisá los datos marcados antes de
    guardar» o «Guardá … antes»;
  - los botones no cambian de lugar ni de forma con cada acción;
  - si el motivo de un deshabilitado no es obvio, va sobre el mismo control, como tooltip, y se abre al pasar el mouse,
    con el foco, con un clic o con un toque, sin íconos al lado (`DisabledReason`, [MA1-A](#el-motivo-de-lo-apagado--2026-11-09));
  - los errores se marcan en sus campos.
- **Las acciones de una superficie van al borde derecho de su encabezado,** a la altura del título.
- Breve y contextual: diálogo. Largo, seccionado o compartible: ruta propia. Un único valor puede editarse en línea.

## Elegir de una lista

Una sola pieza para elegir una o varias opciones de una lista, en toda la app (DS1-A y DS2-A, 2026-11-19). En la prueba
integral, en «Editar usuario», Roles y «Sucursal asignada» se veían y se manejaban distinto: había seis formas de elegir de
una lista, cada una puesta cuando apareció su caso. En el lienzo aparte
[Desplegables: una sola pieza](https://claude.ai/artifact/87Bkvms9FrDK76HWdFskKE) (el Sistema visual no se abre desde
Claude Code; «DS · Hoy» tiene las capturas de antes) el usuario eligió la **DS1-A**, un botón que abre la lista, con el
buscador adentro cuando son muchas; descartó DS1-B (el campo que se escribe, con chips) y DS1-C (elegir en un diálogo).
Para varias eligió la **DS2-A**, los nombres y «y N más»; descartó DS2-B (chips debajo del campo) y DS2-C («3 de 8»). Las etapas y dónde se usaba cada pieza se recuperan desde la
[procedencia](../../../ArquitecturaBase/docs/history/README.md#cierre-del-2026-11-26).

**Todo lo que se elige va en la pieza** (2026-11-22, por decisión del usuario): una o varias opciones, de dos a cuatro
fijas, un Sí o No, los filtros de los listados (con el botón de la barra y sin cantidades, [FO1-A](#listados-y-filtros))
y la carga de un formulario. Para elegir ya no se usan `RadioGroupField`, `SegmentedControl` ni listas de casillas; una
casilla suelta de sí o no sigue siendo casilla. Las excepciones son «Ingresar con» del acceso, que conserva su segmentado con
subrayado ([abajo](#ingresar-con-con-su-subrayado--2026-11-24)), y el ícono de una carpeta del menú, que se elige en su
diálogo con los dibujos a la vista ([abajo](#elegir-ícono-con-los-dibujos-a-la-vista--2026-12-21)).

- **Cerrada, un campo con su flecha fina** que dice lo elegido, igual para una y para varias; sin nada elegido, lo dice
  en gris («Sin zona», «Elegí una opción»). En la barra de un listado el filtro conserva su botón («Cualquier rol»,
  «Columnas», «Más filtros») y abre la misma lista.
- **La lista** lleva el borde, la sombra y el renglón de 24 px de los menús, con la barra de desplazamiento fina, y mide
  el ancho del campo; la de un botón de barra, el de sus nombres, con un tope. Cada opción lleva su descripción en gris
  debajo del nombre, y una apagada, su motivo después del nombre («· motivo», [MA1-A](#el-motivo-de-lo-apagado--2026-11-09)).
- **El buscador va adentro**, arriba de la lista y con el foco puesto, cuando hay más de diez opciones o vienen del
  servidor, con la cantidad debajo («38 opciones»). Sin buscador, escribir una letra lleva a la primera opción que
  empieza así.
- **«Todas» o «Sin …» va primero**, con el color del texto y separada de las demás por una línea.
- **La elegida lleva su tilde a la izquierda** ([OE1-A](#opción-elegida--2026-11-03)); en varias, una casilla, y marcar
  no cierra. Con un tope, la lista dice «Hasta 5» y, al llegar, «Elegiste 5 de 5», y las demás se apagan.
- **Del servidor**, como la pregunta de catálogo: la espera, «Ninguna opción coincide…», «Mostrar 20 más» y el error con
  «Reintentar». Con varias, las elegidas que no están en la página van primero ([LR3-A](#lecturas)).
- **En el celular** (menos de 640 px) la lista ocupa la pantalla, con el nombre del campo, la ×, el buscador si son más
  de diez, la cantidad y renglones de 56 px; en varias, se aplica con «Listo (N)».
- **Varias, por su nombre** (DS2-A): el campo dice las elegidas separadas por coma, en el orden de la lista; si no entran
  en su ancho, las que entran y «y N más» («Envío y 2 más»). Nunca crece. El nombre accesible las lleva a todas.
- **Con el teclado**, las flechas recorren la lista, Enter elige (en varias marca sin cerrar), Escape cierra y devuelve
  el foco al campo, y Tab cierra y sigue.
- **La zona horaria**: la ciudad y, en gris, la hora de su país y el desfase («Montevideo · hora de Uruguay · GMT−3»),
  en una sola lista para Mi perfil, Configuración y el horario del negocio. Lo que se guarda sigue siendo el
  identificador de IANA, y el buscador encuentra por ciudad, por país o por el identificador.
- Lo que llega en mayúsculas de un catálogo se muestra como llega.
- **Dos a cuatro opciones fijas también van en la pieza** (2026-11-22, en toda la app). En Información del negocio el
  usuario eligió que el estado de un día fuera «un combo desplegable a elegir las opciones» en vez de botones, y lo
  extendió a toda la app. Hasta entonces iban en radios o un segmentado: el idioma, «Filas por página», «Dónde atendés»,
  el proveedor de IA, un Sí o No.
  - Los segmentados con cantidades de los listados (filtros, [FO1-A](#listados-y-filtros)) y el «Correo · WhatsApp» del
    ingreso público quedaban como estaban. Ese mismo día también pasaron a la pieza: los filtros («los filtros también,
    todo en desplegable»), con el botón de la barra y sin cantidades, e «Ingresar con» del acceso, del ancho de la
    tarjeta y con los íconos de correo y WhatsApp. El 2026-11-24 «Ingresar con» volvió a su segmentado con subrayado, a
    pedido del usuario ([abajo](#ingresar-con-con-su-subrayado--2026-11-24)).
  - Quedan afuera sólo las vistas previas que imitan WhatsApp, las pestañas, los menús de acciones, «Ingresar con» del
    acceso y, desde el 2026-12-21, el ícono de una carpeta del menú (abajo).
  - La carga de un formulario también entra («Sí, también», decisión del usuario del 2026-11-22): el Sí o No, elegir una
    con cualquier cantidad de opciones y elegir varias van en la pieza, en lugar del segmentado, las opciones en fila y las
    casillas de AR1-A.
- **Varias, siempre en la pieza** (2026-11-22): nunca una lista de casillas ni un modal que sólo sirve para elegir. En la
  prueba integral, «Formularios de «Zona Norte»» de Carpetas era un buscador con una casilla por formulario, porque esta
  regla todavía decía «en casillas si se eligen varias». Cuando elegir es parte de una tarea que se guarda aparte, como
  los formularios de una carpeta o las carpetas de un formulario, el diálogo lleva un campo con la pieza en modo múltiple
  y «Guardar». Así quedaron esos dos, los datos que el asistente propone prellenar, los servicios de ARCA y las preguntas
  que incluye un PDF. Una casilla queda para un sí o no suelto («Incluir las fotos»).

Quedan fuera las vistas previas que imitan WhatsApp: la de un formulario (`FormPreview`), con su select y sus radios, y
la de un catálogo (`CatalogPreview`), con su segmentado «Una opción | Varias» y sus radios. También las pestañas y el
idioma del menú de la cuenta y «Contar» de una tarjeta del tablero, que son menús de acciones. El buscador de lugares de
Información del negocio (`Autocomplete`) es un buscador con sugerencias, no una lista conocida. Y queda fuera «Ingresar
con» del acceso, con su segmentado con subrayado ([abajo](#ingresar-con-con-su-subrayado--2026-11-24)).

En el código: `Picker` y la lista única de zonas (`timeZoneOptions`, en `shared/lib/timeZones`). La escena
`?scenario=pickers` del catálogo muestra los estados de los tableros (`pickers.spec.ts`, en es/en a 1440, 390 y 320 px).
Falta pasar los tableros al lienzo del sistema visual.

### «Ingresar con», con su subrayado — 2026-11-24

«Ingresar con», en Iniciar sesión y en Crear cuenta, es la excepción de esta regla y no se pasa a la pieza. Los dos
canales van a la vista, cada uno con su ícono, y el elegido va subrayado y en negrita con el tono de los enlaces
(`SegmentedControl appearance="public"`, con `.access-channel` de `index.css`). Son botones con `aria-pressed`: se
recorren con Tab y se eligen con Enter o la barra espaciadora. Elegir uno cambia el formulario de abajo, el del correo o
el del número de WhatsApp.

El 2026-11-22 había pasado a la pieza, del ancho de la tarjeta, junto con los filtros. En la prueba a mano, viendo un
desplegable que decía «Correo» sobre «Correo electrónico» y «Enviar código», el usuario pidió volver al diseño de antes:

> ESTO LO DEBEMOS HABER CAMBIADO EN UNO DE LOS DISEÑOS Y ESTABA BIEN COMO ESTABA ANTES DISEÑADO, AHORA ASI NO TIENE
> SENTIDO. el desplegable de ingresar con me refiero. volvamos a como estaba antes

La captura `login-390` de `design.spec.ts` lo muestra.

### «Elegir ícono», con los dibujos a la vista — 2026-12-21

Desde el 2026-12-22 lo que se elige es un emoji (IW1-B), para carpetas, formularios y catálogos: cambian las piezas
(`EmojiField`, `EmojiDialog`) y los grupos, [no el diálogo](carpetas.md#iw1-b-e-iw3-a-emojis-en-carpetas-formularios-y-catálogos-elegidos-el-2026-12-22).

El ícono de una carpeta del menú es la otra excepción. El usuario pidió poder elegirlo entre todos los posibles, «y no en
un desplegable», y eligió en el lienzo aparte [Carpetas · elegir el ícono](https://claude.ai/artifact/4bhHiVFwQB9nybsbbPK4P6)
IC2-A (unos doscientos íconos por rubros, con su nombre en español y en inglés) e IC1-C (un diálogo propio). Lo que se
elige es el dibujo, así que se ve entero y con su nombre: en una lista de doscientos renglones no se compara nada.

- **En el diálogo de la carpeta**, el emoji elegido en grande y «Cambiar ícono» (`EmojiField`), que abre «Elegir ícono»
  encima: el buscador, los grupos a la izquierda, uno a la vez, y los emojis con su
  nombre debajo, en una grilla de seis (cuatro en el celular, a pantalla completa, con los rubros en una fila que se
  desplaza). El marcado va relleno con el tono de los enlaces (OE1-A).
- **Elegir:** un clic o las flechas marcan; «Elegir» o un doble clic lo toma y el foco vuelve a «Cambiar ícono». Cancelar,
  Escape o el mismo ícono no cambian nada.
- **Buscar** compara sin tildes el nombre (primero los que empiezan así) y las otras palabras de cada emoji, en
  todos los grupos: «camion», «lluvia» o «vaca». Sin resultados: «No hay íconos con «xqx».».
- **No es un modal que sólo sirve para elegir de una lista** en el sentido de la regla: es la vista de los dibujos. Otra
  elección que no sea un ícono sigue yendo en la pieza.

## Lecturas

Una lectura es lo que se muestra de algo guardado sin editarlo: una regla plegada, una sugerencia, los datos de un
registro, lo que propuso el asistente. También lo es lo que un diálogo dice de lo que va a hacer: cuántas, con qué
filtros, a quién o a qué archivo van en `DataList`, como los datos de un registro (RF2, 2026-11-11). Regla general del 2026-11-03 ([LR1](#lecturas-en-pasos-y-en-dos-columnas--2026-11-03)):

- **Ningún rótulo suelto con texto al lado.** Cada dato va en un lugar fijo, con lo principal destacado (negrita o el
  color del texto) y lo secundario en gris. No va un rótulo chico en gris pegado a una frase («Cuándo  Se recibe una
  respuesta») ni «Rótulo: valor» corrido en un renglón («Cliente: Pérez Hnos.», «Zona: Norte · Rubro: Frío»).
- **Lo que pasa en orden, en pasos** (`StepList`, LR1-A). Una regla o una sugerencia se lee de arriba abajo, un paso
  por parte, con su ícono en una columna fija y una línea que lo une al siguiente. Las palabras que unen («Si», «y»,
  «es», «desde») van en gris y los datos (la pregunta, el valor), en negrita; un dato aparte de una acción (el rol, «con
  el PDF») va en una etiqueta y un texto escrito por el autor (el mensaje), entero en su recuadro.
- **Los datos de un registro, en su recuadro** (`DataList`,
  [TC5-A](#tarjetas-con-datos-del-chat-y-datos-de-etiqueta-y-valor--2026-11-25)). Como una tabla de dos columnas: el dato
  en gris y del mismo tamaño que el valor, en una columna teñida; el valor en el color del texto; una línea entre
  renglones y otra entre las dos columnas. Adentro de una tarjeta, de una zona con banda, de una celda o de un marco propio
  (la fila de una planilla, la revisión de una importación) va de borde a borde, como una tabla. La columna del dato mide un tercio, igual en todos los renglones, y nunca menos que su palabra más
  larga: un dato no se parte a mitad de palabra. Adentro de algo que se ajusta a su contenido (un mensaje) la lista pide el
  ancho que necesitan sus datos. En el celular, donde los recuadros son angostos, el dato ocupa dos quintos y el margen de
  cada celda se achica. Los datos que dependen de un valor (los de la
  opción elegida) van en su propio renglón, «Pregunta · Dato», nunca debajo de él
  ([nada debajo de otro dato](#nada-debajo-de-otro-dato--2026-11-22)).
- **Una respuesta, con la forma de su formulario** (VF1-A, 2026-11-22). La vista rápida y la pantalla completa la leen con
  las zonas, el orden y los anchos de la carga: cada pregunta en su control, con lo respondido y sin poder tocarlo
  (`ResponseForm`), y el bloque en la tabla o los recuadros de la carga, sin acciones. Corregir destraba los mismos controles en
  la misma pantalla ([diseño](respuesta-como-formulario.md)).
- **Dos versiones, lado a lado** (`ComparisonTable`, [LR2-A](#comparaciones-lado-a-lado--2026-11-03)). Una comparación
  (la revisión antes de guardar sobre lo que guardó otra persona, los cambios de una importación) dice qué cambió y
  nombra cada dato una sola vez, en gris y en su columna, con las dos versiones en las suyas, frente a frente; sólo entra
  lo distinto. Lo que una versión no tiene lo dice en gris («Quitada», «Sin traducir», «—») y un orden se lee numerado,
  con lo que se movió en negrita. En el celular, el dato ocupa su renglón y las dos versiones van debajo, en dos
  columnas, sin desplazar de costado.
- **Lo elegido en otra página, primero en la lista** (LR3-A). En una lista paginada para elegir, la tarjeta elegida que
  no está en la página va arriba de las demás, marcada como elegida; nunca un renglón «Elegido: …».
- **Lo que se consulta poco, detrás de un botón** ([HI1-A, 2026-11-02](formularios-whatsapp.md#los-historiales-de-reglas-y-sugerencias-hi1-a--2026-11-02)).
  Un historial o unos ejemplos no ocupan una columna fija ni se muestran vacíos: van detrás de un botón en el encabezado
  de su sección, apagado con su motivo si no hay nada («Todavía no hay revisiones.»).
- Siguen como están la línea secundaria en gris debajo de un título (fecha · quién) y el resumen de una línea en la banda
  de una zona plegada (ZP1-A), que dice lo configurado sin abrirla.

## Responsive y accesibilidad mínimos

- Todas las rutas funcionan desde 320 px sin recortar contenido esencial.
- Lo que hace el puntero lo hace el teclado; el foco siempre se ve.
- Cada control tiene nombre accesible; los cambios asincrónicos importantes se anuncian.
- Tablas anchas: scroll contenido con indicación, menos columnas o apilado; nunca scroll horizontal de la página.
- Objetivos táctiles de al menos 44 × 44 px en móvil, aunque el dibujo sea más compacto.
- **En un botón compacto crece la zona que responde, no el dibujo** (AB-87, 2026-12-26). Con el dedo (`pointer: coarse`), los
  íconos de una fila (`RowActions`) dibujan 32 × 28 y responden en 35 de alto: 4 px más arriba y 3 más abajo, para que la última
  fila no haga desplazar la tabla. Es casi todo el alto de una fila de 36; en las más altas no llega a los bordes. De ancho, 44 en
  las puntas, 32 en el medio y 56 si el ícono es uno solo. La flecha de volver de `Page` dibuja 24 y responde en 44 × 44, salvo
  donde llega a las acciones que bajaron de renglón: ahí responden ellas. Con el mouse no cambia nada. El titular eligió no
  agrandar el dibujo: de 44, cada fila de Usuarios pasaba de 36 a 51 de alto. Siguen en 44 los que usan `size="touch"`. Quedan
  como están los `Button` y los `IconButton` de 30 y 26 px, sobre los 24 × 24 que pide WCAG 2.2 AA.
- Español e inglés conservan la jerarquía sin longitudes fijas.

Falta una auditoría completa de accesibilidad.

## Criterio de finalización de una pantalla

- Usa solo tokens y componentes compartidos, o amplía el sistema de forma deliberada.
- Cubre carga, vacío, error, éxito y falta de permiso cuando correspondan.
- Funciona con teclado, lector de pantalla, zoom y desde 320 px.
- Todo texto visible existe en español e inglés.
- Conserva estado compartible en la URL cuando es una colección.
- Pasa `npm run build`, `npm run lint` y `npm run test`.

## Decisiones por pantalla

### Acceso público y portada

- `/` muestra la portada sin sesión y el tablero con sesión. `/login` y `/registro` distinguen intención, textos y
  formulario; cada uno tiene su `/codigo`.
- Portada: blanco predominante, cabecera verde clara, curvas de campo al pie del bloque principal, tres capacidades
  genéricas y la marca «Tu organización», sin actividad ficticia. Iniciar sesión es la acción principal; Crear una cuenta,
  solo si el servidor habilita el registro. `WelcomePage` compone `PublicLanding`; `AuthLayout` aporta marca, navegación
  y pie. Roles `public-*` derivados del encabezado de la paleta global; textos en `auth.json`.
- Ingreso, registro y código: título de 30 px (28 en móvil), formulario de 400 px máximo, controles de 44/46 px. Una
  superficie sin tarjeta; cabecera solo con los accesos (`topbar-surface`), pie con idioma, selector correo/WhatsApp
  subrayado con íconos Lucide. El idioma del pie se elige con la [pieza para elegir](#elegir-de-una-lista), en su botón de barra
  («Idioma Español»), y no con dos botones con `aria-pressed` (O50, 2026-11-25); «Ingresar con» sigue siendo la excepción.
- El registro pide nombre solo para una cuenta por código. Los estados siguen al backend; la existencia de una cuenta
  se informa después de verificar identidad. Sin enlaces de Privacidad/Ayuda hasta tener contenido real.

### Roles

- Listado: Rol muestra solo el nombre, sin “Del sistema”. `RowActions`: Admin “Ver”, User “Editar”, ninguno “Eliminar”.
- Editor: datos en `Surface padded`, Descripción debajo de Nombre (672 px máximo), sin insignia para Admin y User; la
  descripción lleva un ejemplo como placeholder. Cancelar y Guardar en la banda de `Page`; Guardar se habilita solo con
  cambios, sin «Cambios sin guardar» junto al título.
- **Los permisos, en áreas plegables** ([RO3-D, 2026-11-19](roles-y-permisos.md)), que reemplazan a la matriz RO1-A:
  una tabla de una columna, «Permiso», igual en escritorio y en el celular.
- Cada área es una banda (`TableRow tone="section"`) con la flecha, la casilla del área, el nombre y su (i). La flecha
  o el nombre la abren y la cierran. Abierta, cada permiso es una fila con su casilla y su nombre entero.
- Al entrar se abren las áreas con algo guardado o elegido, hasta que la persona abre o cierra una. Sin buscador,
  filtros, cuentas ni descripciones a la vista.
- La casilla del área admite vacío, parcial y completo y actúa sobre toda el área; la lleva toda área, también la de un
  solo permiso. Qué permite cada permiso va en la (i) del área, un permiso por renglón.
- Un permiso incluye a otro («Administrar usuarios» incluye «Ver usuarios»): marcarlo marca lo incluido y lo deja
  apagado, con el motivo encima (`DisabledReason`, MA1-A), que nombra a todos los que lo incluyen.
- En el celular, la misma lista con la banda y cada permiso de 44 px para tocar, sin desplazar de costado; la flecha y la
  casilla del área, cada una con su zona de 44 × 44, sin pisarse. La banda usa los tokens y las medidas de
  `TableSectionToggle`, pero no es esa pieza porque lleva la casilla al frente.
- Admin se lee: sin casillas ni botones, la banda sin tilde ni casilla y sus áreas cerradas; cada una se abre para leer
  sus permisos, con una tilde. Por qué no se cambia va en la (i) del título. User: el nombre de solo lectura, con el porqué
  en la (i) de «Nombre».

### Configuración general (2026-09-30)

- `/configuracion`: tres `Surface` con título y margen (Preferencias regionales, Listados, Registro de cuentas) y una
  `Page` con Guardar/Descartar, sin estado del borrador. Las cuatro URLs anteriores redirigen.
- El idioma, el tamaño («Filas por página»), la zona horaria y el registro en la [pieza para elegir](#elegir-de-una-lista)
  (DS1-A, 2026-11-20 y 2026-11-22); el registro, con confirmación de su efecto.
- Un conflicto muestra una tabla de los cuatro ajustes (actual y borrador), con scroll contenido en móvil. Conservar
  cambios incorpora valores ajenos de campos no tocados. Un resultado incierto se consulta antes de otro envío o descarte:
  hasta elegir, Descartar y Guardar se apagan con «Primero revisá los valores actuales y elegí qué conservar.» como motivo
  (`DisabledReason`). «Revisar valores actuales» va en la banda de `Page`, antes de Descartar; Usar valores actuales y Conservar mis
  cambios, en el encabezado de la comparación. La comparación aparece al final del contenido: cada lectura lleva el
  foco a su título, que la deja a la vista y pone las elecciones en el siguiente Tab.
- Evidencia: [guardado incierto](evidence/2026-09-30-configuracion-error.jpg) y [320 px](evidence/2026-09-30-configuracion-movil.jpg).
- «Privacidad y retención» (RC1-A, 2026-11-22) es la cuarta `Surface`: los tres plazos del ingreso en cuadros cortos con su
  unidad al lado y el rango en la (i) de cada etiqueta, como los números de Límites; la (i) del título avisa que la política
  de privacidad tiene que prometer los mismos plazos (P1-A). La comparación de un conflicto los muestra con su unidad.

### Apariencia (2026-10-01)

`/configuracion/apariencia` (`settings.manage`) edita botones/enlaces, menú, encabezados y filas alternadas con vista previa
local, Guardar/Descartar y Restaurar colores iniciales (Campo) como borrador. Guarda los cuatro `#RRGGBB` juntos con
`expectedRevision`; la proyección pública los aplica al ingreso y a los portales. Texto, hover, enlaces y foco se derivan
para conservar contraste; success, warning y danger no cambian. Restaurar va en el encabezado de «Colores del sistema»;
`Page` no muestra estado del borrador y, tras un conflicto, «Revisar valores actuales» va en su banda, antes de
Descartar, con Usar valores actuales y Conservar mis cambios en el encabezado de la comparación; como en
`/configuracion`, cada lectura lleva el foco al título de la comparación y, hasta elegir, Descartar y Guardar dan la
revisión pendiente como motivo. Recorridos:
`src/test/visual/appearance.spec.ts`.

«Nombre y correos» (RC6-B, 2026-11-22) va arriba de «Colores del sistema»: el nombre de la aplicación, el del remitente y el
logo de los correos (una dirección `https://`, explicada en su (i), sin leyenda) y, al lado, «Así llega», el correo de un
código armado con el borrador. Se guarda con los colores, con un solo Guardar.

### Inteligencia artificial

- `/configuracion/ia`: `Page` con Guardar/Descartar, sin estado del borrador, y una sola `Surface`, «Conexión con el
  proveedor» ([IA1-A, 2026-11-08](#una-cosa-una-zona--2026-11-08)): un renglón por dato, con una línea entre renglones,
  en el orden en que se completa (proveedor, clave, modelo y disponibilidad). No configura conocimiento del negocio ni
  respuestas. Capturas `ai-*.png`.
- Probar conexión va en la banda de la zona; el resultado de la prueba va al Toaster, sin estado al lado del botón.
  Reemplazar y Quitar clave (en rojo) van en el renglón de la clave, junto a «Configurada»; reemplazar abre «Nueva
  clave de API» ahí mismo, con Cancelar reemplazo al lado. Cargar o Actualizar modelos e Ingresar modelo manualmente van
  al lado del modelo. La espera de un 429 es el motivo de Cargar modelos y de Probar conexión (`DisabledReason`).
  «Revisión del guardado» lleva consultar, reintentar y elegir en su encabezado, y su resumen de la configuración actual
  no muestra el número de revisión.
- Modelo con `autocomplete="off"` y clave nueva con `autocomplete="new-password"`, con nombres técnicos propios; sin
  configurar, ambos vacíos. Modelos de OpenAI y Anthropic en la [pieza para elegir](#elegir-de-una-lista), con
  Cargar/Actualizar y entrada manual; la lista no elige por defecto ni cambia un modelo guardado fuera del catálogo.
  Probar conexión verifica el ID elegido.
- Alcance: una instalación por negocio (plantilla clonable), con IA compartida entre sus operadores y configurada por su
  administrador; sin conexiones personales, multitenancy ni Embedded Signup.
- Pendientes: el gestor de contraseñas real y el acceso real de las cuentas a los modelos.
- «Límites de uso» agrupa el campo numérico de consultas por usuario en Inicio, el valor predeterminado o la acción
  para restaurarlo a su lado y el máximo diario compartido debajo. Se guarda con la conexión.
- «Privacidad» (RC1-A, 2026-11-22), otra `Surface` debajo de la conexión: «Guardar las conversaciones del asistente de
  Inicio», un cuadro corto con «días» al lado y el rango (de 1 al techo de la instalación) en su (i); la (i) del título
  avisa lo de la política de privacidad. Se guarda con la conexión.

### Información del negocio

- `/configuracion/negocio`, con menú, permisos, editor y persistencia propios; Guardar persiste con revisión y comprobante.
- **IN1-C, IN2 e IN3** (elegidas el 2026-11-22, lienzo [Información del negocio: reordenar](https://claude.ai/artifact/D3AdbHJK4ocZcHokKTVTrG)):
  desde `xl`, Ubicación, Servicios y condiciones y Preguntas frecuentes van a la izquierda y el horario a la derecha; más
  angosto, una zona debajo de la otra, en el orden de siempre. El horario se lee en dos tablas: la semana (Día · Horario ·
  lápiz) y las fechas especiales (Fecha · Horario · lápiz y tacho; sin ninguna, sólo «Agregar fecha especial»). «Horario»
  es un dato: las franjas, una por renglón, con «del día siguiente» si cierra pasada la medianoche, o «Cerrado», «24 horas»
  o «Sin definir» en gris. Un día se edita en el mismo diálogo que una fecha especial («Horario del lunes»), que se
  confirma con «Listo»; una fecha nueva, con «Agregar fecha».
- **Sólo lectura y topes (IN3):** sin «Administrar», las tablas del horario van sin la columna de los íconos, sin «Aplicar
  lunes a viernes» ni «Agregar fecha especial» (y sin la zona de fechas especiales si no hay ninguna), y la zona horaria y
  «Dónde atendés» quedan apagadas. Con 32 fechas especiales, «Agregar fecha especial» se apaga con su motivo. La zona
  horaria va arriba de la semana y «Aplicar lunes a viernes», debajo.
- `Page` muestra solo «Sólo lectura» o «Guardado por revisar», sin estado del borrador. Con «Guardado por revisar»,
  «Revisar guardado» y «Reintentar el mismo guardado» van en el encabezado de la pantalla y lo que explicaba la zona es
  el motivo de «Guardar» apagado (EP1-A, 2026-11-06); la revisión de un conflicto conserva su superficie, con la
  comparación y elegir en su banda. Los datos se marcan al intentar guardar y después en vivo. El diálogo de un día o
  de una fecha especial queda habilitado y, al confirmarlo, valida sólo lo que trae: lo que cruza de un día al otro se
  marca al guardar, debajo de la semana.
- «Agregar franja» va siempre debajo de las franjas del día (y de la fecha especial), como botón de texto; con cuatro se
  apaga con «Podés agregar hasta 4 franjas.» como motivo. La papelera aparece en cada franja sólo con más de una.
- El estado de un día y de una fecha especial (en su diálogo), cada hora y la zona del horario van en la
  [pieza para elegir](#elegir-de-una-lista), con «Elegir» mientras no tiene una (DS1-A, 2026-11-20 y 2026-11-22).
- Ubicación: `Autocomplete` sobre `Input` (nombre/ciudad → sugerencia → enlace a la ficha), sin modal pequeño de
  coordenadas. Dirección manual antes de buscar; elegir prepara el borrador y Guardar confirma el PlaceId. La espera de un
  429 es el motivo del buscador apagado; su línea de estado dice sólo el resultado. Atribución de
  Google Maps junto al contenido. Pendientes por instalación: [operación](../../../ArquitecturaBase/docs/guides/configurar-google-places.md).
- Horarios, fechas especiales y FAQ con validación real; los textos anteriores quedan para revisión manual.
  [Detalle](../../../ArquitecturaBase/docs/reviews/2026-10-03-informacion-del-negocio-guiada.md).

### ARCA (2026-11-05)

- `/configuracion/arca`, con `arca.read`: una sola pantalla sin estado en la URL. El alta va por zonas numeradas que se
  habilitan de a una (AC1-A) y la conexión activa, por zonas con su acción en la banda (AC2-A); los estados son los de AC3.
- Cada familia de servicios suma su zona; hoy, Facturación con el punto de venta. Capturas `arca-*.png`.
- Tableros, textos, lo que se fijó al registrar y piezas: [arca-conexion.md](arca-conexion.md).
- La delegación guiada (2026-11-11, DG1-A y DG2-A): «Cómo se conecta» en «Datos», el certificado de la plataforma y la
  zona «Delegación» con la guía en dos listas, por quien hace cada paso: [arca-delegacion.md](arca-delegacion.md).

### Configuración › WhatsApp (2026-11-22)

- `/configuracion/whatsapp`, con `settings.manage`; el menú la muestra después de ARCA sólo con el módulo instalado
  (`installedFeatures` trae `whatsapp`). Se arma como Configuración general: tres `Surface` a todo el ancho, «Formularios
  enviados» (el tiempo para contestar, en horas), «Ingreso con WhatsApp» (los países que reciben códigos, en el desplegable
  múltiple con el prefijo en gris) y «Retención» (días), con Guardar y Descartar en la banda, la revisión, el 409 y
  «Revisar cambios» en `ComparisonTable`.
- Elegir un país que no estaba guardado avisa su costo con una notificación de advertencia; la (i) del campo lo dice siempre.
- Tablero confirmado: [WhatsApp: reglas en Configuración](https://claude.ai/artifact/DRQbDpxdqUDp9XVQRCN32B) (RC3-A, con Límites de
  RC2-B en [asistente-casos.md](asistente-casos.md)). Capturas `whatsapp-settings-*.png`; las de Configuración a 1440 suman
  su renglón en el menú.

### Configuración › Consumo (2026-11-27)

- `/configuracion/consumo?mes=yyyy-MM`, último de Configuración: el resumen del mes arriba (`StatCard flush`), la zona de la IA
  con la tabla por modelo y el diálogo de precios, y la de WhatsApp por tipo de mensaje, cada una con su permiso y su módulo.
  Tablero CO1-B, lo que se fijó al registrar y piezas: [consumo.md](consumo.md). Capturas `usage-*.png`.

### Etapas 2 a 4 de módulos por instalación (2026-12-07, elegidas)

- **Configuración › WhatsApp, zona «Conexión» (WC):** una `Surface` de sólo lectura arriba de las tres de hoy, con el
  estado en la banda, «Volver a comprobar» y un `DataList` con el número, Meta, los secretos («Cargado» o «Falta») y las
  plantillas. La implementación y las escenas `whatsapp-settings-*` siguen [whatsapp-conexion.md](whatsapp-conexion.md).
- **Configuración › Bases externas (BE):** listado con «Probar conexión» por fila y el diálogo de alta y edición, módulo
  `external-databases`: [bases-externas.md](bases-externas.md).
- **Configuración › Conexiones MCP (MC):** lista y ruta hija `/configuracion/mcp/:connectionId` con las herramientas
  descubiertas, el tope de la instalación y los diálogos para habilitar y revisar, módulo `mcp`:
  [conexiones-mcp.md](conexiones-mcp.md).

### Chat de WhatsApp

- `/whatsapp/chat`: panel con la geometría de Administración, bandeja y conversación en `Surface`, historial y compositor.
  En móvil alterna bandeja y conversación, con «Chats» para volver. Tomar Atención manual requiere Send; activar
  Asistente exige ConfigureAssistant y disponibilidad confirmada. Un envío iniciado puede terminar al tomar Manual.
  Los envíos inciertos se consultan antes de resolverlos. Sin leyendas de atajo ni de intervalo (Ctrl+Enter envía,
  Enter agrega línea, polling de 5 s). `Page` no lleva estado: un refresco fallido de la bandeja conserva lo visible y lo
  avisa la notificación común. La espera de un 429 es el motivo de «Escuchar audio» y de «No, gracias» y «Revisar y
  enviar» de la sugerencia, sin texto debajo.
- La línea que separa WhatsApp de Inicio aparece solo si hay un ítem de WhatsApp visible.
- `src/test/visual/whatsapp.spec.ts`; no se actualizan capturas para ocultar diferencias. Reglas:
  [WhatsApp](../../../ArquitecturaBase/docs/features/whatsapp.md#chat-de-atención--2026-10-02).

### Contraste de mensajes y refactor del chat — 2026-10-02

- Recibidos y enviados se distinguen; hora y estado fuera de la burbuja. `MessageHistory`, `MessageBubble` y
  `MessageDateDivider`, sin código ni CSS del laboratorio.
- Tokens `message-*`: fondo `#F0ECE4`, recibidos blancos, salientes `#D9EFCD`, contenido `#203227`, metadatos `#526258`,
  lectura `#126A85`. Fallo e incertidumbre usan roles semánticos. Son independientes de los cuatro colores editables.
- Cola, aceptación, entrega, lectura, fallo, incertidumbre y revisión llevan ícono y texto; lo desconocido no se
  muestra como aceptado. Origin Assistant presenta Asistente y FormAction presenta Automático; Vos y Operador
  conservan al operador real. El modo actual no reconstruye la autoría histórica. Historial:
  [premisas](../guides/premisas-de-desarrollo.md#historial-de-mensajes-2026-10-02).
- Eventos de acceso: misma burbuja, etiqueta «Acceso al sistema», resumen localizado, hora y estado reales; sin código,
  enlace secreto ni recuperación a borrador. Business conserva su texto. Capturas `whatsapp-access-*.png`.

### Formularios por WhatsApp

Los tableros elegidos de la página «Formularios por WhatsApp» (historia completa, Etapa 1 y variantes A–E, P1–P3, C1–C5,
R1–R3), los ajustes G2/G5 de la versión 75 y D2 de la versión 79 reemplazan la maqueta aislada del plan. I1–I3, elegidos
el 2026-10-18 en la versión 85, sustituyen el idioma de E/P1 con original obligatorio y traducción opcional; su
implementación y verificación se distinguen en [el diseño del área](formularios-whatsapp.md). Desde el 2026-10-23 no
tienen selector de idioma ni pares de campos por idioma: cada texto es un solo campo en el idioma del menú, que es el
original de lo nuevo; con el menú en el otro idioma es la traducción, vacía con «Sin traducir» y el original como ayuda
del campo, sin copiarlo. Un error del otro idioma va bajo el mismo campo, con su idioma, y cambiar el idioma del menú con
cambios sin guardar los conserva y muestra la otra traducción (el diseño del PDF, que se reinicia, pide confirmación). Vale también para catálogos, sus campos y los datos de las personas
([idioma del menú](formularios-whatsapp.md#idioma-del-menú-sin-selector--2026-10-23)). D2 reemplaza
el detalle vertical de T3/G4/G5. MF1 y DC0/DC1 ajustado, elegidos el 2026-10-20 con los ajustes de la versión 96, reemplazan la navegación dinámica y la bandeja global: D2 es vista rápida de escritorio y DC1 la pantalla completa, directa en móvil con lectura. H1–H7 y s1–s4 conservan los tableros elegidos del asistente. El botón que abre un
formulario dice siempre «Abrir formulario». La [calificación local del cierre](../../../ArquitecturaBase/docs/features/formularios.md#cierre-local-de-la-etapa-5-y-del-review-de-la-etapa-4)
separa integración, contratos, visuales y navegador de la calificación del proveedor y del piloto físico con Meta.
Capturas, decisiones, alcance, piezas y estado: [formularios-whatsapp.md](formularios-whatsapp.md).

### Inicio: composición assistant-ui corregida — 2026-10-04

- Contrato: capturas originales `assistant-ui-empty/answer` de [`evidence/inicio-asistente`](evidence/inicio-asistente/);
  no `chosen-board` ni la integración rechazada (que lo recomponía como formulario).
- El marco ocupa el contenido de `Page` (viewport solo acá). Hilo/editor de 672 px en una columna de 704 px. Vacío:
  bienvenida y editor centrados, sugerencias debajo. Conversando: pregunta a la derecha, respuesta a la izquierda sin
  tarjeta y editor redondeado al pie, con envío por flecha. Inicio muestra sólo el texto de la respuesta, también en
  el historial. Nunca agrega fuentes, tablas, enlaces ni indicadores de resultado parcial a partir de las evidencias.
- Disponibilidad junto al editor, sin panel exterior ni banda Conversación. Sin regeneración. Desde el 2026-11-04 (IA4) el
  micrófono va a la izquierda de la flecha cuando Inicio acepta audio: «Grabando · 0:12» con «Descartar» y «Detener», el
  audio listo para escucharlo antes de mandarlo con «Agregá un texto, si querés…», y en el hilo el audio con «Escuchar» y la
  transcripción en gris debajo (escena `assistant-audio`). Desde el 2026-11-11 (Etapa 2 de [la IA arma
  formularios](ia-arma-formularios.md)) el clip va junto al micrófono, para quien puede adjuntar: un Excel o un CSV por
  mensaje, que se ve en el editor con su nombre, su tipo y su tamaño y se quita con la X; lo que no sirve lo dice debajo del
  editor, y en el hilo el mensaje muestra el archivo con sus filas (escenas `assistant-attachment`). Desde el 2026-11-12 (Etapa
  3) el clip toma también lo que la persona puede adjuntar de documentos: un Word y, si la instalación los lee, una foto o un
  PDF, que se lee antes del turno con «Leyendo el documento…» en la flecha; el mensaje dice «PDF · 2 páginas · 412 KB» y la
  tarjeta de un formulario que prende la lectura, «Lee documentos» (escenas `assistant-document`).
- Vive en `shared/ui/assistant` e `index.css`. Capturas `assistant-*.png`; verificación en el
  [registro de corrección](../verification/inicio-asistente-correccion-2026-10-04.md).

### Inicio: panel de conversaciones (2026-10-05)

Panel claro plegable dentro del marco, con `ThreadList/Item/More` de assistant-ui: 256 px, Nueva conversación, grupos
Hoy/Ayer/Anteriores con la fecha solo en el grupo, filas de una línea, menú «…» en hover/foco (siempre en táctil) y borrado
confirmado. Títulos autorizados por el backend. Inicio abre vacío; una conversación se recupera al elegirla. En móvil,
`Dialog` compartido superpuesto. Capturas `assistant-conversations-*.png`.

## Propuestas abiertas

Sin elección; no se implementan sin ella.

- Contactos, Plantillas y diagnóstico de la conexión de WhatsApp ([propuesta](whatsapp-chat-propuesta.md)); no es el
  contrato del chat productivo. El diagnóstico de la conexión quedó elegido aparte, como zona de Configuración ›
  WhatsApp ([WC, 2026-12-07](whatsapp-conexion.md)).
- Burbujas con forma inspirada en Chatscope (`libraries/shapes.html`): [diseño](whatsapp-bibliotecas-propuesta.md).

Las sugerencias de IA (`?screen=sugerencias`, con «Sugerir con IA») dejaron de ser propuesta: el chat muestra la sugerencia
del asistente con «Usar como borrador» (AS4, 2026-11-12), sin ese botón
([regla](../../../ArquitecturaBase/docs/features/whatsapp.md#casos-del-asistente--2026-11-11)). La maqueta queda como antecedente.

La ubicación por ficha de Maps (`?screen=ubicacion-lugar`) dejó de ser propuesta: el buscador con el PlaceId está en
Información del negocio, y el [diseño](ubicacion-por-lugar.md) queda como antecedente.

## Mapa Artifact → proyecto

| Tablero | Destino | Estado |
| --- | --- | --- |
| Gestión de usuarios, Filtros, Reglas de filtrado | `/usuarios`, `/roles`, `UsersFilterBar` | Implementado |
| Consumo (CO1-B, lienzo aparte) | `/configuracion/consumo`, `features/usage` | Implementado; falta pasarlo al lienzo |
| Soporte · SO1, SO2, SO3 y SO5, en el lienzo aparte «Soporte» | `/soporte` y el diálogo «Nuevo pedido», `features/helpdesk` | Implementado con AB-125 (2026-12-02), con sus escenas en `helpdesk.spec`; falta pasarlos al lienzo del sistema visual |
| Soporte · SO6-A, SO7-A y SO8 (fase 2), en el lienzo aparte «Soporte» | El pedido en un panel junto a «Mis pedidos», lo nuevo y «Actualizar», `features/helpdesk` | [Elegidos el 2026-12-02](soporte.md#la-fase-2-ver-la-respuesta-so6-a-so7-a-y-so8) e implementados con AB-174 (2026-12-02), con sus escenas en `helpdesk.spec`; falta pasarlos al lienzo del sistema visual |
| Soporte · SO30-B, SO31-A y SO32 a SO35 (fase 3), en el lienzo aparte «Soporte · fase 3: video» | «Nuevo pedido» como pantalla propia (`/soporte/nuevo`), el video, «Grabar la pantalla», Configuración › Soporte (`/configuracion/soporte`) y borrar un pedido, `features/helpdesk` | [Elegidos el 2026-12-02](soporte.md#la-fase-3-video-y-borrar-pedidos-so30-b-so31-a-y-so32-a-so35) e implementados con AB-227 (2026-12-03), con sus escenas en `helpdesk.spec`; faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| Soporte · SO40-A, SO41, SO42 y SO43 (fase 4), en el lienzo aparte «Soporte · fase 4: pedidos parecidos» | Los parecidos en «Nuevo pedido», sumarse a un pedido y los que se siguen, `features/helpdesk` | [Elegidos el 2026-12-02](soporte.md#la-fase-4-pedidos-parecidos-so40-a-so41-so42-y-so43) e implementados con AB-205 (2026-12-04), con sus escenas en `helpdesk.spec` y las filas táctiles de `DataTable size="touch"`; faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| Soporte · SO60-A, SO61-A, SO62-A, SO63 y SO64 (fase 6), en el lienzo aparte «Soporte · fase 6: reportar y cerrar» | «Reportar el problema» en el aviso, «¿Se arregló?», el pedido «Sistema» y Configuración › Soporte, `features/helpdesk` | [Elegidos el 2026-12-02](soporte.md#la-fase-6-reportar-el-problema-y-el-cierre-so60-a-so61-a-so62-a-so63-y-so64) e implementados con AB-211 y AB-212 (2026-12-05), con sus escenas en `helpdesk.spec` y la acción del aviso abajo, de 44 px, en el celular; faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| Soporte · SO50-A (fase 5), en el lienzo aparte «Soporte · fase 5: clasificación» | «Lo ordena: La IA de la app» en «Lo que le llega al soporte» de «Nuevo pedido», `features/helpdesk` | [Elegido el 2026-12-02](soporte.md#la-fase-5-la-ia-en-lo-que-se-envía-so50-a) e implementado en el front con AB-200 y AB-201 (2026-12-04), con sus escenas en `helpdesk.spec`; faltan el back que manda `classifies` (AB-197), la prueba manual y pasar el tablero al lienzo del sistema visual |
| Soporte · SO70, SO71-A y SO72-A (fase 7), en el lienzo aparte «Soporte · fase 7: WhatsApp» | La sección «De Soporte» en «Asistente › Casos» de WhatsApp, «Pedir al soporte» en «Qué hacer» y «Por WhatsApp» en el pedido de `features/helpdesk` | [Elegidos el 2026-12-02](soporte.md#la-fase-7-pedidos-por-whatsapp-so70-so71-a-y-so72-a) e implementados con AB-236 y AB-238 (2026-12-04), con sus escenas en `assistantAgent.spec` y `helpdesk.spec`; faltan la calificación con el modelo real, la prueba manual y pasar los tableros al lienzo del sistema visual |
| Formularios | `FormField`, diálogos | Falta auditar campos fuera de `FormField` |
| Avisos | Toaster y estados comunes | Adopción parcial; el tipo de cada aviso, [AV1-A implementado](#avisos-según-el-tipo--2026-11-08) |
| Anatomía; Encabezados, íconos y color; Las mismas piezas | `index.css`, `shared/ui`, 17 íconos | Implementado; biblioteca pendiente |
| Cómo se sostiene | tokens + componentes + tests | Norma de gobierno |
| Roles (editar, estados, acciones) | `RoleEditorPage`, `RolesPage` | Implementado; los permisos del editor los reemplaza RO3-D |
| Roles y permisos · RO3-D y RO4, en el lienzo aparte «Roles y permisos: rediseño» (antes RO1-A y RO2) | `PermissionPicker` y `RoleEditorPage` | [Implementado](roles-y-permisos.md) el 2026-11-19; faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| WhatsApp · Ingreso, Perfil, Usuarios con teléfono | `/login`, `/perfil`, diálogos de usuario | Implementado; mensajes por adoptar. El perfil y los medios de ingreso de usuario los reemplaza PF1-A |
| Mi perfil · PF1-A, en el lienzo provisorio «Formularios desde la app» | `/perfil` y «Editar usuario» | [Implementado](#mi-perfil-y-el-chat-de-whatsapp--2026-11-03); falta pasarlo al lienzo del sistema visual |
| WhatsApp · El enlace del chat | `/ingresar`, retirada | Retirado el 2026-11-16 (B4): sin enlaces de ingreso, la pantalla y su ruta ya no existen |
| WhatsApp · Orientación y mensajes del sistema | backend | Panel 2 desactualizado: Meta aprobó la invitación como Marketing, con otro texto |
| Plantilla · Listado | ejemplo `/usuarios` | Se duplica para cada listado |
| Formularios por WhatsApp | `/formularios`, respuestas, aprobación, diseño PDF y chat | [Diseño y estado de calificación](formularios-whatsapp.md) |
| Casos del asistente | Pantalla Asistente del panel de WhatsApp y el chat | [Pantalla programada el 2026-11-11](asistente-casos.md#diferencias-de-lo-programado--2026-11-11); [el chat (AS4), el 2026-11-12](asistente-casos.md#el-chat-as4--2026-11-12): «Necesita una persona» con su filtro, el porqué de cada respuesta, sus líneas y el texto para el compositor; falta la prueba manual |
| WhatsApp · PG1-A, en el [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#artboard-WA-PG1-Paginado), página «WhatsApp» | El paginado de la bandeja de `/whatsapp/chat`: «Anterior», el número de la página sin el total y «Siguiente», que se apaga en la última (`hasNext`, sin conteos; A2) | Elegido por el titular e implementado el 2026-12-12; PG1-B (sin número) descartada; «Mostrar más» descartado porque cada aviso releería todas las páginas cargadas |
| Mejoras de catálogos | Editor de catálogos, «Elegir de un catálogo» y las respuestas | [E1 implementado y recorrido local](catalogos-mejoras.md#recorrido-local-de-e1--2026-10-22) |
| Campos extra de catálogos | Editor de catálogos, «Elegir de un catálogo», «Datos de las personas», «Editar usuario» y las respuestas | [E2 implementado; alcance y evidencia](catalogos-campos-extra.md) |
| Documentos por WhatsApp · DOC1 a DOC7; UC0 a UC6 y VC1 a VC5, en el lienzo aparte «Ubicación, contacto y varias cargas por WhatsApp» | «Biblioteca», «Lectura de documentos» y «Ubicación y contacto» en el editor, el chat, «Documentos recibidos» y la pestaña «Tablero» | [Programados](documentos.md) del 2026-11-11 al 2026-11-13, también [UC1-A y VC1-A](documentos.md#ubicación-y-contacto-por-whatsapp-w3-y-varias-cargas-desde-un-excel); faltan dibujar el porqué de un documento en el chat (DOC2), la prueba manual y pasar los tableros al lienzo del sistema visual |
| Conexión de IA en una zona · IA1-A, en el lienzo aparte «Conexión de IA en una zona» | `/configuracion/ia` | [Implementado](#una-cosa-una-zona--2026-11-08); falta pasarlo al lienzo del sistema visual |
| Un dato por columna · UD a UD6, en el lienzo aparte «Un dato por columna» | Formularios, Diseñar formularios, Catálogos, la planilla, Usuarios, Roles, Datos de las personas y Formularios que faltan | [Implementado](#un-dato-por-columna--2026-11-09), con las excepciones A, C y F; falta la prueba manual y pasar los tableros al lienzo del sistema visual |
| Diálogos con la lista de chequeo · EX0 a EX3 y DL, en el lienzo aparte «Diálogos con la lista de chequeo» | «Exportar respuestas a Excel», los chips de la planilla y 19 diálogos más | [EX1-A, EX2-A y DL implementados](dialogos-con-la-lista-de-chequeo.md) el 2026-11-11, con el `test:visual` revisado el mismo día (0977a90f); faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| El Excel en una sola hoja · XL0 a XL2, en el mismo lienzo | El archivo de «Exportar a Excel», que arma el backend | [XL1-A elegida](../../../ArquitecturaBase/docs/features/formularios.md#el-bloque-de-renglones-en-la-lectura--rg4-a-2026-11-07) el 2026-11-09, una fila por ítem; el backend quedó programado el mismo día, con un tope de 100.000 filas, y «Filas» llegó al diálogo el 2026-11-11 con EX1-A |
| Las acciones de un encabezado · AC0 a AC2, en el mismo lienzo | La vista rápida y la pantalla completa de una respuesta, los editores de catálogo y la regla para toda la app | [AC1-A implementada](acciones-del-encabezado.md) el 2026-11-11, con la regla en [íconos y acciones](#íconos-y-acciones); falta la prueba manual |
| Formularios sólo en la app · SA0 a SA5, en el lienzo aparte «Formularios sólo en la app» | El editor de formularios, el diálogo de publicar, «Diseñar formularios» y los diálogos de baja y eliminación | [Implementados](formularios-solo-en-la-app.md) el 2026-11-11, con la escena `formAppOnly`; faltan el lector del contrato `app-only`, la prueba manual y pasar los tableros al lienzo del sistema visual |
| La pregunta «Ubicación» · UB, UB3-A, UB4-A y W1-A, en el lienzo aparte «Pregunta «Ubicación» en los formularios» | «Usar mi ubicación» en la carga, la pregunta en el editor, el chequeo de publicación, la planilla, el detalle, «Enviada», el PDF, los mensajes y el Excel; por WhatsApp, el pedido de la ubicación antes del Flow y su tarjeta en el chat de la app | [Etapa 1 y Etapa 2 (W1-A) elegidas y programadas, también con el asistente](ubicacion-en-formularios.md); faltan sus escenas de `test:visual`, los lectores del contrato y la prueba manual |
| Catálogos · ordenar las opciones por una columna · OR1-A y OR1-B, en el lienzo provisorio «Formularios desde la app» | «Ordenar por…» en el ⋮ de «Opciones» del editor de catálogos Manual | [OR1-A implementada](catalogos-mejoras.md#ordenar-por-una-columna-2026-11-11) el 2026-11-11; faltan la prueba manual, `test:visual` y pasar el tablero al lienzo del sistema visual |
| Acciones por resolver · B, en el lienzo aparte «Acciones por resolver» | La planilla de respuestas: la pestaña «Por resolver (N)» y la columna «Reglas» | [Implementado](formularios-whatsapp.md#acciones-por-resolver-la-pestaña-por-resolver-f2--2026-11-17) el 2026-11-17; faltan la escena de `test:visual` de la pestaña, la prueba manual y pasar el tablero al lienzo del sistema visual |
| La respuesta como el formulario · VF1-A y VF2-A, en el lienzo aparte «Respuesta como formulario» | La vista rápida y la pantalla completa de una respuesta, corregir en el lugar y la actividad | [Programadas](respuesta-como-formulario.md) del 2026-11-22 al 2026-11-24, con la regla [nada debajo de otro dato](#nada-debajo-de-otro-dato--2026-11-22) |
| Reglas en Configuración · RC6-B y RC1-A, en el lienzo aparte «Núcleo e IA: reglas en Configuración» | `/configuracion/apariencia`, `/configuracion` y `/configuracion/ia` | Elegidas con P1-A y programadas el 2026-11-22; faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| Formularios: una sola entrada · FU1-B y FU2-A, en el lienzo aparte «Formularios: una sola entrada» | El panel de «Gestión de formularios», `/formularios` (Formularios y Diseñar formularios en una lista) y `/formularios/respuestas` | [Elegidas y programadas](formularios-una-entrada.md) el 2026-11-23; faltan las escenas de `test:visual`, la prueba manual y pasar los tableros al lienzo del sistema visual |
| Ordenar las tablas por sus columnas · OT1-A, OT1-B y OT1-C, en el lienzo aparte «Ordenar las tablas por sus columnas» | El encabezado de toda tabla, «Ordenar por» en la barra de filtros, `DataTable`, `SortMenu`, `usePagination` y `useClientSort` | [OT1-C elegida](#ordenar-por-columnas--2026-11-22) el 2026-11-22 y programada en todas las tablas, con sus capturas de `test:visual`; probada a mano el 2026-11-24; falta pasar el tablero al lienzo del sistema visual |
| Una sola pieza para elegir · DS1 y DS2, en el lienzo aparte «Desplegables: una sola pieza» | Todo lo que elige de una lista: los selects, los combos, Roles, el país del teléfono, los filtros de la barra, «Columnas» y la pregunta de catálogo en el celular | DS1-A y DS2-A [implementadas](#elegir-de-una-lista) en toda la app entre el 2026-11-20 y el 2026-11-23, con «Ingresar con» del acceso como excepción desde el 2026-11-24; falta pasar los tableros al lienzo del sistema visual |
| Sin permiso · SP1-A, SP1-B, SP2 y SP3, en el lienzo aparte «Sin permiso» | `ForbiddenPage`, `ProtectedRoute`, la 404 (la ruta `/sin-permiso` se retiró), el filtro de opciones de Respuestas, la vista rápida y el diálogo «Editar usuario» abierto desde otra pantalla | SP1-B [elegida](#la-falta-de-permiso--2026-11-24), programada y probada a mano el 2026-11-24; falta pasar los tableros al lienzo del sistema visual |
| Prellenado con ítems (C1) · PI1-A, PI2-A y PI3-A, en el lienzo aparte «Prellenado con ítems (C1)» | La carga con la propuesta del asistente en la compu y el celular, el desplegable de una opción dudosa, WhatsApp, el aviso de volver a publicar y un documento con ítems | [Elegidas](prellenado-con-items.md) el 2026-12-01; se programan en las etapas 5, 6 y 8 de C1 |
| Carpetas · elegir el ícono · IC1-A a IC1-C e IC2-A e IC2-B, en el lienzo aparte «Carpetas · elegir el ícono» | El ícono de una carpeta del menú: cuáles se ofrecen y cómo se elige (hoy `EmojiField` y `EmojiDialog`) | IC2-A, reemplazada por IW1-B el 2026-12-22, e IC1-C [elegidas](carpetas.md#ic1-c-e-ic2-a-elegir-el-ícono-elegidos-el-2026-12-21) y programadas el 2026-12-21 (AB-440); faltan la prueba manual y pasar los tableros al lienzo del sistema visual |
| Formularios y catálogos · íconos en WhatsApp · IW1-A a IW3-B y AP-1 y AP-2, en su [lienzo](https://claude.ai/artifact/3sHgrHBxst3CMqiFuUUrLD) | El emoji de carpetas, formularios y catálogos, y dónde se ve | IW1-B, IW2-B e IW3-A [elegidas](carpetas.md#iw1-b-e-iw3-a-emojis-en-carpetas-formularios-y-catálogos-elegidos-el-2026-12-22) el 2026-12-22; programadas salvo el menú «Cargar datos» (IW2-B); falta la prueba manual |
| Carga conversacional por WhatsApp · CC1-A a CC8-A, en el lienzo aparte «Carga conversacional por WhatsApp» | «Por WhatsApp, se completa» en el editor de formularios, el diálogo de publicar, la carga en curso en el chat del operador, lo que ve la persona en WhatsApp (faltantes, resumen, corregir, cancelar, aclarar y estados límite) y las etapas | [Elegidas](carga-conversacional.md) el 2026-12-13 (CC-D1 a CC-D10 y CC8-A); programadas en E3 y E4 y disponibles desde el 21/12/2026 (AB-338) |
| Filtros con varias opciones · FV1-A a FV1-C y FV2-A a FV2-C, en su [lienzo](https://claude.ai/artifact/Xr6G3iF8vojQEoHQh5s4PE) | `FilterBar`, `FilterChip` y `Picker`; los filtros de Usuarios, Respuestas, Documentos recibidos y Soporte, en la compu y en el celular | FV1-A y FV2-A [elegidas](#filtros-con-varias-opciones--2026-12-22) el 2026-12-22 y programadas en toda la app (AB-447); falta la prueba manual |
| Exportar a Excel y PDF · XP1-A a XP1-C y XP2-A a XP2-C, en su [lienzo](https://claude.ai/artifact/MX1j6QmmtxLaS5h6cyVLDg) | El diálogo de exportar, el PDF y el Excel de cualquier reporte, en la compu y en el celular | XP1-A y XP2-A [elegidas](#exportar-a-excel-y-pdf--2026-12-23) y programadas el 2026-12-23 (AB-444, AB-445 y AB-450); falta prenderlo en una pantalla y la prueba manual |
| Reportes en el menú · RM1-A a RM1-C, en su [lienzo](https://claude.ai/artifact/ScEymghyy8SffB5s9SpiQZ) | El menú, en la compu y en el celular: un menú «Reportes» (A), una página con la lista (B) o cada reporte en el menú de su área (C) | RM1-C [elegida](#reportes-en-el-menú--2026-12-23) y programada el 2026-12-23 (AB-455); falta la prueba manual |
| Un reporte con solapas · RS1-A a RS1-C, en un lienzo privado porque es de una empresa | La pantalla de un reporte: solapas, totales y barras que filtran, un registro abierto y sus estados, en la compu y en el celular | RS1-A [elegida](#un-reporte-con-solapas--2026-12-24) y programada el 2026-12-24 (AB-456); falta la prueba manual con el primer reporte |

Pendiente: comprobar el Artifact y sincronizarlo con el estándar local. La nota «Propuesta para aprobar» junto a
«Ingreso con WhatsApp» quedó vieja: sus seis tableros están implementados.

## Pantallas por completar con esta base

Sin ampliar contratos:

1. **Estados responsive y recorridos no cubiertos de todas las áreas:** revisar los tableros externos y completar tablas
   angostas y objetivos táctiles. Cada superficie nueva se dibuja antes de implementarse.
2. Selección y acciones masivas cuando el backend tenga contrato. El tablero usa `<span>`: es referencia visual, no
   implementación aceptable.
3. Inicio autenticado completo y marca real.
4. Auditar que ningún campo se dibuje fuera de `FormField` y terminar los avisos.

Dispositivos, sesiones y pantallas sin contrato son de una fase posterior: este fundamento no autoriza inventar endpoints
ni permisos. Verificaciones con API real: [registro compartido](../../../ArquitecturaBase/docs/plans/verificacion-y-produccion.md).

## Comparaciones cerradas

Se compara antes de programar; el laboratorio se borra al decidir.

| Decisión | Resultado |
| --- | --- |
| Colores | **Campo** (2026-10-02), solo colores, sobre Jade |
| Densidad de fila / encabezado | **36 px** / **48 px** sin expandido ni antetítulo |
| Submenú | **Desplegable lateral**; Administración en **carril propio** |
| Rutas al agrupar | **Se quedan** `/usuarios` y `/roles` |
| Conteos por opción de filtro | **Ahora**, con contrato de backend; desde el 2026-11-03, **sólo en los segmentados**: un desplegable no lleva cantidades ([FO1-A](#los-filtros-de-opciones-en-toda-la-app--2026-11-03)); desde el 2026-11-22, **en ninguno**: los segmentados también son la pieza, sin cantidades (decisión del usuario) |
| Grupo del menú al entrar | **Plegado salvo el activo** |
| Submenú con barra contraída | **Íconos sueltos** |
| Estado en Usuarios | **Punto** con la palabra para lector de pantalla |
| Acciones de fila | **Un grupo**, rojo al interactuar |
| Paso de página | **Flechas** con nombre completo en `aria-label` |
| Alta y edición de un rol | **Pantalla propia** |
| Permisos de un rol | **Áreas plegables**, un permiso por fila, como el multitenant (RO3-D, 2026-11-19). Reemplaza a la matriz Área · Ver · Administrar · Otros permisos (RO1-A, 2026-11-11), sobre la matriz con «Administrar incluye Ver» (RO3-A) y un nivel por área (RO3-B) |
| Chat de Inicio | **assistant-ui** |
| Elegir de una lista | **Una sola pieza** (DS1-A y DS2-A, 2026-11-19): un botón que abre la lista, con el buscador adentro si son muchas, y varias por su nombre con «y N más». Reemplaza a los selects, los combos y los menús propios ([regla](#elegir-de-una-lista)) |


## Pendiente de compilación CSS — 2026-10-12

Al verificar el arnés compilado se comprobó que la optimización de Tailwind transforma el reinicio `translate: 0 0` del panel de conversaciones en `transform: translate(0)`, mientras las utilidades del diálogo conservan su traslación individual; el panel móvil queda desplazado. La misma transformación está en `dist`. K7 no cambia el build productivo ni ese diseño. Su corrección queda pendiente del sistema visual; el catálogo de pruebas conserva explícitamente los estilos de desarrollo elegidos, sin actualizar referencias para aceptar la diferencia.

## Menú y detalle de formularios — 2026-10-21

MF1 y DC0/DC1 ajustado de la versión 96 están implementados junto con D2 como vista rápida. El [cierre visual y su evidencia](formularios-whatsapp.md#cierre-local-de-menú-y-detalle--2026-10-21) conserva es/en a 1440/390/320, la distinción Read/Decide y el alcance del visor PDF; las referencias elegidas se mantienen. Su code review se hizo el mismo día; el piloto real con Meta es una prueba aparte.


## Catálogos E2 — 2026-10-23

CE1, CE2, CE3-B, CE4-A y CE5 están implementados según los ajustes elegidos. El [cierre visual](catalogos-campos-extra.md#cierre-local-de-e2--2026-10-23) registra la VRT 719/719, el recorrido es/en a 390/320, datos de personas con extensión neutral, presentación por pregunta y campos históricos. Las referencias elegidas se conservan; CE6 es la guía del circuito y el piloto con Meta espera el review de E2.

## Botones y estados — 2026-10-23

La decisión del usuario del 2026-10-23 (puntos 37 y 38 del review de Catálogos E2) está aplicada en todo el front con
las reglas de [Encabezados](#encabezados), [Íconos y acciones](#íconos-y-acciones) y
[Formularios y diálogos](#formularios-y-diálogos). Piezas comunes: `DisabledReason` da el motivo de un control apagado
como tooltip al pasar el mouse o con el foco y como descripción accesible, nunca en un ítem de menú, que lo conserva
adentro; `Surface` lleva sus acciones al borde derecho de la banda, a la altura del título y también al bajar de renglón;
`Page.status` muestra sólo el estado del objeto. Ninguna pantalla muestra «Cambios sin guardar» ni números de revisión
fuera de los historiales, y una prueba de arquitectura impide que un locale vuelva a ofrecer ese estado; la guarda de
salida sigue avisando. En su lugar, Guardar se apaga sin cambios en roles, IA, apariencia, configuración, información
del negocio, PDF, catálogos (Manual y Filtros), el borrador del formulario y sus Reglas y Sugerencias. Lo tienen
habilitado desde el principio lo que no existe hasta guardarlo (el alta de un formulario y un diseño de PDF todavía sin
guardar, con revisión 0) y «Aprobar y activar» una propuesta de catálogo. Se valida al intentar guardar y, después del
primer error, en vivo. La espera de un 429, un conflicto sin resolver y un tope son el motivo (`DisabledReason`) del
control que apagan, sin texto al lado ni debajo, y el control no cambia de lugar ni de forma.

Se conservan, con su motivo: los motivos dentro de los menús «⋯» y de «Descargar ▾»; los estados del flujo con su acción
(guardado sin confirmar, revisión pendiente); el estado de la conversación sobre el compositor del chat y la espera de
Inicio para enviar otra consulta; la cuenta regresiva del ingreso público para pedir otro código o enlace; los conteos
de los encabezados y la versión publicada junto al título de la planilla; «Nuevo, sin guardar» de CE1; los pies de
diálogo y la etiqueta «Guardando…» mientras trabaja ([premisas](../guides/premisas-de-desarrollo.md)). Desde el
2026-11-01 la espera de Formularios que faltan ya no se escribe entre sus filtros y su tabla: es el motivo de los dos
controles apagados (`DisabledReason`).

La corrida visual del cierre aprobó 741/741 pruebas. Se revisaron las 29 diferencias de la primera corrida y se actualizaron sólo
esas referencias, todas por esta decisión: `ai-*` (Probar conexión, Reemplazar y Quitar clave en el encabezado de su
superficie, sin estado de la prueba al lado), `appearance-*` (Restaurar en el encabezado de Colores), `editor-*` (Guardar
del rol apagado sin cambios), `profile-*` (Guardar en el encabezado de «Datos del perfil»), `settings-review-320`
(«Revisar valores actuales» en la banda de `Page` y las elecciones en el encabezado de la comparación), y `whatsapp-*`,
`whatsapp-access-*` y `whatsapp-manual-390` (sin el motivo escrito debajo de «Enviar formulario», C1). Se sumaron las
referencias nuevas de CE1 en uso (`catalog-field-in-use-*`). `catalog-*`, `business-information-*`, `settings-*` y
`roles-*` pasaron sin actualizarse. Dos escenas de publicación se ajustaron sin cambiar producto: «Ir a la pregunta» abre la pregunta
en el idioma del menú, y la prueba del tooltip de la espera mueve el puntero en pasos para que Radix lo cierre.

El review del cierre (2026-10-25) encontró que el editor de formularios no cumplía la regla. «Guardar borrador» seguía
habilitado en un formulario guardado sin cambios, y también cuando sólo cambiaban Reglas o Sugerencias, que tienen su
propio Guardar. Se veía en las capturas de 1440 de Reglas y Sugerencias. Ni la corrida de 741 ni el recorrido lo
detectaron: ninguna referencia compara el editor de formularios y sus escenas guardan después de cambiar el borrador.
Se corrigió con su prueba unitaria (`FormsPage.test.tsx`) y se volvieron a tomar esas seis capturas de 1440, donde ahora
está apagado. Las de 390 y 320 no muestran el encabezado de la página y quedan igual.

| Vista | es · 1440 | en · 1440 | es · 390 | en · 390 | es · 320 | en · 320 |
| --- | --- | --- | --- | --- | --- | --- |
| Reglas | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-nueva-en-320.jpg) |
| Reglas al guardar | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/reglas-al-guardar-en-320.jpg) |
| Sugerencias | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/sugerencias-motivo-en-320.jpg) |
| PDF | [Ver](evidence/botones-y-estados-2026-10-23/pdf-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/pdf-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/pdf-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/pdf-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/pdf-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/pdf-en-320.jpg) |
| IA | [Ver](evidence/botones-y-estados-2026-10-23/ia-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/ia-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/ia-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/ia-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/ia-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/ia-en-320.jpg) |
| Catálogo nuevo | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-es-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-en-1440.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-es-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-en-390.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-es-320.jpg) | [Ver](evidence/botones-y-estados-2026-10-23/catalogo-opciones-en-320.jpg) |

- **Reglas:** el encabezado tiene sólo «Agregar regla» y Guardar; agregar una regla y una acción no muestra errores. En
  esta captura y en las dos siguientes, «Guardar borrador» está apagado porque el borrador no cambió.
- **Reglas al guardar:** Guardar no envía, marca el mensaje vacío y le da el foco.
- **Sugerencias:** Guardar apagado por un destino dado de baja (BA6), con el motivo como tooltip al enfocar su envoltorio.
- **PDF:** con cambios, junto al título va sólo el formulario; Guardar en «El comprobante» y Vista previa en su superficie. Desde el 2026-10-25 tampoco va el formulario, que queda en la miga: `Page.status` del PDF no se usa.
- **IA:** con cambios, sin «Cambios sin guardar»; las acciones de la clave en el encabezado de su superficie.
- **Catálogo nuevo:** las acciones de «Opciones» al borde derecho; en escritorio el motivo de Importar como tooltip y en
  el celular dentro de los ítems de «⋯».

Las capturas son JPEG nativos de Playwright sobre el catálogo visual, con rutas y componentes productivos, datos y
transporte sintéticos y comprobaciones de geometría, foco y escrituras en cada paso. El recorrido en el navegador integrado,
sobre el mismo catálogo, se hizo con teclado: en un catálogo nuevo a 1440, Tab llega al envoltorio de Pegar desde Excel,
Importar y Exportar con su tooltip, Escape lo cierra sin mover el foco y «⋯» lista los motivos adentro y devuelve el foco
al cerrarse; en Reglas, en inglés, Enter en «Add rule» no muestra errores y Enter en «Save rules» no envía, marca «Fill in
this field.» y enfoca «Add action»; en Sugerencias a 390, Tab desde «Agregar sugerencia» llega a Guardar con el tooltip de
BA6 y su descripción accesible; en IA a 320, en inglés, las tres acciones de la clave quedan al borde derecho sin
desplazamiento horizontal. La biblioteca del Artifact sigue sin sincronizar (`DisabledReason` está en la deuda).

La verificación final del 2026-10-25 (lotes FX01 a FX06 de la
[verificación](../../../ArquitecturaBase/docs/reviews/2026-10-25-verificacion-final-e2/README.md)) terminó de aplicar
la regla donde todavía había textos o cambios de forma, cada uno con su prueba unitaria. La espera de un 429 pasó a ser
el motivo de «Reenviar invitación» (que además dejó de cambiar de contorno y de lugar), «Escuchar audio», el buscador de
lugares, «No, gracias» y «Revisar y enviar» de la sugerencia, la búsqueda, las tarjetas y la paginación de «Enviar
formulario», «Cargar vista» de la vista oficial, Ver y Descargar de los PDF armados (en «Descargar ▾», adentro de cada
ítem) y los controles de las facetas de la planilla. La revisión pendiente es el motivo de Descartar y Guardar en
Configuración y Apariencia, y el tope, el de «Agregar opción» (20 o 50) y «Agregar franja» (4), que queda siempre debajo
de las franjas. En la pregunta de catálogo, cada «Agregar filtro» da su propio motivo, «Como si lo recibiera» dice por
qué está apagado con un filtro incompleto y las personas de prueba no se vuelven a pedir solas durante una espera. Las
acciones de la vista rápida D2 van al borde derecho de su encabezado, en el renglón del título. Junto al título ya no
van el aviso de refresco del chat ni el formulario del diseño del PDF, que está en la miga. De las referencias (golden),
sólo `settings-review-320` muestra uno de esos estados, y Descartar y Guardar suman el envoltorio de `DisabledReason`
sin cambiar su dibujo. Cambian evidencias sin golden: D2 (`responses-d2-*` y la vista rápida de `formResponseFull`), el
diseño del PDF (`pdf-design-*`), el editor de formularios, sin la nota «Los textos se editan por idioma…», y la
información del negocio guiada (`business-guided-*`).

## Leyendas y carga — 2026-11-01

El usuario fijó el 2026-10-31 las dos reglas de [Formularios y diálogos](#formularios-y-diálogos): sin leyendas
explicativas y toda acción que tarda muestra que está cargando. Se revisaron todas las pantallas (unas 240 leyendas y
otras tantas esperas sin señal, en unas 50 pantallas y diálogos) y el 2026-11-01 aprobó la propuesta de cada una, en 23
preguntas por pantalla y una de los vacíos, viendo las capturas marcadas del inventario. Lo aprobado cambia decisiones
anteriores, que quedan reemplazadas:

- Publicar en WhatsApp (tablero P1): se van «Qué queda fijo» y «Qué va a pasar»; queda sólo la línea del prefijo que se
  fija al aceptar la primera publicación.
- Sugerencias: la ayuda de «Datos que pasan» pasa a la (i).
- Chat de WhatsApp (2026-10-28): sale el aviso amarillo fijo de disponibilidad de la IA. En Manual, «Pasar a modo
  Asistente» queda apagado con el motivo como tooltip; en Asistente, el motivo va en el aviso del compositor.
- «Enviar un formulario» (C3 y C4): la ayuda del mensaje pasa a la (i) y el motivo de «Enviar formulario» apagado, a su
  tooltip; «Cambió la cuenta vinculada…» va en un aviso rojo.
- Vacíos: llevan su título y su botón, sin la descripción que explica; un listado filtrado sin coincidencias conserva
  «Hay N filtros aplicados» como dato.

La forma de las piezas comunes la eligió en tres tableros del lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila «Leyendas y carga», que falta pasar
al lienzo del sistema visual:

| Tablero | Elección | En el código |
| --- | --- | --- |
| LC1 · El botón mientras trabaja | **A**: el aro y el gerundio, sin atenuarse, en el mismo lugar y sin otro clic; la confirmación queda abierta hasta la respuesta; un ícono de fila o el «⋯» cambian su dibujo por el aro | `Button pending`, `IconButton pending`, `ConfirmDialog pending`/`pendingLabel` |
| LC2 · Un listado que vuelve a leer | **A**: una línea corre bajo el encabezado y las filas anteriores quedan atenuadas y fuera de alcance; la primera carga conserva su aro | `Table refreshing`, `DataTable refreshing` |
| LC3 · Dónde va la (i) | Aprobado: junto a la etiqueta de un campo, al título de una superficie o de una pantalla, al final de una opción o una casilla, o en el tooltip de un ícono que ya está, como el candado del prefijo | `InfoTip`; `help` en `FormField`, `Surface`, `Page`, `CheckboxField` y las opciones de `RadioGroupField` |

`hint` y `description` quedan para datos (el texto original en el otro idioma, un valor, un conteo). Una prueba de
arquitectura (`legend` en `src/test/architecture/designRules.ts`) impide un texto fijo de las traducciones en el `hint`
de `FormField` o `PhoneField`, la `description` de `CheckboxField`, de una opción de `RadioGroupField` o de `EmptyState`,
y en `DialogDescription`; un texto con valores es un dato y no cuenta. No ve un párrafo suelto: eso lo sigue cuidando la
revisión de cada cambio.

El diálogo de importación de catálogos (IM1–IM3) y «Agregar dato» los resolvió con las mismas reglas la sesión de los
campos del catálogo.

La regla conserva, con su motivo, dos textos aprobados que no explican cómo funciona algo: el cuerpo de «¿Empezar otra
conversación?» en Inicio, que dice qué se pierde, y el error de un rol que ya no existe, que dice por qué
(`keptLegends`, por archivo y clave).

La corrida visual del cierre aprobó 791/791 pruebas. Cambiaron 25 referencias, revisadas una por una y todas por esta
decisión: `appearance-*` (la explicación de «Colores del sistema» en la (i) del título, sin la nota de contraste del pie),
`ai-*` (sin la introducción, la ayuda de Modelo ni las descripciones de Disponible y Pausada; la (i) en «Clave
configurada» y en el título «Clave y prueba de conexión»), `business-information-*` (sin la introducción ni las ayudas
de los campos; la (i) en «Datos del negocio», en el texto anterior y en la zona horaria del horario), `settings-1440`,
`settings-320` y `settings-review-320` (la (i) en «Preferencias regionales» y en «Filas por página», sin las
descripciones de las opciones del registro), `profile-1440` y `profile-320` (sin las tres ayudas), `user-dialog-320`
(sin la descripción del diálogo ni la ayuda de Nombre) y `login-390` (sin el subtítulo). Las demás pasaron sin
actualizarse. Una escena se ajustó sin cambiar producto: la de la pregunta de catálogo pide que la ayuda de los filtros
no se vea, porque la (i) común la conserva oculta como descripción accesible.

Las capturas de Información del negocio mostraban un defecto anterior, que se corrigió en este cierre: los selects de los
días cortaban «Sin definir» y «Not defined», y con un día abierto los de hora cortaban «Elegir» y «Choose». Ahora miden lo
que su opción más larga ([Información del negocio](#información-del-negocio)). Una escena lo comprueba con un día abierto
en es/en a 1440, 390 y 320, y las seis `business-information-*` muestran los selects completos.

## Líneas entre columnas — 2026-11-02

Mirando la planilla de respuestas de un formulario, el usuario dijo que las columnas no se distinguían: todo se veía
como una sola línea uniforme. Entre tres bocetos con sus datos eligió la **A**: una línea fina entre columnas y los
números a la derecha. Descartó la B (un encabezado de dos renglones que agrupa las subcolumnas de catálogo bajo su
pregunta, con líneas más fuertes entre grupos) y la C (sin líneas, sólo alineación y más aire). Se programó primero en
las tablas anchas y, al verlo, pidió lo mismo **en todas las tablas**, listas incluidas. La banda del encabezado, las
filas alternadas, el hover, la selección y el foco no cambian.

| Pieza | En el código |
| --- | --- |
| Línea entre columnas | `src/index.css`, en toda tabla de la biblioteca, sin una prop ni clases por pantalla |
| Números a la derecha | `numeric` en `TableHead` y `TableCell` (también `WideTableHead` y `WideTableCell`), en la columna de `DataTable` y en la de `PasteGrid` |

La línea tiene el tono de las líneas entre filas: el borde común al 50 %, y en el encabezado el de su banda. Es una
sombra interior de una de las dos celdas y no un borde, porque con `border-collapse` el borde de una celda fija se
queda en su lugar al desplazar; la celda fija al inicio (`WideTable pinned`) lleva la línea de su derecha y se la lleva.
Una celda de números lleva a la derecha también un bloque más angosto que la columna, como el valor de la planilla. La
grilla de pegar ya tenía una línea propia entre columnas; ahora usa la común.

Las columnas de números son las cantidades, medidas, importes y números de fila: en la planilla de respuestas, una
pregunta decimal y una subcolumna de catálogo entera o decimal; en las opciones de un catálogo, el número de fila, un
campo entero o decimal y el valor de un catálogo entero o decimal (lo mismo en la grilla de pegar y en las altas, los
errores y los cambios de una importación, y la fila de «Cambiar el tipo»); en las listas, las preguntas y respuestas de
Formularios, lo que espera una decisión y las respuestas del panel de Formularios, las opciones de Catálogos, los
usuarios de cada rol y los pedidos y personas de Formularios que faltan. Un texto con un número («En 3 formularios»),
una fecha o un código («VIS-000024») no es una columna de números.

Cambiaron diez referencias, revisadas una por una: `users-*`, `roles-*`, `editor-*`, `settings-review-320` y
`appearance-*`, con las líneas nuevas y, en Roles, los usuarios a la derecha. Las escenas `design`,
`catalogResponseFields`, `catalogExtraFields`, `personData` y `catalogLoading` comprueban en el navegador las líneas,
los números a la derecha y la línea de la columna fija al desplazar (`src/test/visual/tableColumns.ts`).

Viendo la planilla de «Recepción de insumos», el mismo día pidió dos ajustes más:

- **La tabla cierra abajo.** La última fila conserva su línea, sobre la barra de desplazamiento o el paginado
  (`TableBody`). Cuando la tabla es lo último de su `Surface`, como en el selector de permisos, el borde de la
  superficie ya la cierra y la línea no se repite.
- **Un código no se parte.** «Proveedor · CUIT» cortaba «30-71458236-» y «9» en dos renglones. `CellText` deja entera
  cada palabra con guion (un código, un CUIT, un número negativo) y el texto sigue cortándose en sus espacios; lo usan
  las subcolumnas de catálogo y la elección múltiple de la planilla y los cambios de una importación. Las demás celdas
  de texto no cambian.
- **Una zona horaria se corta en sus barras.** En la comparación de Configuración, a 320 px, «America/Arg|entina/Bueno|s
  Aires» se partía en cualquier letra (`break-all`). Ahora la comparación usa `CellText`, que entre palabras corta sólo
  después de una barra y en los espacios: «America/», «Argentina/», «Buenos Aires». Una fecha («16/03/2027») no se
  corta. En Perfil, Configuración general y el horario del negocio la zona horaria va en un desplegable de un renglón,
  que no se parte. La escena `settings-review-320` lo comprueba y su referencia cambió.

## Opción elegida — 2026-11-03

Cargando «¿Llegó en buen estado?», el usuario dijo que costaba distinguir cuál estaba elegida entre «Sí» y «No», y pidió
revisar toda la aplicación para que la regla se cumpla en todos lados. La elegida era un verde casi blanco sobre blanco
(1,1:1) y, con el mouse encima, la otra tomaba el mismo tono. Entre dos tableros del lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila «Toda la app · la opción elegida se
distingue sin dudas» (OE0 muestra lo de antes y dónde pasaba), eligió la **A**: la elegida, rellena con el color de los
botones. Descartó la B: el grupo en gris claro y la elegida en blanco, con un borde de 2 px y una tilde.

La regla, para toda pantalla: **lo elegido se distingue por algo más que un tinte** (un relleno, una tilde, un punto, un
subrayado o una barra), que da 3:1 contra lo no elegido, con su texto a 4,5:1, en cualquier paleta de Apariencia. Usa el
tono de los enlaces (`brand-600`), que Apariencia oscurece solo cuando el color de los botones es claro. No se arman
botones sueltos que se rellenan para hacer de segmentado.

| Dónde | Cómo se ve la elegida | En el código |
| --- | --- | --- |
| Botones agrupados: el Sí o no de la carga; los filtros de Formularios, su panel, Formularios que faltan, Catálogos, Usuarios, Roles y el chat; papel, estado, origen y vista previa de catálogos | Rellena con el tono de los enlaces y su texto blanco o negro, el de más contraste (8:1 en Campo); las otras, blancas y con su texto entero. El foco es un anillo de 2 px por fuera, separado 2 px. En el celular, cada opción mide 44 × 44 px | `SegmentedControl` |
| Tarjetas: catálogo nuevo, presentación de una pregunta, fuente de las fotos, enviar un formulario, sugerencias | Un borde de 2 px, sin moverse, y el tinte de la marca, además del punto | `RadioGroupField variant="cards"` |
| La pieza para elegir, en un campo y en el botón de la barra de un listado ([DS1-A](#elegir-de-una-lista), 2026-11-19) | La tilde a la izquierda; en varias, la casilla rellena | `Picker` |
| Una elección dentro de un menú de acciones: el idioma del menú de la cuenta y «Contar» de una tarjeta del tablero | La tilde a la izquierda | `DropdownMenuRadioGroup` y `DropdownMenuRadioItem` (`ActionsMenu choice`) |
| La fila abierta de una tabla: la respuesta de la vista rápida, lo que espera una decisión | El tinte de la marca y una barra de 3 px al inicio, como las listas con detalle | `DataTable selectedRowKey`, `TableRow` e `index.css` |
| La conversación abierta en el chat de WhatsApp | El tinte de la marca y una barra de 3 px al inicio | `WhatsAppChatPage` |

Desde el 2026-11-22, por decisión del usuario, los botones agrupados y las tarjetas de esta tabla son la pieza
(`Picker`), con su tilde: `SegmentedControl` queda sólo en la vista previa de un catálogo y, con su subrayado, en
«Ingresar con» del acceso, que volvió el 2026-11-24 ([la excepción](#ingresar-con-con-su-subrayado--2026-11-24)). Las tarjetas
(`RadioGroupField variant="cards"`), que habían quedado sólo en el catálogo de la biblioteca, se retiraron el 2026-11-23.

Ya cumplían y no cambian de forma: los radios (el punto, ahora en el tono de los enlaces), las casillas (la tilde), las
solapas (subrayado y negrita), el ingreso público (subrayado), el menú lateral (barra), las listas con detalle de «Campos
de…», «Opciones» y «Filtros» (barra y tinte), la foto que se ve en grande (anillo), los menús con casillas y el combo
de un filtro, que marca la elegida con su tilde (PL2-A). «Todos» y «Sin leer» del chat eran dos botones sueltos y pasaron
al segmentado común, con su nombre de grupo. La vista previa de un formulario en el editor imita WhatsApp y conserva sus
radios.

`shared/ui/theme.test.ts` y `shared/lib/appearance.test.ts` comprueban esos contrastes en Campo y en paletas de
Apariencia, incluida una clara (mostaza); la escena de «Por aprobar» mide en el navegador el tinte y la barra de la fila
abierta (`expectOpenRow` en `src/test/visual/tableColumns.ts`).

Cambiaron catorce referencias, revisadas una por una: `users-*`, `editor-*` y `catalog-1440` (el segmentado con la
elegida rellena y, en el celular, de 44 px), `whatsapp-*` y `whatsapp-access-*` a 1440 («Todos / Sin leer» como
segmentado y la conversación abierta con tinte y barra), y `user-dialog-320` y `catalog-field-in-use-*`, donde cambia la
página que se ve detrás del diálogo. Las de 1440 pasaban igual por la tolerancia de la comparación (0,2 % de los
píxeles) y se tomaron otra vez para que muestren el diseño aprobado; siete que sólo traían ruido de dibujado quedaron
como estaban. La corrida completa aprobó 815 de 815.

## Lecturas en pasos y en dos columnas — 2026-11-03

Mirando una regla de «Recepción de insumos», el usuario dijo que el mensaje con etiquetas le gustaba, pero no «que tenga
texto así "Libre" sin ordenarlo correctamente en una visualización linda más amigable»: rótulos chicos en gris
(«Cuándo», «Si», «Hacer») con frases sueltas al lado, dos numeraciones juntas y el rol pegado con un punto. Pidió que se
cumpla en toda la app. Entre tres tableros del lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila LR1, eligió la **A**: pasos, uno
debajo del otro, con su ícono. Descartó la B (una tabla con «Cuándo», «Si» y «Hacer» como columnas) y la C (un recuadro
por regla, con las condiciones como los filtros de la planilla). Para los demás datos sueltos eligió las dos columnas
del detalle de una respuesta. La regla quedó en [Lecturas](#lecturas).

| Dónde | Cómo se lee ahora | En el código |
| --- | --- | --- |
| Reglas de «Cuando llega una respuesta», plegadas y en el historial | Pasos: el cuándo (flecha, tilde o círculo tachado), «Si» y «y» con una condición por renglón (el ícono de «Filtros») y cada acción con el suyo (escudo, PDF, mensaje, personas), el rol o «con el PDF» en una etiqueta y el mensaje entero debajo | `StepList`, `ConditionLines`, `DataTag` |
| Sugerencias de «Qué sugerir después», plegadas y en el historial | Pasos: el formulario y cómo se ofrece, cuándo (con «La IA decide»), si y los datos que pasan como etiquetas; el historial cuenta las condiciones y los datos | `StepList`, `ConditionLines`, `DataTag` |
| Chat de WhatsApp: «Por qué lo mandó» y lo prellenado de una sugerencia | Dos columnas, debajo del motivo y de «Prellenado con» | `DataList` |
| Tarjeta de una respuesta en el chat: el detalle de cada opción | Alineado con su opción, en la tabla chica de TL1-A | `FormReplyValues` |
| Pregunta de catálogo: lo que tiene la persona probada en «Como si lo recibiera» | Dos columnas, debajo de la cantidad de opciones | `DataList` |

Quedaron para otra pasada, porque leen una comparación y no un registro, las celdas de la revisión del borrador, los
cambios de una importación, la comparación de Información del negocio y «Elegido: …» del envío de un formulario. Se
resolvieron el mismo día con LR2-A y LR3-A ([Comparaciones lado a lado](#comparaciones-lado-a-lado--2026-11-03)).

La escena `formRules.spec` («saved rules read in steps») muestra tres reglas guardadas y una revisión del historial en
es/en a 1440, 390 y 320, y la de sugerencias de `formLifecycle.spec` (BA6) muestra una sugerencia con condición y datos.

## Los filtros de opciones, en toda la app — 2026-11-03

Probando «Recepción de insumos», el usuario pidió que el filtro de una pregunta con opciones fuera «un combo desplegable
simple y listo», sin la lista de casillas ni «1 respuesta» debajo de cada opción; eligió [PL2-A](formularios-whatsapp.md#el-filtro-de-una-pregunta-con-opciones-un-combo-pl2-a--2026-11-03).
Después pidió revisar toda la aplicación para que la regla se cumpla en todos lados. Se buscaron todos los filtros de
opciones y quedaron dos tableros en el lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila FO1. Eligió la **A**: los
desplegables, sin cantidades, y los segmentados, como están. Descartó la B, que también les sacaba el número a los
segmentados. La regla quedó en [Listados y filtros](#listados-y-filtros) y en las
[premisas](../guides/premisas-de-desarrollo.md#filtros-y-búsqueda), y reemplaza «una opción con cero coincidencias queda
deshabilitada».

| Dónde | Cómo queda | En el código |
| --- | --- | --- |
| Respuestas de un formulario, «Filtros»: cada pregunta con opciones, Cargó y Versión | El combo común, de a una opción y sin cantidades (PL2-A) | `ResponseFacetControl` |
| Usuarios: Rol y «Más filtros › Creado» | El desplegable del filtro sin la cantidad a la derecha, con la elegida tildada y ninguna apagada | `UsersFilterBar` |
| Catálogos: Estado; Respuestas: Canal y Estado | Ya eran desplegables simples; no cambian | `CatalogsPage`, `FormResponsesPage` |
| Segmentados de Usuarios (estado), Catálogos (origen), Formularios, Diseñar formularios, Formularios que faltan y WhatsApp | Quedan, con la cantidad de cada conjunto donde la tenían, rellenos en la elegida (OE1-A) | `SegmentedControl` |

No son filtros de un listado y no entran en la regla: «Columnas» (qué columnas se ven) y las condiciones de una regla o
una sugerencia, que pueden elegir varias opciones. «Elegidos · N», el filtro del selector de permisos de un rol, se fue con
la matriz (RO1-A, 2026-11-11) y no volvió con las áreas plegables (RO3-D, 2026-11-19).

Desde DS1-A (2026-11-19) los desplegables y el combo de esta tabla son la [pieza para elegir](#elegir-de-una-lista), y con
muchas opciones se busca en el buscador de adentro de la lista, no en el campo; los segmentados quedan como están.

Desde el 2026-11-22, por decisión del usuario («los filtros también, todo en desplegable»), los segmentados también
son la pieza, con el botón de la barra y sin cantidades: el estado de Usuarios, el origen de Catálogos, el estado de
Diseñar formularios, la Biblioteca, Formularios, Formularios que faltan y Documentos recibidos, el período del tablero
y «Mostrar» del chat. Elegir la opción que ya está no vuelve a la página 1.

## Filtros con varias opciones — 2026-12-22

Probando los filtros de un reporte, el usuario pidió «que acepten varias, que también sea una regla que se pueda agregar en los
lugares que sea necesario». Cambia el «Se elige una» de [PL2-A y FO1-A](#los-filtros-de-opciones-en-toda-la-app--2026-11-03). Lo demás
de esa regla sigue igual: es la misma pieza, sin cantidades y sin apagar opciones.

- **Cada filtro lo declara.** Acepta varias cuando juntar dos responde una pregunta real, como «Pendientes y rechazadas». Acepta una
  cuando las opciones se excluyen («Activos» o «Inactivos»), cuando son sólo dos o cuando elegir cambia qué es la pantalla («Míos» o
  «Todos»).
- **La lista de varias** muestra casillas y no lleva «Todos»: sin nada tildado, el combo lo dice. Cada tilde aplica enseguida, también en el
  celular.
- **Un recuadrito por filtro**, con sus valores en el orden del combo («Estado: Pendiente, Rechazada»). Con más de tres, «Compras, Consulta
  y 3 más», igual que el combo ([DS2-A](#elegir-de-una-lista)); en el celular, con más de dos, «Compras y 4 más». El «y N más» no se corta
  nunca. Para sacar uno solo se destilda en la lista; la × saca el filtro.
- **Tocar un gráfico o un dato de la tabla** deja sólo ese valor, y tocarlo de nuevo lo quita. Para sumar está el combo.
- **La barra guarda todo lo elegido** y la dirección la sigue. Si espera a que la dirección se actualice, dos clics seguidos pierden el
  primero, también entre dos filtros distintos.

**En el celular los desplegables no se apilan.** El usuario lo rechazó el mismo día: «una lista así de filtros/combos se ve muy feo». Con
cuatro filtros, la tabla empieza a mitad de la pantalla. Reemplaza, en toda la app (RF3), lo aprobado
[el 07/12](#botones-en-el-celular--2026-12-07) cuando había dos.

De los tableros del lienzo [Filtros con varias opciones](https://claude.ai/artifact/Xr6G3iF8vojQEoHQh5s4PE), el usuario eligió la **A** en los
dos anchos el 2026-12-22 («vamos con tu recomendación»). En la compu, **FV1-A**: la barra queda como estaba, con el recuadrito por filtro;
descartó FV1-B (un recuadrito por opción) y FV1-C (uno por filtro con una × en cada opción), que crecen con cada una. En el celular, **FV2-A**;
descartó FV2-B (una fila de botones que se desliza) y FV2-C (dos botones, «Filtros» y «Ordenar»). Así es la FV2-A:

- **Un botón al lado del buscador**, los dos de 44 px, con cuántos filtros hay puestos. Sin buscador, el botón va a todo el ancho con su
  nombre. Sin filtros, en su lugar va «Ordenar por». La barra no lleva el recuadro gris.
- **«Filtros y orden» se abre a pantalla completa**: un renglón por filtro con lo elegido a la derecha (o, en gris, «Cualquier fecha») y, al
  final, el orden y «Columnas». Cada renglón abre su lista encima: «‹» vuelve a los renglones; «Listo» y la × cierran todo; «Quitar» saca ese
  filtro y «Limpiar todo», al pie de los renglones, todos. No hay Aplicar.
- **Lo elegido queda afuera, en un solo renglón que se desliza.** Un filtro que en la compu está a la vista dice sólo lo elegido («Activos»);
  los demás, también su nombre. La tabla empieza a la misma altura con un filtro que con cinco. «De todos», que no saca filas, también se
  dice ahí, porque en el celular no se vería.
- **El alta es el + redondo.** Lo que tiene que estar siempre a la vista, como el período de un tablero, va debajo de la barra.

Los tableros no entran en el lienzo del sistema visual: admite 512 archivos y tiene 506.

| Dónde | Aceptan varias | Eligen una |
| --- | --- | --- |
| Usuarios | Rol | Estado, «Creado» |
| Respuestas y su Tablero | Estado, cada pregunta con opciones, «Cargó», Versión | Canal, las preguntas de sí o no |
| Documentos recibidos | Estado, formulario, quién lo mandó | — |
| Soporte | Estado | Tipo, «Míos» o «De todos» |
| Diseñar formularios, Formularios, Catálogos, Biblioteca, Formularios que faltan, Bases externas, MCP, Tareas automáticas | — | Los que tienen |

En el código, cada pantalla declara sus filtros y [`FilterBar`](../guides/piezas-compartidas.md#la-barra-de-un-listado) los dibuja en los dos
anchos: ninguna arma la suya. Quedan las [etapas que siguen](../../../ArquitecturaBase/docs/specs/2026-12-22-filtrar-exportar-y-enviar-design.md#etapas).

## Exportar a Excel y PDF — 2026-12-23

Es la segunda etapa de [filtrar, exportar y enviar](../../../ArquitecturaBase/docs/specs/2026-12-22-filtrar-exportar-y-enviar-design.md#etapas)
(AB-444, AB-445 y AB-450). Los tableros están en el lienzo [Exportar a Excel y PDF](https://claude.ai/artifact/MX1j6QmmtxLaS5h6cyVLDg), armados
con las piezas reales y con archivos hechos por el motor de PDF y el escritor de Excel que ya tiene la base.

El usuario eligió el mismo día:

- **XP1-A, el PDF como la pantalla:** totales y gráficos arriba, la tabla abajo. «Si entran la cantidad de columnas en la hoja, y si no que
  salga acostada, porque a veces la tabla puede tener muchas columnas». Descartó XP1-B (la tabla primero y los gráficos en la última hoja) y
  XP1-C (siempre acostado).
- **XP2-A, en el celular, la hoja a la vista:** un renglón por opción, la hoja debajo y las acciones al pie. Descartó XP2-B (la hoja en otra
  pantalla) y XP2-C (sacar el archivo sin mostrarlo).
- **Es un motor de la base.** «Tiene que poder ser utilizado como un motor interno que después se instancia donde se utiliza». No conoce
  ningún reporte: la ficha de cada uno viaja del servidor. Se usa con `ReportExport` en cualquier pantalla, o con la genérica,
  `/reportes/<clave>`, que se arma sola ([cómo queda](#un-reporte-con-solapas--2026-12-24)).

Cómo queda:

- **«Exportar» va en las acciones de `Page`** y saca lo que se ve: los mismos filtros y el mismo orden. Sin permiso no está. Sin filas
  queda apagado y dice por qué.
- **En la compu, un diálogo de dos columnas.** A la izquierda, qué sale y qué se elige. A la derecha, la vista previa, que ocupa el mismo
  lugar mientras se arma y si falla. La del PDF es la hoja que hace el servidor, con sus páginas y su zoom. La del Excel, sus primeras
  20 filas.
- **Qué se elige.** El archivo, si la pantalla ofrece los dos. En el PDF, qué lleva: totales, gráficos y tabla. Sin la tabla queda un
  resumen de una hoja. En el Excel, una fila por registro o por cada renglón de adentro, y las columnas visibles o todas.
- **El PDF** lleva el logo, de cuándo son los datos, los filtros enteros y «Página 1 de 3». La tabla repite sus títulos en cada hoja y tiene
  línea entre columnas. Un número, una fecha y un código no se parten: ceden las columnas de texto. Si aun así no entran, la hoja se
  acuesta sola, y si tampoco alcanza, crece en la misma proporción y se imprime achicada. Nunca se corta una columna.
- **El Excel** es una sola hoja, con los títulos fijos y sus filtros, y números y fechas de verdad. Las fechas van a la izquierda, como en la
  pantalla, así no quedan pegadas a la columna que sigue. Con una fila por renglón de adentro no van los números del registro: repetidos,
  darían de más al sumarlos.
- **«Compartir», sólo en el celular,** abre el menú del teléfono (`navigator.share`) cuando el navegador acepta ese archivo (`canShare`).
  Chrome [acepta PDF](https://web.dev/articles/web-share) y no nombra las planillas: el Excel se descarga.
- **Estados:** armando la vista previa, la falla con Reintentar, exportando, más de 10.000 registros, la espera de un 429, sin filas, sin
  permiso y el aviso de que salió.

Diferencia con la [lista de chequeo](#lista-de-chequeo-de-diseño): en el celular, con «Compartir», Cancelar es la ×. Así las dos acciones
entran en un renglón de 44 px. «Exportar respuestas» conserva su diálogo (EX1-A).

## Reportes en el menú — 2026-12-23

Un reporte se abría escribiendo su dirección (AB-455). Entre los tres tableros del lienzo
[Reportes en el menú](https://claude.ai/artifact/ScEymghyy8SffB5s9SpiQZ) el usuario eligió **RM1-C, cada reporte en el menú de su área**.
Descartó RM1-A (un menú «Reportes» con las áreas adentro, un nivel más) y RM1-B (una página con la lista y un buscador, por la que habría
que pasar siempre).

- **Un área es un menú de la empresa, como una carpeta:** su emoji, su nombre y su panel, en la misma lista y por orden alfabético, después
  de WhatsApp. El nombre y el emoji los dice la [ficha del reporte](../../../ArquitecturaBase/docs/features/reportes.md#en-el-menú). Cada
  reporte lleva el dibujo de gráfico en gris, como un formulario sin emoji lleva el suyo.
- **Si hay una carpeta que se llama igual, es un solo menú,** el de la carpeta, aunque cambien mayúsculas o acentos. Van sus formularios, sus
  subcarpetas y después los reportes; «Agregar formularios» sigue al final. Un área sola no tiene ⋮: no se administra desde el menú.
- **Todo reporte tiene su área.** No hay un menú «Reportes»: el usuario lo pidió el 24/12/2026, porque no todo es un reporte y la gente busca
  por su trabajo. Una pantalla propia de un módulo va a compartir el menú de su área (AB-380).
- **El reporte abierto** deja abierto el panel de su área y queda marcado. Las migas dicen «Inicio / Comercial / Ventas»; el área no es un
  enlace.
- **Mientras se lee,** las carpetas y las áreas se esperan entre sí y aparecen juntas, así una no empuja a la otra. Si se entra directo a un
  reporte, el panel ya ocupa su lugar con bloques de carga y la pantalla no se corre. Si falla, el aviso del menú, una sola vez, y
  «Reintentar» relee lo que falló; las carpetas leídas y el reporte abierto siguen andando.
- **Cajón, contraído y permisos,** como las carpetas. Un área sin nada que la persona pueda abrir no está.

## Un reporte con solapas — 2026-12-24

La pantalla de un reporte, `/reportes/<clave>`, se dibujó con el primero que la va a usar. Es de una empresa, así que su lienzo es privado:
tres formas con las piezas reales y datos inventados. El usuario eligió **RS1-A, una pantalla con una solapa por pregunta**. Descartó RS1-B
(todo junto, una tabla debajo de otra) y RS1-C (un reporte por pregunta en el menú, cada uno con su permiso). Lo que pide sirve para
cualquier reporte y está en la base (AB-456):

- **La banda** dice de cuándo son los datos, al lado del título. Sus acciones son «Actualizar», que los vuelve a leer sin sacar lo que se
  ve, y «Exportar», que saca la solapa abierta.
- **Una solapa por pregunta,** debajo de la banda, con sus filtros, sus totales, sus gráficos y su tabla. La que tiene algo pendiente dice
  cuántos: «Recibos sin cargar (3)». Al cambiar quedan puestos los filtros que comparten; la búsqueda, el orden y la página empiezan de
  nuevo. En el celular la abierta queda en el medio. Un reporte de una sola pregunta no dibuja solapas.
- **Lo que se toca para filtrar** es un botón entero: un total, con el ícono de filtros arriba a la derecha, y cada barra o renglón de un
  gráfico, con la (i) que lo cuenta. Deja sólo esa opción, y tocarlo de nuevo la saca. Lo elegido lleva más que un tinte: el total, borde
  de 2 px y ×; el renglón, una barra de 3 px y negrita; la barra parada, su línea debajo y su nombre en negrita. Las demás quedan a la
  vista al 35 %, para pasar de una a otra.
- **Lo vencido va en rojo y rayado** (`bg-chart-marked`), separado 2 px del resto, con su referencia en la banda de la tarjeta si hace
  falta. El rojo y el verde solos se confunden sin ver bien los colores.
- **Dos gráficos lado a lado miden lo mismo** y llenan su tarjeta. Un nombre que no es una fecha, como «Vencido», siempre se lee debajo de
  su barra.
- **La fila se abre** al tocarla, o desde su primer dato con el teclado, en un diálogo: su nombre y su estado, todos sus datos en
  `DataList` y lo que tiene adentro en una tabla. En el celular ocupa la pantalla. Se descartó desplegarla dentro de la tabla.
- **En el celular el número principal va segundo,** al lado del primer dato, para leerlo sin correr la tabla.
- **Debajo de la tabla,** en gris, un renglón con lo que no se lista o quedó afuera del filtro. Un dato que falta dice «Sin dato».
- **Una tabla sin buscador y con hasta diez filas** es un resumen, como un renglón por caja, y no lleva paginado.
- **Todo vive en la dirección:** la solapa, los filtros, el orden, la página y el registro abierto.
- **Estados:** la primera carga con la forma de lo que llega y su mismo alto, sin datos, sin datos con esos filtros, el sistema de afuera
  que no responde, sin permiso, sin exportar, y un registro que tarda o que ya no está.

Diferencia con el tablero: en el celular la referencia de colores baja a la derecha de su banda, como las acciones de toda `Surface`.

## Comparaciones lado a lado — 2026-11-03

LR1-A dejó para otra pasada las lecturas que comparan dos versiones, porque piden su propia forma: la revisión del
borrador, con cada pregunta en una cadena («español: Cantidad · inglés: Quantity · Número con decimales · Opcional») y
el origen de una pregunta de catálogo en gris chico («Rubro: Limpieza · Cambió el valor elegido»); los cambios de una
importación («Zona: Norte → Centro»); la comparación de Información del negocio, con el horario corrido («Lunes: Abierto
09:00–18:00», un día por renglón) y «Elegido: Visita técnica · versión 3» al enviar un formulario. Entre tres tableros
del lienzo provisorio [Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila LR2 (LR2-0
muestra cómo se veían), el usuario eligió la **A**: el dato una vez y las dos versiones en su columna, sólo lo distinto.
Descartó la B (cada versión entera en dos columnas, dentro de su celda, como mostraba LR1-T) y la C (sólo lo que cambió,
en un renglón, de lo guardado a lo tuyo con una flecha). Para el elegido de otra página eligió **LR3-A**, su tarjeta
primero en la lista; descartó LR3-B, un renglón con la tilde debajo del buscador. La regla quedó en [Lecturas](#lecturas).

| Dónde | Cómo se lee ahora | En el código |
| --- | --- | --- |
| Revisión del borrador y «Cambios de la otra revisión para revisar» | Qué cambió, Dato, Guardado actualmente y Mis cambios. Una pregunta lista sólo los datos de su editor que cambiaron («Obligatoria», «Máximo», «De dónde sale la foto»), y una de catálogo, el campo de cada filtro, «En WhatsApp», el título y la descripción, leídos por id; una pregunta que una versión no tiene muestra todos sus datos y «Quitada» una vez; un orden va numerado. Una opción se nombra «Unidad · la opción «Kilos»», sin «Opción:» | `ComparisonTable`, `draftReviewLines`, `CatalogSourceValues` |
| Importar opciones, «Cambios» | Fila, Código, Columna, Antes y Después; en el celular, el código y su fila encabezan sus cambios | `ComparisonTable` |
| Información del negocio, «Revisar cambios de otro administrador» | Qué cambió, Dato, Guardado actualmente y Tu borrador: un texto, como un valor; el horario, sólo los días y fechas distintos; la ubicación, sus partes; las preguntas frecuentes, cada respuesta con su pregunta como dato | `ComparisonTable`, `businessReviewGroups` |
| Configuración, «Revisar cambios» | Sólo los ajustes distintos, con sus dos valores; en el celular ya no se desplaza de costado | `ComparisonTable` |
| Enviar un formulario desde el chat | El elegido de otra página va primero en la lista, con su tarjeta elegida; otra página lleva el foco a su primer formulario | `FormComposer` |

En el celular las celdas usan el margen angosto del tablero, para que una palabra larga entre en media fila. La escena
`comparisons.spec` muestra la revisión del borrador (con un conflicto que cambia preguntas, una opción y el orden) y un
conflicto del horario del negocio a 1440, 390 y 320, sin desplazar de costado y con las dos versiones como únicas
columnas en el celular, y el elegido de otra página a 390. `catalogLoading.spec` comprueba los cambios de una
importación en es/en a los tres anchos y `chatForms.spec`, la tarjeta elegida al cambiar de página. Cambió una referencia,
revisada y por esta decisión: `settings-review-320`, con los dos ajustes distintos apilados en vez de una tabla que se
cortaba a la derecha.

## El idioma, sólo cuando es el otro — 2026-11-03

Publicando «Parte diario de trabajo», un formulario sólo en español con el menú en español, el usuario vio «Revisá esta
pregunta · Español» en la etiqueta de una pregunta y «Gasoil consumido (litros) · Español» en cada problema del diálogo de
publicar, y preguntó por qué, si eso «solo aplica en el cambio de idioma». I1 ya nombraba sólo el otro idioma debajo de un
campo («En inglés: …»). Se buscaron en toda la app los textos que nombran el idioma del menú y quedaron tableros en el
lienzo provisorio [Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila NI. Eligió la
**NI1-A**, en toda la app; descartó NI1-B, que cambiaba sólo lo de editar y dejaba la vista previa, los PDF de una
respuesta y «Le llega en …» como estaban. En la misma ronda eligió NI2-C y NI3-B, del diálogo de publicar
([detalle](formularios-whatsapp.md#el-idioma-sólo-cuando-es-el-otro-ni1-a-ni2-c-y-ni3-b--2026-11-03)). La regla quedó en
los [principios](#principios-del-sistema) y en las [premisas](../guides/premisas-de-desarrollo.md#formularios-y-selección).

| Dónde | Con el idioma del menú | Con el otro idioma | En el código |
| --- | --- | --- | --- |
| Editor: la etiqueta de una pregunta con problemas | «Revisá esta pregunta» | «Revisá esta pregunta · Inglés», si todos sus problemas son del otro | `QuestionEditor` |
| Publicar: «Problemas», también los de una publicación que no salió | El nombre de la pregunta o del texto, sin idioma | «Gasoil consumido (litros) · Inglés», con las mismas filas en el diálogo y en el editor (EP1-A, 2026-11-06) | `PublicationCheckDialog`, `PublicationProblems` |
| Revisión de los cambios de otra persona | «Nombre» | «Nombre · Inglés» | `DraftReview` |
| Catálogo y pregunta de catálogo: el largo en «En WhatsApp» | «1 opción supera los 30 caracteres del título.» | «En inglés: 1 opción supera…» | `CatalogPresentationSection` |
| Vista previa del PDF y copia fija de una respuesta | Sin renglón | «Contenido en inglés»; si falta la traducción, «No está completo el inglés. La vista previa usa todo el contenido en español.», en minúscula | `FormPdfPreview` |
| Vista previa del formulario en el editor | «Vista previa» | «Vista previa para una cuenta en inglés» | `FormPreview` |
| PDF de una respuesta, en su tarjeta y en la actividad | Sin etiqueta | «Inglés» | `ResponseDocuments`, `ResponseWorkflowHistory` |
| Enviar un formulario desde el chat, también el del asistente | Sin renglón | «Le llega en inglés.» | `FormComposer` |

Ya cumplían, porque nombran sólo el otro idioma: «Original (Español): …» y «En inglés: …» debajo de un campo cuando se
traduce, y la columna de la traducción al importar opciones. Siguen nombrando un idioma, porque es lo que se dice y no el
idioma de un texto: «Completar el inglés», «Se suma el inglés.» y el aviso de un idioma que deja de publicarse. Los
selectores de idioma del menú, del perfil y de Configuración no entran en la regla.

## Mi perfil y el chat de WhatsApp — 2026-11-03

En la prueba completa, el usuario miró Mi perfil y dijo que había que mejorarlo bastante. En la misma prueba su cuenta
tenía el número «Verificado», pero el chat de WhatsApp sin vincular, y los avisos de las reglas no le llegaban: el perfil
no mostraba esa diferencia. El número se había confirmado antes de que existiera su chat, el primer mensaje lo creó suelto
y un mensaje nunca vincula, una regla de identidad del backend que no cambia. Entre tres tableros del lienzo provisorio
[Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila «Mi perfil» (PF0 muestra cómo
estaba, PF2 los estados del chat y PF3 las pantallas parecidas), eligió la **PF1-A**: tres zonas, una debajo de la otra,
como Configuración. Descartó la PF1-B (dos columnas, con el chat adentro de la fila de WhatsApp) y la PF1-C (una lectura
que se cambia en su renglón, sin un Guardar general). También aprobó que «Desvincular» vaya en rojo en «Editar usuario»,
que cambia lo que había fijado «Editar usuario B» (gris hasta la confirmación).

La regla, para toda pantalla:

- **Una pantalla de ajustes se arma como Configuración:** zonas a todo el ancho, una debajo de la otra; campos del ancho de
  lo que llevan y, en el celular, de todo el ancho; Guardar en la banda, apagado sin cambios.
- **Lo que se lee de una cuenta va en renglones de columnas fijas** (`AccountRows`): el ícono, el dato en gris, el valor,
  su estado y su acción, la misma pieza en Mi perfil y en «Editar usuario». Lo que no se edita, como el último ingreso, es
  un renglón más, nunca un rótulo con su valor entre los campos.
- **Un dato que sirve para dos cosas dice el estado de cada una:** «Verificado» es entrar con el número; si su chat está
  vinculado y hasta cuándo llegan los avisos va aparte, con la acción que lo arregla.
- **Quitar va en rojo antes de confirmar** también en los medios de ingreso (`destructive-outline`), y las altas dicen
  «Agregar …» («Agregar número», como en «Editar usuario»).
- **Una zona horaria se lee por su ciudad**, con la hora de su país y el desfase en gris («Montevideo · hora de Uruguay ·
  GMT−3»), en la lista única de [elegir de una lista](#elegir-de-una-lista) (DS1-A, 2026-11-19; antes se leía el
  identificador con espacios); lo que se guarda sigue siendo el identificador de IANA.

| Dónde | Cómo queda | En el código |
| --- | --- | --- |
| Datos del perfil | Nombre, Idioma y Zona horaria en un renglón, con los anchos de Configuración; Guardar apagado sin cambios | `ProfilePage` |
| Medios de ingreso | Correo, WhatsApp, Google (si la cuenta entra con él) y el último ingreso. Lo que cargó un administrador dice «Sin verificar», con el porqué en el tooltip de la insignia, y el número ofrece «Verificar» con el número ya escrito; sin número, «Agregar número»; «Desvincular» en rojo | `LoginMethodsCard`, `AccountRows`, `VerificationBadge hint` |
| Chat de WhatsApp, con WhatsApp prendido y el número verificado | Vínculo: «Vinculado», «Sin vincular» con «Vincular» (confirma el mismo número con un código) o «Sin chat todavía» con «Abrir el chat». Avisos: «Llegan hasta el …», «Pausados» con «Abrir el chat» o «No llegan»; la (i) explica las 24 horas. Al volver a la pestaña se relee | `WhatsAppChatCard`, `GET /api/me/whatsapp` del módulo de WhatsApp |
| Editar usuario | Los mismos renglones, el ícono sin su cuadradito y «Desvincular» en rojo; con el número propio sin verificar, el diálogo se titula «Verificar el número» | `UserEditDialog` |
| Configuración | Los campos, a todo el ancho en el celular | `SettingsForm` |

El dato nuevo del backend es el estado del chat (`GET /api/me/whatsapp`): vinculado, suelto o sin chat, y hasta cuándo
pueden salir los avisos, 24 horas después del último mensaje de la persona. Vincular usa lo que ya existía: pedir el código
y confirmarlo con el mismo número ([WhatsApp](../../../ArquitecturaBase/docs/features/whatsapp.md)).

La escena `profile` recorre las tres zonas a 1440, 390 y 320 en es/en con referencias nuevas `profile-chat-{es,en}-{1440,390,320}`: el chat sin vincular con «Vincular», el estado de cada medio en la misma columna y en el renglón de su valor en escritorio, «Desvincular» en rojo y nada que desplace de costado. Cambiaron tres referencias, revisadas y por esta decisión: `profile-1440` y `profile-320` (las zonas apiladas, «Agregar número» y el último ingreso como renglón) y `appearance-dark-table`, que abre «Editar usuario» con los renglones compartidos. Las de Configuración no cambian: a 320 los campos ya ocupaban todo el ancho.

## El estado, una vez — 2026-11-06

Publicando en WhatsApp, el usuario marcó que la zona «Publicando · versión N» del editor repetía la etiqueta del
encabezado: «con el encabezado alcanza». En el lienzo provisorio [Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), fila EP1, eligió
la **EP1-A**: sin zona, el estado es la etiqueta, y lo que hay que hacer va en el encabezado. Descartó EP1-B, una línea
amarilla debajo cuando hay que actuar. La regla quedó en los [principios](#principios-del-sistema) y se buscaron en toda
la app las zonas que repetían la etiqueta de su pantalla
([detalle de formularios](formularios-whatsapp.md#el-estado-de-la-publicación-y-la-vista-oficial-ep1-a-y-vo1-a--2026-11-06)).

| Dónde | La etiqueta dice | Debajo, antes | Ahora | En el código |
| --- | --- | --- | --- | --- |
| Editor de formularios: la publicación | «Publicando · versión 2», «Publicación sin confirmar», «No se pudo publicar · versión 2» | La zona con el mismo título, los pasos, «La versión 1 publicada sigue activa.», «En WhatsApp, en …» y «Consultar publicación» | Nada mientras va bien. «Consultar publicación» y «Repetir el mismo intento» en el encabezado cuando hacen falta; «Publicar en WhatsApp» apagado dice por qué; una publicación que no salió con problemas muestra «Problemas», como el diálogo de publicar | `usePublicationProgress`, `PublicationActions`, `PublicationProblems` |
| Información del negocio | «Guardado por revisar» | La zona «Guardado por revisar» con su explicación y «Revisar guardado» | «Revisar guardado» y «Reintentar el mismo guardado» en el encabezado; la explicación es el motivo de «Guardar» | `BusinessInformationPage` |
| Un catálogo con una propuesta del asistente | «Propuesta del asistente» | «**Propuesta del asistente.** La pidió Ana Gómez por WhatsApp el …» | «La pidió Ana Gómez por WhatsApp el …»; aprobada o descartada, la etiqueta es la del catálogo y el aviso sigue diciendo cómo terminó | `CatalogEditorPage`, `CatalogFiltersEditorPage` |
| Un formulario dado de baja | «Dado de baja · versión 3» | «Dado de baja por Ana Gómez el …» | «Lo dio de baja Ana Gómez el …» | `FormLifecycleNotice` |

No cambian, porque no repiten la etiqueta: el «Guardado sin confirmar» del propio editor (el encabezado muestra la
publicación, no el guardado), el chat en modo asistente (el aviso ocupa el lugar del cuadro de texto y lleva la acción) y
el certificado de ARCA por vencer (dice por qué y cuándo).

Las pruebas `PublicationProgress`, `FormsPage`, `BusinessInformationPage`, `CatalogManualProposal` y `FormLifecycleNotice`
fijan cada caso; las escenas `forms.spec`, `formPublicationReads.spec`, `formLifecycle.spec` y `catalogManualProposal.spec`
los muestran.

## Esqueletos de carga — 2026-11-06

Revisando qué pantallas quedaban en blanco, con un aro suelto o saltaban al llegar los datos, el usuario aprobó tres
cambios en el lienzo provisorio [Formularios desde la app](https://claude.ai/artifact/Kvbr5KFJrGT951JLiu8i4M), filas ES1,
ES2 y ES3. Lo que carga ocupa el lugar y la medida de lo que va a llegar ([principio](#principios-del-sistema), 2026-11-05).

| Tablero | Elección | En el código |
| --- | --- | --- |
| ES1 · La primera carga de un listado | **ES1-A**: el aro de LC2-A se conserva, pero dentro de la tabla: el encabezado de siempre y el aro centrado en el alto de ocho renglones, así al llegar las filas no cambia de alto. Descartó ES1-B (renglones esqueleto) y ES1-C (renglones con la línea que corre) | `DataTable` (rama `isLoading`) |
| ES2 · Cambiar de pantalla | Aprobado: la banda de `Page` ya está con su alto y su borde, el título es un bloque de carga y el cuerpo una zona con tres barras; es el fallback del `Suspense` de las rutas `lazy` y de los permisos pendientes | `PageLoading`, `Page loading`; lo usan `AppLayout` y `ProtectedRoute` |
| ES3 · Formularios de ajustes | Aprobado: Configuración, Apariencia, Inteligencia artificial e Información del negocio dibujan las zonas de su formulario (barra de título, etiqueta y control) en vez de un bloque de alto fijo; los botones de la banda no se dibujan | `FormSkeleton`, con las zonas que pasa cada pantalla |

No cambia: el aro dentro de un botón (`pending`), un listado que vuelve a leer (LC2-A), el menú ni los chats de WhatsApp;
vacío y error siguen como estaban. Queda sin tocar el tono del `Skeleton` (`bg-accent`, #f2f5f3 sobre blanco), que se ve
muy tenue: cambiarlo alcanza a toda la app y no se decidió. Un esqueleto de fila alternada necesitaría el tinte de carga
(`loading-tint`) y no `bg-accent`, que casi coincide con el tono de la fila.

Las pruebas `DataTable`, `PageLoading` y `FormSkeleton` fijan cada caso.

## Avisos según el tipo — 2026-11-08

Mirando «Se guardó la conexión.», el usuario pidió que los avisos de abajo distingan un resultado correcto, una
información, una atención y un error con algo más que el texto, sin colorear el aviso entero porque se perdería el tono
de la app. Entre tres variantes del [tablero AV1](evidence/avisos-av1/av1-tablero.png) eligió la **A**: el aviso sigue
blanco y con la tinta de siempre, y el tipo se ve en un **filo de 3 px a la izquierda y en el ícono**, los dos en el
color del tipo. Descartó AV1-B (sólo el ícono, más grande, y el texto en negrita en atención y error) y AV1-C (el ícono y
una línea arriba que se vacía con el tiempo que le queda al aviso).

La regla, para todo aviso del Toaster:

| Tipo | Color del filo y del ícono | Ícono |
| --- | --- | --- |
| Éxito | `--color-success` | círculo con tilde |
| Información | `--color-content-muted`, el gris del texto secundario: el verde de la marca se confundiría con el de éxito | (i) |
| Atención | `--color-warning` | triángulo |
| Error | `--color-danger` | octógono con cruz |

- El fondo, el borde y el texto no cambian con el tipo: nada de fondos tintados ni los `richColors` de sonner.
- La cruz para cerrar va dentro del aviso, a la derecha, después de la acción; antes asomaba en un círculo arriba a la
  izquierda.
- La descripción va en el gris del texto secundario, y la letra es la de la app (Public Sans): el aviso usaba la del
  sistema que trae sonner.
- No cambian los tiempos ([mensajes y estados](../guides/mensajes-y-estados.md#duración-cierre-y-acciones)), la
  ubicación, la acción ni que sonner muestre los tres avisos más nuevos.

Dos cosas del tablero no pasaron al código: la acción conserva su lugar a la derecha y su relleno oscuro (el tablero
la dibujaba debajo y con borde), y el código de seguimiento no va en letra monoespaciada, porque la descripción también
lleva textos comunes («Revisá…») y va en gris como cualquier descripción.

Lo dibuja `index.css` para el único Toaster, fuera de las capas de Tailwind y con `[data-sonner-toaster]` adelante,
porque sonner agrega sus estilos al final del `<head>`. La escena `?screen=/catalogo&scenario=notices` muestra los
cuatro tipos a la vez, y `design.spec.ts` mide en el navegador el filo, el color del ícono, el fondo blanco, la letra y
la cruz adentro y a la derecha, con las capturas `notices-1440` y `notices-320`. De las referencias existentes cambiaron
las seis `assistant-load-error-*`, que muestran el aviso de error con su filo y la cruz a la derecha; la corrida
completa aprobó 1013 de 1013. Falta pasar el tablero al lienzo y la prueba manual.

En el celular cambió con [SO64](soporte.md#en-el-celular-so64) (fase 6 de Soporte, 2026-12-05): por debajo de 640 px,
un aviso con acción deja el texto arriba, entre el ícono y la ×, y baja la acción a su propio renglón, a la derecha y de
44 px para tocar. En escritorio la acción sigue a la derecha del texto. Lo mide `helpdesk.spec.ts` con «Reportar el
problema» a 390 y 320 px.

## Una cosa, una zona — 2026-11-08

Mirando Configuración → Inteligencia artificial, el usuario dijo que no tenía sentido partir en tres zonas («Proveedor y
modelo», «Clave y prueba de conexión» y «Disponibilidad») lo que es una sola cosa, la conexión con el proveedor, y pidió
ordenar botones y campos en una sola. En el lienzo aparte [Conexión de IA en una zona](https://claude.ai/artifact/G4pcG9BJMtjhQYCuXLcsPR)
(el Sistema visual no se abre desde Claude Code) eligió la **IA1-A**, una zona en renglones. Descartó IA1-B (dos
columnas: más corta, pero con los botones del modelo debajo del desplegable) e IA1-C (renglones de ajustes con la
etiqueta a la izquierda, que cambiaba «etiqueta arriba» en todos los formularios de ajustes). La regla quedó en los
[principios](#principios-del-sistema).

| Tablero | Qué define |
| --- | --- |
| **IA1-A · Renglones, uno por dato** (elegida) | La zona «Conexión con el proveedor», con «Probar conexión» en la banda y el costo de la prueba en la (i) del título. Un renglón por dato, con una línea entre renglones y la etiqueta arriba, en el orden en que se completa: proveedor, clave, modelo y disponibilidad (los modelos se cargan con la clave). La clave guardada dice «Configurada», con «Reemplazar clave» y «Quitar clave», en rojo, al lado, y por qué no se muestra va en la (i) de «Clave de API». El modelo lleva «Actualizar modelos» e «Ingresar modelo manualmente» al lado del desplegable. Disponible y Pausada, en un renglón. |
| **IA2 · Estados y recorrido** | Sin configurar: la clave vacía, «Cargar modelos» se habilita al escribirla y «Disponible» queda apagado sin clave. Reemplazar: «Nueva clave de API» en el mismo renglón, con «Cancelar reemplazo» al lado. Probando: el aro en el botón y el resultado en el aviso. La espera de un 429: el motivo en el tooltip. Sólo lectura: sin botones ni la (i) del costo. Cargando: una zona con cuatro renglones. La revisión del guardado no cambia. Nada vive en la URL. |

Las pantallas de Configuración, revisadas:

| Pantalla | Zonas | Qué separan | Queda |
| --- | --- | --- | --- |
| Inteligencia artificial | Proveedor y modelo · Clave y prueba de conexión · Disponibilidad | Una sola conexión, partida por tipo de control | Una zona |
| Configuración general | Preferencias regionales · Listados · Registro de cuentas | Tres ajustes distintos, cada uno se entiende solo | No cambia |
| Apariencia | Colores del sistema · Vista previa | Lo que se edita y cómo queda | No cambia |
| Información del negocio | Datos · Ubicación · Horarios · Servicios y políticas · Respuestas | Cinco temas distintos del negocio | No cambia |
| ARCA | El alta en zonas numeradas (AC1-A) · Empresa, Servicios, Certificado y Punto de venta (AC2-A) | Pasos del alta y piezas con su propia acción | No cambia |

No cuenta como partir una zona que aparece sólo cuando hace falta y dice otra cosa, como «Revisión del guardado» o la
comparación de un conflicto, ni las zonas de un editor largo que separan temas, como las de un formulario o un catálogo.

Lo que se fijó al programar: el renglón de la clave guardada es un grupo nombrado «Clave de API»; sin clave, el campo
vacío con su etiqueta reemplaza al texto «Sin clave configurada»; y la etiqueta visible «Disponibilidad» no se lee dos
veces, porque el grupo de opciones ya se llama «Disponibilidad de la conexión». En el celular, los botones de un renglón
bajan cuando no entran.

En el código: `FormField beside` pone los botones del valor en el renglón del control y `FormSkeleton stacked`, los campos
de una zona uno debajo del otro. `AiSettingsPage` fija la zona única, el orden y dónde va cada botón; `FormField` y
`FormSkeleton`, las piezas; `artificial-intelligence.spec.ts` guarda las capturas `ai-*.png`. Falta pasar el tablero al
lienzo del sistema visual.

## El motivo de lo apagado — 2026-11-09

Durante la prueba integral, sobre «Permitir elegir varias» apagada en una pregunta del bloque, el usuario preguntó si el
motivo de algo apagado sigue en un tooltip sobre el control o lleva un ícono, como la (i), y pidió un estándar para toda
la app. Se relevaron unos 120 lugares: 81 botones con texto, 13 botones de ícono, 4 casillas, 11 campos o grupos, unos 8
ítems de menú con el motivo adentro, 3 opciones de desplegable con «· motivo» y el candado del prefijo. Un tercio de los
motivos son esperas de segundos después de un 429. En el lienzo aparte [Motivo de lo apagado](https://claude.ai/artifact/AkskAbHDispJmt7wbGPBC6)
(el Sistema visual no se abre desde Claude Code) eligió la **MA1-A**: el motivo sobre el control, como ya decía la regla
del 2026-10-23, y que responda al clic y al toque. La regla quedó en los [principios](#principios-del-sistema).

| Tablero | Qué define |
| --- | --- |
| **MA · Hoy** | El relevamiento: las formas que hay, cómo se usan con el mouse, el teclado, el lector y el celular, y lo que falla. |
| **MA1-A · Sobre el control, y que responda al tocarlo** (elegida) | La casilla entera, el cuadradito y su texto, muestra el motivo arriba del cuadradito; un clic hace lo mismo y no la marca. «Publicar en WhatsApp» apagado muestra el motivo al pasar o con un clic, y el encabezado no cambia. Un campo responde igual. «Reenviar invitación» durante una espera de 25 s: sólo el motivo, y al terminar se enciende en el mismo lugar. En el celular, tocar lo apagado abre el motivo y tocar afuera lo cierra; la (i) también se abre al tocarla. Con Tab, el foco va al control apagado y el lector dice su nombre, «no disponible» y el motivo; Enter o Espacio lo vuelven a mostrar y Escape lo cierra. |

Descartó MA1-B (una (i) al lado de todo lo apagado: unos 100 controles ganan y pierden un ícono, que en una espera
aparece y se va en segundos, y la (i) pasaría a decir dos cosas distintas) y MA1-C (un candado junto al rótulo de
casillas y campos, con los botones como A: dos reglas según el control, y el candado dice «quedó fijo» para motivos que
cambian solos).

La regla, para toda la app:

- El motivo va arriba del control apagado, como tooltip, sólo si no es obvio. Al lado o debajo no va nada: ni ícono, ni
  texto, ni candado nuevo.
- Se abre al pasar el mouse, con el foco, con un clic o con un toque. El clic, el toque, Enter o Espacio sobre algo
  apagado muestran el motivo y no hacen la acción. Lo cierran Escape, salir con el mouse, perder el foco o tocar afuera.
- Responde el control entero: en una casilla, el cuadradito y su texto.
- El control no cambia de lugar ni de forma al apagarse o encenderse. Una espera de segundos es sólo su motivo.
- El control apagado se alcanza con Tab, y el lector de pantalla dice su nombre, «no disponible» y el motivo.
- Siguen como están el motivo adentro de los ítems de un menú, en un segundo renglón; «· motivo» en una opción de un
  desplegable; y el candado del prefijo, que marca un campo de sólo lectura y ya estaba aprobado en LC3. Lo obvio, como
  «Guardar» sin cambios, sigue sin motivo.
- La (i) sigue explicando qué es algo (LC3) y también se abre con un toque.

Lo que encontró el relevamiento y arregla la regla:

1. El tooltip de la biblioteca (Radix) no se abre al tocar: en el celular no se ve ni el motivo ni la (i).
2. Con el mouse, un clic sobre lo apagado cierra el motivo.
3. En `CheckboxField` sólo responde el cuadradito.
4. Con Tab, el foco llega a un envoltorio sin rol ni nombre.

En el código, las features siguen usando `DisabledReason`, `disabledReason` de `CheckboxField` y `disabledLabel` de
`IconButton`, y el cambio quedó en `shared/ui` el 2026-11-09:

- `ActionTooltip informative` es lo que sólo informa, el motivo y la (i): además de con el mouse y el foco, se abre con un
  clic, un toque, Enter o Espacio, y queda abierto hasta Escape, salir con el mouse, perder el foco o tocar afuera. El
  tooltip de una acción, como el nombre de un botón de ícono, no cambia: tocarlo hace la acción.
- Un botón o una casilla apagados con motivo quedan con `aria-disabled` en lugar de `disabled`: se alcanzan con Tab, y
  el clic, Enter y Espacio sólo muestran el motivo; un `submit` no envía el formulario. Su envoltorio queda sólo como
  zona del puntero, sin foco ni rol: así la casilla conserva su `data-state`, un botón apagado no se ilumina al pasar el
  mouse y los anchos de hoy (`grid w-full`, `max-sm:*:flex-1`) no cambian. Un campo o un grupo siguen deshabilitados, y
  el foco lo toma su envoltorio, nombrado por la etiqueta del campo.
- En `CheckboxField`, y en la casilla «Obligatorio» de los campos de un catálogo, el envoltorio del cuadradito se estira
  sobre la fila: pasar por el texto o tocarlo muestra el motivo, anclado en el cuadradito, y no la marca. Una opción de
  `RadioGroupField` hace lo mismo desde el 2026-11-11, anclada en su punto; encendida, su etiqueta se estira igual y el
  renglón entero la elige, con el punto encima para que un clic en él le llegue a él.

La escena `disabledReasons` del catálogo (`?scenario=disabled-reasons`) lo recorre con el mouse, el teclado y el toque,
en es/en a 1440 y 390. La prueba a mano que falta, en el celular real y con el lector, está en
[verificación y producción](../../../ArquitecturaBase/docs/plans/verificacion-y-produccion.md#pruebas-a-mano-del-front-el-criterio).

## Un dato por columna — 2026-11-09

Durante la prueba integral, en «Gestión de formularios › Formularios», el usuario pidió que una columna no junte varios
datos: «Última respuesta» mostraba en una celda el número (PDL-000001), la fecha y hora (3 nov 2026, 21:00) y el estado
(Aprobada). Lo pidió como premisa, para que los tableros y las pantallas nuevas no vuelvan a hacerlo. Las
[premisas](../guides/premisas-de-desarrollo.md#tablas) ya decían «Cada dato tiene su columna y su encabezado», sin decir
qué cuenta como un dato, y no se cumplía. La regla quedó en [Listados y filtros](#listados-y-filtros).

Se recorrieron las tablas y las listas del `src`: 16 columnas de 8 pantallas juntan dos o tres datos. Los tableros están
en el lienzo aparte [Un dato por columna](https://claude.ai/artifact/AbCaxVuSGySAjFkpx9gNzB) (el Sistema visual no se abre
desde Claude Code), con cada lugar como está hoy y separado:

| Tablero | Qué define |
| --- | --- |
| **UD · La regla y dónde se rompe hoy** | La regla, el caso de «Última respuesta», las 16 columnas, lo que ya cumple y las listas que no son tablas. |
| **UD1 · Formularios** | «Última respuesta» en tres columnas: el número, «Recibida» y «Estado». Para quien sólo carga, «Mi última carga» y «Recibida». El nombre del formulario va solo, porque «Dado de baja» ya lo dice el segmentado; con «Con algo por aprobar», que mezcla activos y dados de baja, va en «Estado del formulario». Sin respuestas, «—» en las tres. |
| **UD2 · Diseñar formularios** | «En WhatsApp» con el estado solo, «Versión activa» (reemplaza «La versión N publicada sigue activa.») y «Último cambio» separado de «Cambió». En «Dados de baja», «En WhatsApp» dice cómo va la baja allá y «Deprecación», su fecha. |
| **UD3 · Catálogos y sus opciones** | «De dónde salen» con un solo valor; «Texto» y «Código» siempre separados, también sin permiso para editar y en el celular; «Se elimina al guardar» en «Estado» y sólo «Restaurar» en «Acciones». |
| **UD4 · Planilla de respuestas** | «Corregida» en su columna, el bloque como «3 ítems», los documentos como «2 documentos» y el encabezado de una pregunta sin «(desde v3)», que sigue en «Columnas». El detalle de una opción queda debajo del valor, en gris. |
| **UD5 · Usuarios, Datos de las personas y Formularios que faltan** | «Correo», «WhatsApp» y «Verificado» en lugar de «Usuario», con el punto delante del correo. El estado y el catálogo de un dato de las personas en sus columnas. La descripción de un tema sigue debajo, en gris, y en «Descartados» van «Descartó» y «Descartado». |
| **UD6 · Excepciones** | Las seis excepciones propuestas, cada una con y sin ella. El usuario eligió A, C y F. |

El mismo día el usuario respondió las seis excepciones de UD6: «A sí, B no, C sí, D no, E no, F sí».

- **A, elegida.** Un texto secundario en gris debajo del dato, que lo acompaña y no se ordena ni se filtra: la
  descripción de un tema que falta y el detalle de una opción en la planilla. Un estado, una fecha o una persona no van
  debajo: un dato de las personas dado de baja lleva su «Estado» en una columna.
- **B, descartada.** Una etiqueta junto al dato de la celda. «Corregida» pasa a su columna, en lugar de ir junto al
  número como decía CW10-A, y lo mismo «Sin verificar» y «Dado de baja».
- **C, elegida.** El punto de estado delante del correo en Usuarios, como ya estaba aprobado (ver los
  [principios](#principios-del-sistema)).
- **D, descartada.** El resumen de otra tabla en una celda. El bloque dice «3 ítems», en lugar de los primeros valores
  de RG4-A, y los documentos, «2 documentos».
- **E, descartada.** Encabezados y bandas que nombran dos cosas. «(desde v3)» sale del encabezado de la planilla y sigue
  en «Columnas», y «2 de 5» pasa a la columna «Asignado» de la banda del área, junto a su casilla.
- **F, elegida.** Las listas que no son tablas siguen la regla de [lecturas](#lecturas): «Campos de…», las opciones en
  su diálogo, el chat, las tarjetas de «Enviar formulario», los documentos, las revisiones y la actividad de una
  respuesta (TL3-A).

Ya cumplen las aprobaciones pendientes, Roles, las demás columnas de la
planilla, las personas de «Datos de las personas», las tablas de la importación, «Cambiar el tipo», las revisiones de
Configuración y de Apariencia y el bloque de renglones al cargar. En Catálogos, el renglón gris del motivo debajo del
estado no aparece nunca: el servidor manda el estado sin motivo.

La regla y sus excepciones están elegidas, y el usuario aprobó el mismo día los tableros UD1 a UD5 y el plan, que quedó
programado el 2026-11-09. Dos ajustes respecto de los tableros: quien
sólo carga también ve «Estado del formulario» cuando su lista tiene un formulario dado de baja, porque no tiene
segmentado, y el tipo de un dato de las personas conserva su texto de la app, «Elegir de un catálogo». Los tests buscan
cada celda por su encabezado (`cellUnder`). No se sumó un control automático: los casos encontrados eran composiciones
(una etiqueta junto al dato, un renglón gris con un estado) que una regla de sintaxis no distingue de la excepción A, y
quedan a cargo de la revisión de cada cambio. Después, FU1-B (2026-11-23) juntó Formularios y Diseñar formularios en una
lista, y RO3-D (2026-11-19) sacó «2 de 5» de las áreas de un rol: UD1, UD2 y la banda de E quedan como historia. La prueba
a mano está en [verificación y producción](../../../ArquitecturaBase/docs/plans/verificacion-y-produccion.md#pruebas-a-mano-del-front-el-criterio).

## Números con la región de cada idioma — 2026-11-12

Todo número que ve una persona se escribe con el estándar CLDR de la región de su idioma, el mismo de Intl en el front y
de `CultureInfo` en el servidor: español de Argentina (es-AR, por el voseo) e inglés de Estados Unidos (en-US, como las
fechas `MM/dd/yyyy`). En español va `1.210`, `750.280` y `1.234,5`; en inglés, `1,210`, `750,280` y `1,234.5`. El
español pelado (`es`) sigue la norma de España, que no agrupa los números de cuatro cifras: salía «$ 1210» al lado de
«$ 750.280». Los identificadores (códigos, CUIT, número de comprobante o de documento, teléfonos) no son números: van
como se escriben. La moneda no cambia (`common:money`): sólo cambia cómo se escribe el número.

Se cumple con una sola pieza de cada lado. En el front, `numberFormat` y `formatNumber` de `shared/lib/numberFormat`, por
donde pasan los decimales, los tamaños, los valores tipados y los tableros, y también los números de un texto: el
formateador de i18next escribe solo cada número con esa pieza, así que un texto no lleva formatos. En el servidor,
`DisplayNumbers`, por donde pasan el PDF, los avisos, WhatsApp, los correos y los textos del Excel; las celdas numéricas
del Excel siguen siendo números y Excel las muestra con la región de quien abre el archivo. Leer un número que escribe
una persona no cambia: el español de la Argentina usa la misma coma decimal y el mismo punto de miles.

Un porcentaje sigue la misma regla: el signo va donde lo pone la región, pegado al número en es-AR y en en-US («21%»,
«10,5%», «10.5%»). Un texto nunca lo pega a mano, porque ponía un espacio en un idioma y no en el otro: en el front lo
escribe `formatPercent` y en el servidor `DisplayNumbers.Percent`. Una alícuota que llega como dato de ARCA va como viene.

La regla no estaba escrita. El 2026-11-12 el usuario pidió que los números tuvieran un estándar, como las fechas, y que
cada idioma los trabajara a su manera. Un test de arquitectura en cada repo impide un formateador suelto.

## Fechas, sólo con números — 2026-11-10

Toda fecha que ve una persona se escribe con números: día, mes y año, con dos dígitos para el día y el mes. En español
es `dd/MM/yyyy` (`03/11/2026`) y en inglés `MM/dd/yyyy` (`11/03/2026`), el orden de cada idioma. Con hora, la hora
sigue después de una coma (`03/11/2026, 21:00`). Nunca el mes en letras («3 nov 2026», «Nov 3, 2026»), nunca
`dateStyle` y nunca un formato propio de una pantalla o de un tablero: el tablero dibuja la misma fecha que va a mostrar
la app.

Se cumple con las tres funciones de `shared/lib/dateTime`, que comparten las mismas opciones: `formatDateInZone` para
las columnas de un listado, `formatDateTimeInZone` para los detalles y `formatDateOnly` para un día de calendario sin
hora (un campo de fecha, un dato de un catálogo). `formatDateOnly` ya no tiene estilos: hay uno solo.

Esta regla no estaba escrita: el formateador común usaba `dateStyle: "medium"` y todas las pantallas mostraban
«3 nov 2026». El 2026-11-10, viendo «Último cambio» en «Diseñar formularios», el usuario pidió que fuera `dd/mm/aaaa` y
nada más. Cambió el formateador común, así que cambiaron todas las pantallas a la vez, y los tests y las escenas
visuales que escribían el formato viejo a mano pasaron al nuevo.

**Una excepción, fuera de la app (O48, decisión del usuario del 2026-11-25):** la pregunta de fecha de un formulario de
WhatsApp queda como la dibuja el selector de fecha de WhatsApp («22 Nov. 2026» en el formulario, «Nov 22 2026» en su
resumen). El formato lo pone Meta y no se elige; no se cambia por un texto con números ni se deja el calendario. Lo que la
app muestra de esa fecha sigue con números.

Antes de usar en la app un control de un tercero que muestra una fecha o un número (un selector, una librería), se
comprueba que se le puede fijar el formato; si no se puede, no se usa para mostrársela a una persona (2026-11-22).

## Nada debajo de otro dato — 2026-11-22

Cada dato va en su lugar: su campo, su columna o su renglón. Los datos de una opción, como el rubro de un artículo o el
tipo de un producto, son un campo o una columna propios, nombrados «Pregunta · Dato» como la columna «Artículo · Rubro»
de la planilla, y en gris porque salen del catálogo. Si no aportan, no van. Nunca se apilan debajo del valor.

- No se repite el dato que ya es otra respuesta: el que filtra una lista dependiente (CW7, «Tipo» del artículo es «Tipo de
  artículo») ni el que se elige primero (LD1-A, «Rubro» ya tiene su control o su columna).
- Siguen debajo, porque no son datos: «Antes: …» al corregir (CW10-A), el error de un campo y la línea gris de quién y
  cuándo en los momentos.
- La excepción del texto secundario en gris de [un dato por columna](#un-dato-por-columna--2026-11-09) no vale para los
  datos de una opción.

Lo pidió el usuario, mirando el detalle de un pedido con el tipo y el rubro apilados debajo del artículo:

> NO COLOCAR NADA ABAJO DE OTRO DATO […] o se agregan columnas nuevas a la tabla o no se colocan. o se agregan inputs con
> los desplegables correspondientes

Con la regla entraron dos tableros del lienzo aparte «Respuesta como formulario» ([diseño](respuesta-como-formulario.md)):

- **VF1-A:** la respuesta se lee con la forma de su formulario de carga y se corrige en el lugar.
- **VF2-A:** la actividad es una tabla, con un renglón por cada cosa que pasó y un dato por columna.

Reemplazan la lectura en dos columnas del detalle (TL1-A), con los datos de la opción debajo, y la actividad de TL3-A.

## Ordenar por columnas — 2026-11-22

Durante la prueba integral, mirando «Formularios», el usuario pidió que todas las tablas se ordenen por sus columnas, desde
el encabezado y desde un botón «Ordenar por», en la base o en el navegador según la tabla. Eligió **OT1-C**, los dos a la
vez, en el lienzo aparte [Ordenar las tablas por sus columnas](https://claude.ai/artifact/HumQW2KEkQxzvw8pbcRcvs#artboard-OT1-C)
(descartó OT1-A, sólo el encabezado, y OT1-B, sólo el botón). El relevamiento y los cortes se recuperan desde la
[procedencia](../../../ArquitecturaBase/docs/history/README.md#cierre-del-2026-11-26). La regla quedó en
[Listados y filtros](#listados-y-filtros) y en el punto 5 de la [lista de chequeo](#lista-de-chequeo-de-diseño).

- **Qué ordena.** Toda columna con un dato. No ordenan Acciones, las de un ícono (el PDF) ni las de varios valores (los roles
  de una persona, lo que lee o valida un estándar, las preguntas de varias opciones, de grupo y de ubicación).
- **El encabezado.** La columna que ordena es un botón con su título y la letra del encabezado; la que ordena muestra ↑ o ↓
  del color de la marca después del título, o antes en una columna de números o alineada a la derecha, para que el título
  siga alineado con las cifras. Las demás que ordenan muestran ↕ y un tono más oscuro del encabezado al pasar el mouse o con
  el foco; una que no ordena no cambia. El lector de pantalla oye el sentido por `aria-sort`, sin tooltip. Con puntero
  táctil, el encabezado mide 44 px.
- **«Ordenar por».** Va último en la barra, separado de los filtros porque no saca filas. Dice el orden con palabras
  («Recibida, más reciente primero») y abre una lista con «Columna» (las visibles que ordenan, con la tilde en la elegida) y
  «Orden» (los dos sentidos, nombrados según el dato). Cada elección se aplica enseguida y la lista queda abierta hasta
  tocar afuera o Escape. Sin orden elegido, cada lista abre con su orden de siempre: si es una columna, su flecha se
  ve y el botón lo dice; si es compuesto (Formularios), no hay flecha y dice «Ordenar por». En el celular es un renglón de «Filtros y orden» o, sin
  filtros, un botón, y su lista se abre a pantalla completa con renglones de 56 px.
- **El primer toque** va en el sentido útil del dato: el texto de la A a la Z, los números de mayor a menor, las fechas de la
  más reciente a la más antigua, un sí o no con «Sí» primero y un estado en el orden del circuito. El segundo lo invierte;
  elegir otra columna en «Ordenar por» la ordena en su sentido útil.
- **En la dirección**, `sort=campo` o `sort=-campo` con el nombre del backend, que es el `id` de la columna. Cambiarlo
  vuelve a la página 1 y no toca la búsqueda, las solapas ni los filtros; «Limpiar todo» lo conserva. Una tabla paginada
  ordena en la base; una entera, en el navegador (`useClientSort`), y se ve igual.
- **Lo vacío va al final** («—»), en los dos sentidos. Un estado sigue el orden del circuito, igual en español y en inglés.
- **No cambian** las tablas cuyo orden es un dato: las opciones de un catálogo (su «Ordenar por…» guarda el orden, OR1-A),
  los atributos de Datos de personas (su posición es el orden de sus columnas), los renglones de una respuesta, las
  preguntas de una propuesta, la lectura de documentos del editor, las vistas previas de una importación, las
  comparaciones y las secciones del conocimiento del asistente. Tampoco «Por aprobar», que es una cola: va de la más vieja
  a la más nueva y ↑/↓ la recorren en ese orden. Las listas que no son tablas (los chats, las conversaciones y los casos
  del asistente, las filas de ARCA) quedan afuera.

Lo programado: `Column.sortable` obligatorio y `sortKind` (`text`, `number`, `date`, `yesNo`, `state`) en `DataTable`,
`SortMenu`, `usePagination.toggleSort` y `setSort`, `useClientSort` y los sentidos en `common:sort`. «Ordenar por» todavía usa
las piezas de menú de «Columnas», y queda así (AB-36, 2026-12-26): si se toca esa lista, ahí mismo se pasa a la
[pieza única para elegir](#elegir-de-una-lista) (`Picker`). Ordenan todas las tablas del relevamiento: Formularios, Diseñar formularios, la Biblioteca,
Catálogos, Formularios que faltan, Documentos recibidos, la planilla, Datos de personas, Usuarios, Roles y los documentos
de una propuesta.

## La falta de permiso — 2026-11-24

Durante la prueba integral, con una cuenta de rol Supervisor, la falta de permiso salió fuera del caparazón: dos renglones
sin estilo y sin un camino para volver. El usuario eligió **SP1-B** en el lienzo aparte
[Sin permiso](https://claude.ai/artifact/VroT1cg61eWVYYTpGViWth#artboard-SP1-B) (descartó SP1-A, «No tenés permiso» en la
banda de una ruta propia). Quedó programada el mismo día (front `a3bcdcda`).

- **Una pantalla que no se puede ver** queda adentro del caparazón y con su dirección. Su `Page` lleva el nombre de la
  pantalla (el de su sección, si ese nombre es un dato que no se puede leer) y, adentro, `EmptyState` con «No tenés
  permiso» y «Volver al inicio» con borde. En Inicio, sin botón. Sin un segundo renglón que repita el título.
- **Un 403 al guardar o probar algo** vuelve a leer lo que está a la vista, también los permisos: con lectura, la
  pantalla queda en sólo lectura; sin ella, muestra la falta de permiso en su lugar. No navega ni suma un aviso.
- **Un panel, un filtro o un diálogo que se abrió** contesta en su lugar con `EmptyState` embebido «No tenés permiso»,
  sin botón, y se cierra como siempre ([SP2](https://claude.ai/artifact/VroT1cg61eWVYYTpGViWth#artboard-SP2)).
- **Una zona a la vista con su propio permiso** se retira y el resto queda, como en Documentos. **Lo que se ve pero no
  se cambia** se lee sin íconos ni botones, como Información del negocio en sólo lectura (IN3).
- **La 404**, con sesión, también va adentro del caparazón, con la forma del error de una ruta: «No encontramos esta
  página» en la banda y «Volver al inicio» centrado.

## Tarjetas con datos del chat y datos de etiqueta y valor — 2026-11-25

En la prueba integral del 24/11 el usuario mandó las tarjetas del asistente de Inicio («está bien la tabla, le falta un poco
de borde y diseño de contorno, pero después los datos arriba no me convencen así sin formato») y el diálogo «Enviar un
formulario» del chat de WhatsApp («No puede ser que haya modales que se sigan viendo tan mal así»). En el lienzo aparte
[Tarjetas del chat](https://claude.ai/artifact/4GsKuYkAbyZwQyam3yiU5S) eligió las cinco recomendadas el 2026-11-25:

- **TC5-A · Los datos de etiqueta y valor, en su recuadro**, en toda la app: `DataList` es una tabla de dos columnas, con
  borde y esquinas, el dato en gris en una columna teñida (`table-section`) y una línea entre renglones y otra entre las
  dos columnas. Adentro de una tarjeta del chat, de una zona con banda (`Surface padded`), de una celda o de un marco
  propio (`flush`: la fila de una planilla, la revisión de una importación, el formulario de una tarjeta en un mensaje) va
  de borde a borde: el borde lo pone lo que la rodea. Descartó los campos para leer (TC5-B) y afinar las dos columnas sin recuadro
  (TC5-C).
- **TC1-B · Lo de arriba de una tarjeta, en `DataList`**, nunca en renglones sueltos ni en un resumen gris que junta datos
  («Texto · 2 campos · 86 filas»). La muestra de una planilla nombra cada columna: arriba el dato del catálogo que llena y,
  en un renglón gris del encabezado, la columna de la planilla de donde sale («A · CUIT»). Descartó una tabla «Columnas»
  aparte (TC1-A).
- **TC2-B · La tabla de una tarjeta, de borde a borde**, cerrada por un pie del tono de la banda que dice cuántas filas
  muestra («Primeras 3 de 86 filas»), como el paginado. Descartó el recuadro propio (TC2-A) y la banda verde (TC2-C).
- **TC3-A · Una colección, en una tabla**: las preguntas de un formulario propuesto, una por fila (N.º, Pregunta, Tipo,
  Opciones, Obligatoria y Cambio, las dos últimas sólo cuando hacen falta). En la compu una pregunta larga corta el
  renglón para que la tabla entre en la tarjeta; en el celular cada celda va en un renglón y lo que no entra se desplaza
  adentro de la tarjeta, como la muestra de una planilla.

Una tarjeta nueva del chat con datos sigue la misma forma (`AssistantProposalCard` con `footer`, `DataList` y
`assistant-proposal-table`), y un dato con su valor en cualquier pantalla usa `DataList`.

## Botones en el celular — 2026-12-07

En los tableros de las Etapas 2 a 4 ([WC](whatsapp-conexion.md), [BE](bases-externas.md), [MC](conexiones-mcp.md)) el
titular dijo que «en el celular siempre queda mal los botones»: quedaban chicos, arrinconados a la derecha en un renglón
aparte, con las migas tapando el avatar. Para «Agregar» pidió el + redondo abajo a la derecha, «como todas las apps». Vale
para toda la app (RF3), en el celular (menos de 640 px):

- **Las acciones de `Page` van en su renglón, a todo el ancho**, con 44 px de alto: una sola ocupa el renglón; dos se
  reparten («Descartar» y «Guardar cambios», la principal última); el ⋮ queda fijo en 44 px a la derecha. El título, el
  volver y las etiquetas de estado van en el renglón de arriba y pasan al siguiente si no entran.
- **Crear o agregar en un listado es el + redondo** (`Fab`): 56 px, relleno de la acción con el + blanco, a 16 px del borde
  derecho y del de abajo, fijo sobre el contenido, con el nombre accesible de la acción («Agregar base externa») y sin texto.
  Reemplaza al botón primario de `Page` sólo en el celular; en la compu sigue el botón con texto. La lista deja lugar abajo
  para que el + no tape la última tarjeta, y los avisos salen arriba del +. Es la única pieza sin borde de línea que lleva
  sombra fuera de los popovers: flota sobre lo que se desplaza.
- **El botón de una zona** («Volver a comprobar») baja al segundo renglón de su banda, a todo el ancho.
- **Las migas de más de tres niveles** empiezan con «…» y muestran los dos últimos: nunca tapan el avatar.
- Los filtros van detrás de un botón al lado del buscador (FV2-A, 2026-12-22, [detalle](#filtros-con-varias-opciones--2026-12-22)). Los
  desplegables repartidos en un renglón, que el titular había aprobado, se apilaban con cuatro.

`Fab` vive en `shared/ui` y se estrenó en Bases externas; desde el 2026-12-22 lo llevan también MCP, Usuarios, Roles, Diseñar
formularios y Catálogos. «Armar con la IA», que va a otra pantalla, sigue en `Page`.
