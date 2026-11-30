# Pages: rutas de formularios y catálogos

Una página por ruta. Cada una arma el alcance (`FormReadScope`, `CatalogReadScope` o el dueño de respuestas), lee con su hook, decide carga, vacío, error y falta de permiso, y coordina URL, guarda de salida, diálogos y foco. Las rutas se registran en `src/app/routes.tsx` con su `ProtectedRoute` y el ítem del menú lo compone `app`; la página vuelve a comprobar el permiso y, ante un 403, muestra `ForbiddenPage` con su título (el de su sección si el título es un dato, como un formulario o un catálogo).

| Ruta | Página | Permiso | Tablero |
|---|---|---|---|
| `/formularios` | `FormsHomePage`: `FormsPage` con `formtemplates.read`, si no `FormOverviewPage` | templates read OR records read OR decide OR create | A, BA1-A, FU2-A, FU3 |
| `/formularios/nuevo`, `/formularios/:formId` | `FormEditorPage` | read; alta con manage | e1-1, B–D, I1–I3, P1–P3, F1, K6, G1, s2, BA2–BA4, BA6 |
| `/catalogos`, `/catalogos/nuevo`, `/catalogos/:catalogId` | `CatalogsPage`, `CatalogEditorPage` (Filters en `CatalogFiltersEditorPage`) | `formcatalogs.read`; alta con manage | K1–K4, H4 |
| `/formularios/respuestas` | lleva a `/formularios` con su filtro y su búsqueda (`FormOverviewAddress`) | el de la lista | FU4 |
| `/formularios/:formId/respuestas/:recordId?` | `FormResponseWorkspacePage`, planilla y D2 (`nueva`: panel de carga) | entrada read OR decide OR create; valores con read y, sólo lo propio, con create; el panel, create | MF1, T1–T5, D2, s4, CW2-B, CW6-A, CW6-C |
| `/formularios/:formId/respuestas/:recordId/completa` | `FormResponseFullPage` | read OR create (lo propio) | DC0, DC1, CW6-C |
| `/formularios/:formId/cargar` | `FormEntryPage` | `formrecords.create` | CW2-A, CW3–CW5 |
| `/formularios/:formId/respuestas/:recordId/corregir` | redirige con `replace` a `/completa` (se corrige en el lugar) | el de la pantalla completa | VF1-A |
| `/formularios/:formId/pdf` | `FormPdfDesignPage` | `formrules.manage` | G2 |
| `/datos-de-personas` | `PersonDataPage` | `formpersondata.manage`; tabla además `users.read` | CE4-A |
| `/formularios/faltantes` | `MissingFormsPage` | `formtemplates.manage` | H7 |
| `/formularios/documentos/:documentId?` | `ReceivedDocumentsPage` y su panel | `formdocuments.read`; revisar, `formdocuments.review` (el `canReview` del documento) | DOC5-A |
| `/formularios/documentos/armar/:requestId` | `DocumentFormProposalPage` | `formdocuments.read`, `formdocuments.review`, `formtemplates.read` y `formtemplates.manage` | DOC6 |
| `/configuracion/formularios` | `FormSettingsPage` | `settings.manage`, sólo con el módulo | CF1 (RC4-A) |

Cada ruta exige sólo su permiso: respuestas no dependen de leer plantillas ni catálogos, el diseño PDF no lee valores y Formularios que faltan no exige leer plantillas.

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de las páginas](../../../../docs/features/formularios-paginas.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Junto al título va sólo el estado del objeto, nunca «Cambios sin guardar»: Guardar habilitado ya dice que hay cambios y la guarda de salida sigue avisando.
- Los filtros de respuestas y de documentos son privados: viven en su dueño, nunca en la dirección.
- Un 403 retira lo leído; un fallo recuperable conserva lo anterior con Reintentar. La espera de un 429 es el motivo de lo apagado (`DisabledReason`), sin textos en la página.

## Temas

- [Diseñar formularios: listado, editor y ciclo de vida](../../../../docs/features/formularios-paginas.md#diseñar-formularios-listado-editor-y-ciclo-de-vida): `FormsPage` (FU2-A, UD2, SA3-A) y `FormEditorPage`: montaje, guardar, guarda de salida, idiomas, foco de los errores y baja. El editor se monta con la lectura exitosa del montaje actual, y cambiar el idioma del menú no lo reinicia.
- [Catálogos](../../../../docs/features/formularios-paginas.md#catálogos): `CatalogsPage`, `CatalogEditorPage` (Manual, CE1 a CE3) y `CatalogFiltersEditorPage`, con las propuestas del asistente. Un error nuevo del servidor abre su opción y enfoca el primer control marcado.
- [Datos de personas](../../../../docs/features/formularios-paginas.md#datos-de-personas): `PersonDataPage`; los valores, sólo con `users.read` además.
- [Respuestas, aprobación y PDF](../../../../docs/features/formularios-paginas.md#respuestas-aprobación-y-pdf): `FormOverviewPage` (FU3), la planilla y D2 (`FormResponsesPage`, `FormResponseDetailPage`), `FormResponseFullPage`, las solapas «Por aprobar» y «Por resolver» (PL1-A, F2), `FormPdfDesignPage` y `MissingFormsPage`.
- [Carga desde la app](../../../../docs/features/formularios-paginas.md#carga-desde-la-app): `FormEntryPage` (CW2-A), «Enviada» (CW5), lo propio de quien sólo carga (CW6-C) y corregir y anular (VF1-A, CW11-A).
- [Propuestas del asistente en catálogos](../../../../docs/features/formularios-paginas.md#propuestas-del-asistente-en-catálogos): la banda de H4 y la importación de la planilla de una propuesta (IA2, IA4), que se abre sola una vez por carga.
- [Catálogos de otro sistema](../../../../docs/features/formularios-paginas.md#catálogos-de-otro-sistema): un External (CA1) se abre de sólo lectura, con su actualización en `Page.status`.
- [Armar con la IA](../../../../docs/features/formularios-paginas.md#armar-con-la-ia): la entrada IA4 de los listados y de Formularios que faltan.
- [Carpetas](../../../../docs/features/formularios-paginas.md#carpetas): el filtro «Carpeta» de Diseñar formularios y de Catálogos y «Carpetas…» (CM3, CP2-A, AC1-A).
- [Biblioteca](../../../../docs/features/formularios-paginas.md#biblioteca): `FormLibraryPage` (BI1-A).
- [Lectura de documentos](../../../../docs/features/formularios-paginas.md#lectura-de-documentos) y [ubicación y contacto](../../../../docs/features/formularios-paginas.md#ubicación-y-contacto): las zonas del editor (DOC1, W3), sólo donde se completa por WhatsApp.
- [Tablero](../../../../docs/features/formularios-paginas.md#tablero): la pestaña «Tablero» de la planilla (DOC7-A), que carga su código al abrirse.
- [Documentos recibidos](../../../../docs/features/formularios-paginas.md#documentos-recibidos) (`ReceivedDocumentsPage`, DOC5-A) y [armar formulario con la IA](../../../../docs/features/formularios-paginas.md#armar-formulario-con-la-ia) (`DocumentFormProposalPage`, DOC6).
- [Configuración › Formularios](../../../../docs/features/formularios-paginas.md#configuración--formularios): `FormSettingsPage` (CF1, RC4-A).

## Referencias

- [Tests de página y escenas](../../../../docs/features/formularios-paginas.md#pruebas).
- [Premisas de pantallas](../../../../docs/guides/premisas-de-desarrollo.md#modales-y-formularios-con-ruta-propia) y [tableros](../../../../docs/design/formularios-whatsapp.md#los-tableros).
