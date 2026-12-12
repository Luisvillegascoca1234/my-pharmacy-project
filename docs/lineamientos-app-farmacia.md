# Operación de la farmacia

El sistema cubre una sucursal. Cada operación debe permitir reconstruir qué se dispensó o recibió, en qué cantidad y unidad, de qué lote, a qué costo o precio, quién intervino y cuándo. Las correcciones conservan el registro original y su motivo.

## Responsabilidades

Las facultades de los tres roles son fijas. Al asignar un rol a una cuenta se cambia el alcance de esa persona. La matriz de facultades es de consulta.

- El Vendedor atiende el mostrador y opera su propia caja, sus ventas y sus carritos pendientes.
- El Administrador supervisa la operación de los vendedores, gestiona abastecimiento y ajustes, y consulta costos, planificación, reportes y exportaciones.
- El Superadministrador también gestiona usuarios, configuración general y SIAT, consulta la auditoría completa y controla el recálculo de la planificación.

## Abastecimiento e inventario

Cada producto tiene un proveedor y una unidad base. Una presentación comercial se expresa en unidades base mediante su equivalencia. La recepción conserva la equivalencia y el costo de ese momento. El NIT del proveedor es opcional y único cuando se registra.

Una compra en borrador no suma existencias. La fecha comercial de la compra y el momento de recepción son datos distintos. Cada partida inventariable recibida registra lote y vencimiento. Dos recepciones del mismo lote físico pueden tener costos distintos. Se conserva el costo de cada entrada para la valoración y el margen.

Solo se puede anular directamente una recepción si cada partida conserva su cantidad original. La anulación registra la salida inversa. Los ajustes manuales requieren motivo y trazabilidad por lote.

## Dispensación y caja

Cada operador puede tener una caja abierta. Un carrito pendiente vence a los tres días de su creación. No reserva existencias ni fija precios. Al cobrar se verifica la disponibilidad, se registra el pago en efectivo y se emite el comprobante interno. Reintentar un mismo cobro no debe duplicar la venta.

Se dispensa primero el lote habilitado que vence antes (FEFO). A igual vencimiento se prioriza la entrada más antigua. Se excluyen lotes vencidos, bloqueados, anulados o agotados. Una venta puede consumir varias partidas. Si falta mercadería, se rechaza la operación completa.

Cada venta suma a caja su total, que corresponde al efectivo recibido menos el cambio. El cierre registra el efectivo contado, cualquier diferencia y quién abrió y cerró la caja. El Administrador y el Superadministrador pueden cerrar cajas de otros operadores y descartar carritos activos o vencidos. Una sesión cerrada no se reabre.

| Situación | Tratamiento |
| --- | --- |
| Venta anulable con caja abierta | La anulación revierte el pago, ajusta caja y repone las partidas originales. |
| Devolución después del cierre | Administración registra una devolución total por venta, con su importe y reposición por lote, sin modificar la caja cerrada. |
| Factura preparada vigente | Debe cancelarse antes de la devolución. Cancelarla por sí sola no revierte la venta. |

Los comprobantes y facturas preparadas son internos. La emisión fiscal mediante SIAT queda fuera del alcance actual. Los reportes diarios distinguen ventas brutas, anulaciones, devoluciones y neto, con hora de Bolivia.

## Planificación de stock

Se estima la demanda a partir de ventas válidas, descontando las devoluciones que restituyen existencias. Compras, ajustes y mermas no son ventas. Un día sin ventas con producto disponible aporta un cero. Un día completo sin disponibilidad impide observar la demanda.

La cantidad a reponer depende de la cobertura, la protección elegida, el mínimo del producto y las existencias aprovechables antes del vencimiento. La diferencia positiva se redondea a la presentación preferida. Una compra en borrador no reduce esa cantidad. Sin historial suficiente se identifica la referencia basada en el mínimo. La sugerencia nunca genera una compra ni modifica el inventario.

El [manual de planificación](../docs-app/content/docs/planificacion-stock.mdx) detalla los cálculos y sus límites. Los datos de demostración son simulados.
