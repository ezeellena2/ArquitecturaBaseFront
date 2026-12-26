# Inteligencia artificial: detalle de la feature

Es el detalle de la guía [`src/features/artificial-intelligence/AGENTS.md`](../../src/features/artificial-intelligence/AGENTS.md). Las subcarpetas (`api`, `assistant`, `components`, `hooks` y `pages`) no tienen guía propia: siguen esa. La guía es el índice: tiene las invariantes que cruzan todos los temas y, por tema, un resumen con el enlace a su sección de acá. Antes de tocar ese código, leé la sección de cada tema que toca el cambio; si cambia una regla, se actualiza acá en el mismo cambio.

## Conexión con el proveedor

- Componer Page con la Surface «Conexión con el proveedor» (una cosa, una zona: IA1-A, 2026-11-08) y, debajo, «Privacidad» (RC1-A, 2026-11-22: los días de Inicio viajan en el PUT de la conexión, con su revisión, y el cuadro tiene como máximo el techo que manda el servidor), con UI compartida y namespace artificialIntelligence es/en. Un renglón por dato, con una línea entre renglones y en el orden en que se completa: proveedor, clave (los modelos se cargan con ella), modelo y disponibilidad. El proveedor (dos fijos) va en un `SegmentedControl` dentro de su `FormField`, del ancho que tenía el desplegable; con una clave, cambiarlo pide confirmar y elegir el que ya está no cambia nada (DS1-A). No importar el bootstrap del laboratorio. Page no muestra estado del borrador. Probar conexión va en la banda de la zona; Reemplazar y Quitar clave (rojo, `destructive-outline`), en el renglón de la clave, que es un grupo con «Configurada»; reemplazar abre «Nueva clave de API» en el mismo renglón, con Cancelar reemplazo al lado; Cargar/Actualizar modelos e Ingresar modelo manualmente, al lado del modelo (`FormField beside`). Consultar, reintentar y elegir van en el encabezado de «Revisión del guardado», cuyo resumen no lleva número de revisión. Sin ai.manage, «Sólo lectura» va junto al título (`Page.status`). Sin leyendas (2026-10-31): por qué no se ve la clave va en la (i) de «Clave de API» y el costo de la prueba en la del título de la zona, sólo con ai.manage; «El proveedor no devolvió modelos.» es el resultado de la consulta (`role="status"`). Cada espera se ve en su botón (`Button pending` y su gerundio): consultar el guardado dice «Consultando…» y reintentarlo «Guardando…», y Guardar sólo lo dice cuando guarda.
- «Límites de uso» muestra el valor efectivo de consultas por usuario en Inicio y el máximo diario compartido. Se edita con `ai.manage`, en el mismo borrador, PUT y revisión de la conexión. Se guarda un entero de 1 a `installationDailyQuota`. Restaurar muestra `defaultHomeDailyQuota` y envía `homeDailyQuota: null` al guardar. El indicador `usesDefaultHomeDailyQuota` distingue un número fijado explícitamente de uno heredado aunque coincidan. LU1-A, elegida el 2026-12-26 y todavía sin programar, suma a esta zona los otros topes: [límites de uso](../design/limites-de-uso-ia.md).
- Para conexión, catálogo y prueba, QueryCache sólo guarda metadatos. Las operaciones con claves son funciones asíncronas del editor, sin MutationCache ni reintentos automáticos; nunca URL, storage, logs o serialización del borrador para diagnóstico. El historial del asistente usa el caché privado confirmado descrito abajo.
- La clave candidata se conserva ante errores y se limpia al confirmar, descartar, cambiar proveedor, perder permisos o desmontar. Abort no demuestra rollback ni evita cobro.
- Una clave guardada que el servidor no puede descifrar (409 `Ai.Connection.CredentialUnavailable`, I7) es el error de la clave: «No pudimos leer la clave guardada: reemplazala.» va debajo de «Configurada», sin Toaster, y «Reemplazar clave» pasa a la variante principal, descripta por ese texto; reemplazarla lo retira.
- Modelos se consultan con la guardada al entrar o explícitamente con la candidata. Lista sólo en el editor; cambiar proveedor/clave/revisión cancela e invalida, ignorando respuestas tardías. No elegir por defecto ni borrar un modelo fuera de lista. El de la lista va en la pieza para elegir (`Picker`, DS1-A): «Elegí un modelo» mientras no hay ninguno, el nombre y, en gris, el ID, y el guardado que la lista no trae va primero con «Fuera de la lista»; alternativa Input manual (autocomplete off/nombre técnico). Un catálogo no acredita compatibilidad ni cuota: la prueba usa el modelo elegido. Clave candidata usa new-password/nombre técnico; sin configurar ambos vacíos. Verificar también el gestor de contraseñas real.
- Guardado incierto congela cuerpo/UUID. Consultar comprobante propio; 404 no prueba fallo, reintento explícito idéntico. Conflicto exige relectura/revisión. No enviar una clave candidata a otro proveedor al rebasar. La pantalla dice «Guardado por revisar» en su encabezado y no lo repite debajo (EP1-A, 2026-11-06): «Revisar guardado» y «Reintentar el mismo guardado» van en el encabezado, y la explicación es el motivo de «Guardar» apagado; la revisión de un conflicto conserva su superficie.
- **Proveedor y modelo por instalación (ADR 0046 del backend, PM1-B elegida el 2026-12-12, [tablero](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ#artboard-PM1-B-ProveedorYModelo)):** siete proveedores en el `Picker` (Model Studio con «Modelos Qwen» y el compatible con «Una URL HTTPS propia» en gris). Model Studio pide «Región» (`Picker` con las regiones que manda el servidor) y el compatible «Dirección del servicio» (URL), en un renglón entre el proveedor y la clave; la clave guardada vale para su destino: cambiar la región o la URL pide la clave de nuevo en su renglón. El catálogo viaja con el destino; `catalogAvailable: false` es el resultado «El proveedor no publica la lista de modelos: escribí el identificador.» (`role="status"`) y el modelo se escribe a mano. Cada modelo de la lista dice en gris su ID y, si el proveedor lo informa, si genera texto.
- **OpenRouter.** Al elegirlo se consulta el catálogo público con la revisión del editor y sin clave. Se puede buscar por nombre o ID, ver si declara texto y herramientas e ingresar un ID a mano. Escribir la clave de inferencia del espacio conserva la lista. Cambiar el borrador no modifica la conexión vigente. La prueba usa la conexión guardada.
- **Comparador automático al elegir el modelo.** Debajo de Modelo, tanto en la lista como en la entrada manual, `ModelCostEstimate` consulta `GET /api/ai/connection/workload` (`ai.read`) y compara automáticamente el modelo configurado con el seleccionado —incluso si nunca se utilizó— aplicando las tarifas oficiales vigentes del catálogo del proveedor o del catálogo público cacheado de OpenRouter (`modelCostComparison`) sobre el exacto mismo volumen histórico de la instalación (preferentemente el último mes calendario completo con actividad reciente, contando los días sin consultas, o los días completos disponibles indicando que la muestra es limitada). Encima de la tabla muestra el promedio de consultas diarias y la proyección mensual a 30 días (y en la `(i)` el desglose de tokens de entrada, salida, caché y llamadas a la API por consulta, sin confundir una consulta del usuario con varias llamadas al proveedor). La tabla compacta muestra Modelo, Costo estimado por consulta, Costo estimado diario, Costo estimado mensual (30 días) y Ahorro o incremento. Si faltan tarifas oficiales o datos históricos suficientes muestra «Sin datos suficientes» (`role="status"`), sin inventar importes cero, sin precios manuales y sin llamadas de inferencia.
- **La prueba tiene su zona** («Prueba de la conexión», PM1-B): usa la configuración guardada (`POST /api/ai/connection/checks` con un `requestId` por intento), así que con cambios sin guardar, o sin modelo y clave guardados, «Probar» se apaga con su motivo; el costo va en la (i) del título. Muestra la última prueba de la revisión guardada en una tabla de tres pasos (Aprobado, Falló, No se probó) y debajo la fecha y los tokens, o por qué falló (`role="alert"`). Si el modelo llamó a la herramienta y después contestó el resultado con texto o con datos que no se pudieron leer, el motivo es una respuesta inesperada que pide volver a probar, nunca que el modelo no admite herramientas (AB-330). Una respuesta que no llega no se repite: «Consultar resultado» la lee por su `requestId` y, hasta entonces, «Probar» se apaga. Guardar otra revisión deja atrás el resultado. Las esperas de Cargar modelos y Probar conexión son el motivo del botón deshabilitado (`DisabledReason`), sin textos al lado. Mensajes y acciones siguen el contrato compartido.

## Información del negocio

- Información del negocio usa cinco Surface (desde xl, Ubicación, Servicios y Preguntas a la izquierda y el horario a la derecha; más angosto, una debajo de la otra: IN1-C, 2026-11-22) y businessInformation es/en; conserva textos anteriores para revisión y agrega ubicación, horarios/fechas especiales y FAQ tipadas. Nombre y al menos un hecho confirmado; preguntas sin respuesta no cuentan. Conflicto combina grupos atómicos (ubicación, horario, FAQ) y se revisa lado a lado (`ComparisonTable` con `businessReviewGroups`, LR2-A, 2026-11-03): cada dato que cambió una vez, sólo los días, fechas, partes de la ubicación y respuestas distintos; incertidumbre congela cuerpo/UUID hasta recuperar comprobante o repetir explícitamente el pedido idéntico. Hechos confirmados en QueryCache de sesión, borrador sólo en editor. Nunca llamar LLM desde este formulario. Page muestra solo «Sólo lectura» o «Guardado por revisar», sin estado del borrador; revisar, reintentar y elegir van en el encabezado de la superficie de recuperación, y revisar dice «Revisando…» y reintentar «Guardando…» en su propio botón, no en Guardar. Sin leyendas (2026-10-31): el aviso de datos sensibles va en la (i) de «Datos del negocio», el alcance de la zona en la de «Zona horaria del horario», qué hacer con un texto anterior en la de su etiqueta y qué pasa con una pregunta sin respuesta junto a «Sin respuesta». Se valida al intentar guardar y, después del primer intento fallido, en vivo: abrir un día no marca su franja vacía. El horario se lee en dos tablas (la semana: Día · Horario · lápiz; las fechas especiales: Fecha · Horario · lápiz y tacho, y sin ninguna no hay tabla ni texto) y un día se edita en el mismo diálogo que una fecha especial («Horario del lunes», IN2): «Listo» valida sólo ese día y lo que cruza de un día al otro queda para Guardar, debajo de la semana. Confirmar una fecha especial («Agregar fecha» al crearla, «Listo» al editarla) queda habilitado y, al tocarlo, valida solo lo que trae la fecha (vacía, sus franjas, repetida o superpuesta con el día vecino); un error que el horario ya tenía sin ella, como un día semanal incompleto, queda para Guardar. Con 20 preguntas, «Agregar una pregunta predefinida» y «Escribir otra pregunta» se apagan con «Podés agregar hasta 20 preguntas.» como motivo (`DisabledReason`), y con 32 fechas, «Agregar fecha especial», con «Podés agregar hasta 32 fechas especiales.». «Agregar franja» va siempre debajo de las franjas del día (también en la fecha especial), con la misma forma, y con cuatro se apaga con «Podés agregar hasta 4 franjas.»; la papelera aparece en cada franja sólo cuando hay más de una. Mientras el editor está bloqueado (`locked`) estos botones sólo se apagan. El estado de un día o de una fecha especial (cuatro opciones fijas) va en la pieza para elegir (`Picker`, DS1-A, 2026-11-22), nombrado «Atención» bajo el título de su diálogo; elegir el que ya tiene no cambia nada. Cada hora va en la pieza para elegir (`Picker`), con «Elegir» de `placeholder` y el buscador, y la zona del horario, en la pieza con la lista única de `timeZoneOptions`, que conserva la elegida y `UTC` (DS1-A). «Dónde atendés» (cuatro opciones fijas de textos largos) va en la pieza para elegir desde el 2026-11-22, como «Agregar una pregunta predefinida», que dice «Elegí una pregunta», agrega la elegida y no ofrece las ya agregadas.

## Ubicación

- Ubicación usa Autocomplete compartido y BusinessPlaceSearch, sólo con `place-search` en `installedFeatures` (la instalación tiene la clave de Google, I7; sin él la dirección queda manual y no se busca): POST autenticado a Places por la API, espera 400 ms/mínimo 3 caracteres, abort/ignorancia de respuestas superadas y cooldown sin retries. La espera de un 429 es el motivo del buscador apagado (`DisabledReason`); la línea de estado dice sólo el resultado (buscando, sin lugares o el lugar elegido). Etiquetas sólo en memoria, fuera de QueryCache/MutationCache/storage; excepción para no cachear contenido Google. Guardar sólo PlaceId y datos manuales. Dirección editada elimina selección; URL derivada nunca entra en PUT. Puntos antiguos legibles, sin modal de coordenadas. Atribución Google Maps y errores en Toaster único. [Configuración](../../../ArquitecturaBase/docs/guides/configurar-google-places.md).

## Inicio autenticado con consultas

La composición vive en app/AuthenticatedHome; assistant sólo se monta con installedFeatures y ai.assistant.use.
ExternalStoreRuntime adapta turnos confirmados en QueryCache; PostgreSQL es autoridad. Sin edición/regeneración
implícita, Markdown, transporte propio ni herramientas en navegador. El borrador/pedido congelado permanecen
en el editor, fuera de MutationCache/storage/URL. Las lecturas no generan. Una aceptación incierta conserva
UUID/body; 404 no prueba rollback y sólo la acción explícita repite el body idéntico. Cancelar/eliminar usan
la confirmación durable; navegación no cancela por desmontaje. Contenido blocked se retira del cache.
Todos los textos usan assistant es/en y fechas el perfil/formatters comunes; cooldown usa useCountdown. La espera de
un 429 de cuota (`Ai.Assistant.QuotaExceeded`, de consultas o de lecturas) no cuenta segundos: dice la hora en que se renueva,
la medianoche del negocio calculada desde `retryAfter`, con `formatTimeInZone` en la zona del perfil (`quotaRenewsAtUtc`).
Al enviar un turno, este rechazo conserva la pregunta y permite reintentar a mano si cambió la cuota. El aviso vence solo, sin sondeos ni reenvío automático. Los demás 429 y las subidas de audio y documentos conservan su espera.
La UI compartida está en shared/ui/assistant. Las consultas muestran sólo el texto de la respuesta, tanto al recibirlo como al volver al historial. Las evidencias siguen sujetas al control de acceso y nunca se presentan al usuario.
Cada pedido muestra su espera en el control que lo envió (`Button pending` y su gerundio): el aro reemplaza la flecha
de Enviar; «Cancelar consulta», «Consultar estado», «Repetir el mismo pedido», «Reintentar» y «Cargar anteriores»
dicen lo que hacen; «Cancelar y continuar» apaga las otras opciones y el diálogo espera abierto, como la confirmación
de borrado, que se cierra con la respuesta.

El turno, el dictado y el documento hacen un GET inicial si hay que seguir su estado. Después esperan el aviso
`ai.turn` de su `requestId` por la conexión SSE compartida. El primer `ready`, la reanudación, un aviso sin id, una resincronización o la vuelta a
la pestaña releen los pendientes. Un aviso durante la subida queda cubierto por el GET inicial y uno recibido
durante un GET hace que se vuelva a leer si sigue pendiente. El plazo `limits.turnTimeoutSeconds` de bootstrap
programa un único GET de respaldo. Si sigue pendiente, Reintentar vuelve a leer el turno y Enviar vuelve a
consultar el documento o el dictado con el mismo identificador, sin volver a subirlos. El contrato conserva
`pollingAfterSeconds`, pero el cliente no hace lecturas periódicas.

## Contrato del asistente

api/assistant valida cada respuesta con zod y deriva sus tipos con z.infer. Las respuestas, a diferencia del resto del
front, no usan zod estricto: sus objetos son `z.object` y descartan los campos que no conocen, así una pestaña de Inicio
abierta sigue leyendo cuando se despliega un backend que suma uno (I11, 2026-11-14). Un tipo distinto, un campo que falta
o un valor fuera de un enum lanza «Invalid assistant contract.»: un valor nuevo (un estado, una etapa) lo escribe el
backend un despliegue después del que ya lo lee, la regla de versiones de su despliegue. Lo estricto queda en
assistantHttpContract, que compara cada lectura con su cuerpo exportado entero (un campo que el cliente descartaría no
pasa). state (pending, running, completed, failed, uncertain, canceled, expired) y
stage viajan en minúsculas como el DTO, y las comparaciones usan la unión AssistantState. usage, stage (nunca null),
cancelRequestedAtUtc y configurationDestination son requeridos. El contrato son el DTO y los ejemplos exportados
en test/fixtures/ai-assistant-http; los dobles de comportamiento no lo acreditan. assistantHttpContract lee esos
cuerpos intactos con httpCohort("aiAssistant") por el cliente, MSW y los adaptadores del modelo: pending activo,
completed con respuesta y canceled con un intento nuevo, y el texto es/en de cada estado; y los seis con un campo de más
en cada objeto, que el cliente lee sin él y la comparación con el cuerpo rechaza.

## Audio de Inicio

Audio de Inicio (IA4): con `bootstrap.audio` y un navegador que graba, el micrófono abre la grabación de
`useAudioRecorder` (tope de 1.000.000 bytes). Al mandar, `useAssistantDictation` sube el audio por `api.upload` con su
propio `requestId`, sigue la normalización con `useLiveOperation` y recién entonces `actions.submit` manda el turno con
`audioRequestId` y el texto opcional; el mismo audio conserva su pedido en un reintento y, si el servidor no lo entendió,
dice el motivo debajo del editor y el próximo intento usa otro; un 409 `RequestReused` al subirlo (el servidor tiene otra grabación con ese pedido) también, como un documento (B2). Otro 409, como `UnknownVersion` (una versión más nueva selló la normalización, I4), dice su motivo y conserva el pedido. El hilo muestra el audio del turno (`AssistantTurnAudio`:
«Escuchar» baja la grabación por `audio/{id}/file`) y la transcripción en gris; un turno dictado sin texto también es un
mensaje de la persona. Una grabación sin mandar cuenta como borrador para la guarda de salida.

## Planillas de Inicio

Planillas de Inicio (Etapa 2): con `bootstrap.attachments` el editor suma el clip, para un `.xlsx` o un `.csv` por mensaje;
el elegido se ve con su nombre, su tipo y su tamaño y se quita con la X. Antes de mandar, `attachmentProblem` frena un Excel
viejo, uno con macros, otro tipo o más de 10 MB, y el motivo queda debajo del editor mientras esté el archivo. Al mandar va
primero la normalización del audio, si hay, y después `assistantApi.submitFile` (multipart a `file-turns` por `api.upload`,
con los campos que tiene el turno); la flecha dice cuánto subió («Enviando… 40%») y repetir el mismo pedido manda el mismo
archivo. Un 400 en `file` deja el texto del servidor debajo del editor con el archivo, que no se vuelve a mandar hasta
quitarlo o cambiarlo; el 403 `Ai.Assistant.AttachmentForbidden` muestra ahí su remedio y relee el bootstrap, sin cerrar
Inicio; lo demás sigue el contrato común. El mensaje muestra el archivo con sus filas (`turn.attachment`) junto a lo escrito
y lo dicho, y un archivo elegido cuenta como borrador para la guarda de salida. Una sugerencia del módulo con `attach` se
ofrece sólo con `attachments`, escribe su pedido y abre el selector; `proposalNeighbors` agrupa por `replacementGroup` o, sin
él, por capacidad.

## Documentos de Inicio

Documentos de Inicio (Etapa 3): el clip toma lo que el bootstrap dice de esa persona (`attachmentKinds`: `attachments`,
planillas; `documents`, un Word; `documentReading`, además fotos y PDF), y su nombre («Adjuntar una planilla» o «Adjuntar un
archivo») y su `accept` lo siguen. `attachmentProblem` frena por la extensión un Word viejo o con macros (que pide guardarlo en
PDF sólo si el clip lo toma), un tipo que el clip no toma (con la lista de los que sí) o más de 10 MB (con el peso redondeado
hacia arriba, `roundUpToTenthOfMegabyte`). Una foto o un PDF se lee antes del turno con `useAssistantDocument`, como el audio:
sube por `api.upload` con su propio `requestId` («Enviando… 40%»), sigue la lectura con `useLiveOperation` («Leyendo el
documento…» en la flecha, con las sugerencias y las conversaciones apagadas) y `actions.submit` manda el turno con
`documentRequestId`, después del audio si hay. El mismo archivo conserva su pedido: una subida incierta se repite con él, una que
llegó sólo vuelve a consultar la lectura (sin subirlo, también tras un 409 `UnknownVersion` al subirlo, I4; uno que el servidor ya no conoce se sube otra vez con el mismo pedido) y uno
ya leído no se vuelve a pedir; un audio ya oído tampoco se vuelve a subir. Los avisos de una subida incierta o de una consulta que
falló dicen qué hacer («Tocá Enviar…»). Una lectura fallida deja su motivo debajo del editor y el próximo intento usa otro pedido.
Un 400 en `file` o el 403 `AttachmentDocumentForbidden` quedan con el archivo, como en la Etapa 2, y
`AttachmentDocumentUnavailable` relee el bootstrap. Un 429 al subir un audio o un documento arranca la espera común
(`actions.startCooldown`). Un 409 `Ai.Assistant.Expired` del turno que nombra un audio o un documento (un borrador de más de un
día o una conversación borrada) olvida esos pedidos (`onSourceExpired` y `forget`): el próximo envío los vuelve a subir (I2). La aceptación del turno, también la que confirman «Consultar estado» o «Repetir el mismo pedido», saca
del editor el archivo y el audio que llevó (`onAccepted` recibe el envío). Salir confirmando que se descarta el borrador saca el
archivo y el audio y corta la normalización y la lectura (`cancel`); `sendMedia` vuelve a mirar después de cada espera que el
envío no se haya retirado, así nada llega a la conversación que se dejó. Un Word va por `submitFile`. El mensaje dice «PDF ·
2 páginas · 412 KB», «Foto · 1,2 MB» o «Word · 24 KB».

## Conversaciones

El panel interno usa useAssistantConversationList con usePagination/QueryCache privado (cuenta, idioma y revisión de permisos), 20 filas por defecto y GET acotados. conversationGroups recibe ahora UTC y zona del perfil; se recalcula al abrir/reanudar, sin timer paralelo. RuntimeProvider aísla la API experimental de threadList fijada en 0.15.23; callbacks sólo piden la navegación autorizada de AiAssistantPage. Nueva conversación no escribe hasta la aceptación; list/detail son autoridad de títulos. El borrado confirmado retira título y turnos del caché y luego invalida la página. Una conversación que ya no existe (otra pestaña la borró, o la purga cuando venció todo, I3) responde 404 `Ai.Assistant.NotFound`: si lo da su GET o el de sus turnos, la página dice «Esta conversación ya no existe» con «Nueva conversación», sin «Reintentar», y el panel vuelve a leer la lista; borrarla se toma como borrada, sin error; y un envío a ella pasa el borrador entero (texto, archivo y audio) a una conversación nueva, con un aviso, para mandarlo otra vez. Una conversación `unavailable` (el servidor no pudo descifrar su primer turno, que la nombra, I8) llega con el título genérico y no se bloquea: sus turnos se cargan, un turno `unavailable` queda fuera del hilo como uno vencido, el compositor sigue habilitado y «No pudimos leer el contenido de esta conversación. Podés eliminarla desde Conversaciones.» aparece sólo si ningún turno cargado se puede leer; se borra desde el panel.

## Propuestas

Propuestas (IA1-A): el turno trae `proposal` sólo si cerró con una (Id, capacidad, versión y el contenido del dueño, que esta feature no lee). ConfirmedMessage muestra, debajo del texto, la tarjeta del módulo que la acepta por `AssistantProposalContext`, con la anterior de la misma capacidad y si una posterior la reemplazó (`proposalNeighbors`: por ordinal y sólo turnos completos; un catálogo pedido después de un formulario no lo reemplaza). Con una propuesta en el hilo, el editor dice «Pedí un cambio o hacé otra consulta…». Sin el módulo instalado, la respuesta se lee sola.

## Pedido empezado en otra pantalla

Un pedido empezado en otra pantalla («Armar con la IA», IA4) llega en el estado de la navegación (`readAssistantDraft`), nunca en la URL: una conversación nueva lo deja en el editor sin mandarlo, y una conversación abierta lo ignora. Las sugerencias del módulo (`suggestions`) van antes que las del motor y dejan en el editor su pedido empezado (`draft`); `placeholder` cambia el texto del editor vacío, y con una propuesta en el hilo manda el de pedir un cambio.
