# Límites de uso de la IA: el tablero elegido (LU1-A)

Fecha: **2026-12-26**. El titular eligió **LU1-A**: los topes diarios de la IA se eligen en la pantalla y no en el servidor
(AB-32, [RC5](../../../ArquitecturaBase/docs/plans/2026-11-22-reglas-a-configuracion.md#elegido-sin-programar)). Hoy sólo se
elige el de Inicio.

Origen: el lienzo [Inteligencia artificial · límites de uso](https://claude.ai/artifact/D7ErBwcArm2KRNWEcWkwWi), tableros
`LU1-A`, `LU1-Detalles`, `LU1-Ayudas` y `WhatsApp`. Es privado y puede cambiar fuera de Git: este documento congela lo elegido.
Se descartó LU1-B, con un número para Inicio y otro para WhatsApp.

## La zona «Límites de uso»

En `/configuracion/ia`, donde está hoy. Dos columnas desde `lg` (consultas; fotos y PDF); más angosto, un campo debajo del otro.

| Campo | Al lado | Valor inicial | (i) |
| --- | --- | --- | --- |
| Consultas por persona | por día | 10 | Cuántas consultas por día puede hacerle cada persona al asistente. Inicio y WhatsApp se cuentan por separado, y en WhatsApp también rige el tope de respuestas del asistente. De 1 al número de toda la empresa. |
| Consultas de toda la empresa | por día · 37 usadas hoy | 100 | Suma todo lo que se le pide a la IA, menos las fotos y los PDF. Un audio cuenta dos veces: al escucharlo y al contestarlo. De 1 a 1.000. |
| Fotos y PDF por persona | por día | 10 | Cuántas fotos y PDF por día le lee el asistente a cada persona, sumando Inicio y WhatsApp. De 1 al número de toda la empresa. |
| Fotos y PDF de toda la empresa | por día · 4 usados hoy | 50 | Suma los de todas las personas. De 1 a 500. |

- **(i) del título:** «Se renuevan todos los días a las 00:00, hora de la empresa.»
- **«Restaurar predeterminados»**, en la banda de la zona: aparece cuando algún número es distinto del inicial, los vuelve a
  todos y se confirma con «Guardar cambios». El valor inicial y el máximo los manda el servidor.
- **Guardar:** con la conexión, en el mismo borrador, con `ai.manage`, la misma revisión y el mismo 409.
- **Errores**, debajo del campo: «No puede superar las 100 de toda la empresa.» e «Ingresá un número entero entre 1 y 500.».
- **Sin `ai.manage`:** los cuatro números en gris y sin el botón.

## WhatsApp al llegar al límite

Contesta «Se alcanzó el límite de hoy. Podés volver a intentar mañana en este chat.», un texto que ya existe, en vez de «No pude
completar la consulta en este momento. Podés volver a intentarlo en este chat.», que parece una falla. Vale para las consultas de
cada persona y de toda la empresa; las fotos y los PDF ya tienen su propio aviso.

## Correspondencia con `shared/ui`

| Parte | Pieza |
| --- | --- |
| La zona | `Surface` con `help` (la (i)) y `actions` (`Button variant="outline"`) |
| Cada número | `FormField` con `help` y `beside`, e `Input type="number"` de `w-24`, como el de «Privacidad» |

Estado: elegido y registrado el 2026-12-26, sin programar. Va después de la segunda publicación del asistente (AB-352), porque
también cambia el backend.
