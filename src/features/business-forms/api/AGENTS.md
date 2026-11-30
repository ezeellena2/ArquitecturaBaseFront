# API: contratos HTTP de formularios

Funciones HTTP de la feature y los guards que validan cada respuesta antes de que llegue a un hook. Todo pasa por `shared/api/httpClient`; ningún otro archivo de la feature arma rutas, salvo la exportación a Excel, que usa la descarga común desde `ResponseExportDialog`.

## Al modificar

- Esta guía es el índice: antes de tocar un tema, leé su sección en el [detalle de los contratos](../../../../docs/features/formularios-api.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Cada respuesta pasa por un `z.strictObject` cerrado y un `read` que lanza un error genérico (`UnsupportedFormResponse`, `UnsupportedCatalogResponse` o un `Error` del contrato) sin conservar los issues de zod: pueden contener contenido privado del borrador. Rechaza lo no representable sin descartar traducciones.
- Los identificadores se validan (`formId`, `catalogId`) antes de componer la ruta. Las rutas de recuperación se reconstruyen (`recoveryPath`, `publicationPath`) y se comparan con las del payload; nunca se sigue una URL recibida.
- Además del esquema, el guard comprueba la coherencia que el hook necesita: identidad y revisión esperadas en recibos, baja (`revision === lifecycle.revision`), catálogos guardados (revisión mayor y mapa de identidad exacto para los LocalId nuevos), propuestas y temas faltantes (revisión siguiente y estado esperado).
- Las lecturas privadas que hoy declaran `cache: "no-store"` lo conservan (vista oficial, impacto de baja, respuestas, workflow, aprobaciones, reglas, sugerencias, PDF, faltantes). Las escrituras no reintentan.
- Un contrato nuevo o ampliado se valida primero contra el cuerpo exportado; no se aceptan formas viejas con adaptadores ni se completan valores ausentes.

## Temas

- [Familias](../../../../docs/features/formularios-api.md#familias): qué cubre cada archivo: `forms.ts` (con `response.ts`), `library.ts`, `catalogs.ts` (con `catalogResponse.ts`), `overview.ts`, `responses.ts`, `rules.ts`, `pdf.ts`, `formSettings.ts`, `workflow.ts`, `approvals.ts`, `suggestions.ts` y `missingRequests.ts`, más lo de «Sólo en la app» y «Ubicación y contacto».
- [Formularios y publicación](../../../../docs/features/formularios-api.md#formularios-y-publicación): el detalle, la definición guardada, la proyección, el chequeo y la vista oficial. Un null de `responseCount` es desconocido, nunca cero.
- [Catálogos](../../../../docs/features/formularios-api.md#catálogos): posiciones, idiomas, tipos y valores, importación, External y «Completar con …», usos de un campo, chequeo de la presentación y el cuerpo de Manual y Filters.
- [Datos de personas](../../../../docs/features/formularios-api.md#datos-de-personas): `personData.ts`, no-store y cancelable, sin MutationCache.
- [Vista previa por persona](../../../../docs/features/formularios-api.md#vista-previa-por-persona): `recipientPreview.ts` y `fetchRecipientMaximum`, con `formtemplates.read`, `formtemplates.manage` y `formcatalogs.read`.
- [Respuestas, reglas, PDF, workflow y faltantes](../../../../docs/features/formularios-api.md#respuestas-reglas-pdf-workflow-y-faltantes): celdas y renglones, anclaje y continuación, documentos por `runId`, bytes de PDF, condiciones y lo compartido por WhatsApp en el historial.
- [Carga desde la app](../../../../docs/features/formularios-api.md#carga-desde-la-app): `entries.ts`: versión activa, opciones, envío multipart, corregir y anular, renglones y elegir primero por un campo.
- [Tests de contrato](../../../../docs/features/formularios-api.md#tests-de-contrato): un `*HttpContract.test.ts` por familia con `httpCohort`; acreditan controller, serializer y guards, no Meta.
- [Propuestas de Inicio](../../../../docs/features/formularios-api.md#propuestas-de-inicio), [carpetas](../../../../docs/features/formularios-api.md#carpetas) (`folders.ts`), [biblioteca y resultado externo](../../../../docs/features/formularios-api.md#biblioteca-y-resultado-externo) (RE1-A), [cómo viene leyendo](../../../../docs/features/formularios-api.md#cómo-viene-leyendo) (`documentReading.ts`), [tablero](../../../../docs/features/formularios-api.md#tablero) (`dashboard.ts`), [documentos recibidos](../../../../docs/features/formularios-api.md#documentos-recibidos) (`receivedDocuments.ts`, VC1-A) y [armar formulario con la IA](../../../../docs/features/formularios-api.md#armar-formulario-con-la-ia) (`documentFormProposals.ts`).

## Referencias

- [Regla funcional](../../../../../ArquitecturaBase/docs/features/formularios.md) y [ciclo de vida](../../../../../ArquitecturaBase/docs/features/formularios.md#dar-de-baja-reactivar-y-eliminar--2026-10-21).
- [Cohortes HTTP](../../../test/httpCohort.ts) y [guía del arnés](../../../test/AGENTS.md).
- Ejemplos: `response.ts` (guard completo), `lifecycleHttpContract.test.ts`, `httpContract.test.ts`, `catalogCurrentHttpContract.test.ts`.
