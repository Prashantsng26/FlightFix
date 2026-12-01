import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hasPermission, requireApiAuth } from "@/lib/auth/session";
import { purchaseOrderActionSchema } from "@/lib/validations/schemas";
import { deriveStockStatus } from "@/lib/inventory/calculations";
import { logAudit } from "@/lib/audit/audit";
import {
  ApprovalStatus,
  POApprovalStatus,
  PurchaseOrderStatus,
  ServiceabilityStatus,
  StockMovementType,
} from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("procurement:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const parsed = purchaseOrderActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid purchase order action" },
        { status: 400 }
      );
    }

    const { action, receivedItems } = parsed.data;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: { include: { sparePart: true } } },
    });
    if (!po) {
      return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }

    if ((action === "APPROVE" || action === "REJECT") && !hasPermission(auth.user.role, "procurement:approve")) {
      return NextResponse.json(
        { error: "Only MRO Managers, Procurement Officers, or System Admins may approve/reject POs." },
        { status: 403 }
      );
    }

    if (action === "APPROVE") {
      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: {
          approvalStatus: POApprovalStatus.APPROVED,
          orderStatus: PurchaseOrderStatus.APPROVED,
          approvedById: auth.user.id,
        },
        include: { supplier: true, items: { include: { sparePart: true } } },
      });
      await logAudit({
        userId: auth.user.id,
        action: "APPROVE",
        entityType: "PurchaseOrder",
        entityId: id,
        description: `Approved purchase order ${po.poNumber}`,
      });
      return NextResponse.json({ purchaseOrder: updated });
    }

    if (action === "REJECT") {
      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: {
          approvalStatus: POApprovalStatus.REJECTED,
          orderStatus: PurchaseOrderStatus.CANCELLED,
        },
        include: { supplier: true, items: { include: { sparePart: true } } },
      });
      await logAudit({
        userId: auth.user.id,
        action: "REJECT",
        entityType: "PurchaseOrder",
        entityId: id,
        description: `Rejected purchase order ${po.poNumber}`,
      });
      return NextResponse.json({ purchaseOrder: updated });
    }

    if (action === "MARK_ORDERED") {
      if (po.approvalStatus !== POApprovalStatus.APPROVED) {
        return NextResponse.json({ error: "PO must be approved before marking ordered" }, { status: 400 });
      }
      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: { orderStatus: PurchaseOrderStatus.ORDERED },
        include: { supplier: true, items: { include: { sparePart: true } } },
      });
      return NextResponse.json({ purchaseOrder: updated });
    }

    if (action === "CANCEL") {
      if (po.orderStatus === PurchaseOrderStatus.RECEIVED) {
        return NextResponse.json({ error: "Cannot cancel an already received PO" }, { status: 400 });
      }
      const updated = await prisma.purchaseOrder.update({
        where: { id },
        data: { orderStatus: PurchaseOrderStatus.CANCELLED },
        include: { supplier: true, items: { include: { sparePart: true } } },
      });
      return NextResponse.json({ purchaseOrder: updated });
    }

    // action === "RECEIVE"
    if (
      po.orderStatus !== PurchaseOrderStatus.APPROVED &&
      po.orderStatus !== PurchaseOrderStatus.ORDERED &&
      po.orderStatus !== PurchaseOrderStatus.PARTIALLY_RECEIVED
    ) {
      return NextResponse.json(
        { error: `Cannot receive stock for PO in status ${po.orderStatus}` },
        { status: 400 }
      );
    }

    const updatedPo = await prisma.$transaction(async (tx) => {
      const itemsToReceive =
        receivedItems && receivedItems.length > 0
          ? receivedItems
          : po.items.map((item) => ({
              itemId: item.id,
              receiveQty: item.orderedQuantity - item.receivedQuantity,
              batchNumber: undefined,
              traceabilityDocRef: undefined,
            }));

      for (const rec of itemsToReceive) {
        if (rec.receiveQty <= 0) continue;
        const poItem = po.items.find((i) => i.id === rec.itemId);
        if (!poItem) continue;
        const remaining = poItem.orderedQuantity - poItem.receivedQuantity;
        const qty = Math.min(rec.receiveQty, remaining);
        if (qty <= 0) continue;

        await tx.purchaseOrderItem.update({
          where: { id: poItem.id },
          data: { receivedQuantity: poItem.receivedQuantity + qty },
        });

        const part = await tx.sparePart.findUnique({ where: { id: poItem.sparePartId } });
        if (!part) continue;

        const batchNumber =
          rec.batchNumber?.trim() ||
          `BTH-${po.poNumber}-${part.partNumber.slice(0, 5)}-${Date.now().toString().slice(-4)}`;

        const batch = await tx.inventoryBatch.create({
          data: {
            batchNumber,
            sparePartId: part.id,
            supplierId: po.supplierId,
            locationId: part.locationId,
            quantityReceived: qty,
            quantityAvailable: qty,
            traceabilityDocRef: rec.traceabilityDocRef || `PO-${po.poNumber}-COC`,
            serviceabilityStatus: ServiceabilityStatus.SERVICEABLE,
            approvalStatus: ApprovalStatus.APPROVED,
          },
        });

        const newQty = part.currentQuantity + qty;
        await tx.sparePart.update({
          where: { id: part.id },
          data: {
            currentQuantity: newQty,
            stockStatus: deriveStockStatus(newQty, part.minimumStockLevel),
          },
        });

        const movCount = await tx.stockMovement.count();
        await tx.stockMovement.create({
          data: {
            movementNumber: `MOV-${new Date().getFullYear()}-${String(movCount + 1).padStart(5, "0")}`,
            sparePartId: part.id,
            batchId: batch.id,
            purchaseOrderId: po.id,
            movementType: StockMovementType.RECEIVE,
            quantity: qty,
            previousQuantity: part.currentQuantity,
            newQuantity: newQty,
            unitCost: poItem.unitPrice,
            referenceNumber: po.poNumber,
            reason: `Received against ${po.poNumber}`,
            performedById: auth.user.id,
          },
        });
      }

      const refreshedItems = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: id } });
      const allReceived = refreshedItems.every((i) => i.receivedQuantity >= i.orderedQuantity);
      const anyReceived = refreshedItems.some((i) => i.receivedQuantity > 0);

      return tx.purchaseOrder.update({
        where: { id },
        data: {
          orderStatus: allReceived
            ? PurchaseOrderStatus.RECEIVED
            : anyReceived
              ? PurchaseOrderStatus.PARTIALLY_RECEIVED
              : po.orderStatus,
          actualDeliveryDate: allReceived ? new Date() : po.actualDeliveryDate,
        },
        include: { supplier: true, items: { include: { sparePart: true } } },
      });
    });

    await logAudit({
      userId: auth.user.id,
      action: "RECEIVE_PO",
      entityType: "PurchaseOrder",
      entityId: id,
      description: `Recorded stock receipt for ${po.poNumber} (status: ${updatedPo.orderStatus})`,
    });

    return NextResponse.json({ purchaseOrder: updatedPo });
  } catch (error) {
    console.error("PO action error:", error);
    return NextResponse.json({ error: "Failed to process purchase order action" }, { status: 500 });
  }
}
