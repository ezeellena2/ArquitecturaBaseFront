# Components: piezas de pantalla de formularios

Tableros con shared/ui; su dueño posee datos y avisos. Las piezas van en la raíz de la carpeta, salvo la tarjeta de las propuestas de Inicio (`assistant/`), el tablero (`dashboard/`) y los documentos recibidos y lo que arma la IA desde ellos (`documents/`).

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de las piezas](../../../../docs/features/formularios-componentes.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Sin leyendas ni notas bajo los controles: la ayuda va en la (i) (`InfoTip`, la prop `help`) y el motivo de un control apagado, en `DisabledReason`. La espera de un 429 también es un motivo, sin texto en el diálogo.
- Lo que trabaja dice su gerundio con el aro (`Button pending`, LC1-A), y lo que vuelve a leer deja lo anterior atenuado e inerte (`refreshing`).
- Todo lo que se elige va en la pieza única para elegir (`Picker`, DS1-A).
- Un texto nombra su idioma sólo si no es el del menú (NI1-A), y el error del otro idioma va bajo el mismo campo (`localizedIssue`).

## Temas

- [Editor y vista previa](../../../../docs/features/formularios-componentes.md#editor-y-vista-previa): `QuestionEditor`, títulos de sección (`SectionTitleEditor`), el bloque de renglones, la pregunta «Ubicación» (`EntryLocationField`), `FormPreview`, `FormAppPreview` y la revisión de un 409 (`DraftReview`). Cambiar el tipo de una guardada crea identidad (`replacesFieldId`); la vista previa usa una sola cultura y no cambia el idioma de la aplicación.
- [Publicación](../../../../docs/features/formularios-componentes.md#publicación): `PublicationCheckDialog` (PU1-A), `PublicationProgress` y `PublicationActions` (EP1-A), `PublicationProblems` y `OfficialFormPreview` (VO1-A). Publicar sigue `canAccept` y usa sólo lo guardado; los diagnósticos van por FieldId/ChoiceId, nunca por índice.
- [Ciclo de vida](../../../../docs/features/formularios-componentes.md#ciclo-de-vida): `FormLifecycleMenu`, `FormDeactivationDialog`, `FormDeletionDialog` y `deprecationMessage`. Baja y reactivación exigen Publish; eliminar, Manage y ninguna respuesta. Tras red o 5xx se relee antes de repetir.
- Catálogos: [el editor](../../../../docs/features/formularios-componentes.md#el-editor-del-catálogo) (`CatalogMetadataFields`, `CatalogManualItemsEditor`, el modal de opciones CO1, el origen externo CA1, acciones, orden, revisión y borrado), [importar](../../../../docs/features/formularios-componentes.md#importar-opciones) (`CatalogImportDialog`, IM1-A a IM3-A), [los campos](../../../../docs/features/formularios-componentes.md#campos-de-las-opciones) (CE1 a CE3), [la pregunta de catálogo](../../../../docs/features/formularios-componentes.md#la-pregunta-de-catálogo) (`CatalogQuestionSelector`, `CatalogQuestionSettings`, listas dependientes y elegir primero por un campo) y [los datos de las personas](../../../../docs/features/formularios-componentes.md#datos-de-las-personas) (CE4). Una opción nueva sale sin confirmar; una guardada se confirma y se borra al guardar.
- [Planilla, filtros y Excel](../../../../docs/features/formularios-componentes.md#planilla-filtros-y-excel): `ResponseWorkspaceProvider`, «Filtros» (`ResponseFiltersMenu`, PL1-A, PL2-A), `ResponseExportDialog` (EX1-A) y `ResponseValue`. El filtro es privado de su dueño y cada cambio se aplica enseguida.
- [Detalle, actividad y aprobación](../../../../docs/features/formularios-componentes.md#detalle-actividad-y-aprobación): `FormPendingApprovals`, el marco D2 (`SidePanelFrame`, de `shared/ui`), `ResponseDetailContent`, `ResponseForm` (VF1-A), `ResponseWorkflowHistory` (VF2-A), `ResponseDocuments` y `ApprovalDecisionPanel`. Hay una sola historia y revisión, y aprobar pide confirmar (AP1-A).
- [Reglas, PDF y sugerencias](../../../../docs/features/formularios-componentes.md#reglas-pdf-y-sugerencias): `FormConditionsEditor`, `FormRulesSection`, `RuleMessageField` (MD1-A), `FormPdfPreview` y `FormSuggestionsSection`. Reglas y sugerencias guardan con su revisión; un 409 abre su revisión arriba del editor.
- [Carga desde la app](../../../../docs/features/formularios-componentes.md#carga-desde-la-app): `FormEntryForm` (CW12, CW16, AR1-A), `EntryCatalogField`, listas dependientes y elegir primero por un campo al cargar, corregir y anular (`FormEntryCorrection`, `VoidResponseDialog`), `FormEntryPanel` y `FormEntrySent`.
- [Propuestas de Inicio](../../../../docs/features/formularios-componentes.md#propuestas-de-inicio): `assistant/FormsProposalCard` (IA1-A, H4, TC1-B a TC3-A).
- [Carpetas](../../../../docs/features/formularios-componentes.md#carpetas): `FolderFilter` y los diálogos de carpetas (CM1 a CM6); `folderFeedback` es el único dueño del fallo de una escritura.
- [Biblioteca, resultados y comprobante](../../../../docs/features/formularios-componentes.md#biblioteca-resultados-y-comprobante): `FormStandardAddDialog` (BI1-A), `ResponseResults` (RE1-A), «¿La emito?» y la zona «Comprobante» (`ResponseIssuance`, EM1-A, NC1-A). El front no tiene textos de un emisor.
- [Motor para documentos](../../../../docs/features/formularios-componentes.md#motor-para-documentos): cálculos (`CalculationSettings`), condiciones (`ConditionSettings`) y preguntas atadas a un estándar (BI1-A, IV2-A).
- [Lectura de documentos](../../../../docs/features/formularios-componentes.md#lectura-de-documentos) (`FormDocumentReadingZone`, DOC1) y [ubicación y contacto](../../../../docs/features/formularios-componentes.md#ubicación-y-contacto) (`FormLocationContactZone`, W3): zonas que se guardan con el borrador.
- [Tablero](../../../../docs/features/formularios-componentes.md#tablero): `ResponseFilterBar` y `dashboard/` (DOC7-A).
- [Documentos recibidos](../../../../docs/features/formularios-componentes.md#documentos-recibidos): `documents/` (DOC5-A), con las filas de una planilla (VC1-A).
- [Armar formulario con la IA](../../../../docs/features/formularios-componentes.md#armar-formulario-con-la-ia): `documents/ReceivedDocumentGroups`, `DocumentFormQuestions` y `DocumentFormSources` (DOC6).

## Referencias

- [Detalle de las piezas por tema](../../../../docs/features/formularios-componentes.md).
- [Tableros](../../../../docs/design/formularios-whatsapp.md).
