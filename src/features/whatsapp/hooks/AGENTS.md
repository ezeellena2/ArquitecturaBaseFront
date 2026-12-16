# WhatsApp/hooks: lecturas, dueños privados y escrituras

Coordinan TanStack Query, permisos y estado en memoria del chat. Cada hook tiene un dueño identificable y retira lo que leyó cuando ese dueño cambia; la presentación queda en `components`.

| Responsabilidad | Archivos |
|---|---|
| Lectura del hilo, avisos en vivo, marcado de leído y retiro privado | `useChatThread` (`useVisibleChat`), `useChatReadScope`, `formReplyReadGate` |
| Modo y revisión de una salida incierta | `useChatThreadActions` |
| Posición de lectura del historial | `useChatHistoryViewport` |
| Envío de un formulario | `useFormComposer` |
| Sugerencia del asistente en Atención manual | `useAssistantSuggestion` |
| Transcripción de audios recibidos | `useChatAudioTranscription` |
| El agente de «Asistente»: borrador, guardado y conflicto | `useAssistantAgentEditor` |
| Probar el asistente con avisos `ai.turn` | `useAssistantAgentTests` |
| Consultar la [conexión con Meta](../../../../docs/features/whatsapp-hooks.md#conexión-en-configuración) y su recuperación, independiente de los ajustes | `useWhatsAppConnection` |

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de los hooks](../../../../docs/features/whatsapp-hooks.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- **Particiones de lectura.** `chatReadScopeKey` arma la clave con actor, cultura de la UI y permisos ordenados sin duplicados (reordenarlos no cambia el contexto). La bandeja y cada conversación son particiones propias; su dueño las cancela y quita al desmontar o cambiar de contexto (`useChatReadCleanup`).
- **Gate de valores.** Se ven valores de respuestas, explicaciones y avisos automáticos sólo con `formrecords.read` local **y** `canReadFormRecords` verdadero en una lectura fresca de la última página. Un `false` del servidor en cualquier página niega: cancela las anteriores sin rollback, limpia todas las páginas y la última antes de publicar, y una página anterior nunca vuelve a conceder. `useSyncExternalStore` hace que la revocación se vea en el mismo render. `formValuesRevoked` distingue «se retiró» de «nunca hubo permiso».
- **403 de lectura.** Un 403 del hilo, del audio o de la transcripción (`denyRead`) retira el alcance completo de la conversación sin rollback y deja el hilo vacío con error. No confundir con el 403 local de la preparación o de una sugerencia, que sólo retira lo suyo.
- **Retry-After.** Un 429 fija la espera (1 s a 24 h; 30 s si falta) en listado, preparación, envío, consulta y sugerencias; acciones y avisos leen el plazo vigente y al vencer no se repite nada solo.

## Temas

- [Hilo](../../../../docs/features/whatsapp-hooks.md#hilo): la invalidación de la última página con los avisos en vivo `whatsapp.chat` y `whatsapp.thread` del contacto, el marcado de leído (que no relee la bandeja: lo hace `whatsapp.read-state`) y el viewport que ancla el primer mensaje visible.
- [Acciones del hilo](../../../../docs/features/whatsapp-hooks.md#acciones-del-hilo): modo y revisión, sin reintentos y con la confirmación abierta mientras trabajan.
- [Formulario](../../../../docs/features/whatsapp-hooks.md#formulario): habilitación (`canOpen`), listado y preparación, el borrador y su apertura (`messageEdited`) y el envío congelado antes del POST, que nunca se repite solo.
- [Sugerencia](../../../../docs/features/whatsapp-hooks.md#sugerencia): un dueño por actor, conversación, cultura, permisos y revisiones, con una operación a la vez.
- [El agente en el chat](../../../../docs/features/whatsapp-hooks.md#el-agente-en-el-chat): `assistantEvents` y el texto para el compositor (AS4).
- [Transcripción](../../../../docs/features/whatsapp-hooks.md#transcripción): una vez por audio Pending, en Manual y sin exigir Send.
- [Asistente](../../../../docs/features/whatsapp-hooks.md#asistente): `useAssistantAgentEditor` y `useAssistantAgentTests`.

## Referencias

- [Editores privados y lecturas por actor](../../../../docs/architecture.md#reglas); [contrato de mensajes](../../../../docs/guides/mensajes-y-estados.md).
- [Respuesta perdida](../../../../../ArquitecturaBase/docs/features/whatsapp.md#chat-de-atención--2026-10-02) y [decisiones del asistente y audio](../../../../docs/design/formularios-whatsapp.md#implementación-local-de-etapa-5--2026-10-17).
- Tests: `useChatThread.test.tsx`, `useChatAudioTranscription.test.tsx`, `useAssistantSuggestion.test.tsx`, `useChatThreadActions.test.tsx`; el envío de formularios se prueba en `pages/WhatsAppForms.test.tsx` y el texto para el compositor (AS4), en `components/AssistantTextSuggestion.test.tsx`.
