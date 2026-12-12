import type { StockPlanningProductDetailResponse } from "@/modules/stock-planning";
import { quantity } from "./purchase-decision";

const date = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", timeZone: "UTC" });

export function StockPlanningCharts({ result, unit }: {
  result: StockPlanningProductDetailResponse["result"];
  unit: string;
}) {
  const observed = result.observations.slice(-28);
  const future = result.model ? result.forecast.slice(0, 28) : [];
  const periods = [false, true].flatMap(predicted => {
    const days = predicted
      ? future.map(point => ({ date: point.date, value: point.central }))
      : observed.map(point => ({ date: point.date, value: point.censored ? null : point.netDemand }));
    return Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => {
      const week = days.slice(i * 7, i * 7 + 7);
      const partial = week.some(day => day.value === null);
      const amount = week.every(day => day.value === null)
        ? null : week.reduce((sum, day) => sum + (day.value ?? 0), 0);
      return { predicted, partial, amount, start: week[0]!.date, end: week.at(-1)!.date };
    });
  });
  if (!periods.length) return <p>Sin ventas registradas para graficar.</p>;
  const max = Math.max(1, ...periods.map(period => period.amount ?? 0));
  return (
    <figure data-chart="weekly-demand" className="grid gap-2 text-sm">
      <figcaption className="font-medium">Ventas por semana · {unit}</figcaption>
      {periods.map((period, i) => (
        <div key={period.start}>
          {(i === 0 || period.predicted !== periods[i - 1]?.predicted) && (
            <p className="mb-2 text-xs text-muted-foreground">{period.predicted ? "Previsión · hasta 4 semanas" : "Ventas registradas"}</p>
          )}
          <div className="grid grid-cols-[7.8rem_1fr_auto] items-center gap-2 text-xs tabular-nums">
            <span>{date.format(new Date(period.start))} – {date.format(new Date(period.end))}</span>
            <div aria-hidden="true" className="h-2 rounded-full bg-muted">
              <div className={"h-full rounded-full " + (period.predicted ? "bg-primary" : "bg-foreground/60")}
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
