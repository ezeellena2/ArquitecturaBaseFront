# Tareas automáticas

El 14/12/2026 se eligió la tabla compacta con diálogo corto para Administración → Configuración → Tareas automáticas, en `/configuracion/tareas-automaticas`. El permiso es `settings.manage`. La selección aplica al listado de tareas registradas en cada instalación.

- `Page` conserva el título. `FilterBar` lleva el modo y «Ordenar por». La dirección conserva `mode` y `sort`. La pantalla carga todas las tareas y ordena en el cliente; cada columna de datos se puede ordenar.
- `Surface` y `DataTable` muestran Tarea, Modo, Frecuencia, Próxima, Última y Acciones. La tabla usa las medidas comunes y desplazamiento contenido en celular. En Frecuencia se lee el horario efectivo; en Manual o Desactivado se ve «—», al igual que en Próxima cuando no está programada.
- El lápiz de `RowActions` abre el `Dialog` de una tarea y vuelve a él al cerrar. En celular se usa la variante de pantalla completa con pie fijo fuera del cuerpo desplazable. Programación reúne Modo, Frecuencia y la (i) que explica la tarea. Los valores se eligen con `Picker`.
- En Automático, «Horario original» conserva el cron del servidor y muestra su frecuencia. Manual y Desactivado conservan la frecuencia guardada aunque su selector se oculte. El diálogo guarda sólo esa tarea con la revisión leída. Al cancelar un borrador se pide confirmación.
- Ejecuciones usa `DataList`. «Ejecutar ahora» pide confirmación y se deshabilita si la tarea está apagada, si hay cambios sin guardar o queda pendiente una revisión. No se ejecuta una tarea al abrir el listado ni al guardar.
- La carga, el vacío y el error con reintento usan `DataTable`. Sin coincidencias se puede quitar el filtro. Sin permiso se muestra `ForbiddenPage`.
- Un conflicto o guardado incierto conserva el borrador. «Revisar valores actuales» vuelve a leer y `ComparisonTable` compara lo guardado con lo que se conservaría. Se incorporan los campos ajenos que el usuario no editó.
