# Helpdesk: los pedidos al soporte de la app

«Soporte» (`/soporte`, fase 1 «El pedido»): «Mis pedidos» y el diálogo «Nuevo pedido», iguales a los tableros SO1, SO2, SO3
y SO5 del [diseño registrado](../../../docs/design/soporte.md). El contrato son los DTO del back, sus
[reglas](../../../../ArquitecturaBase/docs/features/soporte.md) y los cuerpos que exporta a `src/test/fixtures/helpdesk-http`;
las decisiones, el [ADR 0036](../../../../ArquitecturaBase/docs/decisions/0036-soporte-como-modulo-opcional.md).

## Al modificar

- **Módulo opcional con permiso propio.** «Soporte» va al pie del menú, antes de Administración y debajo de su línea, sólo
  con `helpdesk` en `installedFeatures` y `helpdesk.request` (`layouts/navigation.ts`). La ruta pide el permiso
  (`app/routes.tsx`) y, sin él, muestra `ForbiddenPage` con «Soporte». «De todos» pide además `helpdesk.readall`; el
  servidor vuelve a decidir.
- **El contrato** está en `api/helpdesk.ts`: guards zod estrictos contra los cuerpos exportados (`helpdeskHttpContract`,
  cohorte `helpdesk` de `httpCohort`), sin completar ni normalizar cuerpos. El alta es multipart con los nombres del
  contrato y sube con `api.upload`, como todo envío con archivos.
- **Lo que viaja con el pedido** además de lo que se escribe: la pantalla anterior a Soporte y el último `traceId`, que
  guarda `shared/lib/supportContext` sólo en memoria.
- Textos en el namespace `helpdesk`, en español y en inglés; los del menú, en `common` (`navigation.support`).
