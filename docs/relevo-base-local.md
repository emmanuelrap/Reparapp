# Relevo de la base local

[Volver a pendientes por módulo](pendientes.md). Usa datos ficticios. No publiques ni modifiques servicios remotos; no repitas pruebas cerradas sin un cambio que las afecte.

## Línea base verificada

- La comprobación de tipos de app y pruebas pasó. La suite local terminó con **1735 aprobadas, 0 fallidas y 3 omitidas**. [Salida de la suite final](../.atl/relevo-base-local-regresion-final.txt).
- El foco del conflicto de guardado se verificó aparte en el navegador integrado: no se deduce de la suite. Ver [evidencia](pendientes-general-2.md).
- Las tres pruebas excluidas por defecto se ejecutaron aparte y aprobaron en Edge: aislamiento al cambiar de alcance, reintento inmediato del diario y recuperación montada con foco y captura.
- Esta línea base no acredita dispositivo nativo, coordinación entre procesos ni resultados conectados.

## Encargos de implementación y verificación

| Corte | Archivos y punto de partida | Criterio de aceptación |
| --- | --- | --- |
| ~~Conceptos: confirmación de foco con otra acción en curso~~ — [verificado en Edge a 320 px](../.atl/item-focus-retained-20261118/run.mjs) | `apps/mobile/src/ui/JobItemsPanel.tsx`, `item-stale-save.test.cjs` y [evidencia de foco](pendientes-general-2.md). El camino Enter → aviso → Tab → Reintentar ya está comprobado. | Guardado local demorado: el aviso apareció sin mover el foco del otro control; la captura externa sigue intacta y el escritor recibió cero llamadas. Sin cambios de producto ni red externa. |
| ~~Compacto: abrir Reactivar sin completar la acción~~ — [verificado](../.atl/piloto-a-catalogos/) | `apps/mobile/src/ui/SupplyCatalogScreen.tsx` y [pendientes de diseño](pendientes-diseno.md). Reusar la maqueta `.atl/store-archived-extreme-20261117`; el listado y la nota ya están comprobados. | En contenedor de 320 px, la confirmación identifica la tienda, sus botones quedan alcanzables sin desplazamiento horizontal y cancelar no invoca el escritor. |

## No tratar como trabajo mecánico

La revisión de pendientes distingue **defecto corregido con cobertura parcial** de **defecto aún reproducible**. Los ítems abiertos de concurrencia de fichas, catálogos, seguimiento, pagos y avisos describen protecciones ya comprobadas dentro de una ejecución; sus casillas no se cierran porque quedan casos entre procesos, nativos o conectados. No repetir esa caracterización.

**Garantías y reemplazos — recuperación local verificada.** Si la lectura cambia durante la preparación y falla la limpieza, la intención local recuperada indica que no salió y no ofrece reenviarla. Si el intento pudo salir (o el diario es anterior al cambio), se conserva íntegro y solo se ofrece el reintento explícito de la misma solicitud. No hay reenvío ni descarte automático. El 17 de noviembre se comprobaron ambas ramas recargando en Edge con los dos diarios reales, almacenamiento local y ninguna solicitud externa ([resultado](../.atl/warranty-replacement-reopen/resultado.txt)). Repetir solo si cambia el diario o la recuperación: `node .atl/warranty-replacement-reopen/run.mjs`. La carrera y el fallo de limpieza se reproducen en `apps/mobile/src/ui/warranty-replacement-unsent-remount.test.cjs`.

La marca se vuelve conservadora **antes** de intentar el transporte; una interrupción justo en ese punto puede quedar como incierta aun sin envío. Esto no prueba exclusión entre procesos independientes ni fija una versión en el servidor.

- **Multimedia nativa:** la cola y las reservas protegen una ejecución, no procesos independientes. La referencia durable de limpieza sigue pendiente; no agregar barridos ni usar un archivo de Expo como cerrojo sin garantía de exclusión. Ver [contrato](job-media-contract.md) y [evidencia](pendientes-archivos-2.md).
- **Garantía y reemplazo:** la revisión visual no fija la versión de la pieza en el contrato remoto. No introducir nuevas operaciones ni cambiar SQL para darlo por cerrado. Ver [reemplazo](pendientes-general-1.md) y [garantías](pendientes-pagos-1.md).
- **Dispositivo e integraciones:** una maqueta web o un adaptador nativo simulado no acredita hardware, autenticación conectada ni publicación. Mantener las casillas correspondientes abiertas.
