import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { StockPlanningDetailData, StockPlanningDetailStatus, StockPlanningProduct } from "@/modules/stock-planning";
import { StockPlanningCharts } from "./stock-planning-charts";
import { decisionLabels, purchaseDecision, quantity } from "./purchase-decision";
import { stockPlanningModelLabels } from "./stock-planning-labels";

type Props = {
  product?: StockPlanningProduct;
  outdated?: boolean;
  data: StockPlanningDetailData | null;
  open: boolean;
  status: StockPlanningDetailStatus;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
  onPurchase: (product: StockPlanningProduct) => void;
  onReviewDraft: (product: StockPlanningProduct) => void;
};

export function StockPlanningDetail({ product, outdated, data, open, status, onOpenChange, onRetry, onPurchase, onReviewDraft }: Props) {
  if (!product) return null;
  const detail = status === "success" && data?.detail.product.id === product.productId ? data.detail : null;
  const inactive = detail && !detail.recommendationAvailable;
  const changed = detail && product.forecast && detail.execution.id !== product.forecast.executionId;
  const { decision, reasons, target, shortage, pack, order, excess, forecast, hypothetical } = purchaseDecision(
    product, Boolean(outdated || changed || detail?.laterFailedExecutions.length)
  );
  const unit = product.baseUnitAbbreviation;
  const amount = (value: number) => quantity(value) + " " + unit;
  const days = product.forecast?.points.length || product.coverage.days;
  const previous = product.forecast?.previousPeriod;
  const comparisons = product.forecast?.metrics.evaluatedPoints ?? 0;
  const expiry = product.expiryRiskStock ?? 0;
  const excluded = product.unusableStock ?? 0;
  const draft = (product.draftPurchaseCount ?? 0) > 0;
  const lots = detail?.snapshots.at(-1);
  const packs = pack ? Math.round(order / pack.conversionFactor) : 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pr-5 text-left">
          <DialogTitle>{product.commercialName}</DialogTitle>
          <DialogDescription>{product.internalCode} · {product.supplierName}</DialogDescription>
        </DialogHeader>
        <section className="grid gap-2 rounded-xl border bg-muted/40 p-4">
          <h3 className="text-lg font-semibold">
            {inactive ? "Medicamento inactivo" : decision === "review" ? "Revisar antes de comprar" :
              decision === "buy" ? "Comprar " + amount(order) : decisionLabels.enough}
          </h3>
          <p className="text-sm">{shortage > 0 ? "Faltan " + amount(shortage) + " para alcanzar la meta de " + amount(target) + "." :
            "Las existencias útiles cubren la meta de " + amount(target) + "."}</p>
          {reasons.map(reason => <p key={reason} className="text-sm text-amber-800 dark:text-amber-300">{reason}</p>)}
          {pack && shortage > 0 && order > 0 && !inactive && (
            <p className="text-sm">Presentación habitual · {pack.name} de {amount(pack.conversionFactor)}.
              {" "}Al recibir {packs === 1 ? "una presentación" : quantity(packs) + " presentaciones"} quedarían {amount(product.usableStock + order)} útiles
              {excess > 0 ? ", " + amount(excess) + " por encima de la meta." : "."}</p>
          )}
          {!hypothetical && forecast?.estimatedCost != null && order > 0 && !inactive &&
            <p className="text-sm">Costo estimado de {amount(order)} · Bs {forecast.estimatedCost.toFixed(2)}</p>}
        </section>
        <dl className="grid gap-2 text-sm">
          {[
            ...(previous ? [[days === 1 ? "Venta del día anterior" : "Venta registrada en los " + days + " días previos", amount(previous.netDemand)]] : []),
            [days === 1 ? "Venta prevista para el próximo día" : "Venta prevista en " + days + " días", forecast ? amount(forecast.centralDemand) : "Sin estimación"],
            ["Mínimo configurado", amount(product.minimumStock)],
            ...(forecast && forecast.safetyStock > 0 ? [["Reserva por variación de ventas", amount(forecast.safetyStock)]] : []),
            ["Existencias útiles", amount(product.usableStock)]
          ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}
        </dl>
        {forecast && !previous && <p className="text-sm text-muted-foreground">
          Faltan días con datos o con existencias para comparar ambos periodos completos.
        </p>}
        {previous && days > 1 && <p className="text-sm text-muted-foreground">
          {previous.sellingDays === 0 ? "No hubo ventas netas en el periodo anterior." :
            `Hubo ventas netas en ${previous.sellingDays} de los ${days} días anteriores.`}
          {product.confidence === "low" && comparisons >= 2 && product.forecast?.engineVersion === "four-week-forecast-v2" &&
            ` Se comparó la previsión con las ventas reales de ${comparisons} periodos. Cuando se vende poco, incluso una diferencia pequeña puede reducir la confianza.`}
        </p>}
        {(expiry > 0 || excluded > 0) && <p className="text-sm">
          De {amount(product.usableStock + expiry + excluded)} registradas, se excluyen {amount(expiry)} por riesgo de vencimiento y {amount(excluded)} por estar vencidas o fuera de uso.
        </p>}
        {draft && !inactive && <Button variant="outline" onClick={() => onReviewDraft(product)}>Revisar borradores · {amount(product.draftPurchaseQuantity ?? 0)}</Button>}
        {decision === "buy" && detail && !inactive && !changed &&
          <Button onClick={() => onPurchase(product)}>Preparar compra de {amount(order)}</Button>}
        {status === "loading" && <p role="status">Cargando ventas…</p>}
        {status === "error" && <Button variant="outline" onClick={onRetry}>No se pudo cargar el detalle. Reintentar</Button>}
        {changed && <p role="alert">Hay un cálculo más reciente. Cierra el detalle y actualiza la lista.</p>}
        {detail && !changed && <>
          <StockPlanningCharts result={detail.result} unit={unit} />
          <details className="border-t pt-3 text-sm">
            <summary className="cursor-pointer font-medium">Cómo se calculó y qué lotes se registraron</summary>
            <p className="mt-3">{stockPlanningModelLabels[detail.result.model ?? "none"]} · Ventas hasta {detail.result.historyEndDate}.</p>
            <p className="mt-2">Se toma la mayor cantidad entre el mínimo y la venta prevista con reserva. Se restan las existencias útiles y se completa la presentación de compra.</p>
            {lots && <p className="mt-3 font-medium">Registro de lotes del {lots.date}</p>}
            {lots?.lots.map(lot => <p key={lot.batchId}>{lot.batchNumber ?? "Sin número"} · {amount(lot.availableQuantity)} · Vence {lot.expirationDate ?? "sin fecha"}</p>)}
          </details>
        </>}
      </DialogContent>
    </Dialog>
  );
}
