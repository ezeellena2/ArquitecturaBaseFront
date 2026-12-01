# Prellenado con ítems (C1): PI1-A, PI2-A y PI3-A

Elegidas por el usuario el 2026-12-01, las tres recomendadas. Este documento congela lo elegido para las pantallas de C1:
el asistente propone los ítems de un bloque desde un audio, un texto o un documento. La arquitectura y las etapas están en
[C1](../../../ArquitecturaBase/docs/plans/2026-11-19-procesos-cargados-a-mano.md#c1-varios-ítems-de-un-solo-mensaje), con
el [ADR 0037](../../../ArquitecturaBase/docs/decisions/0037-respuesta-propuesta-una-forma-un-validador.md) y el
[diseño de referencia](../../../ArquitecturaBase/docs/specs/2026-12-01-prellenado-con-items-design.md).

**Tableros:** lienzo aparte [Prellenado con ítems (C1)](https://claude.ai/artifact/H26PkTvmyeWy1cQp39GACa), versión 10.
Es privado y puede cambiar fuera de Git.

| Tablero | Qué dibuja |
| --- | --- |
| C1-0 | Las tres decisiones con sus opciones, lo que gana y pierde cada una, y cuál se eligió |
| C1-1 · 1 de 2 | La carga en la compu con la propuesta: el aviso, «Propuesto» en cada dato y tres ítems (propuesto, «Revisá» y «No está en la lista») |
| C1-1 · 2 de 2 | La misma carga con el desplegable de un ítem dudoso abierto: «Parecidas a «Gómes»» y, abajo, «Todos» |
| C1-2 | La carga a 390 px, con un recuadro por ítem |
| C1-3 | WhatsApp: el aviso después del audio, el ítem del Flow con la opción dudosa vacía y más de 10 ítems |
| C1-4 · 1 de 2 | El aviso de volver a publicar en la lista de formularios |
| C1-4 · 2 de 2 | El mismo aviso en la página del formulario, con «Volver a publicar» |
| C1-5 | Un documento con ítems en «Documentos recibidos»: «Leído», «Revisá» y «Sin leer» |
| PI1-B, PI1-C, PI2-B, PI2-C, PI3-B y PI3-C | Descartadas (en C1-0) |

## Las decisiones

1. **PI1-A · Un rótulo en cada dato.** Arriba, el aviso «Propuesta del asistente» dice de qué mensaje salió, de quién y
   cuándo, con «Escuchar el audio» si fue un audio. Cada dato que completó el asistente lleva «Propuesto» en su etiqueta,
   y la marca se va cuando la persona lo cambia. En el bloque, la columna no puede llevar la marca de cada ítem: va en el
   lugar del mensaje de la celda, debajo del control, como un error. En un documento la marca es «Leído», como hoy.
   - Descartadas: PI1-B (sólo el aviso, sin decir qué completó) y PI1-C (un ícono con su texto al pasar el mouse, que no se
     lee en el celular).
2. **PI2-A · Una opción dudosa se elige en el desplegable de siempre.** El dato queda vacío, con «Revisá» y lo que se oyó
   («Dijiste «Gómes»: ¿Gómez, Juan o Gómez, Raúl?»). El desplegable abre con un grupo arriba, «Parecidas a «Gómes»», con
   las candidatas del servidor (hasta cinco), y después «Todos», con su cantidad y su buscador. Al escribir en el buscador
   el grupo se va y queda la búsqueda de siempre. En el celular es la misma lista a pantalla completa. Nada se guarda sin que
   la persona elija, igual que en WhatsApp (C1-A6). «No está en la lista» abre la lista entera, sin grupo. En «Documentos
   recibidos», la opción dudosa se elige igual (`ReceivedDocumentOptionSearch`).
   - Descartadas: PI2-B (precargar la primera candidata) y PI2-C (las candidatas como botones).
3. **PI3-A · El aviso de volver a publicar va en la lista y en la página del formulario.** Sólo lo ve quien administra
   formularios, y sólo por los que tienen bloque, van por WhatsApp y su Flow activo es anterior al que precarga ítems
   (C1-A10).
   - En la lista, un aviso arriba con la cantidad y «Ver cuáles», que aplica el filtro «Para volver a publicar» del
     desplegable de estado, como «Con algo por aprobar» (FU4). Se va solo cuando se publica el último.
   - En la página del formulario, el aviso explica por qué y lleva «Volver a publicar», que abre el mismo control de
     publicación que «Publicar en WhatsApp».
   - Descartadas: PI3-B (sólo en la lista) y PI3-C (sólo en el formulario).

**Lo que ya estaba decidido** y los tableros muestran: el bloque como tabla en la compu y un recuadro por ítem en el
celular (RG2-A); en WhatsApp, la opción dudosa vacía (C1-A6) y más de 10 ítems con «Revisar en la app» (C1-A5).

## Piezas

- **La marca de un dato:** el `Badge` en la etiqueta del `FormField`, como «Revisá» y «No se leyó» en
  `ReceivedDocumentData`; la etiqueta nombra el control con su marca (`labelledBy` del `Picker`). Sin una pieza nueva.
- **Las parecidas arriba:** un cambio de `shared/ui/Picker`, la única pieza para elegir (DS1-A). Suma un grupo arriba con
  su título, que se va al buscar. Por ser una pieza compartida corre `design.spec.ts` y su escena del catálogo visual.
- **El aviso del formulario:** `Banner tone="warning"` desde `FormLifecycleNotice`, en `FormEditorPage`.
- **El aviso de la lista:** `Banner tone="warning"` en `FormsPage`, con la cantidad que trae la lista de diseño y el filtro
  nuevo del desplegable de estado.
- **Textos:** en `formEntries.json` y `forms.json`, en los dos idiomas.

## Estado

Elegido el 2026-12-01. Falta todo el código: se programa en las etapas 5 (WhatsApp, AB-157), 6 (la app, AB-158) y 8
(documentos, AB-160) de C1, que empiezan después de la fase 1 de Soporte. Al programar, abrir los tableros y comparar la
pantalla con ellos, no sólo con este documento.
