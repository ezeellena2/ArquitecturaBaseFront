# WhatsApp: detalle de los hooks

Es el detalle de la guía [`src/features/whatsapp/hooks/AGENTS.md`](../../src/features/whatsapp/hooks/AGENTS.md). La guía es el índice: tiene las invariantes que cruzan todos los temas y, por tema, un resumen con el enlace a su sección de acá. Antes de tocar ese código, leé la sección de cada tema que toca el cambio; si cambia una regla, se actualiza acá en el mismo cambio.

## Conexión en Configuración

`useWhatsAppConnection` inicia la comprobación cuando el administrador entra a los ajustes ya autorizados. Su consulta lleva el actor en la clave y se retira al salir. La acción vuelve a consultar el mismo GET, y un 429 activa el contador común. Los cambios de foco y la reconexión de red no vuelven a consultar a Meta. El aviso pertenece a la zona y se retira al salir.

## Hilo

- **Hilo.** Sin `whatsapp.read` no se pide nada. La última página se invalida al llegar un aviso en vivo `whatsapp.chat` (cambió la fila de la bandeja) o `whatsapp.thread` (estados de entrega, salidas en cola, formularios o el asistente) para ese `contactId` (y se relee al volver a enfocar o reconectar el stream SSE; un 403 corta la suscripción). Las páginas anteriores usan el cursor de la última y sólo se piden explícitamente.
- **Leído.** Se marca con la ventana visible, al final del historial, sin error y con una secuencia nueva; un fallo no se reintenta solo. No invalida la bandeja: lo leído le llega a este operador (en esta pestaña y en las otras) como `whatsapp.read-state`, que la relee una vez (A2, 2026-12-12).
- **Viewport.** Al final del historial se sigue lo nuevo; al cargar anteriores o cambiar la altura de una burbuja (`preserveViewport`) se ancla el primer mensaje visible, aunque un refresco en vivo agregue mensajes al mismo tiempo.

## Acciones del hilo

- **Acciones del hilo.** Las mutaciones de modo y revisión no reintentan y sólo llevan modo/revisión o el id de la salida, nunca explicaciones capturadas. Su confirmación queda abierta mientras trabajan y se cierra al terminar, también si fallan; un éxito sigue pendiente hasta releer el chat, así el diálogo cerrado no deja ver el estado anterior. El aviso de un envío del asistente ya iniciado sale sólo si el 200 de Manual lo informa. Un error notifica con su texto (incierto con texto propio) y relee el hilo.

## Formulario

- **Formulario: habilitación.** Suma la guarda común de respuesta, los recursos i18n de la cultura del destinatario, un intento pendiente y la elegibilidad: sin cuenta, cuenta inactiva o sin formularios bloquea sólo formularios. `canOpen` se comparte con el reenvío desde el historial.
- **Formulario: listado y preparación.** Claves por actor, contacto, revisión y cultura del destinatario (la preparación agrega selección y cultura de la UI); sin reintentos ni relectura por foco, con dueño local del error. Toda selección espera la preparación: su cultura decide nombre, idioma, botón y apertura predeterminada, y ambos idiomas se cargan sin suspender el chat ni sus borradores. Hasta tenerla válida sólo se bloquea el envío del formulario. Un 409 de preparación es un bloqueo; un 403 en listado, preparación, envío o consulta oculta la metadata y retira las consultas del formulario. La preparación sin observadores se quita al cambiar de selección o desmontar. Otra página o búsqueda del listado conserva la anterior mientras lee (`placeholderData`), sólo dentro del mismo contexto del destinatario; `retryingForms` marca el Reintentar del listado en curso.
- **Formulario: borrador.** Abrir fija cultura y revisión de la cuenta (la cultura del borrador sigue siendo la de la cuenta para las guardas) y la revisión de modo. La apertura predeterminada se escribe sólo si no fue editada (`messageEdited`): genérica al abrir, con el nombre del formulario al elegirlo (en la cultura de la cuenta) y en la cultura de la preparación cuando llega (`formOpening`, 2026-11-07); `messageEdited` alimenta también la guarda de salida: elegir un formulario solo no deja nada sin enviar (O54, 2026-11-24). Un contexto cambiado, formulario retirado, modo, ventana, permiso o pendiente bloquean sin perder texto.
- **Formulario: envío.** El intento se congela antes del POST con funciones asíncronas y refs, fuera de MutationCache, URL, storage y logs. Un resultado incierto o `RequestConflict` conserva el intento y exige Consultar; un 404 de la consulta marca no guardado, reabre el diálogo y habilita Repetir el mismo intento. No hay POST automático. Un error definitivo libera el intento conservando el texto.

