# Hooks: dueños de lecturas, borradores y operaciones de formularios

Cada hook es dueño de un estado privado: fija su clave de consulta, cuándo se limpia y qué respuestas tardías descarta. Contiene las lecturas y su limpieza (`useFormQueries`, `useCatalogQueries`, `useResponseQueries`, `useApprovalQueries`, `useUnobservedQueryCleanup`), el borrador del formulario (`useFormDraftEditor`), la publicación (`useFormPublicationCheck`, `useFormPublication`), el borrador de catálogos (`useCatalogDraftEditor`) y el espacio de respuestas (`useResponseRouteQuery`, `useResponseWorkspace`, `useResponseWorkflow`, `useResponseDocumentDownloads`, `useRereadSignal`). Las funciones HTTP están en `api/`; la lógica pura que usan (`draftSession`, `editorModel`, `validationPaths`, `catalogDraft`, `catalogItemEdits`, `catalogFilterDraft`, `workflow`) está en la raíz de la feature y sigue esta guía.

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de los hooks](../../../../docs/features/formularios-hooks.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Una lectura nueva declara su clave por dueño (actor, permisos y cultura) y su limpieza; lo privado usa `gcTime: 0` (salvo el menú lateral y sus contadores globales por `owner`, que usan `staleTime: 30_000, gcTime: 60_000` y se retiran al cambiar `owner`).
- Las escrituras no pasan por MutationCache ni se reintentan solas; las que se recuperan por UUID lo congelan con su cuerpo, y sólo una acción explícita las repite. Un resultado de otro dueño, editor o intento se descarta.
- Un 403 retira lo que esa lectura mostró; un 429 espera su `retryAfter`, que la pantalla da como motivo.
- `working` dice qué operación espera, para que sólo su control muestre el aro (LC1-A).

## Temas

- [Lecturas y limpieza](../../../../docs/features/formularios-hooks.md#lecturas-y-limpieza): `formScopeKey`, `catalogScopeKey`, `useResponseScope` (con `ownOnly`, CW6-C), `usePrivateQueryCleanup`, `useUnobservedQueryCleanup` y `useFormOverview`.
- [Borrador del formulario](../../../../docs/features/formularios-hooks.md#borrador-del-formulario): `useFormDraftEditor`, guardar y recuperar por UUID (`beginDraftSave`, `bindResult`, `recover`), la revisión de un 409, `selectionQuestions`, `catalogQuestionSource`, `useRecipientPreview` y `useRecipientMaximum`. El servidor asigna las identidades, que se ligan por `localId`, nunca por etiqueta ni índice.
- [Publicación](../../../../docs/features/formularios-hooks.md#publicación): `useFormPublicationCheck`, `useFormPublication` y `usePublicationProgress` (EP1-A). Sólo el GET del estado se repite solo, según `nextCheckAtUtc`.
- [Catálogos](../../../../docs/features/formularios-hooks.md#catálogos): `useCatalogDraftEditor`, External y «Completar con …» (CA1), `catalogValues` (sin `Number` ni redondeo), páginas y orden, `catalogFields`, `validationPaths`, el idioma (`editorModel`), Filters y los 409.
- [Datos de personas](../../../../docs/features/formularios-hooks.md#datos-de-personas): `usePickerPages` (la búsqueda paginada de la pieza para elegir) y `usePersonData`.
- [Respuestas, aprobaciones y documentos](../../../../docs/features/formularios-hooks.md#respuestas-aprobaciones-y-documentos): `useResponseRouteQuery`, `useResponseWorkspace`, la navegación de D2 y de la pantalla completa, `useResponseWorkflow`, `useResponseDetailState`, `useResponseDocumentDownloads`, `useRereadSignal` y `useApprovalQueries`.
- [Carga desde la app](../../../../docs/features/formularios-hooks.md#carga-desde-la-app): `useFormEntry`, `useFormEntrySubmit` (el `requestId` sigue mientras se reenvían las mismas respuestas), `useEntryEditor` y la corrección (`useEntryCorrectionEditor`).
- [Propuestas de Inicio](../../../../docs/features/formularios-hooks.md#propuestas-de-inicio): `useAssistantProposalCreation` y `useAssistantCatalogImport`.
- [Carpetas](../../../../docs/features/formularios-hooks.md#carpetas): `useFormFolders`, `useListingFolders`, las escrituras de carpetas y `useFormMenu`.
- [Cálculos y biblioteca](../../../../docs/features/formularios-hooks.md#cálculos-y-biblioteca): `useCalculationWords` y `useFormStandardName`.
- [Lectura de documentos](../../../../docs/features/formularios-hooks.md#lectura-de-documentos): `useFormDocumentReading` (DOC1); el borrador nunca guarda un cruce ni lo recibido del chat que quedaron colgando.
- [Tablero](../../../../docs/features/formularios-hooks.md#tablero): `useFormDashboard` (DOC7-A).
- [Documentos recibidos](../../../../docs/features/formularios-hooks.md#documentos-recibidos): `useReceivedDocuments`, `useReceivedDocumentReview` (cambios de formulario por avisos en vivo), `useReceivedDocumentOptions` y `useReceivedDocumentDownload` (DOC5-A, VC1-A).
- [Armar formulario con la IA](../../../../docs/features/formularios-hooks.md#armar-formulario-con-la-ia): `useDocumentFormProposal` con avisos `ai.turn` (DOC6).

## Referencias

- Tests: `useFormDraftEditor.test.tsx`, `useFormPublication.test.ts`, `useFormPublicationCheck.test.ts`, `useCatalogDraftEditor.test.tsx`, `useCatalogQueries.test.tsx`, `useUnobservedQueryCleanup.test.tsx` y, en la raíz, `draftSession.test.ts`, `editorModel.test.ts`, `catalogDraft.test.ts`, `workflow.test.ts`.
- Regla funcional: [guardado y recuperación](../../../../../ArquitecturaBase/docs/features/formularios.md#un-guardado-y-recuperación-exacta) y [publicación](../../../../../ArquitecturaBase/docs/features/formularios.md#aceptación-durable--primer-corte-2b-2026-10-10).
- [Editores privados](../../../../docs/architecture.md#reglas) y [un dueño por hecho](../../../../docs/guides/mensajes-y-estados.md#un-dueño-por-hecho).
