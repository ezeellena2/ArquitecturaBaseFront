# Carga conversacional por WhatsApp: CC1-A a CC9-A

Elegidas por el usuario el 2026-12-13, las recomendadas en CC-D1 a CC-D10 («Sí, las A») y en CC8 («Sí, la A»). Este documento congela lo elegido
para las pantallas: el editor de formularios, el chat del operador y lo que ve la persona en WhatsApp cuando completa un formulario conversando, sin
abrir el formulario de WhatsApp. Las reglas y lo que se carga están en
[WhatsApp](../../../ArquitecturaBase/docs/features/whatsapp.md#carga-conversacional--ab-338-alcance-y-cierre-2026-12-21) y
[los modos de Formularios](../../../ArquitecturaBase/docs/features/formularios.md#los-modos-de-whatsapp-el-formulario-o-conversando--cc1-a-2026-12-13), con
la [enmienda del ADR 0034](../../../ArquitecturaBase/docs/decisions/0034-acciones-del-asistente.md#enmienda-2026-12-13-la-carga-conversacional-de-formularios); las etapas, en el
[historial](../../../ArquitecturaBase/docs/history/README.md#carga-conversacional-por-whatsapp-2026-12-21).

**Tableros:** lienzo aparte [Carga conversacional por WhatsApp](https://claude.ai/artifact/D41dC9rJ3qwLUCC4TFumKU). Es
privado y puede cambiar fuera de Git. El ejemplo es «Reporte de incidencia», de ningún rubro.

| Tablero | Qué dibuja |
| --- | --- |
| CC1 | El editor, zona «El formulario»: hoy, A con las dos casillas, sólo conversación, preguntas que no entran, B (descartada) y el diálogo de publicar |
| CC2 | El recorrido: por texto, con un audio, con fotos, un PDF con datos, el resumen largo y lo que pasa al confirmar |
| CC3 | Corregir: un dato, «Cambiar algo», sumar una foto, quitar un adjunto, reemplazar el PDF y varios cambios juntos |
| CC4 | Cancelar: con el botón, con palabras, cuando entendió mal, otro formulario, una intención dudosa y una respuesta ya guardada |
| CC5 | Aclarar: varios formularios, un dato ambiguo, un valor que no está, una deducción dudosa, un archivo ilegible y un formulario que no se carga conversando |
| CC6 | Estados límite: resumen anterior, carga vencida, permiso que cambió, otra versión, confirmar dos veces y atención manual |
| CC7 | Las etapas E0 a E6 y lo que tiene que estar antes |
| CC8 | El chat del operador: la franja con el asistente atendiendo y en pausa, «Ver la carga», la respuesta guardada y B (descartada) |
| CC9 | El tope de una carga en «Límites» del agente: A con los otros topes, B en una sección propia (descartada) |

## Lo elegido

1. **CC1-A · Dos casillas.** «Dónde se completa» queda como hoy (`Picker`, DS1-A). Con «En la app y por WhatsApp», abajo va
   el grupo «Por WhatsApp, se completa» con dos casillas: «En el formulario de WhatsApp» («Se abre con «Abrir formulario».
   Publicar espera la aprobación de Meta.») y «Conversando con el asistente» («La persona lo cuenta por texto, audio, fotos o
   documentos y confirma un resumen. No espera a Meta.»). Al menos una. Lo publicado queda con sólo el formulario.
   - Las preguntas que no se cargan conversando se nombran debajo de las casillas, en un aviso, con su motivo. El aviso
     también nombra las que más pesan cuando el formulario lleno no entra en la lectura del asistente (regla 7 del plan).
     Con el formulario de WhatsApp marcado se publica igual; sin él, «Publicar» queda apagado con ese motivo.
   - Las dos casillas con su descripción a la vista son una excepción elegida en CC1-A a la regla de `visual-baseline.md`
     («nunca una lista de casillas»).
   - Con sólo la conversación, el botón dice «Publicar» y el diálogo de siempre (PU1-A) muestra «Dónde se completa: En la app
     y conversando por WhatsApp» y «Se publica enseguida: la conversación no espera a Meta.».
   - Descartada CC1-B: un selector con cuatro modos.
2. **El chat de la persona.** Los textos son fijos y en el idioma de la conversación, con el nombre del formulario y de cada
   pregunta en negrita:
   - Faltantes: «Vamos a cargar *Reporte de incidencia*. Falta *Prioridad* y *Cuándo pasó*. Podés sumar hasta 3 fotos y el
     comprobante.», con botones si la pregunta tiene hasta 3 opciones y una lista si tiene hasta 10.
   - La pregunta de lo que falta, cambio elegido el 2026-12-14: un texto fijo por tipo, «Elegí *Prioridad*.» para las opciones y
     «Decime *Cuándo pasó*.» para el resto, en lugar del «¿Qué prioridad tiene?» del tablero CC2. Lo deducido repite las palabras
     («revisá: dijiste «urgente»») sólo si están tal cual en el mensaje; si no, «(revisá)».
   - Resumen: «*Reporte de incidencia* · revisá antes de confirmar», una línea por pregunta visible, «—» en las vacías,
     «(cambió)», «(revisá: dijiste «urgente»)» y los adjuntos contados. Botones «Confirmar», «Cambiar algo» y «Cancelar».
   - Resumen largo: «… · resumen (1 de 2)» en mensajes de texto y la pregunta final «¿Guardo *…* con estos N datos y M
     fotos?» con los tres botones. Una respuesta que sola no entra en un mensaje sigue en el siguiente con «(sigue)».
   - Guardada: «Listo: guardé *INC-000042*. La ves en la app: …»; con aprobación, «Queda por aprobar.».
   - Botón viejo: «Ese resumen ya cambió. Usá los botones del último.».
   - Cancelada: «Cancelé la carga de *…*. No se guardó nada.».
   - Vencida: «La carga de *…* venció porque pasaron 24 horas sin cambios. No se guardó nada. Si querés, contame de nuevo y
     la empezamos.». El plazo es el sellado en la carga: 24 horas por defecto, o el que esté configurado («pasó 1 hora»,
     «pasaron 48 horas»). Los tableros muestran el de por defecto.
   - Archivo que la retención borró: «La foto de las 10:40 ya no está guardada. Mandala de nuevo si la querés sumar.». Es un
     texto de la revisión del 2026-12-13 y ningún tablero lo dibuja.
   - Agregados del 2026-12-14 (revisión del segundo corte de E4), que ningún tablero dibuja: una foto o un documento obligatorio
     que falta se pide con «Mandame *Comprobante* por acá.», y el resumen con «Confirmar» no sale mientras falte una obligatoria.
     Con la confirmación anterior sin terminar, la carga no cambia nada: «Todavía no sé si se guardó la confirmación anterior, así
     que no cambio nada. Tocá «Confirmar» para terminarla o pedí hablar con una persona.», con el resumen tal como quedó; cancelarla
     dice «Cancelé la carga. La confirmación anterior no terminó: la respuesta puede haberse guardado; revisala en la app.». Los
     valores del resumen no se formatean (`*`, `_`, `~` y `` ` `` se muestran tal cual) y las líneas de un texto largo van con
     sangría.
3. **CC8-A · La carga en una franja arriba del hilo.** Como «Necesita una persona», va entre el encabezado de la conversación
   y los mensajes, y se ve aunque el resumen haya quedado arriba en el historial:
   - Mientras atiende el asistente: «Carga en curso: *Reporte de incidencia* · 4 de 4 obligatorias · falta que confirme ·
     vence 14/12/2026 14:52», con «Ver la carga».
   - Con atención manual (CC-D9): «Carga en pausa: …», con «Ver la carga» y «Descartar la carga». El toque de la persona queda
     en el hilo como «Tocó «Confirmar» del resumen de las 14:52», con «La carga está en pausa: no se guardó» (o «no se canceló» o «no se aplicó», según el botón).
     Con la confirmación sin terminar, la franja dice «la confirmación no terminó», sin vencimiento, y descartar avisa que la
     respuesta puede estar guardada. Sin `formrecords.read`, lo que el asistente repite de la carga sale sin su texto.
   - «Ver la carga» abre un diálogo de lectura con los datos de la última revisión, como el resumen (por sus títulos de sección,
     con «(revisá)» y «(por defecto)»): el operador no la edita ni
     la confirma («Sólo la persona puede confirmarla. Descartarla no le manda nada.»). Descartar pide la confirmación de siempre.
   - Permisos: la franja sale con `whatsapp.read` y sin valores. «Ver la carga» aparece sólo con `formrecords.read`, como los
     valores de una respuesta en el hilo, y «Descartar la carga» sólo con `whatsapp.send`. Si se revocan con el diálogo
     abierto, la próxima lectura vuelve sin valores y descartar da el «sin permiso» de siempre.
   - Guardada, la franja se va y la respuesta aparece en el hilo como las del formulario de WhatsApp, con «Cargada
     conversando», su estado y «Ver respuesta».
   - Descartada CC8-B: una tarjeta en el hilo, debajo del último resumen.
4. **CC9-A · El tope de una carga, en «Límites» del agente** (elegido el 2026-12-14). «Tope de una carga conversando»,
   obligatorio, va en la columna de los topes, debajo de «Tope de ofrecimientos de formularios», con «mensajes por carga» al
   lado: 20 por defecto, de 1 a 100. La ayuda (ⓘ): «Cuántos mensajes de la persona interpreta el asistente mientras carga un
   formulario conversando. Al pasarlo, deriva a una persona con la carga a la vista. Estos mensajes no cuentan en el tope de
   respuestas.». Se ve sólo con `form-conversation`, como las casillas del editor. Descartada CC9-B: una sección propia
   «Carga conversando».

**Lo que ya estaba decidido** y los tableros muestran: los botones del último resumen como en armar formularios y en el pedido
al soporte; la derivación y «Necesita una persona»; el formulario de WhatsApp con «Abrir formulario» cuando la conversación no
alcanza.

## Piezas

- **El editor:** las casillas van en `FormEditorPage`, debajo de «Dónde se completa», con `CheckboxField` y su descripción, dentro
  de un `fieldset` con leyenda. El aviso, `Banner tone="warning"`. Los textos, en `forms.json`, en los dos idiomas.
- **El diálogo de publicar:** la fila «Dónde se completa» de `PublicationCheckDialog` suma el modo; sin pasos de Meta.
- **El chat del operador:** la franja, con la forma de `ChatNeedsPerson`; «Ver la carga» en el diálogo común (`dialog.tsx`) con
  `DataList`; «Descartar la carga» con `ConfirmDialog`; la respuesta guardada con `FormReplyCard`. Los textos, en
  `whatsapp.json`, en los dos idiomas.

## Estado

Elegido el 2026-12-13 (AB-338) y disponible desde el 21/12/2026 en cada instalación con WhatsApp que tenga la versión publicada.
El editor y el diálogo de publicar se programaron en la etapa E3 (2026-12-13) y se ven donde el servidor declara `form-conversation`. El aviso sale enseguida del borrador que se edita; sólo el peso de la lectura viene del servidor, al
guardar (`conversationProblems`). Con sólo la conversación y preguntas que no entran, «Publicar» queda apagado con ese motivo.
El chat del operador (CC8-A) se programó en la etapa E4 (2026-12-14, AB-367): el toque en pausa va en una burbuja gris, no punteada, porque la burbuja común no tiene ese borde. Al programar, abrir los tableros y comparar la pantalla con ellos, no sólo con este documento.
