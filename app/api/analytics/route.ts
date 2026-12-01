import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { forecastDemandMovingAverage } from "@/lib/inventory/calculations";
import {
  MaintenanceStatus,
  PurchaseOrderStatus,
  StockMovementType,
  StockStatus,
  WorkOrderStatus,
} from "@prisma/client";
import { differenceInDays, differenceInHours, format, subMonths } from "date-fns";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("analytics:read");
  if (auth.errorResponse) return auth.errorResponse;

  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const fromDate = fromParam ? new Date(fromParam) : undefined;
  const toDate = toParam ? new Date(toParam) : undefined;
  const woDateFilter =
    fromDate || toDate
      ? {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        }
      : undefined;

  const [
    aircraftCount,
    workOrders,
    maintenanceRecords,
    spareParts,
    purchaseOrders,
    issueMovements,
    defectCount,
  ] = await Promise.all([
    prisma.aircraft.count({ where: { isArchived: false } }),
    prisma.workOrder.findMany({
      where: woDateFilter ? { creationDate: woDateFilter } : undefined,
      include: { aircraft: { include: { model: true } } },
    }),
    prisma.maintenanceRecord.findMany(),
    prisma.sparePart.findMany(),
    prisma.purchaseOrder.findMany({ include: { supplier: true } }),
    prisma.stockMovement.findMany({
      where: {
        movementType: StockMovementType.ISSUE,
        movementDate: { gte: subMonths(new Date(), 6) },
      },
      orderBy: { movementDate: "asc" },
    }),
    prisma.defectReport.count(),
  ]);

  // 1. Average work-order completion time (hours)
  const completedWos = workOrders.filter(
    (w) => w.status === WorkOrderStatus.COMPLETED && w.completionDate
  );
  const avgCompletionHours =
    completedWos.length > 0
      ? completedWos.reduce(
          (sum, w) => sum + Math.max(1, differenceInHours(w.completionDate!, w.creationDate)),
          0
        ) / completedWos.length
      : 0;

  // 2. Maintenance cost per aircraft
  const totalMaintCost = workOrders.reduce((sum, w) => sum + Number(w.totalCost), 0);
  const maintenanceCostPerAircraft = aircraftCount > 0 ? totalMaintCost / aircraftCount : 0;

  // 3. Work orders completed on time (%)
  const onTimeWos = completedWos.filter((w) => w.completionDate! <= w.dueDate).length;
  const onTimeCompletionPct =
    completedWos.length > 0 ? (onTimeWos / completedWos.length) * 100 : 0;

  // 4. Inventory turnover = COGS (issued value) / Average Inventory Value
  const totalIssuedValue = issueMovements.reduce(
    (sum, m) => sum + m.quantity * Number(m.unitCost),
    0
  );
  const totalInventoryValue = spareParts.reduce(
    (sum, p) => sum + p.currentQuantity * Number(p.unitPrice),
    0
  );
  const inventoryTurnover =
    totalInventoryValue > 0 ? (totalIssuedValue * 2) / totalInventoryValue : 0;

  // 5. Stockout frequency (%)
  const outOfStockCount = spareParts.filter(
    (p) => p.stockStatus === StockStatus.OUT_OF_STOCK
  ).length;
  const stockoutFrequencyPct =
    spareParts.length > 0 ? (outOfStockCount / spareParts.length) * 100 : 0;

  // 6. Low-stock percentage (%)
  const lowStockCount = spareParts.filter(
    (p) => p.stockStatus === StockStatus.LOW_STOCK || p.stockStatus === StockStatus.OUT_OF_STOCK
  ).length;
  const lowStockPct = spareParts.length > 0 ? (lowStockCount / spareParts.length) * 100 : 0;

  // 7. Procurement expenditure
  const procurementExpenditure = purchaseOrders
    .filter((po) => po.orderStatus !== PurchaseOrderStatus.CANCELLED)
    .reduce((sum, po) => sum + Number(po.totalAmount), 0);

  // 8. Average supplier delivery time (days)
  const deliveredPOs = purchaseOrders.filter((po) => po.actualDeliveryDate);
  const avgSupplierDeliveryDays =
    deliveredPOs.length > 0
      ? deliveredPOs.reduce(
          (sum, po) => sum + Math.max(1, differenceInDays(po.actualDeliveryDate!, po.orderDate)),
          0
        ) / deliveredPOs.length
      : 0;

  // 9. Maintenance backlog (open/overdue maintenance + open WOs)
  const maintenanceBacklog = maintenanceRecords.filter(
    (m) =>
      m.status !== MaintenanceStatus.COMPLETED &&
      m.status !== MaintenanceStatus.CANCELLED
  ).length;

  // 10. Maintenance defect frequency (defects per aircraft)
  const defectFrequencyPerAircraft = aircraftCount > 0 ? defectCount / aircraftCount : 0;

  // Demand Forecasting (Moving Average across last 3 months)
  const monthBuckets: string[] = [];
  for (let i = 5; i >= 0; i--) {
    monthBuckets.push(format(subMonths(new Date(), i), "yyyy-MM"));
  }
  const partMonthlyDemand = new Map<string, Map<string, number>>();
  for (const m of issueMovements) {
    const mk = format(m.movementDate, "yyyy-MM");
    const map = partMonthlyDemand.get(m.sparePartId) ?? new Map<string, number>();
    map.set(mk, (map.get(mk) ?? 0) + m.quantity);
    partMonthlyDemand.set(m.sparePartId, map);
  }

  const demandForecasts = spareParts
    .slice(0, 40)
    .map((part) => {
      const map = partMonthlyDemand.get(part.id) ?? new Map<string, number>();
      const series = monthBuckets.map((b) => map.get(b) ?? 0);
      const forecast = forecastDemandMovingAverage(series, part.currentQuantity, 3);
      return {
        partId: part.id,
        partNumber: part.partNumber,
        partName: part.partName,
        category: part.category,
        currentStock: part.currentQuantity,
        historicalDemand: series,
        forecastDemand: forecast.forecastDemand,
        suggestedReorderQty: forecast.suggestedReorderQty,
        stockoutRisk: forecast.stockoutRisk,
      };
    })
    .sort((a, b) => {
      const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
      return rank[a.stockoutRisk] - rank[b.stockoutRisk] || b.forecastDemand - a.forecastDemand;
    })
    .slice(0, 15);

  // Cost by aircraft model
  const modelCostMap = new Map<string, number>();
  for (const w of workOrders) {
    const key = `${w.aircraft.model.manufacturer} ${w.aircraft.model.modelName}`;
    modelCostMap.set(key, (modelCostMap.get(key) ?? 0) + Number(w.totalCost));
  }
  const costByModel = Array.from(modelCostMap.entries())
    .map(([model, totalCost]) => ({ model, totalCost: Math.round(totalCost * 100) / 100 }))
    .sort((a, b) => b.totalCost - a.totalCost)
    .slice(0, 8);

  return NextResponse.json({
    kpis: {
      avgCompletionHours: Math.round(avgCompletionHours * 10) / 10,
      maintenanceCostPerAircraft: Math.round(maintenanceCostPerAircraft * 100) / 100,
      onTimeCompletionPct: Math.round(onTimeCompletionPct * 10) / 10,
      inventoryTurnover: Math.round(inventoryTurnover * 100) / 100,
      stockoutFrequencyPct: Math.round(stockoutFrequencyPct * 10) / 10,
      lowStockPct: Math.round(lowStockPct * 10) / 10,
      procurementExpenditure: Math.round(procurementExpenditure * 100) / 100,
      avgSupplierDeliveryDays: Math.round(avgSupplierDeliveryDays * 10) / 10,
      maintenanceBacklog,
      defectFrequencyPerAircraft: Math.round(defectFrequencyPerAircraft * 100) / 100,
    },
    demandForecasts,
    forecastMethodology: {
      method: "Simple Moving Average (N = 3 monthly periods)",
      formula: "Next Period Demand = (D_{t-1} + D_{t-2} + D_{t-3}) / 3",
      note: "Transparent statistical baseline computed from historical ISSUE stock movements. Not an AI/ML black-box prediction.",
    },
    costByModel,
  });
}
