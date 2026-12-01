import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { stockMovementSchema } from "@/lib/validations/schemas";
import { deriveStockStatus, isBatchIssuable } from "@/lib/inventory/calculations";
import { logAudit } from "@/lib/audit/audit";
import { ApprovalStatus, ServiceabilityStatus, StockMovementType } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("inventory:read");
  if (auth.errorResponse) return auth.errorResponse;

  const sparePartId = request.nextUrl.searchParams.get("sparePartId");
  const movementType = request.nextUrl.searchParams.get("movementType");

  const where: Record<string, unknown> = {};
  if (sparePartId) where.sparePartId = sparePartId;
  if (movementType && Object.values(StockMovementType).includes(movementType as StockMovementType)) {
    where.movementType = movementType;
  }

  const [movements, batches] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        sparePart: true,
        batch: true,
        workOrder: { select: { id: true, workOrderNumber: true } },
        purchaseOrder: { select: { id: true, poNumber: true } },
        performedBy: { select: { id: true, name: true } },
      },
      orderBy: { movementDate: "desc" },
      take: 250,
    }),
    prisma.inventoryBatch.findMany({
      include: {
        sparePart: true,
        location: true,
        supplier: true,
      },
      orderBy: { receivedDate: "desc" },
      take: 250,
    }),
  ]);

  return NextResponse.json({ movements, batches });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("inventory:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = stockMovementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock movement" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const result = await prisma.$transaction(async (tx) => {
      const part = await tx.sparePart.findUnique({ where: { id: d.sparePartId } });
      if (!part) throw new Error("Spare part not found");

      const prevQty = part.currentQuantity;
      let newQty = prevQty;
      let targetBatchId = d.batchId ?? null;

      if (d.movementType === "RECEIVE") {
        newQty = prevQty + d.quantity;
        const batchNumber =
          d.batchNumber?.trim() ||
          `BTH-${part.partNumber.slice(0, 6)}-${Date.now().toString().slice(-5)}`;
        const createdBatch = await tx.inventoryBatch.create({
          data: {
            batchNumber,
            sparePartId: part.id,
            supplierId: d.supplierId || part.primarySupplierId,
            locationId: d.locationId || part.locationId,
            serialNumber: d.serialNumber ?? null,
            quantityReceived: d.quantity,
            quantityAvailable: d.quantity,
            expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
            traceabilityDocRef: d.traceabilityDocRef ?? part.traceabilityRef ?? null,
            serviceabilityStatus: ServiceabilityStatus.SERVICEABLE,
            approvalStatus: ApprovalStatus.APPROVED,
          },
        });
        targetBatchId = createdBatch.id;
      } else if (d.movementType === "RETURN") {
        newQty = prevQty + d.quantity;
        if (targetBatchId) {
          await tx.inventoryBatch.update({
            where: { id: targetBatchId },
            data: { quantityAvailable: { increment: d.quantity } },
          });
        }
      } else if (d.movementType === "ISSUE") {
        if (!targetBatchId) throw new Error("Batch selection is required when issuing stock.");
        const batch = await tx.inventoryBatch.findUnique({ where: { id: targetBatchId } });
        if (!batch || batch.sparePartId !== part.id) throw new Error("Invalid batch selected.");
        const check = isBatchIssuable(batch);
        if (!check.issuable) throw new Error(check.reason);
        const unreserved = batch.quantityAvailable - batch.quantityReserved;
        if (unreserved < d.quantity) {
          throw new Error(`Insufficient unreserved quantity in batch (available: ${unreserved}).`);
        }
        if (prevQty < d.quantity) {
          throw new Error("Insufficient part stock quantity.");
        }
        newQty = prevQty - d.quantity;
        await tx.inventoryBatch.update({
          where: { id: batch.id },
          data: { quantityAvailable: batch.quantityAvailable - d.quantity },
        });
      } else if (d.movementType === "RESERVE") {
        if (!targetBatchId) throw new Error("Batch selection is required to reserve stock.");
        const batch = await tx.inventoryBatch.findUnique({ where: { id: targetBatchId } });
        if (!batch || batch.sparePartId !== part.id) throw new Error("Invalid batch selected.");
        const check = isBatchIssuable(batch);
        if (!check.issuable) throw new Error(check.reason);
        const unreserved = batch.quantityAvailable - batch.quantityReserved;
        if (unreserved < d.quantity) {
          throw new Error(`Insufficient unreserved quantity to reserve (available: ${unreserved}).`);
        }
        await tx.inventoryBatch.update({
          where: { id: batch.id },
          data: { quantityReserved: batch.quantityReserved + d.quantity },
        });
      } else if (d.movementType === "RELEASE_RESERVATION") {
        if (!targetBatchId) throw new Error("Batch selection is required to release reservation.");
        const batch = await tx.inventoryBatch.findUnique({ where: { id: targetBatchId } });
        if (!batch || batch.sparePartId !== part.id) throw new Error("Invalid batch selected.");
        if (batch.quantityReserved < d.quantity) {
          throw new Error("Cannot release more than currently reserved quantity.");
        }
        await tx.inventoryBatch.update({
          where: { id: batch.id },
          data: { quantityReserved: batch.quantityReserved - d.quantity },
        });
      } else if (d.movementType === "QUARANTINE") {
        if (!targetBatchId) throw new Error("Batch selection is required to quarantine stock.");
        const batch = await tx.inventoryBatch.findUnique({ where: { id: targetBatchId } });
        if (!batch || batch.sparePartId !== part.id) throw new Error("Invalid batch selected.");
        await tx.inventoryBatch.update({
          where: { id: batch.id },
          data: {
            serviceabilityStatus: ServiceabilityStatus.QUARANTINED,
            approvalStatus: ApprovalStatus.REJECTED,
          },
        });
      } else if (d.movementType === "ADJUSTMENT") {
        if (prevQty < d.quantity) {
          throw new Error("Adjustment reduction cannot result in negative inventory.");
        }
        newQty = prevQty - d.quantity;
      }

      const updatedPart = await tx.sparePart.update({
        where: { id: part.id },
        data: {
          currentQuantity: newQty,
          stockStatus: deriveStockStatus(newQty, part.minimumStockLevel),
        },
      });

      const count = await tx.stockMovement.count();
      const movementNumber = `MOV-${new Date().getFullYear()}-${String(count + 1).padStart(5, "0")}`;

      const movement = await tx.stockMovement.create({
        data: {
          movementNumber,
          sparePartId: part.id,
          batchId: targetBatchId,
          workOrderId: d.workOrderId || null,
          movementType: d.movementType as StockMovementType,
          quantity: d.quantity,
          previousQuantity: prevQty,
          newQuantity: newQty,
          unitCost: d.unitCost ?? Number(part.unitPrice),
          referenceNumber: d.referenceNumber ?? null,
          reason: d.reason ?? null,
          performedById: auth.user.id,
        },
        include: { sparePart: true, batch: true },
      });

      return { movement, updatedPart };
    });

    await logAudit({
      userId: auth.user.id,
      action: `STOCK_${d.movementType}`,
      entityType: "SparePart",
      entityId: d.sparePartId,
      description: `Stock movement ${result.movement.movementNumber} (${d.movementType} x${d.quantity})`,
      previousValue: { quantity: result.movement.previousQuantity },
      updatedValue: { quantity: result.movement.newQuantity },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to record stock movement";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
