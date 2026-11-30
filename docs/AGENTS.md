# Docs del front: reglas y diseño

`architecture.md` conserva las reglas canónicas del front; `guides/premisas-de-desarrollo.md`, las premisas de todas las pantallas; `design/visual-baseline.md`, decisiones visuales aprobadas y procedencia; `mapa-de-instrucciones.md`, puntos de entrada por carpeta. `features/` tiene el detalle de las guías de cada feature, y `guides/piezas-compartidas.md`, `guides/arnes-de-pruebas.md` y `guides/escenas-visuales.md`, el de `shared/ui` y del arnés ([documentos de detalle](mapa-de-instrucciones.md#documentos-de-detalle)).

`guides/mensajes-y-estados.md` es el contrato transversal de mensajes; `plans/2026-09-30-unificacion-mensajes.md`
separa diseño, inventario y adopción pendiente. Los resúmenes enlazan el contrato, no duplican ni
redefinen duraciones o canales. Un plan propuesto no se presenta como código implementado.

## Al modificar

- Las fuentes de las [premisas compartidas](../../ArquitecturaBase/docs/architecture/premisas-de-la-plantilla.md) fijan las reglas vigentes; los planes son trabajo pendiente, no otra arquitectura. Un plan cerrado se consolida y se retira según la [rutina de auditoría](../../ArquitecturaBase/docs/guides/auditar-documentacion.md), conservando información única, pendientes y procedencia en Git.
- Una decisión visual se registra junto al cambio de tokens o UI y la biblioteca. Las propuestas sin elección no se convierten en reglas.
- Todo tablero, pantalla o diálogo nuevo pasa la [lista de chequeo de diseño](design/visual-baseline.md#lista-de-chequeo-de-diseño) antes de mostrarse para elegir y otra vez antes de programarse.
- Las guías por carpeta enlazan el detalle y se actualizan cuando cambia una responsabilidad; evitá duplicar todo el contrato visual.
- Un documento de detalle es la continuación de su guía: una sección por tema, que se actualiza con el código; las invariantes que cruzan los temas quedan en la guía.
- Las rutas de archivo dentro de la guía canónica se expresan desde la raíz del repo.

## Referencias

- [Reglas completas del front](architecture.md).
- [Contrato visual versionado](design/visual-baseline.md).
- [Mapa local](mapa-de-instrucciones.md).
- [Receta compartida de mantenimiento](../../ArquitecturaBase/docs/guides/instrucciones-por-carpeta.md).
- [Premisas de desarrollo de pantallas](guides/premisas-de-desarrollo.md).
- [Contrato de mensajes y estados](guides/mensajes-y-estados.md).
- [Plan de unificación del front](plans/2026-09-30-unificacion-mensajes.md).
- [Pendientes compartidos](../../ArquitecturaBase/docs/plans/README.md).
