import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { sparePartSchema } from "@/lib/validations/schemas";
import { deriveStockStatus } from "@/lib/inventory/calculations";
import { logAudit } from "@/lib/audit/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("inventory:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.sparePart.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Spare part not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = sparePartSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid spare part update" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const minStock = d.minimumStockLevel ?? existing.minimumStockLevel;
    const updated = await prisma.sparePart.update({
      where: { id },
      data: {
        partName: d.partName ?? existing.partName,
        description: d.description !== undefined ? d.description : existing.description,
        category: d.category ?? existing.category,
        ataChapter: d.ataChapter !== undefined ? d.ataChapter : existing.ataChapter,
        manufacturer: d.manufacturer ?? existing.manufacturer,
        unitOfMeasurement: d.unitOfMeasurement ?? existing.unitOfMeasurement,
        unitPrice: d.unitPrice ?? existing.unitPrice,
        minimumStockLevel: minStock,
        reorderQuantity: d.reorderQuantity ?? existing.reorderQuantity,
        safetyStock: d.safetyStock ?? existing.safetyStock,
        averageDailyDemand: d.averageDailyDemand ?? existing.averageDailyDemand,
        leadTimeDays: d.leadTimeDays ?? existing.leadTimeDays,
        orderingCost: d.orderingCost ?? existing.orderingCost,
        holdingCostPerUnit: d.holdingCostPerUnit ?? existing.holdingCostPerUnit,
        locationId: d.locationId !== undefined ? d.locationId : existing.locationId,
        primarySupplierId:
          d.primarySupplierId !== undefined ? d.primarySupplierId : existing.primarySupplierId,
        condition: d.condition ?? existing.condition,
        traceabilityRef:
          d.traceabilityRef !== undefined ? d.traceabilityRef : existing.traceabilityRef,
        stockStatus: deriveStockStatus(existing.currentQuantity, minStock),
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "SparePart",
      entityId: id,
      description: `Updated spare part ${updated.partNumber}`,
      previousValue: existing,
      updatedValue: updated,
    });

    return NextResponse.json({ part: updated });
  } catch (error) {
    console.error("Update spare part error:", error);
    return NextResponse.json({ error: "Failed to update spare part" }, { status: 500 });
  }
}
