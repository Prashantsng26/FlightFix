import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { purchaseOrderCreateSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { POApprovalStatus, PurchaseOrderStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("procurement:read");
  if (auth.errorResponse) return auth.errorResponse;

  const status = request.nextUrl.searchParams.get("status");
  const where: Record<string, unknown> = {};
  if (status && Object.values(PurchaseOrderStatus).includes(status as PurchaseOrderStatus)) {
    where.orderStatus = status;
  }

  const purchaseOrders = await prisma.purchaseOrder.findMany({
    where,
    include: {
      supplier: true,
      requestedBy: { select: { id: true, name: true } },
      approvedBy: { select: { id: true, name: true } },
      items: {
        include: { sparePart: true },
      },
    },
    orderBy: { orderDate: "desc" },
  });

  return NextResponse.json({ purchaseOrders });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("procurement:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = purchaseOrderCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid purchase order payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const count = await prisma.purchaseOrder.count();
    const poNumber = `PO-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const totalAmount = d.items.reduce(
      (sum, item) => sum + item.orderedQuantity * item.unitPrice,
      0
    );

    const created = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: d.supplierId,
        requestedById: auth.user.id,
        expectedDeliveryDate: new Date(d.expectedDeliveryDate),
        totalAmount: Math.round(totalAmount * 100) / 100,
        approvalStatus: POApprovalStatus.PENDING,
        orderStatus: d.submitForApproval
          ? PurchaseOrderStatus.PENDING_APPROVAL
          : PurchaseOrderStatus.DRAFT,
        notes: d.notes ?? null,
        items: {
          create: d.items.map((item) => ({
            sparePartId: item.sparePartId,
            orderedQuantity: item.orderedQuantity,
            unitPrice: item.unitPrice,
            lineTotal: Math.round(item.orderedQuantity * item.unitPrice * 100) / 100,
          })),
        },
      },
      include: {
        supplier: true,
        items: { include: { sparePart: true } },
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "PurchaseOrder",
      entityId: created.id,
      description: `Created purchase order ${created.poNumber} for $${created.totalAmount}`,
      updatedValue: created,
    });

    return NextResponse.json({ purchaseOrder: created }, { status: 201 });
  } catch (error) {
    console.error("Create PO error:", error);
    return NextResponse.json({ error: "Failed to create purchase order" }, { status: 500 });
  }
}
