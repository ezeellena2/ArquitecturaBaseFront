# Usage: Consumo de IA y WhatsApp

Administración › Configuración › Consumo (`/configuracion/consumo?mes=yyyy-MM`, tablero CO1-B, [diseño](../../../docs/design/consumo.md)):
el gasto informado por los proveedores configurados y las estadísticas de utilización de la IA y WhatsApp en un mes del negocio. Las decisiones PR12 a PR16 están en el [plan del backend](../../../../ArquitecturaBase/docs/plans/2026-11-27-produccion-por-cliente.md).

## Al modificar

- **Una zona por módulo, con su permiso** (PR15): la de IA pide `ai.read` y el módulo `assistant`; la de WhatsApp,
  `settings.manage` y el módulo `whatsapp`. La ruta abre con cualquiera de los dos permisos y `UsagePage` decide las zonas;
  sin ninguna, `ForbiddenPage`. El menú repite la regla con `access` en `navigation.ts`. Un 403 de una zona la retira y relee
  `/api/me` (SP1-B).
- **El mes** (PR16) es el del negocio, en la zona horaria de la Configuración general (`currentMonth`); la lista ofrece los
  últimos 12 (`recentMonths`) y el actual no va en la dirección. Se escribe con `formatMonth` («11/2026»).
- **Actualizar** (`Button variant="outline"` con `RefreshIcon` de 16 px a la derecha del selector de mes) relee todas las zonas
  visibles del mes elegido sin recargar ni perder `mes`; mientras consulta gira el ícono, muestra «Actualizando…» y queda
  deshabilitado.
- **Cada zona carga por su cuenta** (`zoneLoading`), sin conservar el mes anterior al cambiar. La de WhatsApp es dueña de su
  aviso: «Meta no respondió» se reconoce por el `code` `WhatsApp.Usage.Unavailable` (500), nunca por el status, y el aviso
  lleva el `detail` del servidor. La de IA deja su aviso al manejador global.
- **Resumen limpio por proveedor**: muestra únicamente las tarjetas de los proveedores configurados (`OpenAI`, `OpenRouter`,
  `WhatsApp`) con su nombre y su importe informado directamente por el proveedor (hasta ocho decimales en OpenAI y OpenRouter,
  dos en WhatsApp), distribuidas dinámicamente en todo el ancho disponible, sin textos secundarios ni costos estimados manuales.
  Cuando un proveedor no responde muestra «No disponible» (nunca `USD 0`), y si WhatsApp no está configurado se omite su tarjeta.
  Las tarjetas de la IA salen de su propia lectura (`/api/ai/usage/costs`, AB-441), no de la tabla: el servicio de costos puede
  tardar unos 20 s en despertar y la tabla, que sale de la base, no lo espera. Actualizar relee las dos.
- **Tabla de utilización de IA** (`AiUsageZone`): únicamente Modelo, Pedidos, Tokens de entrada, Tokens de salida, Audio y la
  fila «Total» (`aiTotals`), sin columnas de costo estimado, sin precios manuales y sin párrafo inferior; las aclaraciones
  técnicas viven en el ícono de información junto al título. Lo que el proveedor no informa es «—» en gris, nunca cero. Las
  categorías de Meta conocidas se traducen y una desconocida va como llega.
- Los cuerpos de `src/test/fixtures/usage-http` están escritos a mano con las formas del plan hasta que el exportador del
  backend los reemplace.

## Referencias

- [Diseño elegido](../../../docs/design/consumo.md) y [fundamento visual](../../../docs/design/visual-baseline.md).
- Tests: `usageModel.test.ts`, `pages/UsagePage.test.tsx`; escenas en `src/test/visual/usage.spec.ts`.
