# Reports: exportar lo que muestra una pantalla

El motor de exportar del front (XP1-A y XP2-A, [diseño](../../../docs/design/visual-baseline.md#exportar-a-excel-y-pdf--2026-12-23)). No conoce ningún reporte: el servidor le dice qué tiene cada uno ([ADR 0055](../../../../ArquitecturaBase/docs/decisions/0055-reportes-declarados-con-una-ficha.md)). Vive en `shared` porque lo usa cualquier feature.

Para sumarlo a una pantalla, en las acciones de su `Page`:

```tsx
{canExport ? <ReportExport report="usuarios" query={{ filters, search, sort }} count={data?.totalCount} many={t("exportMany")}/> : null}
```

- `api.ts`: los tipos del contrato y sus seis pedidos, con la lista que usa el menú. `tabOf` da la solapa que se mira; en una pantalla con solapas, `query.tab` dice cuál se exporta. `reportHttpContract.test.ts` los compara con lo que exporta el servidor.
- `ReportExport.tsx`: el botón. Sin filas queda apagado y dice por qué. El diálogo se baja recién al abrirlo.
- `ReportExportDialog.tsx`: qué se elige, el nombre, la descarga y «Compartir» en el celular.
- `ReportPreview.tsx`: la hoja del PDF con sus páginas y su zoom, o las primeras filas del Excel con sus letras y números.

## Al modificar

- **Nada se calcula ni se escribe acá:** los números, las fechas y los nombres llegan escritos en el idioma de la persona. Así la pantalla, el PDF y el Excel dicen lo mismo.
- Un Excel tiene sólo filas: lo que no lista se dice debajo de su vista previa.
- Lo que el reporte no tiene no se ofrece: sin gráficos no hay «Gráficos», con un solo archivo no hay «Archivo».
- La caja de la vista previa mide lo mismo mientras se arma, si falla y con la hoja. El diálogo no salta.
- Si falla sólo la vista previa, se puede exportar igual. Si el servidor dice que ese archivo no se puede (demasiadas filas, demasiado lento), el botón se apaga con ese motivo.
- La vista previa tiene datos de personas: sale de la memoria al cerrar (`gcTime: 0`).
- «Compartir» sólo aparece donde el navegador acepta un PDF. Si tardó y el teléfono pide otro toque, el archivo ya está y el segundo toque lo entrega.
- El idioma es parte de la clave de cada consulta.

## Referencias

- [La pantalla de un reporte](../../features/reports/AGENTS.md).
- Escenas en `src/test/visual/reports.spec.ts`, con los dos reportes de prueba del servidor (`src/test/fixtures/reports-http`).
