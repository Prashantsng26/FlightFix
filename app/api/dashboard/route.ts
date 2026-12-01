import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import {
  AircraftOperationalStatus,
  MaintenanceStatus,
  PurchaseOrderStatus,
  StockStatus,
  WorkOrderStatus,
} from "@prisma/client";
import { format } from "date-fns";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const fromDate = fromParam ? new Date(fromParam) : undefined;
  const toDate = toParam ? new Date(toParam) : undefined;
  const dateFilter =
    fromDate || toDate
      ? {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        }
      : undefined;

  const now = new Date();

  const [
    aircraftList,
    maintenanceList,
    workOrdersList,
    partsList,
    purchaseOrdersList,
    defectsList,
    recentAuditLogs,
  ] = await Promise.all([
    prisma.aircraft.findMany({
      where: { isArchived: false },
      include: { model: true },
    }),
    prisma.maintenanceRecord.findMany({
      where: dateFilter ? { scheduledStartDate: dateFilter } : undefined,
      include: { aircraft: { include: { model: true } } },
      orderBy: { scheduledStartDate: "asc" },
    }),
    prisma.workOrder.findMany({
      where: dateFilter ? { creationDate: dateFilter } : undefined,
      include: {
        aircraft: { select: { registrationNumber: true } },
        assignedTechnician: { select: { name: true } },
      },
      orderBy: { creationDate: "desc" },
    }),
    prisma.sparePart.findMany({
      orderBy: { currentQuantity: "asc" },
    }),
    prisma.purchaseOrder.findMany({
      where: dateFilter ? { orderDate: dateFilter } : undefined,
      orderBy: { orderDate: "desc" },
    }),
    prisma.defectReport.findMany({
      orderBy: { reportDate: "desc" },
      take: 500,
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);

  const totalAircraft = aircraftList.length;
  const operationalAircraft = aircraftList.filter(
    (a) => a.operationalStatus === AircraftOperationalStatus.OPERATIONAL
  ).length;
  const underMaintenanceAircraft = aircraftList.filter(
    (a) =>
      a.operationalStatus === AircraftOperationalStatus.UNDER_MAINTENANCE ||
      a.operationalStatus === AircraftOperationalStatus.AOG ||
      a.operationalStatus === AircraftOperationalStatus.SCHEDULED_CHECK
  ).length;

  const openWorkOrders = workOrdersList.filter(
    (w) => w.status !== WorkOrderStatus.COMPLETED && w.status !== WorkOrderStatus.CANCELLED
  ).length;

  const overdueMaintenance = maintenanceList.filter(
    (m) =>
      m.scheduledEndDate < now &&
      m.status !== MaintenanceStatus.COMPLETED &&
      m.status !== MaintenanceStatus.CANCELLED
  ).length;

  const totalSparePartSkus = partsList.length;
  const lowStockItems = partsList.filter(
    (p) => p.stockStatus === StockStatus.LOW_STOCK || p.stockStatus === StockStatus.OUT_OF_STOCK
  ).length;

  const pendingPurchaseOrders = purchaseOrdersList.filter(
    (po) =>
      po.orderStatus === PurchaseOrderStatus.PENDING_APPROVAL ||
      po.orderStatus === PurchaseOrderStatus.DRAFT ||
      po.orderStatus === PurchaseOrderStatus.ORDERED ||
      po.orderStatus === PurchaseOrderStatus.PARTIALLY_RECEIVED
  ).length;

  const totalMaintenanceExpenditure = workOrdersList.reduce(
    (sum, w) => sum + Number(w.totalCost),
    0
  );

  // Chart 1 & 2: Monthly Maintenance Activities & Cost Trends
  const monthlyMap = new Map<string, { month: string; activities: number; cost: number; sortKey: string }>();
  for (const m of maintenanceList) {
    const key = format(m.scheduledStartDate, "yyyy-MM");
    const label = format(m.scheduledStartDate, "MMM yy");
    const entry = monthlyMap.get(key) ?? { month: label, activities: 0, cost: 0, sortKey: key };
    entry.activities += 1;
    entry.cost += Number(m.actualCost) > 0 ? Number(m.actualCost) : Number(m.estimatedCost);
    monthlyMap.set(key, entry);
  }
  const monthlyMaintenance = Array.from(monthlyMap.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .slice(-12);

  // Chart 3: Work-order status distribution
  const woStatusMap = new Map<string, number>();
  for (const w of workOrdersList) {
    woStatusMap.set(w.status, (woStatusMap.get(w.status) ?? 0) + 1);
  }
  const workOrderStatusDist = Array.from(woStatusMap.entries()).map(([name, value]) => ({
    name: name.replace(/_/g, " "),
    value,
  }));

  // Chart 4: Aircraft maintenance distribution (by model)
  const acMaintMap = new Map<string, number>();
  for (const m of maintenanceList) {
    const modelName = `${m.aircraft.model.manufacturer} ${m.aircraft.model.modelName}`;
    acMaintMap.set(modelName, (acMaintMap.get(modelName) ?? 0) + 1);
  }
  const aircraftMaintenanceDist = Array.from(acMaintMap.entries())
    .map(([model, count]) => ({ model, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Chart 5: Spare-parts inventory levels (by stock status)
  const stockLevelMap = new Map<string, number>();
  for (const p of partsList) {
    stockLevelMap.set(p.stockStatus, (stockLevelMap.get(p.stockStatus) ?? 0) + 1);
  }
  const inventoryLevels = Array.from(stockLevelMap.entries()).map(([status, count]) => ({
    status: status.replace(/_/g, " "),
    count,
  }));

  // Chart 6: Maintenance defect categories
  const defectCatMap = new Map<string, number>();
  for (const d of defectsList) {
    defectCatMap.set(d.defectCategory, (defectCatMap.get(d.defectCategory) ?? 0) + 1);
  }
  const defectCategories = Array.from(defectCatMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // Chart 7: Monthly procurement expenditure
  const poMonthMap = new Map<string, { month: string; expenditure: number; sortKey: string }>();
  for (const po of purchaseOrdersList) {
    if (po.orderStatus === PurchaseOrderStatus.CANCELLED) continue;
    const key = format(po.orderDate, "yyyy-MM");
    const label = format(po.orderDate, "MMM yy");
    const entry = poMonthMap.get(key) ?? { month: label, expenditure: 0, sortKey: key };
    entry.expenditure += Number(po.totalAmount);
    poMonthMap.set(key, entry);
  }
  const monthlyProcurement = Array.from(poMonthMap.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .slice(-12);

  // Operational lists
  const upcomingMaintenance = maintenanceList
    .filter(
      (m) =>
        m.status !== MaintenanceStatus.COMPLETED &&
        m.status !== MaintenanceStatus.CANCELLED
    )
    .slice(0, 8);

  const recentWorkOrders = workOrdersList.slice(0, 8);
  const lowStockAlerts = partsList
    .filter(
      (p) => p.stockStatus === StockStatus.LOW_STOCK || p.stockStatus === StockStatus.OUT_OF_STOCK
    )
    .slice(0, 8);
  const recentDefects = defectsList.slice(0, 8);

  return NextResponse.json({
    kpis: {
      totalAircraft,
      operationalAircraft,
      underMaintenanceAircraft,
      openWorkOrders,
      overdueMaintenance,
      totalSparePartSkus,
      lowStockItems,
      pendingPurchaseOrders,
      totalMaintenanceExpenditure: Math.round(totalMaintenanceExpenditure * 100) / 100,
    },
    charts: {
      monthlyMaintenance,
      workOrderStatusDist,
      aircraftMaintenanceDist,
      inventoryLevels,
      defectCategories,
      monthlyProcurement,
    },
    lists: {
      upcomingMaintenance,
      recentWorkOrders,
      lowStockAlerts,
      recentDefects,
      recentActivity: recentAuditLogs,
    },
  });
}
