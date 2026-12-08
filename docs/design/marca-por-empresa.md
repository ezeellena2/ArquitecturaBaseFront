# Marca por empresa: los tableros elegidos (ME1-A, ME3-B, ME10 y MC3-D)

Fecha: **2026-11-27**. Cada empresa que contrata el producto tiene su instalación, y su administrador le pone la marca en
Configuración › Apariencia: logo, ícono, nombre, colores y letra. No hay código ni ramas por empresa. El titular eligió
**ME1-A** (el logo arriba del menú) y **ME3-B** (un quinto color, «Acento del menú»). El alcance y las decisiones ME2 a
ME8 están en la sección «Marca por empresa» del plan
[producción por cliente](../../../ArquitecturaBase/docs/plans/2026-11-27-produccion-por-cliente.md#marca-por-empresa-me);
este documento congela las pantallas de sus tareas T11 y T12.

Origen: el lienzo aparte [Marca por empresa](https://claude.ai/artifact/YKWuNW5xwL4EfSgstiMWrn), dibujado con una marca
real (su logo, azul pizarra `#2B4150`/`#223340`, crema `#F6F2E9`, acento `#FFC10E`, Hanken Grotesk). El lienzo
es privado y puede cambiar fuera de Git: lo que vale es esto.

| Tablero | Qué define |
| --- | --- |
| **ME1-A · El logo arriba del menú** (elegida) | La banda de arriba del menú principal (la de 36 px que hoy está vacía) lleva el logo a 22 px de alto, alineado a la izquierda con el padding del menú, como enlace al inicio («<nombre>, ir al inicio»). El ítem activo del menú principal, con la barra y el texto en el acento |
| **ME2 · Apariencia con la marca** | La pantalla de Apariencia con tres zonas: «Marca», «Colores y letra» y «Vista previa» |
| **ME3 · columna B** (elegida) | El acento del menú en la barra y el texto del ítem activo |
| **Dónde más aparece** | El ingreso en la compu y en el teléfono, la pestaña, el menú contraído, el PDF y la instalación sin logo |
| **Estados y recorrido** | Sin logo, subiendo, archivo que no sirve, quitar con confirmación, conflicto, y lo que no cambia |

Se descartaron ME1-B (el logo en la barra superior) y ME3-A (sólo cuatro colores).

## Apariencia (`/configuracion/apariencia`)

La banda conserva «Descartar» y «Guardar cambios» (y «Revisar» cuando hace falta), que guardan los nombres, los colores y
la letra en un solo pedido, como hoy. Debajo:

- **Marca** (con la (i) del título: dónde aparecen el logo y el ícono). Una grilla de dos columnas, de hasta 760 px:
  - **Logo** (con su (i): PNG o JPG de hasta 1 MB, apaisado; se guarda al subirlo). La muestra es un rectángulo de
    150 × 36 px con el color del menú y el logo a 22 px, o el nombre de la aplicación en texto si no hay logo. A la
    derecha, «Subir logo» o «Subir otro» (abre el selector de archivos) y, si hay logo, el ícono rojo «Quitar el logo».
  - **Ícono** (con su (i): PNG cuadrado, desde 64 px; se guarda al subirlo). Muestra de 36 × 36 px con el color del
    menú y el ícono a 22 px; «Subir ícono» o «Subir otro» y «Quitar el ícono».
  - **Nombre de la aplicación** y **Nombre del remitente**, obligatorios, como hoy.
  - **Así llega**, a todo el ancho: el remitente, el asunto de un código y el encabezado del correo con el logo subido
    (o el nombre, si no hay logo). El campo «Logo de los correos» desaparece.
- **Colores y letra**, con «Restaurar los iniciales» en el título. Los cuatro colores de hoy, **Acento del menú** (con su
  (i): marca el ítem activo del menú y tiene que leerse sobre el color del menú) y **Letra**, un desplegable simple con
  Public Sans (la inicial), Inter, IBM Plex Sans, Source Sans 3, Hanken Grotesk y Nunito Sans.
- **Vista previa**: la de hoy, con el logo en la banda del menú, el acento en el ítem activo y la letra elegida.

### Estados

- **Sin logo:** la muestra dice el nombre de la aplicación sobre el color del menú y el botón dice «Subir logo».
- **Subiendo:** la muestra con un bloque de carga y el botón apagado «Subiendo…». Al terminar, el aviso «Logo guardado»
  y el logo ya se ve en el menú. Lo que esté sin guardar en el resto de la pantalla queda como estaba, y la pantalla
  adopta la revisión nueva que devuelve el servidor.
- **Archivo que no sirve:** el error debajo del campo, en rojo («“logo.svg” no sirve: tiene que ser PNG o JPG de hasta
  1 MB.»), sin cambiar el logo anterior. El navegador lo revisa antes de mandar y el servidor revisa lo mismo.
- **Quitar:** el diálogo «¿Quitar el logo?» («En el menú, el ingreso, los correos y los PDF vuelve a verse el nombre de
  la aplicación.»), con «Cancelar» y «Quitar logo» en rojo. Para el ícono: «¿Quitar el ícono?», y la pestaña vuelve al
  ícono de siempre.
- **Conflicto o resultado incierto** al subir o quitar: el mismo aviso y «Revisar» de Guardar. La comparación suma
  «Acento del menú» y «Letra»; el logo y el ícono no entran porque no son borrador.
- **Carga, error con «Reintentar» y sin permiso:** los de hoy. El permiso sigue siendo administrar la Configuración.

## Dónde más aparece

- **Menú principal:** el logo en la banda de arriba (ME1-A); contraído, el ícono a 22 px centrado, o la banda vacía si
  no hay ícono. Sin logo, la banda dice el nombre de la aplicación en texto, con peso 600.
- **Ingreso, solicitud y página pública:** el logo reemplaza a la letra y «Tu organización» en la banda de arriba, a
  22 px, como enlace al inicio; sin logo, el nombre de la aplicación.
- **Pestaña:** el título es «pantalla · nombre de la aplicación» y el ícono, el que se subió; sin ícono, el de siempre.
- **Correos y PDF:** el logo donde hoy va el nombre (los arma el servidor).
- **Letra:** toda la app, con la escala y los pesos de hoy. Se carga sólo la elegida.
- **Paleta inicial:** sin colores propios, la app conserva el CSS aprobado: el texto del ítem activo sigue blanco y el acento
  `#D3D7D5` pinta la barra, el foco y el avatar, como antes.

## Colores por pieza (ME10, 2026-11-28)

Elegida por el titular en el tablero «ME10 · Colores por pieza: automáticos o propios». Debajo de «Colores y letra», la zona
«Colores por pieza» lista 60 piezas en nueve grupos plegables (menú y panel, botones y enlaces, campos y filtros, tablas,
textos y superficies, avisos, gráficos, chat de WhatsApp y página pública). Cada fila dice la pieza, su color con el código y
su origen: «Automático» (sale de los cinco colores, de `index.css` o de otra pieza) o «Propio» (puesto a mano, en negrita y
con ↺ para volverlo a automático). El título de cada grupo cuenta sus propias; los grupos sin propias quedan plegados y uno
con un error se abre. «Todos en automático» vacía la lista y «Restaurar los iniciales» vuelve sólo los cinco colores y la letra.

Cada pieza propia revisa su contraste antes de mandar, con los colores que pinta la app: 4,5:1 para texto sobre su fondo y
3:1 para el borde de los campos, el foco y los gráficos. Si el fondo propio tapa su texto automático, el error va en el
fondo; con los dos propios, en el texto. El mensaje va debajo del color de esa fila y el servidor repite lo que puede
revisar sin derivar. La vista previa suma el panel con su renglón elegido, la barra superior, los botones principal,
secundario y de contorno, y los avisos de éxito, atención y peligro. Escenas: `appearance-pieces.png` y
`appearance-pieces-preview.png`; el caparazón de la marca de ejemplo (`brand-users-1440.png`) lleva tres propias, como
alcanzaría para una marca real: el panel, su renglón y el botón secundario.

## Contraer el menú (MC3-D, 2026-11-28)

Elegida por el titular en el tablero «MC3-D · Las flechas al lado de Inicio». Tres chevrones en el renglón de Inicio,
contra el borde derecho del menú («Contraer el menú»); contraído, debajo del ícono de Inicio («Expandir el menú»). Se ven
con o sin panel abierto y reemplazan a la flecha redonda del borde del menú; la del panel sigue cerrando sólo el panel. En
el teléfono no cambia nada.

## Marca de prueba en dev (NB1-C, 2026-11-29)

Elegida por el titular en el lienzo [Apariencia de dev](https://claude.ai/artifact/5PpSiRTUzcVjCsf2yQzSEu), entre grafito y
lima (A), verde de la marca (B) y clara con línea verde (C). Es sólo un dato de la instalación de dev: no cambia el código ni la
paleta inicial. Logo en color con fondo transparente y la letra Nunito Sans.

| Color | Valor |
|---|---|
| Botones y enlaces | `#557F10` |
| Menú lateral | `#F3F5EF` |
| Encabezados de secciones y tablas | `#EEF3E2` |
| Filas alternadas | `#F7F9F2` |
| Acento del menú | `#47700C` |

Piezas propias: línea de la barra `#9CC525`, líneas del menú `#DCE3D2`, líneas `#D9DFD0`, borde de los campos `#87927B` (3:1 sobre su fondo),
texto del menú `#2F3A26` y renglón del menú bajo el mouse `#E7ECDF`. Con un menú claro, las líneas y el texto automáticos
salen casi invisibles: estas piezas los fijan. Los íconos siguen siendo los de línea de la app.

## Marca de un cliente: negro y dorado (DD-A2, 2026-12-07)

Elegida por el titular en el lienzo [Apariencia de un cliente](https://claude.ai/artifact/Af22Sv5qVzRp5fqpNcNVHP), entre negro y
dorado (A), dorado en los botones (B), clara con línea dorada (C) y dos variantes de A con más dorado: encabezados dorados (A2)
y la barra superior dorada (A3). Sale del logo (escudo negro con borde dorado) y del catálogo de la empresa. Es sólo un dato de
su instalación: no cambia el código ni la paleta inicial.

| Color | Valor |
|---|---|
| Botones y enlaces | `#201818` |
| Menú lateral | `#201818` |
| Encabezados de secciones y tablas | `#DCC79C` |
| Filas alternadas | `#FAF5EA` |
| Acento del menú | `#C9A96E` (7,8:1 sobre el menú) |

Piezas propias: línea de la barra `#A88E5D`, fondo del panel `#F8F4EC`, renglón elegido del panel `#E6D5AE`, botón secundario
`#EFE3C8`, etiquetas `#E9DAB8`, fondo de lo elegido `#F5EBD5`, enlaces `#7A6136` (5,9:1) y bajo el mouse `#5E4A28`, títulos
`#201818`, texto secundario `#545454`, líneas `#D8CBB0`, fila bajo el mouse `#F1E6CF`, superficies apagadas y filtros `#F6EFDF`
y renglón del menú bajo el mouse `#352A1F`. Con botones del mismo negro que el menú, los enlaces van en dorado oscuro para que
se distingan del texto. La letra de su catálogo es Poppins, que la lista de Apariencia todavía no ofrece.

## El logo y el nombre (LG3-C, 2026-12-08)

Elegida por el titular en el mismo lienzo, fila «El tamaño del logo», entre más alto en la misma banda (LG1-A), la banda del menú
más alta (LG2-B) y el logo con el nombre al lado (LG3-C). A 22 px, un logo casi cuadrado (un escudo, un sello) quedaba diminuto.

- **Menú:** el logo ocupa la banda (2,5 rem de alto en la banda de 3 rem); la banda no cambia de alto.
- **Ingreso, solicitud y página pública:** el logo pasa a 3,5 rem.
- **El nombre al lado:** si el logo es menos de dos veces más ancho que alto, el nombre de la aplicación va a su derecha, en
  negrita y cortado con «…» si no entra. Un logo apaisado suele traer el nombre y se muestra solo. Se decide con las medidas de la
  imagen al cargarse, sin otro dato en Apariencia.
- Contraído, el menú sigue mostrando sólo el ícono.
