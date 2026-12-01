import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { MaintenanceStatus, PurchaseOrderStatus, StockStatus } from "@prisma/client";
import { addDays } from "date-fns";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const now = new Date();
  const soon = addDays(now, 7);
  const expirySoon = addDays(now, 30);

  const [stored, overdueMaint, upcomingMaint, lowStockParts, expiringBatches, pendingPOs] =
    await Promise.all([
      prisma.notification.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.maintenanceRecord.count({
        where: {
          scheduledEndDate: { lt: now },
          status: { notIn: [MaintenanceStatus.COMPLETED, MaintenanceStatus.CANCELLED] },
        },
      }),
      prisma.maintenanceRecord.count({
        where: {
          scheduledStartDate: { gte: now, lte: soon },
          status: { in: [MaintenanceStatus.PLANNED, MaintenanceStatus.SCHEDULED] },
        },
      }),
      prisma.sparePart.count({
        where: { stockStatus: { in: [StockStatus.LOW_STOCK, StockStatus.OUT_OF_STOCK] } },
      }),
      prisma.inventoryBatch.count({
        where: {
          expiryDate: { lte: expirySoon },
          quantityAvailable: { gt: 0 },
        },
      }),
      prisma.purchaseOrder.count({
        where: { orderStatus: PurchaseOrderStatus.PENDING_APPROVAL },
      }),
    ]);

  const liveSummary = [
    overdueMaint > 0 && {
      id: "live-overdue-maint",
      title: `${overdueMaint} Overdue Maintenance Task(s)`,
      message: "Scheduled maintenance end date has passed without completion.",
      severity: "CRITICAL",
      href: "/maintenance?overdue=true",
    },
    upcomingMaint > 0 && {
      id: "live-upcoming-maint",
      title: `${upcomingMaint} Upcoming Maintenance Check(s)`,
      message: "Scheduled to begin within the next 7 days.",
      severity: "INFO",
      href: "/maintenance",
    },
    lowStockParts > 0 && {
      id: "live-low-stock",
      title: `${lowStockParts} Low / Out-of-Stock SKU(s)`,
      message: "Review Reorder Point & EOQ recommendations.",
      severity: "WARNING",
      href: "/spare-parts?status=LOW_STOCK",
    },
    expiringBatches > 0 && {
      id: "live-expiring-batches",
      title: `${expiringBatches} Expiring or Expired Batch(es)`,
      message: "Check shelf-life batches within 30 days.",
      severity: "WARNING",
      href: "/inventory",
    },
    pendingPOs > 0 && {
      id: "live-pending-pos",
      title: `${pendingPOs} Purchase Order(s) Awaiting Approval`,
      message: "Review pending procurement requests.",
      severity: "INFO",
      href: "/procurement?status=PENDING_APPROVAL",
    },
  ].filter(Boolean);

  return NextResponse.json({ notifications: stored, liveAlerts: liveSummary });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  if (body.markAllRead) {
    await prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    return NextResponse.json({ success: true });
  }
  if (body.id) {
    await prisma.notification.update({
      where: { id: String(body.id) },
      data: { isRead: true },
    });
  }
  return NextResponse.json({ success: true });
}
