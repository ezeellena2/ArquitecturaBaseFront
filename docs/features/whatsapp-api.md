# WhatsApp: detalle de los contratos HTTP

Es el detalle de la guía [`src/features/whatsapp/api/AGENTS.md`](../../src/features/whatsapp/api/AGENTS.md). La guía es el índice: tiene las invariantes que cruzan todos los temas y, por tema, un resumen con el enlace a su sección de acá. Antes de tocar ese código, leé la sección de cada tema que toca el cambio; si cambia una regla, se actualiza acá en el mismo cambio.

## Conexión de la instalación

`whatsappConnection` consume `GET /api/whatsapp/settings/connection?includeIssues=true` con `settings.manage` y `cache: no-store`. Sin más, el servidor devuelve lo último que contestó Meta, compartido cinco minutos; «Volver a comprobar» agrega `refresh=true` para preguntarle de nuevo (AB-361). El contrato cerrado incluye los datos de Meta, sólo indicadores de presencia de los secretos y una plantilla de ingreso y otra de invitación. El objeto solicitado `issues` admite un código traducible o `null` por cada fila de cuenta, token, aplicación, número y webhook. Ante un cuerpo anterior, el cliente asigna `issueCode` a su fila. Un 503 con `WhatsApp.Connection.MetaUnavailable` conserva la comprobación anterior en la vista, y un 429 aplica el `retryAfter` común.

## Hilo

- **Hilo.** `getThread` rechaza el hilo si audio, disponibilidad del asistente (incluido `notInstalled`), puntero de sugerencia, `origin` (Conversation, FormAction, Assistant), explicación o respuestas rápidas no cumplen su contrato; después aplica `readThreadFormReplies`, de modo que lo privado se retira antes de llegar a QueryCache.

## El agente en el chat

- **El agente en el chat** (AS4, 2026-11-12). Cada dato nuevo viene ausente cuando no aplica, y entonces el cuerpo es el de antes; un `null` donde se espera ausencia es un error. `getThread` valida `contact.needsPerson` (`reasonCode` no vacío, `reason` nullable y `atUtc` con zona), `assistantReply` en mensajes y salidas (acción y origen del caso en enums cerrados, `ordinal` hasta `count`, `button`, `handoffReasonCode` y `handoffReason` requeridos nullables) y `assistantEvents`, que si viene trae al menos una línea con su `id` y su `atUtc`. Lo leen todos con `whatsapp.read`: no son valores de respuestas y el retiro privado no los toca. `listChats(page, search, filter)` valida la marca de cada fila y `hasNext` (desde A2, 2026-12-12, la bandeja es `{ items, page, pageSize, hasNext }`, sin conteos ni total) y manda `needsPerson=true` sólo con ese filtro, sin cambiar `unreadOnly`. La sugerencia Ready trae `proposal` o `textProposal` (texto no blanco de hasta 4096, lo que entra en el compositor, con el origen del caso, su título y lo usado), nunca los dos; los demás estados no lo traen.

## Lo compartido

- **Lo compartido** (W3, UC1-A). Como en AS4, cada dato viene ausente cuando no aplica y un `null` es un error. `getThread` valida en un mensaje `contact`, la primera tarjeta de un `Contact` (`name` no vacío o nulo y de 0 a 10 `phones` no vacíos; se va con el cuerpo y lo ve todo el que tiene `whatsapp.read`), y en mensajes y salidas `prefill`, «Prellenado con» de un reenvío (de 1 a 3 `{ label, value }` no vacíos, uno por dato), con la privacidad de «Por qué lo mandó»: el servidor lo omite sin `formrecords.read` y, sin `canReadFormRecords`, el guard lo descarta antes de validarlo (`withoutFormReplyValues`). Un `Rejected` puede traer `savedNumber` (el formato de `number`), la respuesta que quedó cuando el envío ya tenía la suya (`Forms.Record.ReplayConflict`), visible sin el permiso; mal formado, la respuesta no se muestra, como el resto. `sharedContent.test.ts` usa cuerpos sintéticos hasta la exportación conjunta.

## Documento recibido

