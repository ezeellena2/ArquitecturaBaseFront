# Conexiones MCP

Configuración de conexiones y herramientas de lectura. El [diseño elegido](../../../docs/design/conexiones-mcp.md) define el listado, la ruta hija y los diálogos. El [ADR 0042](../../../../ArquitecturaBase/docs/decisions/0042-conexiones-mcp-gobernadas-para-el-asistente.md) fija el alcance funcional.

- Las rutas requieren `mcp.read` y el módulo `mcp`. Las acciones requieren `mcp.manage`.
- El listado guarda su búsqueda, filtros, orden y paginado en la URL. El detalle informa su nombre a las migas.
- QueryCache guarda respuestas confirmadas. La clave de la conexión queda sólo en el formulario abierto. Al entrar en conflicto, releé la revisión preservando el borrador. La aprobación siempre envía el hash del esquema mostrado en el diálogo.
- El navegador consulta la API de la instalación. El descubrimiento remoto corresponde al backend.
