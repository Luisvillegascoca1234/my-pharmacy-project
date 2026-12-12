import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { StockPlanningProduct } from "@/modules/stock-planning";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ReplenishmentTable } from "./stock-planning-replenishment";
import { purchaseDecision } from "./purchase-decision";

const recommendationProduct: StockPlanningProduct = {
  alerts: [],
  baseUnitAbbreviation: "tab",
  categoryId: "category-1",
  categoryName: "Analgésicos",
  commercialName: "Paracetamol 500 mg",
  confidence: "high",
  coverage: { days: 30, source: "global" },
  criticality: "critical",
  draftPurchaseCount: 2,
  draftPurchaseQuantity: 50,
  expiryRiskStock: 8,
  internalCode: "MED-001",
  maturity: "operational",
  minimumStock: 10,
  productId: "product-1",
  result: {
    centralDemand: 10,
    demandQuantile: 14,
    estimatedCost: 24,
    kind: "demand_forecast",
    preferredPresentation: {
      abbreviation: "caja",
      conversionFactor: 6,
      id: "presentation-1",
      name: "Caja",
      unitId: "unit-1"
    },
    quantityBase: 12,
    safetyStock: 4,
    serviceLevel: 0.99,
    targetStock: 14,
    wasRounded: true
  },
  risks: ["critical_stockout", "replenishment", "expiry", "stale"],
  supplierId: "supplier-1",
  supplierName: "Distribuidora Andina",
  unusableStock: 3,
  usableStock: 2,
  warnings: ["draft_purchases_are_context_only"]
};

const referenceProduct: StockPlanningProduct = {
  ...recommendationProduct,
  commercialName: "Ibuprofeno 400 mg",
  confidence: "none",
  criticality: "normal",
  draftPurchaseCount: 0,
  draftPurchaseQuantity: 0,
  expiryRiskStock: 0,
  internalCode: "MED-002",
  maturity: "no_history",
  productId: "product-2",
  result: {
    kind: "configured_reference",
    quantityBase: 3,
    wasRounded: false
  },
  risks: [],
  warnings: ["missing_preferred_presentation", "missing_reliable_purchase_cost"]
};

let cleanup: (() => Promise<void>) | undefined;

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});

afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

async function render(content: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);

  await act(async () => root.render(content));
  cleanup = async () => {
    await act(async () => root.unmount());
    container.remove();
  };

  return container;
}

describe("stock planning replenishment presentation", () => {
  it("keeps an oversized pack and a short history out of the buy list", () => {
    const product = { ...recommendationProduct, draftPurchaseCount: 0, risks: [], expiryRiskStock: 0 };
    const result = product.result;
    if (result.kind !== "demand_forecast") throw new Error("Expected a forecast");
    expect(purchaseDecision(product).decision).toBe("buy");
    expect(purchaseDecision(product, true).decision).toBe("review");
    expect(purchaseDecision(referenceProduct).decision).toBe("review");
    expect(purchaseDecision({ ...product, usableStock: 26, minimumStock: 32, result: {
      ...result, centralDemand: 0, targetStock: 32, quantityBase: 100,
      preferredPresentation: { ...result.preferredPresentation!, conversionFactor: 100 }
    }})).toMatchObject({ decision: "review", shortage: 6, excess: 94 });
    expect(purchaseDecision({ ...product, usableStock: 26, minimumStock: 32, maturity: "no_observed_demand", result: {
      ...result, centralDemand: 0, targetStock: 0, quantityBase: 0,
      preferredPresentation: { ...result.preferredPresentation!, conversionFactor: 100 }
    }})).toMatchObject({ decision: "review", shortage: 6, order: 100, excess: 94, hypothetical: true });
    expect(purchaseDecision({ ...product, usableStock: 14, result: { ...result, quantityBase: 0 } }).decision).toBe("enough");
  });

  it("opens the selected row and separates stale results from purchases", async () => {
    const onAnalyze = vi.fn();
    const host = await render(<ReplenishmentTable products={[recommendationProduct, referenceProduct]}
      onAnalyze={onAnalyze} onEdit={vi.fn()} />);
    expect(host.textContent).toContain("Cálculo anterior");
    expect(host.textContent).toContain("Sin estimación");
    const row = [...host.querySelectorAll("button")].find(item => item.textContent?.includes("Paracetamol"));
    await act(async () => row!.click());
    expect(onAnalyze).toHaveBeenCalledWith(recommendationProduct);
  });
});
