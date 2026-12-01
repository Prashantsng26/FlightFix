import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { deriveStockStatus, isBatchIssuable } from "@/lib/inventory/calculations";
import { calculateWorkOrderTotalCost } from "@/lib/work-orders/workflow";
import { logAudit } from "@/lib/audit/audit";
import { StockMovementType } from "@prisma/client";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("workorders:update_progress");
  if (auth.errorResponse) return auth.errorResponse;

  const { id: workOrderId } = await context.params;
  try {
    const body = await request.json();
    const sparePartId = String(body.sparePartId ?? "");
    const batchId = String(body.batchId ?? "");
    const quantity = Number(body.quantity ?? 0);

    if (!sparePartId || !batchId || !Number.isInteger(quantity) || quantity <= 0) {
      return NextResponse.json(
        { error: "sparePartId, batchId, and positive integer quantity are required." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const workOrder = await tx.workOrder.findUnique({ where: { id: workOrderId } });
      if (!workOrder) throw new Error("Work order not found");

      const part = await tx.sparePart.findUnique({ where: { id: sparePartId } });
      if (!part) throw new Error("Spare part not found");

      const batch = await tx.inventoryBatch.findUnique({ where: { id: batchId } });
      if (!batch || batch.sparePartId !== sparePartId) {
        throw new Error("Inventory batch not found for this spare part");
      }

      const check = isBatchIssuable(batch);
      if (!check.issuable) {
        throw new Error(check.reason ?? "Batch is not serviceable/approved for issue.");
      }

      const unreserved = batch.quantityAvailable - batch.quantityReserved;
      if (unreserved < quantity) {
        throw new Error(`Insufficient unreserved quantity in batch (available: ${unreserved}).`);
      }

      if (part.currentQuantity < quantity) {
        throw new Error(`Insufficient total stock for part ${part.partNumber}.`);
      }

      const newBatchQty = batch.quantityAvailable - quantity;
      const newPartQty = part.currentQuantity - quantity;

      await tx.inventoryBatch.update({
        where: { id: batch.id },
        data: { quantityAvailable: newBatchQty },
      });

      const updatedPart = await tx.sparePart.update({
        where: { id: part.id },
        data: {
          currentQuantity: newPartQty,
          stockStatus: deriveStockStatus(newPartQty, part.minimumStockLevel),
        },
      });

      const movementCount = await tx.stockMovement.count();
      const movementNumber = `MOV-${new Date().getFullYear()}-${String(movementCount + 1).padStart(5, "0")}`;

      await tx.stockMovement.create({
        data: {
          movementNumber,
          sparePartId: part.id,
          batchId: batch.id,
          workOrderId: workOrder.id,
          movementType: StockMovementType.ISSUE,
          quantity,
          previousQuantity: part.currentQuantity,
          newQuantity: newPartQty,
          unitCost: part.unitPrice,
          referenceNumber: workOrder.workOrderNumber,
          reason: `Issued to work order ${workOrder.workOrderNumber}`,
          performedById: auth.user.id,
        },
      });

      const existingWoPart = await tx.workOrderPart.findUnique({
        where: { workOrderId_sparePartId: { workOrderId: workOrder.id, sparePartId: part.id } },
      });

      if (existingWoPart) {
        await tx.workOrderPart.update({
          where: { id: existingWoPart.id },
          data: {
            issuedQuantity: existingWoPart.issuedQuantity + quantity,
            batchId: batch.id,
            unitCost: part.unitPrice,
          },
        });
      } else {
        await tx.workOrderPart.create({
          data: {
            workOrderId: workOrder.id,
            sparePartId: part.id,
            batchId: batch.id,
            requiredQuantity: quantity,
            issuedQuantity: quantity,
            unitCost: part.unitPrice,
          },
        });
      }

      const woParts = await tx.workOrderPart.findMany({ where: { workOrderId: workOrder.id } });
      const materialCost = woParts.reduce(
        (sum, p) => sum + Math.max(0, p.issuedQuantity - p.returnedQuantity) * Number(p.unitCost),
        0
      );
      const costs = calculateWorkOrderTotalCost({
        actualLaborHours: Number(workOrder.actualLaborHours),
        laborRatePerHour: Number(workOrder.laborRatePerHour),
        materialCost,
      });

      const updatedWo = await tx.workOrder.update({
        where: { id: workOrder.id },
        data: {
          materialCost: costs.materialCost,
          totalCost: costs.totalCost,
        },
      });

      return { updatedWo, updatedPart };
    });

    await logAudit({
      userId: auth.user.id,
      action: "ISSUE_PART",
      entityType: "WorkOrder",
      entityId: workOrderId,
      description: `Issued ${quantity} unit(s) of part ${sparePartId} (batch ${batchId}) to work order`,
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to issue part to work order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
