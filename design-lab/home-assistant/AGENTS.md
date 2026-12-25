# Tablero de Inicio con asistente

assistant-ui elegido e implementado el 2026-10-04. Este ámbito conserva el tablero previo y evidencia. Hereda la raíz,
arquitectura y contrato visual. Usa AppLayout/Page y controles reales de shared/ui.

- Entrada aislada del router/build productivos, sesión ficticia en memoria y fixtures locales.
- Consultas, generación, historial, cancelación y borrado son simulados. No enviar contenido a APIs.
- No copiar bootstrap, escenarios o datos de este laboratorio al producto.
- Textos es/en y estados responsive; conservar Campo/Public Sans y controles compartidos.
- El panel `conversations` fue elegido y promovido; su propuesta se borró el 2026-12-25 y queda recuperable en Git (`a7793eb2`).
  `chosen` conserva la integración previa rechazada como formulario; no es una aprobación visual.
  Las comparaciones, vendor y dependencias descartadas se borraron el 2026-12-25; quedan
  recuperables en Git (`a7793eb2`).
- No ofrecer selector de bibliotecas ni presentar las comparaciones retiradas como propuestas vigentes.

Diseño: [propuesta](../../docs/design/inicio-asistente-propuesta.md).
Arquitectura: [inteligencia artificial](../../../ArquitecturaBase/docs/features/inteligencia-artificial.md).
