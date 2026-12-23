# Configuración › Bases externas (BE, elegida)

Fecha: **2026-12-07**. Es la pantalla de la Etapa 3 del plan
[módulos por instalación, túneles y MCP](../../../ArquitecturaBase/docs/plans/2026-12-07-modulos-por-empresa-tuneles-y-mcp.md)
(módulo opcional `ExternalDatabases`): dar de alta y probar `1..N` conexiones SQL Server de sólo lectura por instalación.
El titular eligió los tableros el mismo día.

Origen: [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#page-configuracion), página «Configuración»,
fila «Etapa 3». El lienzo es privado: este documento congela lo elegido. Imágenes en
`ArquitecturaBase/.artifacts/antigravity/etapa-3-bases-externas/tableros/` (fuera de Git).

| Tablero | Qué define |
| --- | --- |
| **BE1** | El listado con datos, en escritorio y en el celular (con el + redondo) |
| **BE2** | Probar conexión: probando una fila, respondió y el usuario que puede escribir |
| **BE3** | El diálogo: agregar, editar con el error junto al campo y el 409 |
| **BE4** | Eliminar con confirmación, sólo lectura y sin permiso |
| **BE5** | Carga, vacío inicial, sin coincidencias y error al cargar |
| **BE6-A** | El certificado fijo del servidor: subirlo, verlo guardado, cambiarlo y «Certificado distinto» ([abajo](#certificado-del-servidor-be6-a-elegida-el-2026-12-13)) |

## La pantalla

- **Menú y ruta:** `/configuracion/bases-externas`, «Bases externas» en Configuración con el ícono de base de datos,
  después de Consumo. Se ve con el módulo instalado (`installedFeatures` trae `external-databases`) y
  `externaldatabases.read`; la ruta pide lo mismo (`ProtectedRoute feature permission`).
- **`Page`:** «Bases externas» y, con `externaldatabases.manage`, «Agregar base externa» (primaria).
- **Barra** (`FilterBar`, igual que Usuarios): el buscador «Buscar por nombre, código o base»; el filtro de estado en la
  pieza para elegir, sin cantidades: «Todos los estados», «Activas», «Pausadas», «Con error en la última prueba»; y al
  borde derecho «Ordenar por». Filtros aplicados como chips con «Limpiar todo».
- **Tabla** (un dato por columna; todas ordenan salvo Acciones; orden inicial Nombre A→Z):

| Columna | Qué va en la celda |
| --- | --- |
| Nombre | El nombre visible |
| Código | `code`, monoespaciado |
| Destino | `host:puerto` («127.0.0.1:14330»), monoespaciado, sin partirse |
| Base | `databaseName` |
| Estado | «Activa» o «Pausada» |
| Última prueba | «Exitosa» (éxito, con su ícono), el motivo del error en peligro con su ícono («No responde», «Usuario con permiso de escritura», «Clave rechazada»…, del `lastTestErrorCode`) o «Sin probar» en gris |
| Probada | `lastTestedAtUtc` en `dd/MM/aaaa hh:mm`, o «—» |
| Acciones | `RowActions`, sólo íconos con su nombre en el tooltip y el nombre de la base en el nombre accesible: Probar conexión (enchufe), Editar (lápiz), Pausar (encendido) o Activar (tilde), Eliminar (tacho) al final |

- **Pie:** «1–4 de 4», «Filas por página» y el paginado, como Usuarios.
- **En la URL:** búsqueda, estado, orden, página y tamaño.

## Probar conexión

- El ícono de la fila cambia por el aro mientras prueba, y los demás «Probar» se apagan hasta que termine.
- El resultado va al aviso de abajo a la derecha y la fila se actualiza:
  - **bien:** «Casa central respondió en 42 ms» · «El usuario sólo puede leer.»;
  - **error:** «Sucursal Norte no quedó lista» con el motivo, por ejemplo: «El usuario SQL tiene permiso de escritura
    (db_datawriter). Usá uno que sólo lea.»
- La demora no tiene columna: la dice el aviso.

## El diálogo de alta y edición

«Agregar base externa» o «Editar {nombre}», con la forma común del diálogo (32 rem):

1. **Nombre** \*
2. **Código** \* (i)
3. **Host** \* (i) y **Puerto** \*, en un renglón (el puerto, angosto)
4. **Base de datos** \*
5. **Usuario SQL** \* y **Contraseña**, en un renglón. La contraseña es obligatoria al agregar o al cambiar
   el host, el puerto, la base, el usuario SQL, el modo TLS, el nombre del certificado o el certificado del servidor.
   Al editar se abre vacía. Mientras el destino conserva su identidad, muestra «Sin cambiar» y vacía conserva la guardada.
6. **Modo TLS** \* (i), en la pieza para elegir, y **Tiempo límite (s)** \*, en un renglón. Las opciones:
   - «Validar el certificado» (`Mandatory`);
   - «Validar el certificado (TDS 8)» (`Strict`);
   - «Fijar el certificado del servidor» (`PinnedServerCertificate`), sólo con el host `127.0.0.1` (BE6-A, abajo).
7. **Nombre del certificado** (i), opcional (`HostNameInCertificate`, [ADR 0041](../../../ArquitecturaBase/docs/decisions/0041-bases-externas-de-solo-lectura-por-tunel.md)).
   Aparece sólo con los dos modos que validan, porque por el túnel el host `127.0.0.1` nunca coincide con el certificado.
   Con el modo fijo, en su lugar va **Certificado del servidor** \* (BE6-A).
8. La casilla **Activa**.

Pie: «Cancelar» y «Agregar» o «Guardar» (con el aro y «Guardando…»).
- **Validación:** se valida al enviar y va junto al campo. Un error del servidor también va en su campo, por ejemplo
  «Usá un puerto entre 14330 y 14399.»; el rango sale de la configuración del despliegue.
- **409:** el diálogo queda abierto con lo escrito y el aviso de advertencia dice «Otro administrador cambió {nombre}» ·
  «Tus datos siguen acá. Guardá otra vez para reemplazar los suyos o cancelá para ver los de ahora.»; el siguiente
  «Guardar» va con la revisión releída.

**Eliminar:** `ConfirmDialog` «¿Eliminar {nombre}?» · «Se borran la conexión y su contraseña guardada.», con «Cancelar» y
«Eliminar» en peligro (`pending`).

## Certificado del servidor (BE6-A, elegida el 2026-12-13)

El titular eligió BE6-A el 2026-12-13 ([AB-353](https://ezequielellena0003.atlassian.net/browse/AB-353)): el
certificado que presenta el SQL Server detrás del túnel se sube en el diálogo, y la prueba exige exactamente ese. Origen:
[Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#page-configuracion), página «Configuración», a la
derecha de BE5. Imágenes en `ArquitecturaBase/.artifacts/ab-353/tableros/` (fuera de Git). Se descartaron BE6-B, tomarlo
en la primera prueba y confirmar la huella, y BE6-C, leerlo del servidor o subirlo en el diálogo: confían en la primera
conexión y piden leer el certificado por el túnel antes del login.

- **El modo:** «Fijar el certificado del servidor» (`PinnedServerCertificate`), sólo con `127.0.0.1`. Reemplaza a
  «Confiar en el certificado del túnel», que aceptaba cualquier certificado.
- **El campo:** **Certificado del servidor** \* (i), en el lugar de «Nombre del certificado». La (i): «El certificado que
  presenta el SQL Server, sin la clave privada. La contraseña viaja sólo si el servidor presenta exactamente este.»
  - **Sin certificado:** la zona punteada «Arrastrá el certificado (.cer) o» con «Elegir archivo», como el `.crt` de ARCA.
    Acepta `.cer`, `.crt` y `.pem`, en binario o en texto.
  - **Guardado:** un `DataList` con «Emitido para», «Huella digital» (la que muestra Windows: SHA-1 en mayúsculas, sin
    separadores) y «Vence» (`dd/MM/aaaa`), y «Cambiar» en el renglón de la etiqueta. No guarda el nombre del archivo.
  - **Elegido, sin guardar:** el mismo `DataList` con la etiqueta «Nuevo» y el borde de la marca. La API lo lee al
    elegirlo; si no es un certificado sin la clave privada, el error va junto al campo: «Subí un certificado .cer, .crt
    o .pem sin la clave privada.»
  - **Cambiarlo es cambiar el destino:** la contraseña pasa a obligatoria y, vacía, dice «Ingresá la contraseña: cambió
    el certificado.»
- **No coincide:** la prueba no manda la contraseña. «Última prueba» dice «Certificado distinto» en peligro, y el aviso,
  «{nombre} no quedó lista» · «El SQL Server presentó otro certificado y no le mandamos la contraseña. Si lo renovaron,
  subí el nuevo en Editar.»

## Estados

| Estado | Qué se ve |
| --- | --- |
| Carga | La barra y la tabla con su encabezado y tres filas de carga |
| Vacío inicial | «Todavía no hay bases externas» dentro de la tabla (`EmptyState embedded`) |
| Sin coincidencias | «Ninguna base coincide con la búsqueda y un filtro» con «Limpiar filtros» |
| Error al cargar | «No pudimos cargar las bases externas» con «Reintentar»; el aviso dice la causa |
| Sólo lectura (`read` sin `manage`) | Sin «Agregar base externa» y sin la columna Acciones; el nombre no es enlace |
| Sin permiso o módulo apagado | «Bases externas» no está en el menú; la dirección muestra `ForbiddenPage` sin permiso y `NotFoundPage` con el módulo apagado |

## Celular

- **Cada base es una tarjeta:** en la banda, el nombre y los mismos íconos de la fila, de 44 px; debajo, un `DataList`
  con Código, Destino, Base, Estado, Última prueba y Probada.
- **Barra:** el buscador y, al lado, el botón que abre el estado y el orden a pantalla completa
  ([FV2-A](visual-baseline.md#filtros-con-varias-opciones--2026-12-22), desde el 2026-12-22; antes iban repartidos en un renglón).
- **Agregar:** el + redondo abajo a la derecha (`Fab`), no un botón en `Page`. Ver
  [botones en el celular](visual-baseline.md#botones-en-el-celular--2026-12-07).

## Lo que se fijó al registrar

- **Acciones con íconos** (`RowActions`) en lugar del ⋮ que decía el plan: es la regla de las filas de tabla (2026-11-20)
  y la forma de Usuarios.
- **Sin la demora en la tabla:** el plan juntaba «Exitosa · 42 ms» en una celda (dos datos).
- Textos en `es` y `en` en el namespace del módulo (`externalDatabases`).
