import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { sparePartSchema } from "@/lib/validations/schemas";
import { calculateEOQ, calculateReorderPoint, deriveStockStatus } from "@/lib/inventory/calculations";
import { logAudit } from "@/lib/audit/audit";
import { StockStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("inventory:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");
  const category = searchParams.get("category");

  const where: Record<string, unknown> = {};
  if (status && Object.values(StockStatus).includes(status as StockStatus)) {
    where.stockStatus = status;
  }
  if (category) {
    where.category = category;
  }
  if (q) {
    where.OR = [
      { partNumber: { contains: q, mode: "insensitive" } },
      { partName: { contains: q, mode: "insensitive" } },
      { manufacturer: { contains: q, mode: "insensitive" } },
      { ataChapter: { contains: q, mode: "insensitive" } },
    ];
  }

  const [parts, locations] = await Promise.all([
    prisma.sparePart.findMany({
      where,
      include: {
        location: true,
        primarySupplier: true,
        batches: {
          orderBy: { receivedDate: "desc" },
        },
      },
      orderBy: { partNumber: "asc" },
    }),
    prisma.inventoryLocation.findMany({ orderBy: { code: "asc" } }),
  ]);

  const enrichedParts = parts.map((p) => {
    const reorderPoint = calculateReorderPoint(
      Number(p.averageDailyDemand),
      p.leadTimeDays,
      p.safetyStock
    );
    const eoq = calculateEOQ(
      Number(p.averageDailyDemand),
      Number(p.orderingCost),
      Number(p.holdingCostPerUnit)
    );
    const totalValue = Number(p.unitPrice) * p.currentQuantity;
    const needsReorder = p.currentQuantity <= reorderPoint;
    return {
      ...p,
      reorderPoint,
      eoq,
      totalValue,
      needsReorder,
    };
  });

  return NextResponse.json({ parts: enrichedParts, locations });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("inventory:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = sparePartSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid spare part data" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = await prisma.sparePart.findUnique({
      where: { partNumber: d.partNumber },
    });
    if (existing) {
      return NextResponse.json({ error: "Part number already exists" }, { status: 409 });
    }

    const created = await prisma.sparePart.create({
      data: {
        partNumber: d.partNumber,
        partName: d.partName,
        description: d.description ?? null,
        category: d.category,
        ataChapter: d.ataChapter ?? null,
        manufacturer: d.manufacturer,
        unitOfMeasurement: d.unitOfMeasurement,
        unitPrice: d.unitPrice,
        currentQuantity: 0,
        minimumStockLevel: d.minimumStockLevel,
        reorderQuantity: d.reorderQuantity,
        safetyStock: d.safetyStock,
        averageDailyDemand: d.averageDailyDemand,
        leadTimeDays: d.leadTimeDays,
        orderingCost: d.orderingCost,
        holdingCostPerUnit: d.holdingCostPerUnit,
        locationId: d.locationId || null,
        primarySupplierId: d.primarySupplierId || null,
        condition: d.condition,
        traceabilityRef: d.traceabilityRef ?? null,
        stockStatus: deriveStockStatus(0, d.minimumStockLevel),
      },
      include: { location: true, primarySupplier: true },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "SparePart",
      entityId: created.id,
      description: `Added spare part ${created.partNumber} (${created.partName})`,
      updatedValue: created,
    });

    return NextResponse.json({ part: created }, { status: 201 });
  } catch (error) {
    console.error("Create spare part error:", error);
    return NextResponse.json({ error: "Failed to create spare part" }, { status: 500 });
  }
}
