import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { StockPlanningDetailData } from "@/modules/stock-planning";
import { StockPlanningDetail } from "./stock-planning-detail";

let cleanup: (() => Promise<void>) | undefined;

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
  document.body.innerHTML = "";
});

const detailData = {
  analytics: {
    demand: [{
      band80: [6, 12],
      censored: false,
      censoredMarker: null,
      date: "2026-07-22",
      demand: 8,
      forecast: 9
    }],
    stock: [{
      date: "2026-07-22",
      stock: 14,
      target: 20
    }],
    performance: [{
      bias: -0.2,
      date: "2026-07-23T06:00:00.000Z",
      executionId: "execution-2",
      scaledError: 0.8
    }]
  },
  detail: {
    product: {
      id: "product-1",
      internalCode: "MED-001",
      commercialName: "Paracetamol 500 mg",
      status: "inactive",
      baseUnitAbbreviation: "tab"
    },
    execution: {
      id: "execution-2",
      configurationVersion: 2,
      engineVersion: "forecast-v1",
      fingerprint: "fingerprint-2"
    },
    result: {
      maturity: "operational",
      confidence: "medium",
      model: "holt",
      historyDays: 120,
      demandDays: 25,
      censoredDays: 3,
      formula: "max(stock_minimo, cuantil_demanda) - stock_utilizable",
      parameters: { alpha: 0.3 },
      recommendation: { targetStock: 20 },
      observations: [],
      forecast: []
    },
    snapshots: [{
      date: "2026-07-23",
      lots: [{
        batchId: "batch-1",
        batchNumber: "LT-001",
        expirationDate: "2027-01-31",
        status: "active",
        availableQuantity: 14
      }]
    }],
    history: [
      {
        executionId: "execution-2",
        startedAt: "2026-07-23T06:00:00.000Z",
        confidence: "medium"
      },
      {
        executionId: "execution-1",
        startedAt: "2026-07-22T06:00:00.000Z",
        confidence: "low"
      }
    ],
    comparison: {
      demand: { current: 12, delta: 2, previous: 10 },
      targetStock: { current: 20, delta: 1, previous: 19 },
      suggestedQuantity: { current: 7, delta: -3, previous: 10 },
      model: { current: "holt", previous: "moving_average" },
      confidence: { current: "medium", previous: "low" }
    },
    laterFailedExecutions: [{
      executionId: "execution-3",
      startedAt: "2026-07-24T06:00:00.000Z",
      completedAt: "2026-07-24T06:01:00.000Z",
      globalError: "controlled"
    }],
    recommendationAvailable: false,
    timezone: "America/La_Paz"
  }
} as unknown as StockPlanningDetailData;

describe("stock planning temporal detail", () => {
  it("keeps inactive products read-only with one weekly series", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const product = {
      productId: "product-1", commercialName: "Paracetamol 500 mg", baseUnitAbbreviation: "tab",
      result: { kind: "configured_reference", quantityBase: 6, wasRounded: false },
      minimumStock: 20, usableStock: 14, coverage: { days: 30 }
    } as import("@/modules/stock-planning").StockPlanningProduct;
    await act(async () => root.render(<StockPlanningDetail data={detailData} product={product}
      open status="success" onReviewDraft={vi.fn()} onPurchase={vi.fn()} onOpenChange={vi.fn()} onRetry={vi.fn()} />));
    cleanup = async () => act(async () => root.unmount());
    expect(document.body.textContent).toContain("Medicamento inactivo");
    expect(document.body.textContent).toContain("LT-001");
    expect(document.body.textContent).not.toContain("Preparar compra");
    expect(document.body.querySelectorAll("[data-chart]").length).toBeLessThanOrEqual(1);
  });
});
