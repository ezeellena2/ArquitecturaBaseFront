# WhatsApp: chat de atención y asistente

Tres rutas: `/whatsapp/chat` (`whatsapp.read`), la bandeja y la conversación, con el chat elegido de `design-lab/whatsapp-chat` promovido sin importar el laboratorio; `/whatsapp/asistente` (`whatsapp.configureassistant`), el agente principal de los casos del asistente; y `/configuracion/whatsapp` (`settings.manage`, sólo con el módulo instalado). Una instalación comparte un número: no hay claves ni configuración por operador.

| Carpeta | Contenido | Guía |
|---|---|---|
| `api` | Rutas y guards zod de chat, formularios, respuestas, asistente y audio | [api](api/AGENTS.md) |
| `lib` | Reglas puras: línea de tiempo, guardas, intentos congelados, valores y retiro privado | [lib](lib/AGENTS.md) |
| `hooks` | Lecturas por actor, gate de valores, envío de formularios, sugerencias y transcripción | [hooks](hooks/AGENTS.md) |
| `components` | Conversación, historial, compositor y diálogo de formularios | [components](components/AGENTS.md) |
| `pages` | `WhatsAppChatPage`, `AssistantAgentPage`, `WhatsAppSettingsPage` y los tests de página | esta guía |

## Al modificar

- Esta guía es el índice de las páginas: antes de tocar una, leé su sección en el [detalle de las páginas](../../../docs/features/whatsapp-paginas.md) y, si cambia una regla, actualizala ahí en el mismo cambio.
- **Permisos.** `whatsapp.read` lee bandeja, hilo y audio y marca leído; `whatsapp.send` responde, envía formularios, toma Atención manual y revisa los envíos inciertos del chat, propios o de otro operador, por el id de la salida (H2: el estado dice quién lo revisó); `whatsapp.configureassistant` activa Asistente. `formrecords.read` gobierna valores de respuestas, explicaciones y avisos automáticos; `users.read`, el correo de la cuenta vinculada. Son experiencia: el servidor decide, y su 403 o `canReadFormRecords` prevalecen sobre la lista local.
- **Modo compartido.** Manual es el inicial y el único en que el operador responde; Assistant es una elección explícita: el asistente sólo ofrece formularios y aclaraciones con botones, y en Manual deja sugerencias para revisar. Bot y Manage están retirados, sin alias.
- **Frontera.** No importa `business-forms`, IA ni otra feature: formularios, metadata y sugerencias tienen contratos propios en `api`. No se agrega otra cola ni otra caché; el hilo, las salidas y el gate de lectura existentes alcanzan.
- **Privado en memoria.** Borradores, intentos de formularios y sugerencias, propuestas y bytes de audio pertenecen a su dueño, fuera de MutationCache, URL, storage y logs; las lecturas se particionan por actor, cultura y permisos y se retiran al cambiar ese contexto.
- **Carga conversacional (CC8-A).** `ChatLoad` es la franja y «Ver la carga»: la franja viene con el hilo y sin valores; el diálogo los lee al abrirse (`api/loads`, `gcTime` 0) y se cierra si se pierde el permiso. «Descartar la carga» manda la revisión que se vio. La respuesta guardada llega como `formReply` conversacional sobre el toque que confirmó.
- **Textos y fechas.** Namespace `whatsapp` en es/en (`whatsappAssistant` para el asistente), piezas de `shared/ui` y zona horaria del perfil con `shared/lib/dateTime`.

## Temas

- [Rutas](../../../docs/features/whatsapp-paginas.md#rutas): qué reúne cada pantalla.
- [Página del chat](../../../docs/features/whatsapp-paginas.md#página-del-chat): `WhatsAppChatPage`, la conversación en `?conversacion=`, los avisos en vivo por SSE (`whatsapp.chat` y `whatsapp.read-state` para la bandeja) y las esperas de la bandeja.
- [Borradores](../../../docs/features/whatsapp-paginas.md#borradores): texto, intento y formulario por conversación, la guarda de salida y las filas y el historial en `memo`.
- [Asistente](../../../docs/features/whatsapp-paginas.md#asistente): `AssistantAgentPage` (AS1-A): pestañas en `?pestana=`, un solo Guardar con revisión y 409, y Probar.
- [Configuración › WhatsApp](../../../docs/features/whatsapp-paginas.md#configuración--whatsapp): `WhatsAppSettingsPage` (RC3-A), con el recorrido de Configuración general.
- [El agente en el chat](../../../docs/features/whatsapp-paginas.md#el-agente-en-el-chat): «Necesita una persona» en la bandeja y en la conversación (AS4).
- [Pruebas](../../../docs/features/whatsapp-paginas.md#pruebas): MSW, cuerpos exportados y escenas; ningún doble acredita Meta, el modelo ni la entrega real.

## Referencias

- [Regla funcional del chat](../../../../ArquitecturaBase/docs/features/whatsapp.md#chat-de-atención--2026-10-02) y [arquitectura del área](../../../docs/architecture.md#áreas-con-guía-propia).
- [Diseño del chat](../../../docs/design/visual-baseline.md#chat-de-whatsapp), [formularios por WhatsApp](../../../docs/design/formularios-whatsapp.md) y [propuestas abiertas](../../../docs/design/visual-baseline.md#propuestas-abiertas) (contactos y plantillas).
- [Historial de mensajes](../../../docs/guides/premisas-de-desarrollo.md#historial-de-mensajes-2026-10-02) y [contrato de mensajes](../../../docs/guides/mensajes-y-estados.md).
