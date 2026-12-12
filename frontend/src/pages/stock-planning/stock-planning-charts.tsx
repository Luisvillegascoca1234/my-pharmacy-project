import type { StockPlanningProduct, StockPlanningProductDetailResponse } from "@/modules/stock-planning";
import { quantity } from "./purchase-decision";

const date = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", timeZone: "UTC" });

export function SalesComparison({ product }: { product: StockPlanningProduct }) {
  const { forecast, result, baseUnitAbbreviation: unit } = product;
  if (result.kind !== "demand_forecast") return <span className="text-xs text-muted-foreground">Sin estimación</span>;

  const days = forecast?.points.length || product.coverage.days;
  const previous = forecast?.previousPeriod;
  const predicted = result.centralDemand;
  const max = Math.max(previous?.netDemand ?? 0, predicted);
  const width = (amount: number) => max > 0 ? (amount / max * 100) + "%" : "0%";
  const period = days === 1 ? "1 día" : days + " días";
  return (
    <span className="grid grid-cols-[auto_minmax(2rem,1fr)_auto] items-center gap-x-2 gap-y-1.5 text-xs tabular-nums">
      <span className="text-muted-foreground">{days === 1 ? "Día anterior" : period + " previos"}</span>
      <span aria-hidden="true" className={previous ? "h-2 overflow-hidden rounded-full bg-muted" : "border-t border-dashed"}>
        {previous && <span className="block h-full rounded-full bg-slate-400 dark:bg-slate-500" style={{ width: width(previous.netDemand) }} />}
      </span>
      <span className="text-right text-muted-foreground">{previous ? quantity(previous.netDemand) + " " + unit : "Sin comparar"}</span>
      <span className="font-medium">{days === 1 ? "Próximo día" : "Próximos " + period}</span>
      <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-teal-600 dark:bg-teal-400" style={{ width: width(predicted) }} />
      </span>
      <span className="text-right font-semibold">{quantity(predicted)} {unit}</span>
    </span>
  );
}

export function StockPlanningCharts({ result, unit }: {
  result: StockPlanningProductDetailResponse["result"];
  unit: string;
}) {
  const future = result.model ? result.forecast : [];
  const observed = result.observations.slice(-(future.length || 28));
  const groupDays = 7 * Math.max(1, Math.ceil(future.length / 49));
  // Align both sides by day in the period and label the final short group.
  const periods = [false, true].flatMap(predicted => {
    const days = predicted
      ? future.map(point => ({ date: point.date, value: point.central }))
      : observed.map(point => ({ date: point.date, value: point.censored ? null : point.netDemand }));
    return Array.from({ length: Math.ceil(days.length / groupDays) }, (_, i) => {
      const week = days.slice(i * groupDays, (i + 1) * groupDays);
      const partial = week.some(day => day.value === null);
      const amount = week.every(day => day.value === null)
        ? null : week.reduce((sum, day) => sum + (day.value ?? 0), 0);
      return { predicted, partial, amount, length: week.length, start: week[0]!.date, end: week.at(-1)!.date };
    });
  });
  if (!periods.length) return <p>Sin ventas registradas para graficar.</p>;
  const max = Math.max(...periods.map(period => period.amount ?? 0)) || 1;
  return (
    <figure data-chart="weekly-demand" className="grid gap-2 text-sm">
      <figcaption className="font-medium">{groupDays === 7 ? "Ventas por semana" : "Ventas cada " + groupDays + " días"} · {unit}</figcaption>
      {periods.map((period, i) => (
        <div key={period.start}>
          {(i === 0 || period.predicted !== periods[i - 1]?.predicted) && (
            <p className="mb-2 text-xs text-muted-foreground">{period.predicted ? "Previsión" : "Ventas registradas"}</p>
          )}
          <div className="grid grid-cols-[7.8rem_1fr_auto] items-center gap-2 text-xs tabular-nums">
            <span>{date.format(new Date(period.start))}{period.length > 1 && " – " + date.format(new Date(period.end))}
              {period.length < groupDays && <span className="block text-muted-foreground">{period.length === 1 ? "1 día" : period.length + " días"}</span>}
            </span>
            <div aria-hidden="true" className="h-2 rounded-full bg-muted">
              <div className={"h-full rounded-full " + (period.predicted ? "bg-teal-600 dark:bg-teal-400" : "bg-slate-400 dark:bg-slate-500")}
                style={{ width: ((period.amount ?? 0) / max * 100) + "%" }} />
            </div>
            <span className="min-w-10 text-right">{period.amount === null ? "Sin datos" : quantity(period.amount)}{period.partial && "*"}</span>
          </div>
        </div>
      ))}
      {periods.some(period => period.partial) && <p className="text-xs text-muted-foreground">* Se excluyen los días sin existencias.</p>}
    </figure>
  );
}
