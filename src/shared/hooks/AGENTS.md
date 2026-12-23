# Hooks: comportamiento compartido

Agrupa estado de URL, paginado, filtros, foco, migas, cuenta regresiva y guardas de salida. Comparte coordinación entre pantallas.

## Al modificar

- `useRevisionReview` relee la versión vigente de una configuración, enfoca la comparación y coordina el aviso de reintento. Cada editor conserva su borrador, decide qué combinar y aporta la acción ante pérdida de permisos.

- `useQueryUpdate` es el único escritor de query string; enviá filtro y reset de página en la misma llamada, porque dos cambios en el mismo tick se pisan. Parte de la dirección del router y no de la dibujada, así dos elecciones rápidas no se pierden (AB-447); una lista repite el parámetro.
- `useFilters(claves, varias)` da los filtros de la dirección: los de `varias` son una lista, vacía sin nada, y los demás un valor o `undefined`.
- Su segundo argumento `{ replace: false }` crea una entrada sólo para elecciones de identidad, como conversación; mantiene replace por defecto para listados. `useUnsavedChangesGuard` acepta en sus opciones claves query (`queryKeys`) que implican perder el editor; por defecto sigue bloqueando sólo pathname.
- Listados usan URL como estado y reemplazan historial. El tamaño resuelto de configuración se fija explícitamente en la URL, y se vuelve a fijar si otra navegación del mismo momento (↑ ↓ o × de un panel) lo pisa; otros defaults se omiten. Limpiar filtros conserva orden.
- Ordenar por columnas (OT1-C): `usePagination.toggleSort(campo, tipo)` ordena en el sentido útil del dato y el segundo toque invierte; `setSort` escribe lo elegido en «Ordenar por»; los dos vuelven a la página 1. `defaultSort` es el orden de siempre de la lista cuando es una columna. `useClientSort` ordena una lista entera en el navegador por el `sort` de la URL, con la regla de `shared/lib/sort`.
- Los formularios en ruta propia usan guarda y hoja de migas; conservá `stay` después de `leave` y apagá la guarda mientras se guarda.
- Una guarda con `remountsOnLanguageChange` (la de un editor cuya clave lleva la cultura: hoy, el diseño del PDF) se anota con cambios en un registro del módulo mientras está montada; `hasUnsavedChanges()` dice si alguna perdería lo escrito al cambiar el idioma del menú, que no pasa por el router. Lo consulta el menú de usuario antes de cambiarlo; `useHasUnsavedChanges()` es lo mismo como estado y con él la sincronización del idioma de la cuenta espera. Una pantalla que conserva su borrador con el idioma nuevo (el formulario, los catálogos Manual y de Filtros, roles, configuración, chat, IA) no pasa la opción: no tiene nada que descartar.
- Los diálogos montados al abrir usan `useRestoreFocusOnClose`; probá navegación y teclado, no solo estado interno.
- `useAudioRecorder(maxBytes)` graba una sola vez del micrófono lo que acepta el servidor (WebM o MP4, a 32 kbps) y lo deja en
  el navegador para escucharlo antes de mandarlo; al llegar al tope corta con lo que entró y suelta el micrófono al terminar
  o descartar. `supported` es falso sin `MediaRecorder` o sin un tipo admitido; `denied`, si la persona no da el permiso. No
  sube nada: lo hace el dueño. Se prueba con el doble `FakeMediaRecorder` de `test/mocks/mediaRecorder`.
