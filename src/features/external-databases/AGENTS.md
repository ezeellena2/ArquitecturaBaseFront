
# Bases externas

Configuración › Bases externas administra conexiones de SQL Server de sólo lectura. El [diseño elegido](../../../docs/design/bases-externas.md) fija los estados BE1 a BE5 y el certificado fijo BE6-A. El [ADR 0041](../../../../ArquitecturaBase/docs/decisions/0041-bases-externas-de-solo-lectura-por-tunel.md) fija la política de destino, TLS y permisos.

- La ruta y el menú requieren el módulo instalado y `externaldatabases.read`. Las escrituras y las pruebas requieren `externaldatabases.manage`.
- El listado delega búsqueda, estado, orden y paginado al servidor. La URL conserva esas elecciones. En el celular usa tarjetas de datos y un `Fab`.
- El editor guarda la contraseña sólo en su borrador activo. Si la identidad SQL cambia, exige una contraseña para el nuevo destino. Ante un conflicto de revisión, relee la identidad y la revisión juntas y conserva el borrador para el próximo Guardar.
- En «Fijar el certificado del servidor», el certificado se sube en el diálogo: la API lo lee al elegirlo y viaja en base64 con el siguiente «Guardar». Otro certificado es otro destino y pide la contraseña.
- La prueba guarda su resultado en la API y muestra la demora en el aviso. El resultado en la lista conserva el estado, la causa y la fecha.
