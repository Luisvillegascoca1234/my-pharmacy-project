import { createHash } from "node:crypto";

export const FORECAST_ENGINE_VERSION = "four-week-forecast-v2";
export const FORECAST_RULES_VERSION = "coverage-mae-v2";
export const MAX_HISTORY_DAYS = 731;
const CENTRAL_INTERVAL_Z = 1.2815515655446004;

export type DemandPoint = {
  date: string;
  grossDemand: number;
  returnedQuantity: number;
  netDemand: number;
  censored: boolean;
};

export type ForecastModelName = "moving_average" | "seasonal_naive_weekly";

export type ForecastMetrics = {
  scaledError: number;
  meanAbsoluteError: number;
  bias: number;
  evaluatedPoints: number;
};

export type ForecastResult = {
  maturity: "no_history" | "low_confidence" | "operational" | "no_observed_demand";
  confidence: "none" | "low" | "medium" | "high";
  model: ForecastModelName | null;
  parameters: Record<string, number | string | boolean>;
  metrics: ForecastMetrics;
  fingerprint: string;
  warnings: string[];
  observed: DemandPoint[];
  forecast: Array<{ date: string; central: number; lower80: number; upper80: number }>;
};

type Candidate = {
  name: ForecastModelName;
  parameters: Record<string, number | string | boolean>;
  predict: (index: number) => number;
};

export function buildDailyDemand(input: {
  historyStartDate: string;
  historyEndDate: string;
  sales: Array<{ date: string; quantity: number }>;
  returns: Array<{ date: string; quantity: number }>;
  unavailableDates: ReadonlySet<string>;
}): DemandPoint[] {
  const end = parseDate(input.historyEndDate);
  const earliestAllowed = addDays(end, -(MAX_HISTORY_DAYS - 1));
  const start = new Date(Math.max(parseDate(input.historyStartDate).getTime(), earliestAllowed.getTime()));
  const sales = sumByDate(input.sales);
  const returns = sumByDate(input.returns);
  const result: DemandPoint[] = [];
  for (let date = start; date.getTime() <= end.getTime(); date = addDays(date, 1)) {
    const key = formatDate(date);
    const grossDemand = nonNegative(sales.get(key) ?? 0);
    const returnedQuantity = nonNegative(returns.get(key) ?? 0);
    result.push({
      date: key,
      grossDemand,
      returnedQuantity,
      netDemand: nonNegative(grossDemand - returnedQuantity),
      censored: input.unavailableDates.has(key)
    });
  }
  return result;
}

export function forecastDemand(
  points: DemandPoint[],
  horizonDays: number,
  thresholds = { minimumHistoryWeeks: 12, minimumDemandDays: 4, operationalDemandDays: 12 }
): ForecastResult {
  if (points.length === 0) {
    throw new Error("At least one daily demand point is required.");
  }
  if (!Number.isInteger(horizonDays) || horizonDays <= 0) {
    throw new Error("Forecast horizon must be a positive whole number of days.");
  }
  const observed = points.slice(-MAX_HISTORY_DAYS);
  const trainable = observed.filter((point) => !point.censored);
  const values = trainable.map((point) => point.netDemand);
  const calendarValues = observed.map((point) => point.censored ? null : point.netDemand);
  const demandDays = values.filter((value) => value > 0).length;
  const minimumHistoryDays = thresholds.minimumHistoryWeeks * 7;
  const warnings: string[] = [];
  const censoredRatio = observed.filter((point) => point.censored).length / observed.length;

  if (censoredRatio > 0) warnings.push("censored_days_excluded");
  if (censoredRatio > 0.3) warnings.push("high_censorship");

  let maturity: ForecastResult["maturity"];
  if (trainable.length >= minimumHistoryDays && demandDays === 0) {
    maturity = "no_observed_demand";
    warnings.push("no_observed_demand");
  } else if (observed.length < minimumHistoryDays || demandDays < thresholds.minimumDemandDays) {
    maturity = "no_history";
    warnings.push("insufficient_history");
  } else if (demandDays < thresholds.operationalDemandDays || censoredRatio > 0.3) {
    maturity = "low_confidence";
    warnings.push("limited_evidence");
  } else {
    maturity = "operational";
  }

  if (maturity === "no_history" || maturity === "no_observed_demand") {
    return emptyResult(observed, horizonDays, maturity, warnings, thresholds);
  }

  const candidates = createCandidates(calendarValues);
  const scores = candidates.map(candidate => backtest(calendarValues, horizonDays, candidate.name));
  const weeklyWins = scores[1]!.meanAbsoluteError < scores[0]!.meanAbsoluteError;
  const winner = weeklyWins ? candidates[1]! : candidates[0]!;
  const metrics = weeklyWins ? scores[1]! : scores[0]!;
  const recent = observedValues(calendarValues.slice(-28));
  if (!recent.length) {
    warnings.push("insufficient_recent_availability");
    return emptyResult(observed, horizonDays, "no_history", warnings, thresholds);
  }
  if (metrics.evaluatedPoints === 0) warnings.push("backtest_unavailable");
  if (!recent.some(value => value > 0)) warnings.push("no_recent_sales");
  if (recent.length < 20 || metrics.evaluatedPoints < 2 || !recent.some(value => value > 0)) {
    maturity = "low_confidence";
  }
  const start = parseDate(observed.at(-1)!.date);
  // Daily dispersion around the selected pattern, in base units.
  const residuals = calendarValues.slice(-28).flatMap((value, index) =>
    value === null ? [] : [value - winner.predict(index)]);
  const spread = CENTRAL_INTERVAL_Z * standardDeviation(residuals);
  const forecast = Array.from({ length: horizonDays }, (_, index) => {
    const central = nonNegative(winner.predict(index));
    return {
      date: formatDate(addDays(start, index + 1)),
      central,
      lower80: nonNegative(central - spread),
      upper80: nonNegative(central + spread)
    };
  });
  const confidence = maturity === "low_confidence" || metrics.scaledError > 0.5
    ? "low" : metrics.evaluatedPoints >= 4 && metrics.scaledError <= 0.2 ? "high" : "medium";
  const fingerprint = hashResult({
    observed, candidate: winner, metrics, horizonDays, thresholds, maturity, confidence, warnings, forecast
  });
  return {
    maturity, confidence, model: winner.name, parameters: winner.parameters,
    metrics, fingerprint, warnings, observed, forecast
  };
}

