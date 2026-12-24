# UI: biblioteca compartida

Reúne primitivas generadas por shadcn y componentes propios de formularios, tablas, diálogos, navegación y presentación. Toda pantalla usa esta biblioteca y los tokens globales.

## Al modificar

- Esta guía es el índice: antes de tocar una pieza, leé la sección de su tema en el [detalle de las piezas](../../../docs/guides/piezas-compartidas.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- Los archivos en minúscula son generados y se editan lo mínimo; los propios usan PascalCase. Al regenerar, preservá traducciones y tema claro de Dialog y Sonner.
- Usá `Page`, `RowActions`, `ActionTooltip`, `IconButton`, `DisabledReason`, `FilterBar` y campos comunes. No agregar variantes locales de un mismo control.
- La barra de un listado es siempre `FilterBar`: la pantalla declara sus filtros y la pieza dibuja la compu y el celular (AB-447).
- El alta en un listado usa `Fab` en el celular. La tarjeta con lecturas usa `Surface titleVariant="record"`, `DataList` y `RowActions size="touch"`.
- `Picker` es la única forma de elegir de una lista, una o varias opciones (la excepción escrita es el emoji de una carpeta, un formulario o un catálogo, `EmojiDialog`), y una fila de tabla no lleva botones ni enlaces con texto: `RowActions` agrupa sus íconos.
- Conservá Public Sans y las formas actuales al refinar consumidores; desde el 2026-10-02 los colores iniciales son Campo, sin cambios de medidas ni componentes. `icons` es el punto común del set; expone también los dibujos Lucide ya aprobados para el acceso público, sin cambiar su apariencia. El catálogo muestra los campos, selección, modales y tooltips reales.
- Conservá nombre accesible, foco, teclado, portales y ayuda de acciones deshabilitadas. Textos compartidos van en `common`.
- Un cambio visual se contrasta con la biblioteca y el contrato aprobado. Las decisiones nuevas pasan por tablero y elección antes de implementarse.
- Tests consultan por rol y texto; los de i18n y tema evitan regresiones de componentes generados.

## Temas

- [Elegir de una lista](../../../docs/guides/piezas-compartidas.md#elegir-de-una-lista): `Picker` (una o varias, en un campo o en la barra, con búsqueda en el servidor), `SegmentedControl`, `RadioGroupField`, `NativeSelect`, `Autocomplete` y cómo se distingue lo elegido (OE1-A).
- [Ayuda, motivos y tooltips](../../../docs/guides/piezas-compartidas.md#ayuda-motivos-y-tooltips): `ActionTooltip`, `DisabledReason` e `InfoTip` (MA1-A).
- [Zonas, campos y botones](../../../docs/guides/piezas-compartidas.md#zonas-campos-y-botones): `FormField` (`action`, `beside`, el error), `GroupLabel`, estado de `Surface` y acciones móviles de `Surface` y `Page`, `CollapsibleSection` (ZP1-A), `Input` y `Textarea` de sólo lectura y las variantes de `Button`.
- [La barra de un listado](../../../docs/guides/piezas-compartidas.md#la-barra-de-un-listado): `FilterBar`, con `FilterPanel` («Filtros» en la compu), `FilterSheet` («Filtros y orden» en el celular, con `FilterSheetContext`), `SortMenu`, `FilterChip` y `ChoiceSummary`.
- [Tablas y filtros](../../../docs/guides/piezas-compartidas.md#tablas-y-filtros): `RowActions`, `Surface`, el alternado de filas, las líneas entre columnas, `numeric`, `CellText`, el orden por columnas (`DataTable`, OT1-C), `selectedRowKey`, el panel junto a una lista (`SidePanelFrame`, D2) y `WideTable`.
- [Lecturas](../../../docs/guides/piezas-compartidas.md#lecturas): `StepList`, `DataList`, `ComparisonTable` y `AccountRows`.
- [Esperas y carga](../../../docs/guides/piezas-compartidas.md#esperas-y-carga): `pending` de `Button`, `IconButton` y `ConfirmDialog`, `refreshing` de tablas y `DataList`, `PageLoading`, `FormSkeleton` y `KeepHeight`.
- [Cargar filas](../../../docs/guides/piezas-compartidas.md#cargar-filas): `PasteGrid`, `ItemTable` e `ItemCards`.
- [Avisos y estados](../../../docs/guides/piezas-compartidas.md#avisos-y-estados): `Badge`, `Banner` y el único Toaster, con Sonner sólo en `notifications.ts` y `sonner.tsx`.
- [Archivos, imágenes y audio](../../../docs/guides/piezas-compartidas.md#archivos-imágenes-y-audio): `EmbeddedPreview`, `DocumentViewer`, `PhotoViewer` (imagen por Blob o video por URL de reproducción que aporta el consumidor), `PrivateImage`, `FormRecordFiles`, `PrivateAudio`, los archivos que viajan con un envío (`FileChoice`: `ImageThumbnails`, `VideoThumbnail`, `AttachButton` y `FileProblems`, con `useFileChoice`) y las variantes de `DialogContent`. Ninguna pieza conoce una feature, credenciales o rutas.
- [Mensajes del chat](../../../docs/guides/piezas-compartidas.md#mensajes-del-chat): `MessageHistory`, `MessageBubble`, `MessageDateDivider` y `MessageCard`, sin contratos ni WhatsApp.
- [Páginas, menús y pestañas](../../../docs/guides/piezas-compartidas.md#páginas-menús-y-pestañas): `ForbiddenPage` (SP1-B), `ActionsMenu` (AC1-A), `PublicLanding`, `Tabs`, `Emoji`, `EmojiField` y `EmojiDialog` (IW1-B).
- [Apariencia](../../../docs/guides/piezas-compartidas.md#apariencia): `AppearancePreview` y `PieceColors` (ME10).
- [`charts/`](charts/AGENTS.md) reúne las piezas de un tablero (DOC7-A) y de un reporte (RS1-A): `StatCard`, `BarChart`, `BarList`, `ChartLegend`, `ChartSkeleton` y `ChartRefreshing`, con su tabla gemela y su ficha en el catálogo.
- [`assistant/`](assistant/AGENTS.md) reúne las primitivas del asistente de Inicio, sin API, sesión ni features.

## Referencias

- [Biblioteca y decisiones visuales](../../../docs/design/visual-baseline.md).
- [Reglas de componentes y accesibilidad](../../../docs/architecture.md).
- [Compatibilidad de Radix con jsdom](../../test/setup.ts).
- [Premisas de desarrollo de pantallas](../../../docs/guides/premisas-de-desarrollo.md).
- [Contrato de mensajes y estados](../../../docs/guides/mensajes-y-estados.md).
- [Estándar aplicado y catálogo](../../../docs/guides/estandar-visual.md).
