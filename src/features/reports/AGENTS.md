# Reports: la pantalla de cualquier reporte

`/reportes/<clave>` se arma con la ficha que manda el servidor ([reglas](../../../../ArquitecturaBase/docs/features/reportes.md)): solapas, filtros, totales, gráficos, tabla, un registro abierto, «Actualizar» y «Exportar» (RS1-A, [diseño](../../../docs/design/visual-baseline.md#un-reporte-con-solapas--2026-12-24)). Un reporte nuevo no toca el front; cómo se agrega está en la [receta](../../../../ArquitecturaBase/docs/guides/agregar-un-reporte.md).

- `pages/ReportPage.tsx`: la ruta, la dirección y lo que se pide. Lo que se ve sale de la solapa abierta (`tabOf`).
- `components/ReportCharts.tsx`: los gráficos que filtran. `ReportRecordDialog.tsx`: un registro con todos sus datos. `ReportValue.tsx`: cómo se ve un dato en la tabla y en el registro.

## Al modificar

- **No nombra ningún reporte.** Si uno necesita algo que la pantalla no hace, se suma a la ficha para todos o ese reporte lleva su propia pantalla con `ReportExport`.
- La ruta sólo pide sesión: el permiso es el de cada reporte y lo dice el servidor. Un 403, también si llega después, muestra `ForbiddenPage`; un 404 dice que no existe, sin Reintentar.
- La solapa (`tab`), el registro abierto (`record`), los filtros, la búsqueda, el orden y la página viven en la dirección. La primera solapa no se escribe. Cambiar de solapa y abrir un registro suman al historial: atrás vuelve.
- La barra muestra los filtros de su solapa y «Limpiar» saca sólo ésos. El pedido lleva los de todas: el servidor usa en cada una los suyos, también para contar.
- Lo que contestó una solapa no se muestra en otra, salvo cuántos hay en las demás.
- Tocar deja sólo esa opción, aunque hubiera varias. Los gráficos siguen al alcance mientras se vuelve a leer, así la barra tocada no pierde el foco.
- Sin nada a la vista, la falla la dice la tabla. Con los datos a la vista, quedan y la dice el aviso común.
- No se vuelve a leer al volver a la ventana: para eso está «Actualizar», y la banda dice de cuándo son los datos.
- Sin orden propio no se manda ninguno: el servidor usa el de la ficha.
- El menú la lista solo, en su área ([RM1-C](../../../docs/design/visual-baseline.md#reportes-en-el-menú--2026-12-23)): lo lee `ReportMenuShell`, de `app`. No va en `navigation.ts`.

## Referencias

- [El motor de exportar](../../shared/reports/AGENTS.md).
- `pages/*.test.tsx`, con los ejemplos que exporta el servidor, y las escenas de `src/test/visual/reports.spec.ts`.
