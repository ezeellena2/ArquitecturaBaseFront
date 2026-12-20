# Configuración › WhatsApp: la zona «Conexión» (WC, elegida)

Fecha: **2026-12-07**. Es la Etapa 2 del plan
[módulos por instalación, túneles y MCP](../../../ArquitecturaBase/docs/plans/2026-12-07-modulos-por-empresa-tuneles-y-mcp.md):
el administrador ve de un vistazo si el número de la instalación está bien conectado con Meta y lo vuelve a comprobar sin
tocar secretos ni volver a desplegar. El titular eligió los tableros el mismo día.

Origen: [Sistema visual](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#page-configuracion), página «Configuración»,
fila «Etapa 2». El lienzo es privado y cambia fuera de Git: este documento congela lo elegido. Las imágenes para quien
programa están en `ArquitecturaBase/.artifacts/antigravity/etapa-2-whatsapp-conexion/tableros/` (fuera de Git).

| Tablero | Qué define |
| --- | --- |
| **WC1** | Conectado y completo, en escritorio y en el celular |
| **WC2** | Módulo prendido sin credenciales («Sin configurar») y Meta que rechaza el token con una plantilla faltante («Con problemas») |
| **WC3** | «Volver a comprobar»: comprobando, Meta no respondió y la espera de un 429 |
| **WC4** | Carga inicial, la conexión que no se pudo leer y sin `settings.manage` |

## La pantalla

`/configuracion/whatsapp` no cambia de ruta, permiso ni menú. Suma **una `Surface` arriba de las tres que ya existen**
(«Formularios enviados», «Ingreso con WhatsApp», «Retención»), que no cambian. «Descartar» y «Guardar cambios» siguen en la
banda de `Page` y no tocan esta zona: es sólo lectura.

- **Banda:** «Conexión», al lado la etiqueta de estado y, al borde derecho, «Volver a comprobar» (secundario, con el ícono
  de refrescar).
  - `connected` → «Conectado» (éxito);
  - `not_configured` → «Sin configurar» (neutra);
  - `degraded` → «Con problemas» (peligro).
  - El estado no se repite debajo ([el estado, una vez](visual-baseline.md#el-estado-una-vez--2026-11-06)).
- **Cuerpo:** un `DataList` de borde a borde, un dato por renglón, en este orden:

| Dato | Valor |
| --- | --- |
| Número conectado | `displayPhoneNumber` («+54 9 351 555-0100») |
| Nombre verificado en Meta | `verifiedBusinessName` |
| Identificador del número | `phoneNumberId`, monoespaciado, como texto (sin miles) |
| Cuenta de WhatsApp Business | `wabaId`, igual |
| Aplicación de Meta | `metaAppName` · `metaAppId` en el mismo valor, el id monoespaciado |
| Webhook en Meta | `webhookCallbackUrl` |
| Token de acceso | «Cargado» (éxito, con su ícono) o «Falta» (advertencia) |
| Secreto de la app | igual |
| Token del webhook | igual |
| Plantilla de ingreso | nombre de la plantilla · estado en Meta («Aprobada», «Pendiente», «Rechazada», «No está en Meta», «Sin comprobar») |
| Plantilla de invitación | igual |

- Un dato que falta es «—» en gris. Un problema lo dice su propio renglón, en peligro y con su ícono, y en ese mismo
  renglón dice qué pasa: «Meta lo rechazó: venció el 05/12/2026» (el código de esa fila en `issues` se traduce). No hay una zona aparte de
  problemas ni leyendas.

## Estados

| Estado | Qué se ve |
| --- | --- |
| Carga inicial | La zona con su banda (la etiqueta como bloque de carga, el botón apagado) y once renglones de carga del mismo alto: las zonas de abajo no se mueven |
| Sin configurar | «Sin configurar»; los renglones del número y de Meta en «—», los tres secretos en «Falta», las plantillas «nombre · —» |
| Con problemas | «Con problemas» y cada renglón afectado en peligro con su motivo |
| Comprobando | «Comprobando…» con el aro en el botón, la línea que corre bajo la banda y los renglones atenuados (`refreshing`) |
| Meta no respondió (al volver a comprobar) | Siguen los datos anteriores; aviso de error abajo a la derecha «No pudimos consultar a Meta» · «Seguís viendo la comprobación anterior.» con «Reintentar» |
| No se pudo leer (al entrar) | En la zona, «No pudimos comprobar la conexión» con «Reintentar»; el aviso dice la causa. Las demás zonas andan |
| 429 | «Volver a comprobar» apagado, en su lugar, con el motivo encima (`DisabledReason`): «Podés volver a comprobar en 30 segundos.» |
| Sin `settings.manage` | `ForbiddenPage` en la ruta, como hoy |

No hay vacío ni conflicto: la zona no guarda nada. No hay estado en la URL.

## Celular

En el celular (≤ 640 px) los botones de `Page` van en su propio renglón, a todo el ancho, repartidos («Descartar» y
«Guardar cambios», mitad y mitad), con 44 px de alto. En la banda, «Volver a comprobar» baja a su segundo renglón, a todo
el ancho. El `DataList` toma dos quintos para el dato. Es la regla general de
[botones en el celular](visual-baseline.md#botones-en-el-celular--2026-12-07).

## Lo que se fijó al registrar

- **Sin «Última comprobación».** La zona lee a Meta al entrar y con «Volver a comprobar», sin sondear. Desde el 20/12
  (AB-361, R4) entrar muestra lo que Meta contestó en los últimos cinco minutos, compartido entre las copias de la Api, y
  «Volver a comprobar» le pregunta otra vez. El backend conserva `checkedAtUtc`; la pantalla no lo muestra.
- **Un solo `GET /api/whatsapp/settings/connection`** con su política de `RateLimiter`. El botón vuelve a leer el mismo
  `GET` con `refresh=true`; no hace falta `POST …/check`. El 429 trae el plazo que muestra el motivo.
- **Los tres secretos y las dos plantillas, cada uno en su renglón** (no uno solo con tres valores).
- Textos en `es` y `en` en el namespace del módulo de WhatsApp; los estados de Meta se traducen por su código.
