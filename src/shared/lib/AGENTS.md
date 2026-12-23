# Lib: utilidades puras del front

Contiene formato de fechas por zona, de números y de valores tipados, nombres de países y `cn`. Son mecanismos reutilizables sin lógica de una feature.

## Al modificar

- **Una fecha se muestra siempre con números: `dd/MM/yyyy` en español (`03/11/2026`) y `MM/dd/yyyy` en inglés.** Nunca el mes en letras («3 nov 2026», «Nov 3, 2026»), nunca `dateStyle` ni un formato propio de una pantalla (2026-11-10). Las tres funciones comparten `dayOptions`; con hora, el resto es `HH:mm` (`03/11/2026, 21:00`).
- `formatDateInZone` sirve para fechas, `formatDateTimeInZone` para detalles y `formatTimeInZone` para horas de mensajes. `calendarDateInZone` da identidad de día local para agrupaciones, independiente del idioma. No agregar formateadores locales ni mostrar UTC crudo.
- **Un número se muestra con el estándar CLDR de la región de su idioma: es-AR en español (`1.210`, `1.234,5`) y en-US en inglés (`1,210`, `1,234.5`)** (2026-11-12). `numberFormat` es el único formateador de números, `formatNumber` escribe con él y `formatPercent` escribe una parte como porcentaje, con el signo donde lo pone la región («45%»): un texto recibe el porcentaje ya escrito, nunca un «%» pegado a mano; pasan por ahí `decimal`, `fileSize`, `typedValue`, los tableros y los números de un texto (shared/i18n). Un `Intl.NumberFormat` o un `toLocaleString` sueltos los frena `designArchitecture.test.ts`. Un identificador no es un número: va como texto.
- `dateTime` y `numberFormat` guardan un `Intl.*Format` por idioma, zona y opciones (2026-11-07): crearlo cuesta unas cien veces más que usarlo, y un historial o una tabla formatea en cada render. Una función de formato nueva reusa esos mapas en lugar de construir uno por llamada.
- `formatDateOnly` valida una fecha sin hora y la escribe con el mismo formato, sin depender de la zona. No tiene estilos: hay uno solo.
- `formatMonth` escribe un mes sin día (`2026-11`) con números y el mes en dos dígitos, «11/2026» en los dos idiomas (Consumo, CO1-B): ICU en español escribe «9/2026» aunque se le pidan dos.
- `typedValue` es el único formato de valores tipados (entero, decimal, fecha sin hora, sí/no) en tablas, importación, resúmenes, respuestas y el chat: `formatTypedValue` agrupa los números exactos (es-AR o en-US) y muestra la fecha numérica, y devuelve null si el valor no es canónico; `formatYesNo` nombra sólo true y false. Las fechas con hora siguen con `formatDateInZone`/`formatDateTimeInZone`.
- `sort` es la regla de ordenar por columnas (OT1-C, 2026-11-22): lee `sort=campo` o `sort=-campo`, elige el sentido útil del primer toque según el tipo del dato y ordena una lista entera (`sortRows`) con `Intl.Collator` de la región del idioma, sin mayúsculas ni tildes y con los números por su valor, lo vacío al final y el orden estable.
- `cn` se reexporta desde `utils`; no agregar otra librería para combinar clases.
- `formatFileSize` (`fileSize`) escribe el tamaño de un archivo: KB enteros bajo el mega (nunca cero) y MB con un decimal, en el idioma del menú; lo usan los archivos de una respuesta y los del asistente.
- `timeZones` es la única lista de zonas horarias (DS1-A), para Mi perfil, Configuración y el horario del negocio: `timeZoneOptions` da la ciudad y, en gris, la hora de su país y el desfase, ordenadas por ciudad, y suma lo de `keep` que el navegador no lista (la guardada, `UTC`, el alias de Buenos Aires). El valor sigue siendo el identificador de IANA. `summarizeChoices` arma las elegidas y «y N más» del campo de `Picker` (DS2-A), y `shortChoices`, la forma corta de los filtros de un listado: hasta tres nombres o los dos primeros, y en el celular hasta dos o el primero (AB-447).
- `supportContext` guarda en memoria lo que viaja con un pedido al soporte (AB-163): la pantalla anterior a la actual, con el nombre de sus migas y su dirección sin lo que sigue al `?` ni al `#` (la escriben las migas del caparazón al navegar; si se entró directo, la actual), y el `traceId` del último error de la API con la forma W3C que valida el servidor (lo escribe `httpClient`; otro no lo cambia y una respuesta exitosa no lo borra). `currentScreen()` da la pantalla que se ve («Soporte» en cualquier lugar de Soporte) y su dirección con la consulta, para volver a ella (AB-262). Nada va a storage, a la dirección ni a los logs.
- `reportProblem` guarda en memoria qué hace «Reportar el problema» (SO60-A): una feature lo registra (`registerProblemReporter`, que devuelve cómo borrarlo) y `notify` le suma el botón a un aviso de error sin acción propia cuyo mensaje trae un código W3C, salvo con `reportable: false`. El aviso toma al crearse la pantalla y la dirección del error (`currentScreen()`), porque sigue abierto mientras la persona se mueve, y el registrado las recibe con el código (`{ traceId, screen, returnTo }`); el clic vuelve a leer el registro y, si ya no hay, no hace nada (AB-262). Sin registro, ningún aviso lo ofrece; así `shared` no importa la feature, como con `supportContext`.
- El front envía país y número al backend: no implementar normalización telefónica acá.
- Una utilidad nueva necesita un consumidor compartido y pruebas de su comportamiento cuando tenga lógica.

## Referencias

- [Fechas y utilidades](../../../docs/architecture.md).
- [Formato común de fechas](dateTime.ts).
- [Formato común de números](numberFormat.ts).
- [Formato común de valores tipados](typedValue.ts).
- [Lista única de zonas horarias](timeZones.ts).
- [Combinación de clases](utils.ts).

- `appearance` define la paleta inicial Campo, valida colores y deriva contraste de texto, foco y hover.
  No cambia success/warning/danger. Los valores explícitos iniciales permiten que la vista previa
  del borrador quede independiente de la paleta guardada.

- Colores por pieza (ME10): `appearanceRoleVariables` (en `appearance.ts`) es la lista cerrada del servidor (`AppearanceRole`) con las
  variables CSS de cada pieza, y `appearanceVariables` pinta cada propia sobre lo derivado. `appearanceRoles.ts` tiene los grupos, los pares
  de contraste, el color automático de cada pieza (derivado, fijo de `index.css` o el de otra) y `unreadableRoles`. Una pieza nueva va en
  los dos lados y, si es fija, con su valor de `index.css` (lo compara un test).
- `appearance.ts` trae también el acento del menú (ME3-B) y la letra (ME4): `appearanceVariables` cambia `--font-sans` sólo si la letra no es la inicial, y `loadFont` baja el paquete de la elegida. `documentTitle.ts` arma el título de la pestaña («pantalla · nombre», ME5) con lo que ponen `Page` y `SystemTheme`, y cambia el ícono por el subido.
