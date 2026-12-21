# Notificaciones · Revisión funcional y visual

**16/12/2026 · Diseño sin elección ni implementación.** [Plan C8](../../../ArquitecturaBase/docs/plans/2026-11-19-procesos-cargados-a-mano.md#c8-notificaciones), [ficha funcional](../../../ArquitecturaBase/docs/features/notificaciones.md), [matriz de casos](../../../ArquitecturaBase/docs/specs/2026-12-16-notificaciones-casos.md) y [control del visor](../../../ArquitecturaBase/harnesses/notifications/README.md).

## Primera tanda para aprobar

Abrí **Aprobar Notificaciones.html** en la carpeta local «Notificaciones - ArquitecturaBase» del Escritorio. La revisión **e05397f4e5** conserva los tableros NOT-01 a NOT-40 y añade NOT-41 a NOT-65. [Auditoría por tablero](../../../ArquitecturaBase/docs/reviews/2026-12-16-notificaciones.md). En **Notificaciones - Tanda 1.pdf** el índice enlaza cada pantalla y las variantes se recorren desde el pie de página.

Empezá por la campana. Usá «Ver enlaces» para ubicar los saltos simulados y «Revisar» para aprobar, dejar pendiente o pedir cambios con una observación. El modo Comparar enfrenta 1440 y 390 px. Elegí 320 px en el selector para revisar el ancho mínimo. En Seguimiento hay 42 decisiones principales y 153 alternativas independientes. El navegador conserva las decisiones localmente si lo permite. Exportá la revisión para conservarla al cambiar de archivo o navegador y recuperala en la misma versión. Cada decisión registra tablero, ancho, estado, nota y fecha. Ninguna acción programa o envía avisos.

| Orden · Pantalla | NOT principal | Otros estados NOT | Decisión |
| --- | --- | --- | --- |
| 01 · Campana | 42 | 01 | ¿Te sirve abrir recientes en escritorio e ir directo a la bandeja en celular? |
| 02 · Mis avisos | 41 | 56, 58, 43, 21, 22, 23, 24, 25, 02 | ¿Se distingue lo pendiente de lo que falta leer? Compará el alcance inicial y el ampliado. |
| 03 · Detalle del aviso | 57 | 45, 44, 03, 29, 04, 07, 60 | ¿Queda claro qué acción abre la tarea y qué sucede si otra persona la resuelve? |
| 04 · Preferencias | 06 | 59 | ¿Se entiende qué preferencias son personales y cuáles hereda de la instalación? |
| 05 · Mis recordatorios | 46 | 05 | ¿Se distinguen los recordatorios activos de los pausados y la próxima fecha? |
| 06 · Editar recordatorio | 47 | 55 | ¿Fecha, hora, zona y próximas ocurrencias alcanzan para prever el resultado? |
| 07 · Reglas de notificación | 08 | 09, 33, 17, 40, 20, 26 | ¿Están a mano las tareas habituales y se entiende qué cancela la pausa? |
| 08 · Escalamiento | 10 | 35, 11, 18, 19, 61, 27, 28, 53, 38 | ¿Separar condiciones, audiencia y prueba ayuda a revisar la regla? Probá también llegar desde el asistente. |
| 09 · Probar sin enviar | 12 | 34, 52, 54, 65, 13 | ¿El resultado permite predecir el alcance y detectar exclusiones antes de activar? |
| 10 · Agenda | 14 | 36, 62, 30, 31, 37, 39 | ¿Podés explicar cuándo se evalúa cada aviso y qué lo cancela? |
| 11 · Entrega por correo | 48 | 49 | ¿Se distingue la política de la instalación de las preferencias personales? |
| 12 · Historial de envíos | 15 | 63, 32 | ¿Se pueden distinguir las salidas que necesitan investigación de las que admiten reintento? |
| 13 · Diagnóstico | 16 | 64 | ¿Se entiende qué se comprobó y qué puede consultar alguien sin acceso a los nombres? |
| 14 · Conciliar entrega | 50 | 51 | ¿Queda claro que la aceptación no acredita entrega ni lectura y que no se debe duplicar la salida? |

Las primeras cuatro pantallas cubren el uso personal. Las seis siguientes recorren agenda y reglas, incluida la entrada por chat. Las últimas cuatro cubren correo y seguimiento. La revisión de C8.1 empieza sólo por 42, 41 y 57. El resto sirve para evaluar la continuidad entre cortes.

### Revisión contra la lista de diseño

| Puntos de la [lista](visual-baseline.md#lista-de-chequeo-de-diseño) | Qué se revisó y qué falta confirmar |
| --- | --- |
| 1 y 2 · Pantalla y tarea | Se montaron escenas con las piezas del front, su navegación y el tema Campo. Los editores largos tienen página propia. Los diálogos conservan el contexto de la decisión. Las preguntas de aprobación están fuera de la aplicación. |
| 3 a 5 · Controles y lectura | Listados con filtros, orden y tarjetas en celular. Selector común para opciones, casilla para una decisión independiente. Datos, secuencias y diferencias usan DataList, StepList y ComparisonTable. Revisar el orden real, la vuelta y la conservación del estado con datos al implementar. |
| 6 a 8 · Texto y acciones | Separar leído de resuelto, entrega de lectura y simulación de activación. Las acciones secundarias se agrupan en el menú. Comparar 17 con 62 para distinguir qué puede cancelarse y 50 con 63 antes de ofrecer reintento. |
| 9 y 10 · Esperas y mensajes | Comparar filtros en 56, carga y recuperación en 21 a 25, conflicto en 28 y 53, revocación en 44 y fuente parcial en 43. Verificar en el producto la espera de cada acción y que el destino anuncie cada resultado una sola vez. |
| 11 y 12 · Estilo y acceso | Public Sans, Campo, fechas numéricas y datos de ejemplo en español. Se midió el ancho en las 195 vistas. Quedan por validar teclado, foco, lector de pantalla, inglés, URL y el área táctil efectiva de 44 px. Se señalan cajas compactas de paginación, cierre, filtros, casillas, chat y reintento en las vistas afectadas. |

### Galería anterior

El visor Notificaciones.html del 15/12 presenta los 40 tableros iniciales. La copia de diseño de Claude combina escritorio y 390 px. Sigue pendiente integrar y comprobar la nueva tanda en el [lienzo original](https://claude.ai/artifact/HPbmDPLnr8JZ9TxevtTqJJ). Los paquetes de la primera galería conservan la versión anterior.

## Recorridos de referencia de la galería anterior

Los números son los de los tableros NOT. Abrir por el índice, activar «Ver enlaces» y probar cada ancho. Conservar Campo, Public Sans, navegación y densidad de la [referencia](visual-baseline.md). En celular respetar el listado en tarjetas, las acciones en su encabezado y el selector a pantalla completa.

| Recorrido | Tableros | Decisión propuesta |
| --- | --- | --- |
| Bandeja | 01, 02, 03 | La marca indica al menos un aviso visible sin leer. La campana abre recientes en escritorio y la bandeja en celular. Abrir el detalle marca leído. Volver recupera el listado. |
| Acciones personales | 29, 04, 05, 06, 07 | Posponer afecta a una persona. Avisar a un equipo informa elegibles y nunca transfiere el caso. Sólo se permite restringir las entregas opcionales ofrecidas. |
| Crear y probar | 08, 09, 35, 10, 11, 12, 34, 13 | Elegir el hecho y pasar de condiciones a audiencia. En 12 alternar «Sigue pendiente» con la resolución anticipada de 34. La simulación no activa. La confirmación vuelve a mostrar alcance y canales externos. |
| Mantener una regla | 33, 40, 20, 17 | Duplicar como borrador independiente, ver cambios o pausar con el efecto sobre pasos en curso. Una regla del módulo abre su editor de origen. |
| Tiempo | 14, 36, 30, 31, 37, 39 | Distinguir el vencimiento del caso de la salida prevista. Mostrar zona y próximas fechas. Una sincronización atrasada no demuestra ausencia. |
| Investigar | 15, 16, 32 | Abrir primero un resultado incierto. Volver al historial para elegir una falla comprobada. La acción de reintento corresponde exclusivamente a la segunda. |
| Asistente | 18, 19, 10, 12, 13 | Revisar la propuesta, editarla o simularla en la misma pantalla. Un cambio de audiencia obliga a volver a revisar. Si se pierde el permiso, se detiene la acción. |
| Recuperar | 21 a 28, 38 | Carga, vacío, sin coincidencias, error, espera, falta de permiso, validación, conflicto y salida con cambios. Se prueban con el [contrato común](../guides/mensajes-y-estados.md). |

## Estado de navegación y mensajes

- **URL propuesta.** Lista y detalle diferenciados. Conservar filtros no sensibles, orden, página y tamaño al volver o recargar. Al cambiar filtros volver a la primera página. No incluir cuerpos, direcciones, textos privados de búsqueda, propuestas o borradores. Al programar, acordar las rutas con el contrato del backend.
- **Privacidad.** Resolver acceso también al abrir un enlace, cambiar la cuenta o reconectar. Quitar información residual ante revocación. Los mensajes en vivo invalidan la consulta afectada. El contador responde al conjunto autorizado sin leer, independiente del filtro de pantalla y de las tareas ya leídas.
- **Errores.** Diferenciar carga, vacío, filtro sin resultados y fuente parcial. Al fallar un campo, conservar valores y ubicar el error junto al dato. En 409 comparar y conservar el borrador antes de descartar. En 429 respetar la espera. Una activación confirmada produce una sola comunicación de éxito a cargo del destino.
- **Diálogos.** Cancelar vuelve al control de apertura. Probar teclado, foco, lector de pantalla, traducción, cambios sin guardar y celular con teclado visible. El visor de capturas no acredita estos comportamientos.

## Pendientes de diseño

En C8.1 comparar el filtro sin leer (56) con el retorno tras leer (58), la resolución por otra persona (45), la fuente parcial (43) y el acceso revocado (44). La elección queda abierta. Para cortes posteriores quedan las once decisiones señaladas en la auditoría, incluida la política de reemplazo de canal. En 26 el destino Inicio debe autorizarse en cada instalación, sin presuponer el asistente.

Registrar por recorrido versión, ancho, estado revisado, observación, elección y fecha. Repetir la [lista de chequeo](visual-baseline.md#lista-de-chequeo-de-diseño) antes de presentar cambios y antes de programar. Al implementar probar sólo las escenas y tests afectados siguiendo las [premisas del front](../guides/premisas-de-desarrollo.md).
