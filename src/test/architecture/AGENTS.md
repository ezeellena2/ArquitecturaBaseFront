# Architecture: controles del front

Inspecciona fuentes productivas, dependencias entre áreas, reglas de uso del sistema visual y el tamaño de las cadenas de guías. Sigue las instrucciones de `src/test`.

- Las reglas tienen ejemplos positivos y negativos y verifican los consumidores reales.
- `featureDependencies.test.ts` impide imports/reexports entre features y dependencias de shared hacia features, incluidos tipos e imports dinámicos literales, por alias o rutas relativas. No agregar excepciones para piezas comunes: ubicarlas en shared.
- Usar el AST de TypeScript: comentarios, alias de imports y constantes no deben producir resultados engañosos.
- Las features componen la biblioteca. Una necesidad nueva se implementa allí; no agregar exclusiones para conservar una copia local.
- `designArchitecture.test.ts` también impide que un locale vuelva a ofrecer «Cambios sin guardar» o «Unsaved changes» como estado (`unsavedStatusTexts`): un texto que lo nombra dentro de una frase, como el aviso de salida o la marca «Nuevo, sin guardar», no cuenta.
- La regla `legend` de `inspectDesign` frena las leyendas explicativas (decisión del usuario, 2026-10-31): un `t("clave")` sin valores en el `hint` de `FormField`/`PhoneField`, la `description` de `CheckboxField`, de una opción de `RadioGroupField` o de `EmptyState`, o en `DialogDescription`. La explicación va en `help` (la (i)); un texto con valores es un dato y no cuenta. No ve un párrafo suelto. Una leyenda que el usuario aprobó conservar porque no explica cómo funciona algo va en `keptLegends` de `designArchitecture.test.ts`, por archivo y clave y con su motivo; no se excluye un archivo entero.
- `instructionChainSize.test.ts` falla si la cadena de guías de alguna carpeta pasa de 30.000 bytes y dice cuál y cuánto mide. `instructionChains.ts` la mide con la regla de `InstructionChains` del backend: cada `AGENTS.md` y `CLAUDE.md` desde la raíz, lo que importan con `@` fuera de código, cada archivo una vez y en bytes UTF-8 con LF. Saltea lo generado y las copias de trabajo (`node_modules`, `dist`, `.claude`, `.artifacts`…): una carpeta nueva de herramientas se suma a `skippedFolders`. Si se pasa, el detalle va a su [documento de detalle](../../../docs/mapa-de-instrucciones.md#documentos-de-detalle); no se sube el límite.
- `noPollingQueries.test.ts` prohíbe `refetchInterval`/`refetchIntervalInBackground` y los bucles imperativos con `setInterval` o `setTimeout` que hacen pedidos HTTP fuera de la lista transitoria de `LV2`–`LV4` (ADR 0043); sólo se admiten relojes visuales locales y esperas de entrada (`debounce`). Si un archivo listado deja de sondear, falla hasta quitarlo de la lista.
- Estas pruebas verifican límites, no geometría. Las medidas calculadas, scroll y capturas se prueban en `../visual`.

Referencia: [estándar aplicado](../../../docs/guides/estandar-visual.md).
