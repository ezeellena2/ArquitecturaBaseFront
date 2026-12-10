# WhatsApp/api: contratos HTTP del chat

Funciones que llaman a `/api/whatsapp/chats/...` con `shared/api/httpClient` y guards zod que convierten cada respuesta en un tipo del área o la rechazan. Nadie fuera de esta carpeta arma rutas ni interpreta cuerpos.

| Responsabilidad | Archivos |
|---|---|
| Bandeja, hilo, lectura, modo, texto, consulta y revisión de una salida | `chat` (`chatKey`) |
| Formularios para enviar: listado, preparación, envío y recuperación | `forms`, `formMetadata` |
| Respuestas de formularios recibidas | `formReplies` |
| Sugerencias del asistente | `assistant` |
| Audio recibido: transcripción y bytes | `audio` |
| El agente principal de «Asistente», su prueba y las cuentas para probar | `assistantAgent` (`assistantAgentKey`) |
| Estado de la [conexión](../../../../docs/features/whatsapp-api.md#conexión-de-la-instalación) y ajustes independientes de Configuración › WhatsApp | `whatsappConnection`, `whatsappSettings` |
| Consumidores de cuerpos exportados por el backend | `*HttpContract.test.ts`, `httpContract.test.ts`, `formRepliesHttp.test.ts` |

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de los contratos](../../../../docs/features/whatsapp-api.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- **Contratos cerrados.** Los cuerpos nuevos se validan con `z.strictObject`: una clave desconocida es un error genérico (`Unsupported chat response`, `UnsupportedChatFormResponse`) que no retiene issues ni payload. Un contrato todavía no publicado se ajusta junto con el backend, sin alias ni compatibilidad.
- **Propio del área.** `formMetadata` es el único decoder de la metadata sellada y lo comparten formularios, asistente y línea de tiempo. No se importa `business-forms` ni otra feature.
- Un dato nuevo viene ausente cuando no aplica, y entonces el cuerpo es el de antes; un `null` donde se espera ausencia es un error.
- Lo que lleva valores de respuestas se valida sólo con `canReadFormRecords`; si no, se descarta sin leerlo (`withoutFormReplyValues`), antes de llegar a QueryCache.

## Temas

- [Hilo](../../../../docs/features/whatsapp-api.md#hilo): qué rechaza `getThread` y el retiro privado con `readThreadFormReplies`.
- [El agente en el chat](../../../../docs/features/whatsapp-api.md#el-agente-en-el-chat): `needsPerson`, `assistantReply`, `assistantEvents`, el filtro de la bandeja y `textProposal` (AS4).
- [Lo compartido](../../../../docs/features/whatsapp-api.md#lo-compartido) (W3), [documento recibido](../../../../docs/features/whatsapp-api.md#documento-recibido) (con «Por qué lo propuso o preguntó») y [varias cargas desde un Excel](../../../../docs/features/whatsapp-api.md#varias-cargas-desde-un-excel) (VC1-A): todavía con cuerpos sintéticos hasta la exportación conjunta.
- [Revisar un incierto](../../../../docs/features/whatsapp-api.md#revisar-un-incierto) (H2) y [modo](../../../../docs/features/whatsapp-api.md#modo): por el id de la salida y con `expectedRevision`.
- [Textos sellados](../../../../docs/features/whatsapp-api.md#textos-sellados), [selector y preparación](../../../../docs/features/whatsapp-api.md#selector-y-preparación) y [recibo de formulario](../../../../docs/features/whatsapp-api.md#recibo-de-formulario): nombre y botón por idioma, la preparación sin opciones y `parseFormOutgoing`, que nunca sigue `Location` ni URLs del cuerpo.
- [Sugerencias](../../../../docs/features/whatsapp-api.md#sugerencias): un estado coherente por puntero; enviar manda sólo `requestId` e `includedFieldIds`.
- [Respuestas recibidas](../../../../docs/features/whatsapp-api.md#respuestas-recibidas): `readFormReply` por estado, con valores históricos tipados y archivos sin URLs.
- [Audio](../../../../docs/features/whatsapp-api.md#audio): transcripción con `AbortSignal` y bytes `audio/ogg` sin caché.
- [Agente](../../../../docs/features/whatsapp-api.md#agente): `assistantAgent` (AS1-A), su guardado con revisión y Probar.
- [Cuerpos reales](../../../../docs/features/whatsapp-api.md#cuerpos-reales): las cohortes de `src/test/httpCohort`, sin modificar bytes; un cuerpo real con proveedor simulado no acredita Meta, el modelo ni la entrega.

## Referencias

- Contrato funcional: [chat](../../../../../ArquitecturaBase/docs/features/whatsapp.md#chat-de-atención--2026-10-02), [formularios](../../../../../ArquitecturaBase/docs/features/whatsapp.md#envío-durable-de-formularios), [respuestas](../../../../../ArquitecturaBase/docs/features/whatsapp.md#recepción-de-respuestas-de-flow), [catálogos](../../../../../ArquitecturaBase/docs/features/whatsapp.md#catálogos-de-formularios--k7), [sugerencias](../../../../../ArquitecturaBase/docs/features/whatsapp.md#sugerencias-al-operador-y-explicación--etapa-5) y [audio](../../../../../ArquitecturaBase/docs/features/whatsapp.md#audio-recibido--etapa-5-h6).
- [Cohortes y variables de entrada](../../../test/AGENTS.md); [idioma preparado](../../../../../ArquitecturaBase/docs/features/formularios.md#idioma-original-y-traducción-opcional--2026-10-19).
- Tests: `chatMode.test.ts`, `forms.test.ts`, `formReplies.test.ts`, `assistant.test.ts`, `audio.test.ts`, `assistantCases.test.ts` (AS4); `httpContract.test.ts` incluye la cuenta en inglés con formulario sólo original.
