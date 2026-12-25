# Test: arnés del front

`setup.ts` prepara Vitest/jsdom y MSW; `mocks` contiene servidor y contratos simulados; `utils` renderiza con providers y router de la app.

## Al modificar

- Esta guía tiene las reglas del arnés; las cohortes HTTP de cada familia y la corrida conjunta están en el [detalle del arnés](../../docs/guides/arnes-de-pruebas.md). Si cambia una cohorte, se actualiza ahí en el mismo cambio.
- Reutilizá `renderWithProviders` o `renderRouteWithProviders`; `renderWithProviders` aísla su QueryClient y no reintenta; `renderRouteWithProviders` y `renderInRouterWithProviders` usan el de la app, así que el test lo vacía con `queryClient.clear()`.
- Simulá HTTP con MSW y conservá formas de respuestas del backend. Los handlers de un escenario se restauran.
- Las cohortes que exporta el backend viven en `fixtures/*-http`, una carpeta por familia, con su procedencia y SHA256 ([las familias](../../docs/guides/arnes-de-pruebas.md#cohortes-por-familia)); `httpCohort` las lee intactas y la variable de entrada de cada familia apunta a una salida nueva del productor. No serializar DTOs a mano como prueba de contrato real; los dobles complementan comportamiento y no acreditan Meta.
- Consultá por rol, texto accesible y comportamiento. Para páginas lazy esperá `findBy` o `waitFor`.
- Radix se abre por teclado en tests; revisá stubs de jsdom antes de cambiar producto para corregir una limitación del entorno.
- Un botón o una casilla apagados con motivo llevan `aria-disabled` y no `disabled` (MA1-A): se comprueban con `toHaveAttribute("aria-disabled", "true")`, no con `toBeDisabled()`. `setup.ts` hace que `toBeEnabled()` tampoco cuente `aria-disabled="true"` como habilitado, así un `waitFor` espera a que se vaya el motivo. Cuando el motivo aparece o se va, `DisabledReason` dibuja otro control: se busca de nuevo dentro del `waitFor`, sin guardar el de antes.
- Layout, scroll, sticky y foco ocluido necesitan navegador: una assertion de clases no demuestra geometría. `setup.ts` da al viewport el tamaño de la ventana y a cada elemento una caja que lo cubre, solo para que `hideWhenDetached` no oculte los popovers en jsdom.
- `architecture` comprueba dependencias entre features, independencia de shared, límites del sistema visual y el tamaño de las cadenas de guías; `visual` tiene el catálogo con componentes reales y Playwright. Sus capturas y geometría completan Vitest; la entrada y los dobles son exclusivamente de pruebas.
- Mensajes: verificar canal y cantidad, recuperación y borrador además del texto. Las pruebas
  del dueño global usan la política real de QueryCache; aislar caché o apagar retries no debe
  quitar sus callbacks. La arquitectura visual verifica el montaje único de Toaster; los límites
  de imports directos de Sonner y la migración de canales siguen el plan transversal.
- Sonner guarda los avisos en un estado del módulo que sobrevive a cada test. Al terminar cada uno, `setup.ts` espera a
  que terminen de irse los avisos que se estaban yendo, retira los demás y desmonta: un test no necesita
  `toast.dismiss()` en su `afterEach` (`notificationCleanup.test.tsx`).
- La corrida completa de Vitest excluye `.test-artifacts` y usa la mitad de los hilos (`maxWorkers: "50%"`); una que falla se corrige y se repite, y vale la última en verde ([detalle](../../docs/guides/arnes-de-pruebas.md#la-cohorte-histórica-de-catálogos-y-la-corrida-completa)).

## Referencias

- [Convenciones de pruebas](../../docs/architecture.md).
- [Compatibilidad y setup](setup.ts).
- [Render con providers](utils/renderWithProviders.tsx).
- [Contrato y cierre de mensajes](../../docs/guides/mensajes-y-estados.md#cuándo-se-puede-dar-por-unificada-una-pantalla).
- [Cohortes HTTP y corrida conjunta](../../docs/guides/arnes-de-pruebas.md).
