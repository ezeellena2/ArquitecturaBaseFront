# Reports: la pantalla de cualquier reporte

`/reportes/<clave>` se arma con la ficha que manda el servidor ([reglas](../../../../ArquitecturaBase/docs/features/reportes.md)): filtros, totales, gráficos, tabla y «Exportar». Un reporte nuevo no toca el front; cómo se agrega está en la [receta](../../../../ArquitecturaBase/docs/guides/agregar-un-reporte.md).

## Al modificar

- **No nombra ningún reporte.** Si uno necesita algo que la pantalla no hace, se suma a la ficha para todos o ese reporte lleva su propia pantalla con `ReportExport`.
- La ruta sólo pide sesión: el permiso es el de cada reporte y lo dice el servidor. Un 403, también si llega después, muestra `ForbiddenPage`; un 404 dice que no existe, sin Reintentar.
- Los filtros, la búsqueda, el orden y la página viven en la dirección, con los nombres de la ficha.
- `ReportScreen` se monta de nuevo por reporte e idioma: sus filtros son los de su ficha desde el primer dibujo.
- Sin orden propio no se manda ninguno: el servidor usa el de la ficha.
- Se arma sólo con piezas ya elegidas. Cómo se acomodan entre sí se confirma con el tablero del primer reporte que se prenda.
- El menú la lista solo, en su área ([RM1-C](../../../docs/design/visual-baseline.md#reportes-en-el-menú--2026-12-23)): lo lee `ReportMenuShell`, de `app`. No va en `navigation.ts`.

## Referencias

- [El motor de exportar](../../shared/reports/AGENTS.md).
- `pages/ReportPage.test.tsx`, con los ejemplos que exporta el servidor, y las escenas de `src/test/visual/reports.spec.ts`.
