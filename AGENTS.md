# ArquitecturaBaseFront: reglas para agentes

La guía canónica de arquitectura, flujo de trabajo y convenciones está en [`docs/architecture.md`](docs/architecture.md). Leela completa antes de modificar código. `CLAUDE.md` importa estas mismas instrucciones.

Para cualquier trabajo visual, de UX o de nuevas pantallas, leé además `docs/design/visual-baseline.md`. Ese documento es el contrato visual versionado compartido por Codex y Claude; el Artifact externo queda registrado allí como procedencia, no como única fuente.

El [estándar aplicado](docs/guides/estandar-visual.md) fija composiciones, variantes y controles. `npm run lint` verifica sus límites automáticamente; un cambio visual también ejecuta `npm run test:visual` y revisa sus capturas. Que una escena pase no prueba que su referencia muestre el cambio: se regeneran con `--update-snapshots=all` todas las que lo muestran ([cómo](docs/guides/estandar-visual.md#actualizar-las-referencias)). Usá el catálogo local como referencia de los componentes reales.

El diseño actual de ArquitecturaBase se conserva: Public Sans, densidad, navegación y formas aprobadas. El usuario eligió el 2026-10-02 únicamente los colores Campo en lugar de Jade, sin cambiar componentes ni medidas. Ajustar una pantalla significa componer y mejorar esas mismas piezas, en todas las áreas; una referencia de Multitenant no autoriza copiar su tema ni rediseñar el caparazón. Formularios, filtros, tablas, íconos, modales, campos, desplegables y tooltips nuevos siguen la biblioteca común.

Antes de desarrollar o modificar una pantalla, leé [`docs/guides/premisas-de-desarrollo.md`](docs/guides/premisas-de-desarrollo.md). Sus reglas de filtros, tablas, formularios, selección, botones, modales, errores y notificaciones valen para toda la plantilla y los proyectos derivados.

Los mensajes tienen un [contrato único](docs/guides/mensajes-y-estados.md), obligatorio en todas las
pantallas públicas y privadas, incluidos formularios y diálogos. Una feature no define su propia
política. La [adopción](docs/plans/2026-09-30-unificacion-mensajes.md) sigue abierta en las recuperaciones:
seguir ese inventario; no declarar una pantalla unificada solo por documentarla o encontrar el texto
en un test. El diseño define canal, dueño y recuperación antes del desarrollo; el cierre requiere
pruebas de ubicación, duplicación y conservación del borrador, además de los checks generales.

Reglas adicionales:

- Antes de programar una pantalla nueva, dibujala como tablero en el Artifact del sistema visual (el enlace está en `docs/design/visual-baseline.md`) con su funcionalidad completa: estados de carga, vacío y error, qué pasa sin permiso, el recorrido de diálogos y qué vive en la URL. Se programa después de una elección explícita del usuario; programar primero y dibujar después no cuenta. El tablero arranca de una plantilla del lienzo y se arma con las piezas de la biblioteca ArquitecturaBase UI (el enlace también está en `visual-baseline.md`), no dibujadas a mano. Todo tablero, pantalla o diálogo nuevo pasa la [lista de chequeo de diseño](docs/design/visual-baseline.md#lista-de-chequeo-de-diseño) antes de mostrarse para elegir y otra vez antes de programarse.
- No copies una maqueta a ciegas: contratos funcionales, permisos, accesibilidad, i18n y manejo de errores del repositorio tienen precedencia.
- Una pantalla resuelve una tarea, con menú por tema y cabecera clara; no acumular ajustes independientes
  en formularios largos. Resultados, errores generales, warning e info usan el único Toaster abajo a la
  derecha; validación junto al campo y decisiones en ConfirmDialog. El detalle está en el contrato de mensajes.
- Las decisiones aprobadas terminan en tokens de `src/index.css`, componentes de `src/shared/ui` y tests; no quedan solamente documentadas.
- Para explorar alternativas con la skill `variant`, acotá cada ronda a una pieza, usá tres variantes sobre un único eje y mantené el laboratorio aislado. No promociones ninguna sin elección explícita del usuario.
- Al promover una variante, integrá solo la elegida y eliminá el selector, el arnés y las descartadas.

## Lectura por carpeta

- Antes de editar, leé los `AGENTS.md` de las carpetas que contienen los archivos afectados, desde la raíz hasta el ámbito local. Leé todas las áreas cuando el cambio atraviesa varias.
- El [mapa de instrucciones](docs/mapa-de-instrucciones.md) explica los ámbitos y qué cubre cada padre. La [receta compartida](../ArquitecturaBase/docs/guides/instrucciones-por-carpeta.md) explica cómo agregar y mantener un par.
- Al crear una feature o mover una responsabilidad, actualizá su guía y el mapa junto al código; las guías complementan la arquitectura y el contrato visual.
- Al auditar documentación o cerrar un desarrollo, seguí la [rutina compartida](../ArquitecturaBase/docs/guides/auditar-documentacion.md): consolidá decisiones en sus fuentes, conservá propuestas y adopción parcial, y retirá planes redundantes con procedencia en Git. El [índice de premisas](../ArquitecturaBase/docs/architecture/premisas-de-la-plantilla.md) enlaza las reglas de ambos repositorios.

## Reglas generales

- Cada cambio sigue la [rutina compartida de revisión y validación](../ArquitecturaBase/docs/guides/validar-un-cambio.md): reutilizar patrones y piezas existentes, justificar responsabilidades nuevas y revisar el diff. La entrega distingue pruebas, revisión y pendientes; una suite verde no acredita por sí sola un diseño coherente. Los avisos del arnés se investigan y registran, sin silenciarlos para obtener verde.
- [Inteligencia artificial](src/features/artificial-intelligence/AGENTS.md) configura/prueba la conexión compartida y edita Información del negocio con permisos propios, independiente de settings/WhatsApp. Metadatos y hechos confirmados en QueryCache; claves y borradores sólo en el editor activo, sin MutationCache, storage ni reintentos automáticos. Fuente funcional en [el backend](../ArquitecturaBase/docs/features/inteligencia-artificial.md).

- Trabajá directo en `main`; no crear ramas ni hacer push sin pedido explícito. Commits chicos, en español, con conventional commits.
- En cada corte, `tsc`, `lint` y los tests de la feature afectada, sin `npm run test:visual` ni la integración del backend. Al terminar una tarea: `tsc`, `lint` y solo los tests que el cambio afecta, con `npx vitest related --run <archivos tocados>`; si cambió una pantalla, sus escenas (`npx playwright test <spec>`), la revisión de capturas y el recorrido en el navegador. Si tocaste la configuración o el arnés de los tests (`vite.config.ts`, `src/test/setup.ts`, `src/test/mocks`, `package.json`), corré `npm run test` entero; si tocaste una pieza compartida (`src/shared/ui`, `src/index.css`), `npm run test:visual` entero. `npm run build` y las suites enteras van en la corrida completa, una vez por día o antes de publicar ([detalle](../ArquitecturaBase/docs/guides/validar-un-cambio.md#verificación-y-cierre), [ADR 0018 del backend](../ArquitecturaBase/docs/decisions/0018-robustez-proporcional-al-efecto.md)). Si levantaste Aspire desde el backend, terminá con `aspire stop`. Con varias sesiones a la vez, lo pesado (`npm run build`, `npm run test` y `test:visual` enteros, Playwright, y `vitest related` cuando tocaste `src/shared`) pasa por el [carril](../ArquitecturaBase/harnesses/carril/README.md): `pwsh -NoProfile -File ../ArquitecturaBase/harnesses/carril/carril.ps1 -- <comando>`.
- El contrato con el backend son sus DTO y los ejemplos de respuesta que exporta para el front: los datos de prueba se validan contra ellos, no contra un documento. El script de exportación los copia al front; no se pasan rutas, hashes ni manifiestos entre chats. Si la corrida completa falla, se corrige, se repite solo lo que falló y lo confirma la corrida completa siguiente: vale la última en verde, sin registrar las intermedias. Los planes se actualizan al cerrar cada paso, con un resumen corto.
- Para formularios por WhatsApp, leé los pendientes del módulo en [`plans/formularios`](../ArquitecturaBase/docs/plans/formularios/README.md): alcance y decisiones ya tomadas, que no se vuelven a preguntar.
- Lo que el plan no fija se resuelve con la opción más simple que cumpla el plan y estas reglas, sin preguntar ni agregar mecanismos por las dudas. Un contrato del backend que todavía no se publicó se ajusta junto con él, sin capas de compatibilidad. No se protege contra datos o casos que no existen.
- El producto es genérico y de ningún rubro: el pedido de un cliente, o un ejemplo, se resuelve con una capacidad general y configurable, nunca con una pantalla o un texto para él; ni los textos, ni los datos de prueba, ni las capturas nombran a un cliente o a sus sistemas ni se escriben para una actividad, y de los clientes se habla sólo para desplegar ([detalle](../ArquitecturaBase/docs/guides/validar-un-cambio.md#antes-de-programar)).
- Una feature nunca importa otra. Lo compartido va en `src/shared`; router y providers, en `src/app`; sesión y guards, en `src/auth`; caparazón, en `src/layouts`.
- TypeScript estricto, textos de i18next en español e inglés (una clave de otro namespace se pide en `useTranslation`, [detalle](docs/architecture.md#reglas)), datos por TanStack Query y `shared/api/httpClient`. Los tokens viven en memoria.
- **Las fechas se muestran siempre con números: `dd/MM/yyyy` en español y `MM/dd/yyyy` en inglés** (`03/11/2026`), nunca con el mes en letras ni con un formato propio de una pantalla. Salen de `formatDateInZone`, `formatDateTimeInZone` o `formatDateOnly` ([regla](docs/design/visual-baseline.md#fechas-sólo-con-números--2026-11-10)).
- **Los números se muestran con el estándar CLDR de la región de cada idioma: es-AR en español (`1.210`, `1.234,5`) y en-US en inglés (`1,210`, `1,234.5`)**, nunca con el idioma de la interfaz directo, que en español no agrupa «1210». Salen de `formatNumber` o `numberFormat` (`shared/lib/numberFormat`), y los de un texto pasan solos por ahí: un texto no lleva formatos y un identificador (código, CUIT, número de comprobante o de documento, teléfono) se pasa como texto. La moneda sigue en `common:money` ([regla](docs/design/visual-baseline.md#números-con-la-región-de-cada-idioma--2026-11-12)).
- Los permisos del front son para la experiencia; el servidor autoriza. Las decisiones visuales se implementan con tokens y UI comunes.