- **Documento recibido** (tarea 8 de documentos). Un `ReceivedDocument` puede traer `document`, cerrado, con todo opcional y nunca `null`: `name` no vacío (falta sólo en una foto, `jpeg` o `png`, que WhatsApp mandó sin nombre de archivo), `kind` (`pdf`, `jpeg`, `png` o `docx`), `pages` (entero desde 1; una foto es 1) y `reasonCode` `notLinked` (DOC4); ausente cuando venció su contenido. Su `caption` es el `body`, sin `audio` ni `spreadsheetName`. `receivedDocument.test.ts` usa cuerpos sintéticos hasta la exportación conjunta.
- **Por qué lo propuso o preguntó** (tarea 9 de documentos). El `document` puede traer `why`, cerrado y ausente cuando el asistente no hizo nada con él: `proposed` (el formulario que mandó prellenado, uno; `doubtful`, cuántos datos leyó con dudas, desde 0, y `fields`, lo que leyó, como los de una propuesta: los dos mientras vive el contenido sellado y `fields` sólo con `doubtful`) o `asked` (de 1 a 9 formularios ofrecidos, sin «Otro», y `chosen`, lo que tocó la persona, también «Otro»); un formulario va con su nombre en el idioma de quien lee, el de ahora (o el que tenía al mandarse u ofrecerse), no cortado al largo de un botón. `fields` son valores de respuestas: como «Prellenado con», se validan sólo con `canReadFormRecords` y si no se descartan sin leerlos (`withoutFormReplyValues`), que conserva lo demás. La pregunta por un documento que no reconoció va como lista de WhatsApp, y la de una duda también cuando un nombre no entra en un botón o dos se repiten: sólo la manda el asistente, y su mensaje y su salida (`QuickReplies`) traen `listButton`, el texto del botón que la abre (hasta 20 caracteres, «Elegir formulario»). Con él, `quickReplies` son las filas, de 1 a 10 títulos de hasta 24 (los repetidos, numerados « (n)»); sin él, botones, de 1 a 3 de hasta 20, en cualquier origen. El Flow que el asistente mandó por un archivo de la persona trae `loadsFile: true`, en el mensaje y en la salida (ausente si no, nunca `false`): su cuerpo puede decir lo que leyó, así que sin `formrecords.read` llega nulo y el retiro privado lo anula. Cuerpos sintéticos en `receivedDocument.test.ts` hasta la exportación conjunta.

## Varias cargas desde un Excel

- **Varias cargas desde un Excel** (VC1-A). Como en AS4, cada dato viene ausente cuando no aplica y nunca `null`. Una carga es la tarjeta del formulario de su `form`, sin pie. El aviso de las cargas trae, en un mensaje o una salida (el servidor lo copia de la salida al mensaje al despachar), `spreadsheetRows`, «Por qué lo propuso» de la planilla: `recognized` (al menos un `{ form, count }`, con el formulario en el idioma de quien lee), `sent` (hasta 3), `forTeam` y `repeated` (`{ row, recordNumber, sameAs }`: la respuesta en la que ya está, con el formato de `number`, o una fila de la misma planilla que también figura, una sola de las dos); cada fila es `{ sheet, number }`, todas con hoja o todas sin ella (un libro de una hoja), y ninguna figura dos veces. «Ver en Documentos recibidos» es una ruta del front, sin dato. No lleva valores de respuestas: como AS4, se valida y se ve con `whatsapp.read`, `withoutFormReplyValues` no lo toca y `assistant` no cambia. `spreadsheetRows.test.ts` usa cuerpos sintéticos hasta la exportación conjunta.

## Revisar un incierto

- **Revisar un incierto** (H2, 2026-11-13). `reviewOutgoingById` revisa por el id de la salida, de cualquier operador que pueda enviar. Una salida `Conversation` revisada puede traer `reviewedByUserId` y `reviewedAtUtc`, ausentes en las de antes y nunca `null`: el hilo los lee y el recibo de formulario (`outgoingSchema`) los acepta opcionales.

## Modo

- **Modo.** `changeMode` manda `expectedRevision` y sólo acepta un 200 con el mismo modo, revisión igual o siguiente y `assistantSendInProgress` tal como lo observó el servidor. Bot y Manage no existen.

## Textos sellados

- **Textos sellados.** Nombre y botón final son mapas con sólo `es`/`en`, al menos un texto no blanco y secundario ausente o vacío admitido. La metadata histórica exige además nombre no blanco en su cultura efectiva.

## Selector y preparación

- **Selector y preparación.** El listado trae página más cultura y revisión del destinatario (ambas presentes si hay ítems). La preparación trae la cultura completa del formulario, la revisión real de la cuenta, conteos por pregunta de catálogo y problemas seguros (código, catálogo, cantidad inválida y `missingData`, el nombre del dato que le falta a la persona en el idioma del menú, no nulo sólo en `RecipientDataMissing`); nunca opciones. `canSend` equivale a no tener problemas. Las opciones no viajan en el POST.

## Recibo de formulario

