import type { StockPlanningProduct } from "@/modules/stock-planning";

export const decisionLabels = { buy: "Comprar", review: "Revisar", enough: "Suficiente" };
export type Decision = keyof typeof decisionLabels;
const formatter = new Intl.NumberFormat("es-BO", { maximumFractionDigits: 2 });
export const quantity = (value: number) => value > 0 && value < 0.01 ? "< 0,01" : formatter.format(value);

function confidenceReason(product: StockPlanningProduct) {
  const forecast = product.forecast;
  if (product.warnings.includes("high_censorship")) return "Faltaron existencias muchos días. Revisa las ventas antes de pedir.";
  if (product.warnings.includes("limited_evidence")) return "Hay pocos días con ventas para estimar la demanda.";
  if (forecast && forecast.metrics.evaluatedPoints < 2) return "Hay pocos periodos anteriores para comparar las ventas.";
  if (forecast?.engineVersion === "four-week-forecast-v2" && product.maturity === "operational") {
    const error = quantity(forecast.metrics.meanAbsoluteError);
    return `Confianza baja. La previsión se desvió en promedio ${error} ${product.baseUnitAbbreviation} por periodo.`;
  }
  return "Confianza baja. Revisa las ventas recientes antes de pedir.";
}

export function purchaseDecision(product: StockPlanningProduct, outdated = false) {
  const { result, usableStock, minimumStock } = product;
  const forecast = result.kind === "demand_forecast" ? result : null;
  const target = product.maturity === "no_observed_demand" ? minimumStock : forecast?.targetStock ?? minimumStock;
  const shortage = Math.max(0, Math.round((target - usableStock) * 1e6) / 1e6);
  const pack = result.preferredPresentation;
  // A minimum-only simulation does not turn a zero-demand run into a purchase.
  const hypothetical = product.maturity === "no_observed_demand";
  const order = hypothetical && pack
    ? Math.ceil(Number((shortage / pack.conversionFactor).toFixed(9))) * pack.conversionFactor
    : result.quantityBase;
  const excess = Math.max(0, order - shortage);
  const reasons: string[] = [];
  if (outdated || product.risks?.includes("stale")) reasons.push("Cálculo anterior. Solicita un recálculo antes de decidir.");
  if ((product.draftPurchaseCount ?? 0) > 0) reasons.push("Hay una compra en borrador. Revisa si cubre el faltante.");
  if ((product.expiryRiskStock ?? 0) > 0) reasons.push("Hay unidades que podrían vencer antes de venderse.");
  if (!forecast) reasons.push("Historial insuficiente. Solo se compara con el mínimo.");
  else if (hypothetical) reasons.push("Sin ventas observadas. La presentación solo ilustra cómo cubrir el mínimo.");
  else if (forecast.centralDemand === 0) reasons.push("No se prevén ventas en este periodo. Revisa el mínimo.");
  else if (product.confidence === "low" || product.confidence === "none" || product.maturity === "low_confidence")
    reasons.push(confidenceReason(product));
  if (shortage > 0 && pack && excess >= shortage) reasons.push("La presentación habitual cubre al menos el doble del faltante.");
  if (shortage > 0 && order <= 0 && reasons.length === 0) reasons.push("Confirma la cantidad a reponer.");
  const decision: Decision = reasons.length ? "review" : shortage > 0 ? "buy" : "enough";
  return { decision, reasons, target, shortage, pack, order, excess, forecast, hypothetical };
}