// Index zero is the day immediately after the training window.
function createCandidates(values: Array<number | null>): Candidate[] {
  const window = values.slice(-28);
  const average = mean(observedValues(window));
  const weekdays = Array.from({ length: 7 }, (_, day) => {
    const samples = observedValues(window.filter((_, index) =>
      (index + 28 - window.length) % 7 === day));
    return samples.length ? mean(samples) : average;
  });
  return [
    { name: "moving_average", parameters: { windowDays: 28 }, predict: () => average },
    { name: "seasonal_naive_weekly", parameters: { weeks: 4 }, predict: index => weekdays[index % 7]! }
  ];
}

// Compare accumulated demand over the actual coverage period. Unavailable
// days contribute neither an observation nor an estimate to the score.
function backtest(values: Array<number | null>, days: number, name: ForecastModelName): ForecastMetrics {
  const errors: number[] = [];
  const totals: number[] = [];
  const end = values.length - days;
  for (let cut = end; cut >= 28 && cut > end - 6 * 7; cut -= 7) {
    const training = values.slice(cut - 28, cut);
    const target = values.slice(cut, cut + days);
    if (observedValues(training).length < 14 || observedValues(target).length < days / 2) continue;
    const model = createCandidates(training).find(candidate => candidate.name === name)!;
    const actual = observedValues(target).reduce((sum, value) => sum + value, 0);
    const estimate = target.reduce<number>((sum, value, i) => sum + (value === null ? 0 : model.predict(i)), 0);
    totals.push(actual);
    errors.push(estimate - actual);
  }
  const mae = mean(errors.map(Math.abs));
  return {
    meanAbsoluteError: round(mae),
    scaledError: round(mae / Math.max(1, mean(totals))),
    bias: round(mean(errors)),
    evaluatedPoints: errors.length
  };
}

function emptyResult(
  observed: DemandPoint[],
  horizonDays: number,
  maturity: "no_history" | "low_confidence" | "no_observed_demand",
  warnings: string[],
  thresholds: { minimumHistoryWeeks: number; minimumDemandDays: number; operationalDemandDays: number }
): ForecastResult {
  const start = parseDate(observed.at(-1)!.date);
  const forecast = Array.from({ length: horizonDays }, (_, index) => ({
    date: formatDate(addDays(start, index + 1)), central: 0, lower80: 0, upper80: 0
  }));
  const metrics = { scaledError: 0, meanAbsoluteError: 0, bias: 0, evaluatedPoints: 0 };
  const confidence = "none";
  return {
    maturity, confidence, model: null, parameters: {}, metrics,
    fingerprint: hashResult({
      observed,
      candidate: null,
      metrics,
      horizonDays,
      thresholds,
      maturity,
      confidence,
      warnings,
      forecast
    }),
    warnings, observed, forecast
  };
}

function hashResult(input: {
  observed: DemandPoint[];
  candidate: Candidate | null;
  metrics: ForecastMetrics;
  horizonDays: number;
  thresholds: { minimumHistoryWeeks: number; minimumDemandDays: number; operationalDemandDays: number };
  maturity: ForecastResult["maturity"];
  confidence: ForecastResult["confidence"];
  warnings: string[];
  forecast: ForecastResult["forecast"];
}) {
  return createHash("sha256").update(JSON.stringify({
    engineVersion: FORECAST_ENGINE_VERSION,
    rulesVersion: FORECAST_RULES_VERSION,
    observed: input.observed,
    model: input.candidate?.name ?? null,
    parameters: input.candidate?.parameters ?? {},
    metrics: input.metrics,
    horizonDays: input.horizonDays,
    thresholds: input.thresholds,
    maturity: input.maturity,
    confidence: input.confidence,
    warnings: input.warnings,
    forecast: input.forecast
  })).digest("hex");
}

function observedValues(values: Array<number | null>) {
  return values.filter((value): value is number => value !== null);
}

function sumByDate(entries: Array<{ date: string; quantity: number }>) {
  const result = new Map<string, number>();
  for (const entry of entries) result.set(entry.date, (result.get(entry.date) ?? 0) + entry.quantity);
  return result;
}

function parseDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function addDays(value: Date, days: number) {
  const result = new Date(value);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function mean(values: number[]) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function standardDeviation(values: number[]) {
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

function nonNegative(value: number) {
  return round(Math.max(0, Number.isFinite(value) ? value : 0));
}

function round(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}
