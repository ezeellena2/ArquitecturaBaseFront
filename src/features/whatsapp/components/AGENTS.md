# WhatsApp/components: conversación, historial y compositor

Presentan una conversación con las piezas comunes de `shared/ui` y piden a `hooks` lecturas y escrituras. `ChatComposer` coordina el envío de texto, la plantilla para retomar y la consulta de su resultado. `ChatAudio` pide los bytes de audio.

| Responsabilidad | Archivos |
|---|---|
| Cabecera, modo, avisos y confirmaciones de la conversación | `ChatThread` |
| Historial y sus tarjetas | `ChatTimeline`, `ChatAudio`, `ChatSpreadsheet`, `ChatLocation`, `ChatContact`, `LocationRequestCard`, `FormReplyCard`, `FormReplyValues`, `FormReplyFiles` |
| Respuesta de texto, reapertura por plantilla y sugerencia del asistente | `ChatComposer` |
| [Zona de sólo lectura de Configuración › WhatsApp](../../../../docs/features/whatsapp-componentes.md#conexión-en-configuración) | `WhatsAppConnectionSection` |
| Diálogo para enviar un formulario o revisar una sugerencia y vista previa de plantilla | `FormComposer`, `FormCatalogPreparation`, `ChatTemplatePreview` |
| «Asistente»: pestañas, editor de un caso, conflicto y Probar | `AssistantProfileTab`, `AssistantKnowledgeTab`, `AssistantCasesTab`, `AssistantLimitsTab`, `AssistantCaseEditor`, `AssistantConflictReview`, `AssistantTestPanel`, `AssistantTextField`, `AssistantActionTag`, `assistantAgentParts` |
| El agente en el chat (AS4): «Necesita una persona», el porqué de cada respuesta y sus líneas | `ChatNeedsPerson`, `ChatAssistantReply` |

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de las piezas](../../../../docs/features/whatsapp-componentes.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- **Una sola implementación.** El historial usa `MessageHistory`, `MessageBubble`, `MessageDateDivider` y `MessageCard`; el diálogo, `Dialog`, `FormField` y `Picker` (el formulario y los datos prellenados, desde el 2026-11-22); los avisos, `Banner` y el Toaster. No crear burbujas, tarjetas ni colores propios ni copiar el laboratorio.
- Sin leyendas: la ayuda va en la (i) y el motivo de un control apagado, también la espera de un 429, en su `DisabledReason`. Toda acción que tarda muestra que trabaja ([esperas](../../../../docs/features/whatsapp-componentes.md#esperas)).
- Valores de respuestas, explicaciones y prellenados se muestran sólo autorizados, y se van al revocarse.

## Temas

- [Cabecera, modo y disponibilidad de la IA](../../../../docs/features/whatsapp-componentes.md#cabecera-modo-y-disponibilidad-de-la-ia): contacto y cuenta vinculada, el `Badge` del modo y su confirmación con la revisión vigente, y la IA no disponible como motivo, sin aviso fijo.
- [Sugerencias del asistente](../../../../docs/features/whatsapp-componentes.md#sugerencias-del-asistente): de qué mensaje sale una sugerencia y el texto para el compositor (AS4), que sólo escribe en un compositor vacío y no manda nada.
- [Historial](../../../../docs/features/whatsapp-componentes.md#historial): fecha por día del perfil, tarjetas por tipo, `ChatTimeline` en `memo`, las acciones sólo para `origin` Conversation y los datos en dos columnas (`DataList`).
- [Texto](../../../../docs/features/whatsapp-componentes.md#texto): hasta 4096 caracteres; ante una respuesta incierta se consulta antes de reintentar con la misma identidad y nunca se reenvía solo.
- [Formulario](../../../../docs/features/whatsapp-componentes.md#formulario): «Enviar formulario» y su diálogo (C3, C4), la preparación de catálogos, el idioma sólo con el otro (NI1-A), el elegido de otra página (LR3-A) y las listas dependientes, sólo en la app (CW7).
- [Esperas](../../../../docs/features/whatsapp-componentes.md#esperas): `Button pending` con su gerundio, las confirmaciones que esperan abiertas y el aro con su texto en `role="status"`.
- [Mensajes recibidos](../../../../docs/features/whatsapp-componentes.md#mensajes-recibidos): respuestas de formularios (`FormReplyCard`, `FormReplyValues`, `FormReplyFiles`), audio, planilla, documento recibido, las cargas de una planilla (VC1-A), ubicación y lo compartido (W3).
- [Asistente](../../../../docs/features/whatsapp-componentes.md#asistente): las pestañas de «Asistente», el editor de un caso y Probar (AS1-A a AS5).
- [El agente en el chat](../../../../docs/features/whatsapp-componentes.md#el-agente-en-el-chat): «Necesita una persona», su motivo, «Por qué respondió esto» y las líneas de lo que decidió sin mandar mensaje (AS4).

## Referencias

- [Chat de WhatsApp](../../../../docs/design/visual-baseline.md#chat-de-whatsapp) y [contraste de mensajes](../../../../docs/design/visual-baseline.md#contraste-de-mensajes-y-refactor-del-chat--2026-10-02); [tableros C1–C5, R1–R3, K7, F3–F5, G6 y H1–H6](../../../../docs/design/formularios-whatsapp.md#los-tableros).
- [Avisos automáticos](../../../../../ArquitecturaBase/docs/features/whatsapp.md#avisos-de-reglas-de-formularios--etapa-4-g6); [piezas compartidas](../../../shared/ui/AGENTS.md).
- Tests: `ChatTimeline.test.tsx`, `AssistantSuggestion.test.tsx`, `ChatAudio.test.tsx`, `ChatAudioContext.test.tsx`, `ChatLanguageLoading.test.tsx`, `FormReplyCard.test.tsx`, `FormReplyValues.test.tsx`, `FormReplyFiles.test.tsx`, `ChatAssistantReply.test.tsx` y `AssistantTextSuggestion.test.tsx` (AS4), `ChatTimeline.sharedContent.test.tsx` (W3).
