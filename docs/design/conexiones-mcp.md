# Configuración › Conexiones MCP (MC, ruta hija, elegida)

Fecha: **2026-12-07**. Es la pantalla de la Etapa 4 del plan
[módulos por instalación, túneles y MCP](../../../ArquitecturaBase/docs/plans/2026-12-07-modulos-por-empresa-tuneles-y-mcp.md)
(módulo opcional `Mcp`, `MCP-1`). El administrador:
- registra servidores `MCP Streamable HTTP`;
- descubre sus herramientas (`tools/list`);
- habilita algunas de lectura para el asistente de Inicio, con la descripción que lee el asistente y el permiso que pide.

El titular eligió los tableros el mismo día, con la **ruta hija**: descartó el maestro/detalle (MCX).

Origen: [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#page-configuracion), página «Configuración»,
filas «Etapa 4». El lienzo es privado: este documento congela lo elegido. Imágenes en
`ArquitecturaBase/.artifacts/antigravity/etapa-4-conexiones-mcp/tableros/` (fuera de Git).

| Tablero | Qué define |
| --- | --- |
| **MC1** | La lista `/configuracion/mcp`, el detalle `/configuracion/mcp/:connectionId` y el detalle en el celular |
| **MC2** | El ⋮ de la conexión y el tope alcanzado (habilitar apagado con su motivo) |
| **MC3** | El diálogo de la conexión, con «Autenticación» abierta |
| **MC4** | Configurar y habilitar una herramienta, revisar un esquema que cambió y el 409 |
| **MC5** | Conexión nueva descubriendo herramientas y el servidor que no responde |
| **MC6** | Carga, vacío y error de la lista; sólo lectura y sin permiso |
| MCX | El maestro/detalle **descartado**: dos tablas apiladas, la conexión elegida no queda clara en la URL, en 320 px son dos listas largas y el ⋮ de la conexión no tiene dónde ir |

## Menú y permisos

- «Conexiones MCP» en Configuración, con el ícono de enchufe, después de «Bases externas».
- Se ve con el módulo instalado (`installedFeatures` trae `mcp`) y `mcp.read`. Las acciones piden `mcp.manage`.
- Las dos rutas piden lo mismo (`ProtectedRoute feature permission`).
- Las migas del detalle tienen cuatro niveles: «Inicio / Configuración / Conexiones MCP / {nombre}».

## La lista (`/configuracion/mcp`)

- **`Page`:** «Conexiones MCP» con la etiqueta neutra «{n} de {tope} herramientas activas» al lado del título, y
  «Agregar conexión» (primaria). El tope es el de la instalación (ver abajo).
- **Barra:** igual que Bases externas.
  - Buscador: «Buscar por nombre o dirección».
  - Estado en la pieza para elegir: «Todos los estados», «Activas», «Pausadas».
  - «Ordenar por».
- **Tabla** (un dato por columna; todas ordenan salvo Acciones; orden inicial Nombre A→Z):

| Columna | Qué va en la celda |
| --- | --- |
| Nombre | El nombre, enlace al detalle |
| Dirección | La URL HTTPS, monoespaciada |
| Autenticación | «Sin clave», «Token Bearer» o «Encabezado» |
| Estado | «Activa» o «Pausada» |
| Herramientas activas | Cuántas habilitadas tiene, a la derecha |
| Comprobada | Último descubrimiento, `dd/MM/aaaa hh:mm`, o «—» |
| Acciones | `RowActions`: Descubrir herramientas (refrescar), Editar, Pausar o Activar, Eliminar al final |

- **En la URL:** búsqueda, estado, orden, página y tamaño.

## El detalle (`/configuracion/mcp/:connectionId`)

- **`Page` con `backTo`** («Volver a Conexiones MCP»):
  - el nombre, la etiqueta de estado («Activa» o «Pausada») y la del contador;
  - las acciones: «Descubrir herramientas» (secundaria, con el aro y «Descubriendo…») y el ⋮ (`ActionsMenu`) con «Editar
    conexión», «Pausar» o «Activar» y, después de una línea y en rojo, «Eliminar».
- **Zona «Conexión»:** `DataList` con Dirección, Autenticación y Comprobada.
- **Zona «Herramientas»:** una tabla con una fila por herramienta descubierta. Las columnas son siempre estas, sea cual
  sea el servidor; el orden es por nombre.

| Columna | Qué va en la celda |
| --- | --- |
| Herramienta | `name`, monoespaciado |
| Compatibilidad | «Compatible» (éxito); «Esquema cambió» (advertencia); «Esquema no escalar» o «Modifica datos» (peligro) |
| Permiso requerido | El nombre del permiso elegido, o «—» |
| Descripción para el asistente | La aprobada por el administrador, en varios renglones, o «—» |
| Estado | «Habilitada», «Apagada» o «Requiere revisión» |
| Acciones | Apagada: «Configurar y habilitar» (tilde). Habilitada: «Editar» y «Deshabilitar». Requiere revisión: «Revisar el cambio» y «Deshabilitar» |

- **Habilitar apagado.** «Configurar y habilitar» se apaga en su lugar, con el motivo encima (`DisabledReason`), en tres
  casos:
  - con el tope alcanzado: «Ya hay 4 herramientas activas, el máximo de la instalación. Deshabilitá una para habilitar
    esta.»;
  - con «Esquema no escalar»: sus parámetros no son texto, número, sí o no u opción;
  - con «Modifica datos»: el servidor declara que escribe y `MCP-1` sólo habilita lecturas.

### Qué sale del servidor y qué decide el administrador

- **Lo trae `tools/list` solo, sin cargarlo a mano:**
  - `name`, `title`, `description` e `inputSchema`;
  - las `annotations`. Son pistas no confiables (lo dice la especificación de MCP): `readOnlyHint` o `destructiveHint`
    que digan que escribe vuelven la herramienta «Modifica datos» y no se habilita; que diga «sólo leo» no prueba nada.
- **Lo calcula la app:** la compatibilidad, a partir de los parámetros y de esas pistas.
- **Lo decide el administrador, por herramienta:** el permiso requerido y la descripción para el asistente. El asistente
  lee sólo esa descripción, nunca la del servidor.

## Diálogos

- **Conexión** («Agregar conexión» o «Editar {nombre}»):
  1. **Nombre** \*;
  2. **Dirección HTTPS** \*;
  3. **Autenticación** \*, en la pieza para elegir: «Sin autenticación», «Token Bearer» o «Encabezado personalizado»;
  4. **Nombre del encabezado** \*, sólo con «Encabezado personalizado»;
  5. **Token** o **Valor del encabezado**: no se precarga y al editar dice «Sin cambiar»;
  6. la casilla **Activa**.

  Pie: «Cancelar» y «Agregar» o «Guardar».
- **Habilitar {herramienta}:**
  - un `DataList` de sólo lectura con «Descripción del servidor» (lo que mandó el servidor, como punto de partida) y un
    renglón por parámetro: el nombre del parámetro como dato y como valor «Tipo · obligatorio u opcional»
    («Opción: entrada, salida · opcional»);
  - **Permiso requerido** \* (i), en la pieza para elegir, del catálogo de permisos activo; por defecto el de usar el
    asistente;
  - **Descripción para el asistente** \* (i), de 10 a 300 caracteres, prellenada con la del servidor para que el
    administrador la revise, con el contador «60/300».

  Pie: «Cancelar» y «Habilitar». Habilitar aprueba el esquema que se ve: no hay casilla de aprobación.
- **Revisar {herramienta}** (requiere revisión, diálogo ancho):
  - `ComparisonTable` con Parámetro, Aprobado y Ahora, sólo con lo distinto («Quitado» en gris, lo nuevo en negrita);
  - el permiso y la descripción, editables.

  Pie: a la izquierda «Deshabilitar»; a la derecha «Cancelar» y «Aprobar y habilitar».
- **409** en cualquiera: el diálogo queda con lo escrito y el aviso de advertencia «Otro administrador cambió esta
  herramienta» · «Tus datos siguen acá. Habilitá otra vez para reemplazar los suyos o cancelá para ver los de ahora.»

## Estados

| Estado | Qué se ve |
| --- | --- |
| Carga de la lista | La etiqueta del contador como bloque de carga y tres filas de carga |
| Sin conexiones | «Todavía no hay conexiones MCP» en la tabla |
| Error de la lista | «No pudimos cargar las conexiones» con «Reintentar»; el aviso dice la causa |
| Conexión nueva | «Comprobada —» y en Herramientas «Todavía no se descubrieron herramientas» |
| Descubriendo | «Descubriendo…» con el aro y la línea que corre bajo la banda de Herramientas |
| El servidor no respondió | Aviso de error «{nombre} no respondió» · «Venció el tiempo de espera de 10 segundos.» con «Reintentar» |
| Sólo lectura (`mcp.read`) | Sin «Agregar conexión», sin «Descubrir herramientas», sin ⋮ y sin la columna Acciones |
| Sin permiso o módulo apagado | Fuera del menú; `ForbiddenPage` sin permiso y `NotFoundPage` con el módulo apagado |

## Celular

- **Detalle:**
  - el título, el volver y las etiquetas van en un renglón que pasa al siguiente si no entra;
  - debajo, «Descubrir herramientas» a todo el ancho y el ⋮ de 44 px;
  - cada herramienta es una tarjeta con sus íconos en la banda y su `DataList`.
- **Lista:** «Agregar conexión» es el + redondo abajo a la derecha, como en Bases externas
  ([botones en el celular](visual-baseline.md#botones-en-el-celular--2026-12-07)).
- **Migas** de más de tres niveles: «… / Conexiones MCP / {nombre}».

## Lo que se fijó al registrar

- **Ruta hija** en lugar de maestro/detalle.
- **El tope** («4») es un valor de Configuración con su límite técnico en el código, no una constante; la etiqueta
  y el motivo lo leen de ahí. Es un ajuste que la revisión de los ADR pide para el
  [ADR 0042](../../../ArquitecturaBase/docs/plans/2026-12-07-modulos-por-empresa-tuneles-y-mcp.md#3-etapa-0--decisiones-de-arquitectura-adr-propuestos-antes-de-codificar).
- **Sin casilla «Apruebo el esquema»**: habilitar o «Aprobar y habilitar» ya aprueba lo que se ve.
- **«Modifica datos»** como cuarta compatibilidad, desde las `annotations`.
- **La descripción del servidor se muestra y prellena la del asistente**; lo que se guarda y lee el modelo es lo que
  aprobó el administrador.
- **Acciones de las filas con íconos**, no ⋮; el ⋮ queda para la conexión, en el encabezado del detalle.
- Textos en `es` y `en` en el namespace del módulo (`mcp`).
