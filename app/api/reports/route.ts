import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { StockStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("reports:read");
  if (auth.errorResponse) return auth.errorResponse;

  const type = request.nextUrl.searchParams.get("type") ?? "fleet";
  const fromParam = request.nextUrl.searchParams.get("from");
  const toParam = request.nextUrl.searchParams.get("to");
  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";

  const fromDate = fromParam ? new Date(fromParam) : undefined;
  const toDate = toParam ? new Date(toParam) : undefined;
  const dateFilter =
    fromDate || toDate
      ? {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        }
      : undefined;

  let rows: Record<string, unknown>[] = [];
  let title = "FlightFix Report";

  if (type === "fleet") {
    title = "Aircraft Fleet Report";
    const data = await prisma.aircraft.findMany({
      where: { isArchived: false },
      include: { model: true },
      orderBy: { registrationNumber: "asc" },
    });
    rows = data.map((a) => ({
      Registration: a.registrationNumber,
      Manufacturer: a.model.manufacturer,
      Model: a.model.modelName,
      Category: a.model.category,
      SerialNumber: a.serialNumber,
      Year: a.yearOfManufacture,
      FlightHours: Number(a.totalFlightHours),
      FlightCycles: a.totalFlightCycles,
      Status: a.operationalStatus,
      NextScheduled: a.nextScheduledMaintenance?.toISOString().slice(0, 10) ?? "N/A",
    }));
  } else if (type === "maintenance") {
    title = "Maintenance History Report";
    const data = await prisma.maintenanceRecord.findMany({
      where: dateFilter ? { scheduledStartDate: dateFilter } : undefined,
      include: { aircraft: true, supervisor: { select: { name: true } } },
      orderBy: { scheduledStartDate: "desc" },
    });
    rows = data.map((m) => ({
      Code: m.maintenanceCode,
      Aircraft: m.aircraft.registrationNumber,
      Type: m.maintenanceType,
      Priority: m.priority,
      Status: m.status,
      ScheduledStart: m.scheduledStartDate.toISOString().slice(0, 10),
      ScheduledEnd: m.scheduledEndDate.toISOString().slice(0, 10),
      EstimatedCost: Number(m.estimatedCost),
      ActualCost: Number(m.actualCost),
      Supervisor: m.supervisor?.name ?? "Unassigned",
    }));
  } else if (type === "work-orders") {
    title = "Work Orders Report";
    const data = await prisma.workOrder.findMany({
      where: dateFilter ? { creationDate: dateFilter } : undefined,
      include: { aircraft: true, assignedTechnician: true },
      orderBy: { creationDate: "desc" },
    });
    rows = data.map((w) => ({
      WorkOrderNumber: w.workOrderNumber,
      Aircraft: w.aircraft.registrationNumber,
      Title: w.title,
      Category: w.workCategory,
      Priority: w.priority,
      Status: w.status,
      Technician: w.assignedTechnician?.name ?? "Unassigned",
      DueDate: w.dueDate.toISOString().slice(0, 10),
      LaborCost: Number(w.laborCost),
      MaterialCost: Number(w.materialCost),
      TotalCost: Number(w.totalCost),
    }));
  } else if (type === "inventory") {
    title = "Spare Parts Inventory Report";
    const data = await prisma.sparePart.findMany({
      include: { location: true, primarySupplier: true },
      orderBy: { partNumber: "asc" },
    });
    rows = data.map((p) => ({
      PartNumber: p.partNumber,
      PartName: p.partName,
      Category: p.category,
      ATAChapter: p.ataChapter ?? "N/A",
      Manufacturer: p.manufacturer,
      CurrentQty: p.currentQuantity,
      MinLevel: p.minimumStockLevel,
      UnitPrice: Number(p.unitPrice),
      InventoryValue: Math.round(p.currentQuantity * Number(p.unitPrice) * 100) / 100,
      StockStatus: p.stockStatus,
      Location: p.location?.code ?? "N/A",
    }));
  } else if (type === "low-stock") {
    title = "Low Stock & Reorder Report";
    const data = await prisma.sparePart.findMany({
      where: {
        stockStatus: { in: [StockStatus.LOW_STOCK, StockStatus.OUT_OF_STOCK] },
      },
      include: { primarySupplier: true },
      orderBy: { currentQuantity: "asc" },
    });
    rows = data.map((p) => ({
      PartNumber: p.partNumber,
      PartName: p.partName,
      CurrentQty: p.currentQuantity,
      MinLevel: p.minimumStockLevel,
      ReorderQty: p.reorderQuantity,
      Status: p.stockStatus,
      PrimarySupplier: p.primarySupplier?.companyName ?? "N/A",
      LeadTimeDays: p.leadTimeDays,
    }));
  } else if (type === "purchase-orders") {
    title = "Purchase Orders Report";
    const data = await prisma.purchaseOrder.findMany({
      where: dateFilter ? { orderDate: dateFilter } : undefined,
      include: { supplier: true },
      orderBy: { orderDate: "desc" },
    });
    rows = data.map((po) => ({
      PONumber: po.poNumber,
      Supplier: po.supplier.companyName,
      OrderDate: po.orderDate.toISOString().slice(0, 10),
      ExpectedDelivery: po.expectedDeliveryDate.toISOString().slice(0, 10),
      TotalAmount: Number(po.totalAmount),
      ApprovalStatus: po.approvalStatus,
      OrderStatus: po.orderStatus,
      PaymentStatus: po.paymentStatus,
    }));
  } else if (type === "suppliers") {
    title = "Supplier Performance Report";
    const data = await prisma.supplier.findMany({
      include: { _count: { select: { purchaseOrders: true, primaryParts: true } } },
      orderBy: { companyName: "asc" },
    });
    rows = data.map((s) => ({
      Code: s.supplierCode,
      CompanyName: s.companyName,
      Country: s.country,
      Category: s.category,
      AvgDeliveryDays: s.averageDeliveryDays,
      PaymentTerms: s.paymentTerms,
      SuppliedParts: s._count.primaryParts,
      TotalPOs: s._count.purchaseOrders,
      Status: s.status,
    }));
  } else if (type === "expenditure") {
    title = "Maintenance Expenditure Report";
    const data = await prisma.workOrder.findMany({
      where: dateFilter ? { creationDate: dateFilter } : undefined,
      include: { aircraft: { include: { model: true } } },
      orderBy: { totalCost: "desc" },
    });
    rows = data.map((w) => ({
      WorkOrder: w.workOrderNumber,
      Aircraft: w.aircraft.registrationNumber,
      Model: `${w.aircraft.model.manufacturer} ${w.aircraft.model.modelName}`,
      Category: w.workCategory,
      LaborHours: Number(w.actualLaborHours),
      LaborCost: Number(w.laborCost),
      MaterialCost: Number(w.materialCost),
      TotalCost: Number(w.totalCost),
      Status: w.status,
    }));
  } else if (type === "defects") {
    title = "Aviation Defect Analytics Report";
    const data = await prisma.defectReport.findMany({
      where: dateFilter ? { reportDate: dateFilter } : undefined,
      orderBy: { reportDate: "desc" },
      take: 300,
    });
    rows = data.map((d) => ({
      ReportID: d.externalReportId ?? d.id,
      Source: d.sourceSystem,
      Date: d.reportDate.toISOString().slice(0, 10),
      Make: d.aircraftMake,
      Model: d.aircraftModel,
      Component: d.componentCategory,
      Category: d.defectCategory,
      Severity: d.severity,
      Synthetic: d.isSynthetic ? "Yes" : "No",
    }));
  }

  if (q) {
    rows = rows.filter((row) =>
      Object.values(row).some((val) => String(val ?? "").toLowerCase().includes(q))
    );
  }

  return NextResponse.json({ title, type, count: rows.length, rows });
}
