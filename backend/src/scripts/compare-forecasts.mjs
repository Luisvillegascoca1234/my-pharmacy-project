// Offline study. Run with Node 22.13+ from a checkout with the original engine in Git history.
import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { forecastDemand } from "../modules/stock-planning/forecasting/forecast-engine.ts";
import { generateSyntheticForecastScenarios } from "../modules/stock-planning/forecasting/synthetic-scenarios.ts";

const revision = "6661b39bf35c5fa53f8ec481555b8e6ba2d36118";
const source = execFileSync("git", ["show", revision + ":backend/src/modules/stock-planning/forecasting/forecast-engine.ts"], {
  cwd: fileURLToPath(new URL("../../", import.meta.url)), encoding: "utf8"
});
const legacy = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(source)).toString("base64"));
const scenarios = generateSyntheticForecastScenarios({ profile: "standard", seed: 20260723 });
const days = 30;
const rows = [];
for (const scenario of scenarios) {
  const series = scenario.knownTruth.map(({ date, observedDemand, censored }) => ({
    date, grossDemand: observedDemand, netDemand: observedDemand, returnedQuantity: 0, censored
  }));
  for (const offset of [90, 60, 30]) {
    const training = series.slice(0, -offset);
    const actual = scenario.knownTruth.slice(-offset).slice(0, days).reduce((sum, day) => sum + day.latentDemand, 0);
    const error = (engine) => {
      const prediction = engine(training, days);
      return Math.abs(prediction.forecast.reduce((sum, day) => sum + day.central, 0) - actual);
    };
    rows.push({ kind: scenario.kind, previous: error(legacy.forecastDemand), simplified: error(forecastDemand) });
  }
}
for (const kind of [...new Set(rows.map(row => row.kind)), "all"]) {
  const group = rows.filter(row => row.kind === kind || kind === "all");
  const mae = key => (group.reduce((sum, row) => sum + row[key], 0) / group.length).toFixed(2);
  console.log(kind, group.length, mae("previous"), mae("simplified"));
}
