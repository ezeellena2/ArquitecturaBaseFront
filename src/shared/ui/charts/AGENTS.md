# Charts: piezas de gráfico

Las piezas de un tablero (DOC7-A, [diseño](../../../../docs/design/documentos.md)), sin librería y con los colores de gráfico de
`index.css` (`--chart-1..5`, `--chart-quiet` y `--chart-track`). No conocen contratos ni features: el dueño escribe cada número y
cada fecha (`shared/lib/dateTime`, `typedValue`) y nombra cada pieza.

- `StatCard`: el número con su nombre en gris, al nivel de un título de pantalla, y su detalle en gris (la variación contra el
  período anterior con su signo, o por qué dice «—»); `loading` ocupa su lugar. Con `flush` es una celda de un marco que dibuja el
  borde y las líneas entre sus números (el resumen de Consumo, CO1-B), sin borde ni esquinas propios. Con `onToggle` es un botón que
  filtra por lo que cuenta, y `chosen` lo deja marcado.
- `BarChart`: barras por período desde una sola línea de base, una serie y sin leyenda (la nombra el título de su tarjeta). Un
  balde en cero es una barrita en el tono suave; uno negativo, sin barra y con su cifra sobre la línea de base; uno sin valor
  (null), sin barra y «—». La cifra va sobre la barra sólo si entra en su lugar (cada balde es un contenedor) y el eje nombra
  pocas fechas, enteras y con números, más a medida que la tarjeta crece: la primera y la última, debajo de su barra mientras
  entran en su lugar y contra el borde cuando no. Hasta 24 baldes (dos años de meses) van todos o a pasos parejos, contando desde el
  último: uno que falta en el medio se lee como un hueco. Un nombre que no es una fecha («Vencido») siempre va, en dos renglones si hace
  falta, y las fechas de al lado le dejan lugar. Cada balde dice su período y su valor al pasar el mouse y al lector de pantalla.
- `BarList`: el reparto de una pregunta, un renglón por opción con su nombre, su barra contra la más larga y «38 · 31%», con una
  línea entre renglones; donde no entra, la barra baja debajo del nombre. Al costado, todas las barras empiezan y terminan en el
  mismo lugar, por largo que sea cada número. `tone` es el color de la barra (lo que queda, en gris; un
  estado, el de su rol): el color nunca dice algo solo.
- Las dos se tocan para filtrar con `onToggle` (RS1-A, [diseño](../../../../docs/design/visual-baseline.md#un-reporte-con-solapas--2026-12-24)):
  cada barra es un botón, `chosen` dice las elegidas y las demás quedan al 35 %. `marked` es la parte que resalta, en rojo y rayado
  (`bg-chart-marked`), que también dice el lector; con `fill` ocupan el alto de su tarjeta al lado de una más alta.
- `ChartLegend`: qué es cada color cuando una parte resalta, en `actions` de su `Surface`. `ChartSkeleton`: el lugar de un gráfico la primera vez.
- Las dos tienen su gemela en tabla (`asTable`, «Ver como tabla»): un dato por columna, los números a la derecha, con `DataTable`.
- `ChartRefreshing`: gráficos que vuelven a leer quedan a la vista, atenuados y fuera de alcance, con la línea que corre (LC2-A). Los que se
  tocan van con `reachable`: la barra recién tocada conserva el foco.

## Al modificar

- Barras finas (24 px como mucho, extremo redondeado y base recta, 2 px entre una y otra), sin grilla ni leyenda para una sola
  serie sin nada que resalte, el texto en las tintas del texto y nunca del color de la serie, y todo valor también en la tabla. Un color nuevo es un token.
- Con muchos baldes el espacio entre barras se achica (`columnGap`, un cuarto del ancho como mucho): los 400 que manda el servidor
  entran en un teléfono, la última barra adentro y la última fecha debajo de ella.
- Los valores son números de JSON (el contrato del backend): más allá de unos 15 dígitos significativos el navegador pierde los
  últimos, y la pieza muestra lo que le llegó, ya escrito por su dueño.
- No agregar librerías de gráficos: lo que falta se suma acá, con su ficha en el catálogo (`?scenario=charts`).
- Geometría, cifras que entran y lectura al pasar el mouse se prueban en el navegador (`src/test/visual/charts.spec.ts`).

## Referencias

- [Biblioteca compartida](../AGENTS.md) y [estándar visual](../../../../docs/guides/estandar-visual.md).
- [Tablero de un formulario](../../../features/business-forms/components/AGENTS.md).
