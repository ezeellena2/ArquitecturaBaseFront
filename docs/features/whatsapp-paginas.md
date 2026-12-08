# WhatsApp: detalle de las páginas

Es el detalle de la guía [`src/features/whatsapp/AGENTS.md`](../../src/features/whatsapp/AGENTS.md). Las páginas (`pages`) no tienen guía propia: siguen la del área. La guía es el índice: tiene las invariantes que cruzan todos los temas y, por tema, un resumen con el enlace a su sección de acá. Antes de tocar ese código, leé la sección de cada tema que toca el cambio; si cambia una regla, se actualiza acá en el mismo cambio.

## Rutas

`/whatsapp/chat` (`whatsapp.read`) reúne la bandeja y la conversación: historial, respuesta de texto, envío de formularios, revisión de sugerencias del asistente, respuestas de formularios y audios recibidos, y lo que hace el agente de «Asistente» (AS4): «Necesita una persona» y el porqué de cada respuesta. Promueve el chat elegido de `design-lab/whatsapp-chat` sin importar el laboratorio. Una instalación comparte un número: no hay claves ni configuración por operador.

`/whatsapp/asistente` (`whatsapp.configureassistant`) es «Asistente» del panel de WhatsApp: el agente principal de los casos del asistente ([tableros AS1-A a AS5](../design/asistente-casos.md)), con Perfil, Conocimiento, Casos y Límites en un solo guardado, y Probar al costado.

`/configuracion/whatsapp` (`settings.manage`) es Configuración › WhatsApp (RC3-A, 2026-11-22): el tiempo para contestar un formulario, los países que reciben códigos y la retención de los mensajes, guardados juntos como Configuración general. El menú la muestra sólo con el módulo instalado (`installedFeatures` trae `whatsapp`).

## Página del chat

- **Página.** `WhatsAppChatPage` monta la bandeja con el usuario como clave (otra cuenta empieza de cero). La conversación elegida vive en `?conversacion=` con historial del navegador; búsqueda, filtro (Todos, Sin leer o Necesita una persona) y página quedan en el estado de la bandeja. El preview usa «Borrador», el resumen de acceso o el texto del servidor (respuesta de formulario y avisos son textos fijos, sin valores). Bandeja e hilo se refrescan al recibir el aviso en vivo `whatsapp.chat` por SSE (con la pestaña oculta el refresco se difiere hasta volver a estar visible) y dejan de suscribirse ante un 403, sin sondeo periódico (ADR 0043). Un refresco fallido de la bandeja conserva lo visible y lo avisa la notificación común de la consulta; `Page` no lleva `status`, y «No se pudo cargar el chat.» aparece sólo si no hay conversaciones que mostrar. La búsqueda usa `SearchInput` (con espera); otra búsqueda, filtro o página conserva las conversaciones y el paginado mientras lee, con el aro en `role="status"` junto a los filtros, y otro lector (cuenta, idioma, permisos) empieza de cero. «Actualizar» muestra «Actualizando…» con su propio estado: los avisos en vivo no son la acción del operador. Sin conversación elegida, el panel dice «Elegí una conversación.».

## Borradores

- **Borradores.** Texto, intento y formulario se guardan por conversación en la página; cambiar de chat no los pierde y la guarda de salida considera texto escrito, un intento sin resolver o el mensaje de un formulario que editó el operador. Elegir un formulario no cuenta: su apertura la escribe la app, y después de «Cancelar» no queda nada sin enviar (O54, 2026-11-24). Cada tecla pasa por la página: las filas de la bandeja (`ChatRow`) y el historial (`ChatTimeline`) van en `memo` con callbacks estables, y sólo se redibujan el compositor y la fila que pasa a «Borrador sin enviar» (`WhatsAppChatTyping.test.tsx`, 2026-11-07).

## Asistente

- **Asistente** (AS1-A, 2026-11-11). `AssistantAgentPage` lee el agente con el actor y el idioma en la clave (otro idioma conserva lo visible mientras lee); un 403 de la lectura es «No tenés permiso». La pestaña vive en `?pestana=` (`perfil`, `conocimiento`, `casos`, `limites`) con historial; se entra por Casos, salvo con `revision` 0, que abre en Perfil con el aviso de que hasta configurarlo hace lo de hoy. Las cuatro pestañas quedan montadas (ocultas): un solo Guardar, apagado sin cambios, con la revisión leída y el 409 como Información del negocio (revisar lo guardado y conservar o usar), la guarda de salida y cada problema en su campo, con la pestaña y el caso marcados; Guardar lleva el foco al primero. Conocimiento no aparece sin el módulo (`NotInstalled`) y «Editar en Información del negocio» pide `ai.business.manage`; «Editar en el formulario», `formtemplates.manage`. Probar se apaga con su motivo si la IA no está disponible o si falta `whatsapp.read` (el asistente lee el chat real de la cuenta). En el celular, Descartar y Guardar van abajo, fijos. Textos en el namespace `whatsappAssistant`.

## Configuración › WhatsApp

- **Configuración › WhatsApp** (RC3-A). `WhatsAppSettingsPage` copia el recorrido de Configuración general: lee con `refetchOnMount` y el editor arranca de una revisión leída ahora; Guardar manda los tres valores con la revisión, un 400 marca cada campo (un país por su lugar, `allowedCountries[1]`, va al de los países) y el 409 o un guardado incierto piden «Revisar valores actuales» con la comparación. Los países se eligen en el desplegable múltiple (`whatsAppCountries` de `shared/lib/countries`, con el prefijo en gris) y uno que no estaba guardado avisa su costo una vez. Textos en `whatsapp` (`settings.*`). Límites del asistente suma «Volver a ofrecer un formulario rechazado» y «Planillas y documentos» (RC2-B), con el mismo guardado.

## El agente en el chat

- **El agente en el chat** (AS4, 2026-11-12). La bandeja suma «Necesita una persona» a Todos y Sin leer en el filtro «Mostrar», la pieza para elegir con el botón de la barra y sin cantidades (2026-11-22, por decisión del usuario; antes, un segmentado con la cantidad de cada uno), y la marca en la fila de cada conversación derivada. La conversación la muestra en la cabecera, con el motivo en una franja debajo; debajo de cada respuesta del agente va «Por qué respondió esto», lo que decidió sin mandar mensaje es una línea del historial y, en Atención manual, la sugerencia puede ser un texto que «Usar como borrador» pone en el compositor. Todo se lee con `whatsapp.read` y se va cuando el servidor deja de mandarlo. El detalle está en `components` y `api`; las palabras del agente (acciones, «Cualquier otra cosa», motivos) salen de `whatsappAssistant`, que la página carga junto con `whatsapp`.

## Pruebas

- **Pruebas.** Comportamiento con MSW (`WhatsAppChatPage.test.tsx`, `WhatsAppForms.test.tsx`, `AssistantAgentPage.test.tsx`, `WhatsAppAssistantCases.test.tsx`, `WhatsAppSettingsPage.test.tsx`); cuerpos exportados del backend en `*Http.test.tsx` y `api`; navegador en `src/test/visual` (`whatsapp*.spec`, entre ellos `whatsapp-assistant-cases`, `chatForms`, `chatCatalogs`, `formActionMessages`, `assistantAgent`, `whatsappSettings`). Ningún doble acredita Meta, el modelo ni la entrega real.
