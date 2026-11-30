# Formularios: diseño, publicación, catálogos y respuestas

Área independiente de WhatsApp e IA. Diseña formularios en el idioma del menú, con la traducción opcional al otro, y los publica, administra su ciclo de vida y los catálogos, y muestra respuestas, aprobaciones, reglas, PDF, sugerencias y formularios que faltan. Enviar desde el chat y mostrar la respuesta en la conversación pertenece a WhatsApp, que no importa esta feature.

Lectura obligatoria: la [regla funcional del backend](../../../../ArquitecturaBase/docs/features/formularios.md), los [tableros elegidos](../../../docs/design/formularios-whatsapp.md), los de la [carga desde la app](../../../docs/design/carga-desde-la-app.md) y los [pendientes del módulo](../../../../ArquitecturaBase/docs/plans/formularios/README.md). Los DTO, el OpenAPI y los ejemplos HTTP exportados fijan el contrato.

- [`api/`](api/AGENTS.md): clientes HTTP y guards zod por familia, con los tests que consumen los cuerpos exportados.
- [`hooks/`](hooks/AGENTS.md): dueños de lecturas, borradores en memoria, publicación, workflow, navegación del panel y descargas.
- [`components/`](components/AGENTS.md): piezas de pantalla por tema, compuestas con `shared/ui`.
- [`pages/`](pages/AGENTS.md): una página por ruta de `/formularios` y `/catalogos`; coordinan permisos, URL, guardas y diálogos.
- Raíz: lógica pura con su test al lado. La del borrador, los catálogos y la carga la explica `hooks`; la de respuestas, reglas, sugerencias, PDF y aprobaciones, `components` ([qué archivo va con cuál](../../../docs/features/formularios-area.md#la-raíz)); las demás, la sección de abajo.

## Al modificar

- Esta guía es el índice: antes de tocar un tema de la raíz, leé su sección en el [detalle del área](../../../docs/features/formularios-area.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- No importes otra feature: `app` compone rutas y el enlace MF1 y su contador diferido (`app/FormOverviewCount` usa hooks de acá) y lo común sube a `shared`.
- Cada pantalla exige sólo sus permisos (tabla en `pages`); ninguno implica otro. Las capacidades del servidor (`canSave`, `canPublish`, `canPreview`, `canDeactivate`, `canDelete`, `canDecide`…) mandan: el front no las deduce.
- Las claves de consulta separan actor, permisos y cultura, además del formulario o catálogo. Cambiar de dueño cancela y retira lo privado; un 403 retira lo que esa lectura mostró, no alcanza con ocultarlo.
- Borradores, cuerpos y UUID congelados, tickets, URL efímeras, filtros privados y blobs viven en su dueño: nunca en MutationCache, URL, storage ni logs, y sin reintentos automáticos de escritura ([editores privados](../../../docs/architecture.md#reglas)).
- Sólo el borrador del formulario y la publicación se recuperan por UUID; lo demás guarda con revisión, y un 409 de revisión conserva el borrador hasta releer y adoptar ([guardar y recuperar](../../../docs/features/formularios-area.md#guardar-y-recuperar)).
- Lo nuevo se escribe en el idioma del menú, su original y el único obligatorio; el otro es una traducción opcional, sin selector de idioma, autotraducción ni relleno al guardar. Se muestra en el idioma de la pantalla o, si falta, en el original, y un error del otro idioma va bajo el mismo campo, con su idioma (`localizedIssue`). Los editores del formulario y de catálogos conservan el borrador al cambiar el idioma del menú ([idiomas](../../../docs/features/formularios-area.md#idiomas)).
- Un único Toaster y un dueño por hecho ([contrato de mensajes](../../../docs/guides/mensajes-y-estados.md)); la validación va junto al campo.
- Los guards son `strictObject` contra los cuerpos exportados; no se completan fixtures ni se agregan capas de compatibilidad.
- Cada pantalla sigue su tablero (los ids T1, D2, BA1-A… remiten al diseño) y la [correspondencia con `shared/ui`](../../../docs/design/formularios-whatsapp.md#correspondencia-con-sharedui). Una pantalla nueva se dibuja antes ([fundamento visual](../../../docs/design/visual-baseline.md)). Fechas con los formateadores comunes y la zona del perfil.
- TDD en la lógica pura y los hooks. Un cambio de pantalla revisa su escena en `src/test/visual` (`forms*`, `form*`, `catalog*`, `responses*`).

## Lógica de la raíz

Cada tema tiene su sección en el [detalle del área](../../../docs/features/formularios-area.md): propuestas de Inicio (`assistantProposal`, `assistantProposalCapabilities`, `assistantImport`), motor para documentos (`calculations`, con decimales exactos y sin `Number`, `conditions`, `boundQuestions`), lectura de documentos (`documentReading`), ubicación y contacto (`locationContact`), tablero (`dashboard`, `dashboardPeriod`), documentos recibidos (`receivedDocuments`) y armar formulario con la IA (`documentFormProposal`): lo que cada pantalla decide sin el servidor.

## Referencias

- [Arquitectura: formularios](../../../docs/architecture.md#áreas-con-guía-propia) y [premisas de pantallas](../../../docs/guides/premisas-de-desarrollo.md).
- Guías hijas: [api](api/AGENTS.md), [hooks](hooks/AGENTS.md), [components](components/AGENTS.md) y [pages](pages/AGENTS.md).
- [Cohortes HTTP](../../test/httpCohort.ts) y [arnés de pruebas](../../test/AGENTS.md).