## Sugerencia

- **Sugerencia.** El dueño (armado por `ChatThread`) combina actor, conversación, cultura, permisos, revisión de modo, fuente y revisión del destinatario. Cambiarlo reinicia sólo el estado privado con un UUID nuevo, sin remontar el editor ordinario; la disponibilidad de IA no forma parte del dueño. Con puntero se consulta por GET; sin puntero y con permiso de análisis se pide una vez (el servidor deduplica). Una operación a la vez con `AbortController` (`busyAction` dice cuál, para que cada control muestre su progreso, y `searching` cuando se pide o consulta sin el diálogo abierto o está Pending); un resultado tardío de otro dueño se descarta. Enviar congela `requestId` e IDs incluidos; incierto o 409 obliga a consultar antes de repetir. Pending se consulta al llegar `whatsapp.chat` o `whatsapp.thread` para la conversación (el cierre de la operación del asistente es `whatsapp.thread`), una vez por ventana, o con `resync` de SSE, y una falla pausa la lectura automática hasta consulta explícita. Un 403 retira propuesta, intento y diálogo sin tocar la lectura del chat. Nada va a QueryCache, MutationCache, URL ni storage.

## El agente en el chat

- **El agente en el chat** (AS4, 2026-11-12). `useChatThread` junta las líneas de `assistantEvents` de todas las páginas, una vez cada una y en orden (`mergeAssistantEvents`), y las devuelve como `assistantEvents`, vacías sin lectura o ante un 403; no pasan por el gate de valores, porque no llevan valores de respuestas. `useAssistantSuggestion` devuelve `textProposal` además de `proposal` y `toDraft(put)`: con la operación `draft` (una a la vez, como las demás) pone el texto con `put` y descarta la sugerencia por su ruta; un error se trata como el de «No, gracias» y deja consultar.

## Transcripción

- **Transcripción.** En Manual con `whatsapp.read` (sin exigir Send) pide una vez cada audio Pending cargado, sin cuerpo. Pausar la lectura aborta el transporte y conserva las identidades intentadas; sólo un dueño nuevo (actor, conversación, cultura, permisos) las olvida. Un GET del hilo que falla de forma transitoria no cancela un POST en vuelo y un resultado tardío de otro dueño se ignora. Completar no fuerza otro GET local: el aviso en vivo `whatsapp.thread` del hilo observa todos los audios. Un 403 llama a `denyRead`.

## Asistente

- **Asistente.** `useAssistantAgentEditor` tiene el borrador en memoria (sin MutationCache ni URL), valida al guardar y en vivo después del primer intento, y lleva cada 400 a la clave del caso que estaba en ese lugar al mandarlo, así moverlo conserva el problema. `save()` devuelve las claves con problemas para que la página lleve el foco al primero. Un 409 deja revisar lo guardado (`reviewChanges`) y conservar lo editado sobre lo de la otra persona o usar lo guardado; un resultado incierto avisa y conserva el borrador (sin comprobante, ADR 0018: el siguiente guardado da 409 si el primero entró). Un 429 es el motivo de Guardar. `useAssistantAgentTests` manda cada prueba con su `requestId` y lee su resultado cada 1,5 s mientras está pendiente; un POST incierto pasa a leer (un 404 dice que no corrió) y una lectura que falla deja «Consultar de nuevo». Cerrar el panel corta las lecturas y olvida los resultados.