- `useFileChoice` elige los archivos que viajan con un envío: el selector oculto, pegar y soltar, y el tipo, el tamaño y la cantidad antes de enviar; guarda sólo lo rechazado en la última elección y los archivos son del dueño. Lo dibuja `shared/ui/FileChoice` ([detalle](../../../docs/guides/piezas-compartidas.md#archivos-imágenes-y-audio)).
- `useSettledValue(valor, demora = 300)` da el valor cuando deja de cambiar por esa demora: una búsqueda o un cálculo se pide en la pausa, nunca en cada tecla; mientras cambia, queda el último.
- `useLiveOperation` sigue operaciones privadas fuera de QueryCache. Hace una lectura inicial y espera avisos por id, la apertura o reanudación de SSE, una resincronización o la vuelta a la pestaña. Al vencer el plazo del servidor lee una última vez. Un plazo explícitamente nulo devuelve el control al dueño. El dueño cancela con AbortSignal y decide cómo recuperar un resultado pendiente. `useLiveOperationQuery` hace el seguimiento cuando TanStack Query ya se ocupa de la lectura y de volver a la pestaña.
- `useSidePanelNavigation` mueve ↑ ↓ de `SidePanelFrame`: el vecino en la página y, en su borde, el último o el primero de la página anterior o siguiente (`loadPage`). Una página tardía vale sólo para el mismo contexto (`contextKey`); si el abierto sale de la lista sin cambiar el contexto, `gap` es su último lugar: ↓ va al que ahora lo ocupa y ↑ al anterior. `error` y `retry` repiten el último paso, y la URL la escribe el dueño (`onNavigate`).
- `useCountdown` conserva `initialSeconds` sólo al montar y `seconds`, `isRunning`, `restart` (incluido updater funcional). Calcula contra un deadline monotónico con `performance.now`; el timer sólo recalcula y `visibilitychange` visible recupera el plazo tras suspensión. Limpiá timer/listener al desmontar y verificá StrictMode, reinicio y consumidores de acceso/verificación. Es presentación: el servidor autoriza y define los plazos.
- `useWaitText` escribe una espera para el texto de un botón o un aviso («Reintentá en {{wait}}»): hasta una hora en segundos («45 s») y desde una hora en horas y minutos («22 h 53 min»), con los minutos redondeados para arriba, porque los topes diarios (N7: los del correo y el de WhatsApp) piden esperar hasta un día. La usan los formularios de ingreso, los diálogos del perfil, el reenvío de una invitación y la biblioteca de formularios; un texto nuevo con una espera del servidor pasa por acá, no por `{{seconds}} s`.

## Referencias

- [Listados y formularios](../../../docs/architecture.md).
- [Prueba de actualizaciones atómicas](useFilters.test.tsx).
- [Guarda de formulario](useUnsavedChangesGuard.ts).
- [Reloj controlado y ciclo del temporizador](useCountdown.test.tsx).
- [Regresiones de acceso y verificación](../../test/useCountdownConsumers.test.tsx).

`usePrivateFormFile` coordina bytes autorizados por actor, idioma, respuesta y archivo, con `staleTime: Infinity`, sin refetch automático y señal de cancelación. Sólo se monta bajo valores autorizados; 401/403 quitan la proyección. Las URLs Blob son locales al elemento `PrivateImage` y se revocan al desmontar o cambiar contenido.

`PrivateFormFilesScopeProvider` retiene sólo miniaturas del ámbito explícito de respuestas (actor, cultura, permisos y formulario); cancela y retira todas sus claves al salir o cambiar ese dueño. Sin ámbito, chat conserva `gcTime: 0`; originales y documentos nunca se retienen tras desmontar. `FormRecordFiles` habilita la miniatura al entrar en el viewport mediante IntersectionObserver.

Las lecturas privadas de archivo declaran dueño local del error; el consumidor agrupa el aviso por respuesta. Montar el visor o volver a la pestaña no vuelve a bajar las miniaturas observadas.

`useQueryUpdate` admite pathname junto con los cambios de query para una navegación atómica (anterior/siguiente del detalle). Conserva los parámetros ajenos; sin pathname mantiene el comportamiento compartido de filtros. En ambas variantes conserva el state opaco de la entrada actual: fijar paginado o avanzar entre respuestas no pierde el contexto de regreso. No serializa ese estado en la URL.

`useElementVisibility` informa si un control está en el viewport; `once` conserva la habilitación para bytes ya cargados. En las facetas de respuestas, la visibilidad habilita la lectura de la etiqueta faltante de un valor elegido; la lista de opciones se pide al abrir el `Picker`.

`useBreadcrumbLeaf` permite además el nombre confirmado del padre: una pantalla de detalle puede nombrar su sección sin depender de la página parcial del menú. Ambos nombres se retiran juntos al desmontar.

`userDataSectionContext` es el contrato neutral de una sección opcional de cuenta: componente, estado de guardado y apertura del editor por id, con un aviso opcional (`onClosed`) que app llama una sola vez cuando ese editor se cierra, por guardar o por cancelar, para que quien lo abrió relea lo suyo. No conoce módulos, HTTP ni valores; app aporta la implementación y el diálogo coordina dos guardados independientes.

`assistantProposalContext` es el punto de extensión de las propuestas de Inicio (IA1-A): `accepts` y la tarjeta (`Card`) que app compone, con lazy, por cada módulo instalado. La tarjeta recibe el pedido del turno, la propuesta, la anterior de su grupo y si una posterior del grupo la reemplazó: el módulo agrupa las que se reemplazan entre sí (`replacementGroup`) y, sin eso, cada capacidad es su propio grupo. Sin un módulo, la respuesta se lee sola. No conoce HTTP ni módulos. Un módulo también puede aportar, según los permisos, sugerencias para Inicio vacío (`suggestions`, con el pedido que dejan en el editor; con `attach`, elegirla además abre el selector de archivos, e Inicio la ofrece sólo si la persona puede adjuntar) y el texto del editor vacío (`placeholder`). `assistantDraftState` lleva un pedido empezado hacia Inicio en el estado de la navegación, nunca en la URL; `canAskAssistant` dice si una pantalla puede ofrecer «Armar con la IA» (asistente instalado y `ai.assistant.use`).