- **Recibo de formulario.** `parseFormOutgoing` exige Flow, `origin` Conversation, sin explicación ni respuestas rápidas, el mismo `requestId`, definición y versión, y operador igual al actor. Si la apertura no se editó, el cuerpo debe ser un texto no blanco (la predeterminada del servidor, sin compararla con la vista previa); si se editó, igual a su `trim`. `recoveryPath` es nulo o la ruta propia `outgoing/{requestId}`; el POST lo exige. No se sigue `Location` ni URLs del cuerpo. Los avisos FormAction no usan este contrato.

## Sugerencias

- **Sugerencias.** El puntero es `{requestId, sourceMessageId, state}`. Cada estado es coherente: Ready trae propuesta, Sent trae recibo y los demás ninguno; la respuesta debe corresponder a la fuente o pedido consultado. `proposalId` es requerido nullable: `null` es una sugerencia configurada sin atribución de IA. El recibo Sent conserva al operador que lo inició (no se compara con el actor) y una ruta de recuperación propia o nula. GET usa `no-store`; enviar manda sólo `requestId` e `includedFieldIds`. El recibo manual ordinario sigue siendo Conversation con `assistant: null`.

## Respuestas recibidas

- **Respuestas recibidas.** `readFormReply` discrimina por estado. Completed trae `recordId`, número `PREFIJO-dígitos` como texto (sin conversión numérica) y valores históricos tipados (decimal como texto canónico, fecha sin hora, opción con su etiqueta histórica y, si es de catálogo, nombre y detalle; un par value/valueType opcional y cerrado se conserva sin mostrarlo); multiChoice conserva lista ordenada, null para una respuesta omitida y [] explícito; hasta 20 opciones distintas, sin archivos. Una respuesta corregida o anulada después trae `amendment` (`Replaced` o `Voided`), opcional. Los demás estados no traen registro, número ni valores. Archivos: metadatos cerrados (tipo, tamaño, miniatura sólo en fotos), sin URLs ni claves. Sin permiso, los valores se descartan antes de validar: nunca se inspecciona un privado mal formado. Con permiso, un Completed sin valores es una proyección inválida. `formReply` sólo se lee en un `FlowReply` entrante fuera de Access, y el `body` de un `FlowReply` siempre queda nulo.

## Audio

- **Audio.** `Message.audio` es requerido nullable y no existe en salidas. `reasonCode` admite sólo `tooLarge`, nulo o ausencia, sin normalizar. La transcripción es un POST con `AbortSignal`; los bytes usan `api.blob` (`no-store`) y deben ser `audio/ogg` no vacío.

## Agente

- **Agente** (AS1-A y SO71-A). `assistantAgent` lee y guarda el agente de `/api/whatsapp/assistant-agent` con `z.strictObject` y enums cerrados (las seis acciones configurables en `limits.allowedActions`, más `SupportRequest` en casos propios, resultados de prueba y `assistantReply` del chat; tipo de entrada, destino de un botón, estado de cada zona del conocimiento y disponibilidad); un error es `Unsupported assistant agent response.` sin issues ni payload. `supportCase` (`{ when, isActive }`) es opcional y nunca `null`: llega sólo con Soporte instalado. El PUT manda las cuatro pestañas con `expectedRevision`, el idioma original leído y `supportCaseActive` cuando llegó `supportCase`, y recibe el mismo cuerpo del GET. Desde el 2026-12-21 no hay `fallback` («Cualquier otra cosa» se quitó): el GET no lo trae, el PUT no lo manda y una lectura que lo trajera se rechaza; `caseSource` «Fallback» sigue en resultados y en `assistantReply`, y quiere decir «sin caso». Probar es un POST con su `requestId` (202 con el mismo `requestId`, `state: pending` y el plazo opcional `turnTimeoutSeconds`) y el GET de su resultado con `contactId`, que debe ser el del mismo pedido y trae hasta 3 acciones; `test-recipients` busca hasta 20 cuentas vinculadas, con el correo nulo sin `users.read`. `assistantAgentHttpContract` valida la cohorte `whatsappAssistantAgent`.

## Cuerpos reales

- **Cuerpos reales.** `catalogsHttpContract` verifica los veintiocho cuerpos de catálogos, incluido el bloqueo por dato faltante con el nombre del dato en `missingData`, sin opciones ni valores privados. Los consumidores leen las cohortes de `src/test/httpCohort` (formularios, catálogos, avisos, asistente, audio y archivos) sin modificar bytes ni serializar DTOs a mano, y se ejecutan después del export conjunto. Un cuerpo real con proveedor simulado no acredita Meta, el modelo ni la entrega.
