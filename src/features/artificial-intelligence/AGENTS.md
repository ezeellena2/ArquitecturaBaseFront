# Inteligencia artificial: instalación y consultas asistidas

Feature independiente de settings y WhatsApp. Lectura ai.read; editar, probar y recuperar exige también ai.manage. Ruta lazy /configuracion/ia, en Administración → Configuración. Información del negocio usa /configuracion/negocio, ai.business.read y ai.business.manage; editor y guardado propios. El asistente de consultas requiere ai.assistant.use y se compone desde app; nunca ofrece generación genérica ni credenciales de Codex.

Sin guías propias en las subcarpetas: `api` (conexión, Información del negocio, lugares y asistente), `components` (los editores de Información del negocio y, en `assistant`, el panel de conversaciones y las piezas de los turnos de Inicio), `hooks` (los editores, los modelos, la prueba y el asistente: conversaciones, turnos, dictado y documentos), `pages` (`AiSettingsPage`, `BusinessInformationPage` y `AiAssistantPage`), `assistant` (el modelo y los grupos de conversaciones) y, en la raíz, los modelos de la conexión y del negocio.

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de la feature](../../../docs/features/inteligencia-artificial-area.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Claves, borradores y pedidos congelados viven en su editor, nunca en MutationCache, URL, storage ni logs; QueryCache guarda sólo lo confirmado (metadatos de la conexión, hechos del negocio y turnos del asistente). Las escrituras no se reintentan solas.
- Un guardado o una aceptación inciertos congelan cuerpo y UUID: un 404 no prueba que falló y sólo una acción explícita repite el pedido idéntico.
- Sin leyendas: lo que explica va en la (i) y el motivo de un botón apagado, en su `DisabledReason`. Cada espera se ve en su botón (`Button pending` y su gerundio).
- TDD de reglas/interacción; fixtures inventados. Playwright 1440/390/320 es/en y regresiones. No agregar llamadas facturables ni claves reales a tests.

## Temas

- [Conexión con el proveedor](../../../docs/features/inteligencia-artificial-area.md#conexión-con-el-proveedor): `/configuracion/ia` (IA1-A, RC1-A): proveedor, destino (región o URL), clave, modelos con comparador automático de costos sobre el historial de la instalación, disponibilidad, la prueba de la conexión guardada en su zona (PM1-B, ADR 0046) y privacidad; la clave candidata, la que no se puede descifrar, el guardado incierto y la prueba que no llegó, que se consulta y no se repite.
- [Información del negocio](../../../docs/features/inteligencia-artificial-area.md#información-del-negocio): `/configuracion/negocio` (IN1-C, IN2): las cinco zonas, el conflicto lado a lado (LR2-A) y el horario. Nunca llama al modelo.
- [Ubicación](../../../docs/features/inteligencia-artificial-area.md#ubicación): `BusinessPlaceSearch`, sólo con `place-search`; se guardan el PlaceId y los datos manuales, nunca lo que devuelve Google.
- [Inicio autenticado con consultas](../../../docs/features/inteligencia-artificial-area.md#inicio-autenticado-con-consultas): `app/AuthenticatedHome`, turnos confirmados con PostgreSQL como autoridad y avisos `ai.turn`, la espera de la cuota y las esperas de cada control.
- [Contrato del asistente](../../../docs/features/inteligencia-artificial-area.md#contrato-del-asistente): `api/assistant` lee con `z.object` (no estricto, I11) y lo estricto es `assistantHttpContract`, contra los cuerpos exportados.
- [Audio](../../../docs/features/inteligencia-artificial-area.md#audio-de-inicio) (IA4), [planillas](../../../docs/features/inteligencia-artificial-area.md#planillas-de-inicio) (Etapa 2) y [documentos](../../../docs/features/inteligencia-artificial-area.md#documentos-de-inicio) (Etapa 3) de Inicio: el mismo audio o archivo conserva su pedido al reintentar.
- [Conversaciones](../../../docs/features/inteligencia-artificial-area.md#conversaciones): el panel interno, el borrado y las que ya no existen o no se pueden leer.
- [Propuestas](../../../docs/features/inteligencia-artificial-area.md#propuestas) (IA1-A) y [pedido empezado en otra pantalla](../../../docs/features/inteligencia-artificial-area.md#pedido-empezado-en-otra-pantalla) (IA4).

## Referencias

Fuentes: [regla funcional](../../../../ArquitecturaBase/docs/features/inteligencia-artificial.md), [seguridad/operación](../../../../ArquitecturaBase/docs/guides/configurar-ia.md), [mensajes](../../../docs/guides/mensajes-y-estados.md), [diseño](../../../docs/design/visual-baseline.md).
