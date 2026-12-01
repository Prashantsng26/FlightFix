import { ApprovalStatus, ServiceabilityStatus, StockStatus } from "@prisma/client";

export interface InventoryMetricsInput {
  currentQuantity: number;
  minimumStockLevel: number;
  averageDailyDemand: number;
  leadTimeDays: number;
  safetyStock: number;
  orderingCost: number;
  holdingCostPerUnit: number;
}

/**
 * Reorder Point = Average Daily Demand * Lead Time + Safety Stock
 */
export function calculateReorderPoint(
  averageDailyDemand: number,
  leadTimeDays: number,
  safetyStock: number
): number {
  const demand = Math.max(0, averageDailyDemand);
  const lead = Math.max(0, leadTimeDays);
  const safety = Math.max(0, safetyStock);
  return Math.ceil(demand * lead + safety);
}

/**
 * Economic Order Quantity: EOQ = sqrt((2 * D * S) / H)
 * where D = Annual Demand (averageDailyDemand * 365),
 * S = Ordering Cost per order, H = Annual Holding Cost per unit.
 */
export function calculateEOQ(
  averageDailyDemand: number,
  orderingCost: number,
  holdingCostPerUnit: number
): number {
  const annualDemand = Math.max(0, averageDailyDemand) * 365;
  if (annualDemand <= 0 || orderingCost <= 0 || holdingCostPerUnit <= 0) {
    return 0;
  }
  return Math.ceil(Math.sqrt((2 * annualDemand * orderingCost) / holdingCostPerUnit));
}

export function deriveStockStatus(currentQuantity: number, minimumStockLevel: number): StockStatus {
  if (currentQuantity <= 0) return StockStatus.OUT_OF_STOCK;
  if (currentQuantity <= minimumStockLevel) return StockStatus.LOW_STOCK;
  return StockStatus.IN_STOCK;
}

export function isBatchIssuable(batch: {
  quantityAvailable: number;
  quantityReserved: number;
  serviceabilityStatus: ServiceabilityStatus;
  approvalStatus: ApprovalStatus;
  expiryDate: Date | null;
}): { issuable: boolean; reason?: string } {
  if (batch.serviceabilityStatus !== ServiceabilityStatus.SERVICEABLE) {
    return {
      issuable: false,
      reason: `Batch is ${batch.serviceabilityStatus} and cannot be issued.`,
    };
  }
  if (batch.approvalStatus !== ApprovalStatus.APPROVED) {
    return {
      issuable: false,
      reason: `Batch approval status is ${batch.approvalStatus}; only APPROVED batches may be issued.`,
    };
  }
  if (batch.expiryDate && batch.expiryDate.getTime() < Date.now()) {
    return {
      issuable: false,
      reason: `Batch expired on ${batch.expiryDate.toISOString().slice(0, 10)}.`,
    };
  }
  const unreserved = batch.quantityAvailable - batch.quantityReserved;
  if (unreserved <= 0) {
    return {
      issuable: false,
      reason: "No unreserved available quantity in this batch.",
    };
  }
  return { issuable: true };
}

/**
 * Transparent baseline moving-average demand forecast:
 * Next Period Demand = Average Demand across the previous N periods.
 */
export function forecastDemandMovingAverage(
  historicalPeriodDemands: number[],
  currentStock: number,
  windowSize = 3
): {
  forecastDemand: number;
  suggestedReorderQty: number;
  stockoutRisk: "LOW" | "MEDIUM" | "HIGH";
} {
  if (historicalPeriodDemands.length === 0) {
    return {
      forecastDemand: 0,
      suggestedReorderQty: 0,
      stockoutRisk: currentStock <= 0 ? "HIGH" : "LOW",
    };
  }
  const slice = historicalPeriodDemands.slice(-Math.max(1, windowSize));
  const avg = slice.reduce((acc, v) => acc + Math.max(0, v), 0) / slice.length;
  const forecastDemand = Math.round(avg * 100) / 100;
  const deficit = Math.max(0, Math.ceil(forecastDemand - currentStock));
  let stockoutRisk: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  if (currentStock <= 0 || currentStock < forecastDemand * 0.5) {
    stockoutRisk = "HIGH";
  } else if (currentStock < forecastDemand) {
    stockoutRisk = "MEDIUM";
  }
  return {
    forecastDemand,
    suggestedReorderQty: deficit,
    stockoutRisk,
  };
}
