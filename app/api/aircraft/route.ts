import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { aircraftSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { AircraftOperationalStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("aircraft:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");
  const includeArchived = searchParams.get("includeArchived") === "true";

  const where: Record<string, unknown> = {};
  if (!includeArchived) {
    where.isArchived = false;
  }
  if (status && Object.values(AircraftOperationalStatus).includes(status as AircraftOperationalStatus)) {
    where.operationalStatus = status;
  }
  if (q) {
    where.OR = [
      { registrationNumber: { contains: q, mode: "insensitive" } },
      { serialNumber: { contains: q, mode: "insensitive" } },
      { model: { modelName: { contains: q, mode: "insensitive" } } },
      { model: { manufacturer: { contains: q, mode: "insensitive" } } },
    ];
  }

  const aircraft = await prisma.aircraft.findMany({
    where,
    include: {
      model: true,
      _count: {
        select: {
          maintenanceRecords: true,
          workOrders: true,
          defectReports: true,
        },
      },
    },
    orderBy: { registrationNumber: "asc" },
  });

  return NextResponse.json({ aircraft });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("aircraft:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = aircraftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid aircraft data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const existing = await prisma.aircraft.findFirst({
      where: {
        OR: [
          { registrationNumber: data.registrationNumber },
          { serialNumber: data.serialNumber },
        ],
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Aircraft with this registration or serial number already exists" },
        { status: 409 }
      );
    }

    const created = await prisma.aircraft.create({
      data: {
        registrationNumber: data.registrationNumber,
        modelId: data.modelId,
        serialNumber: data.serialNumber,
        yearOfManufacture: data.yearOfManufacture,
        totalFlightHours: data.totalFlightHours,
        totalFlightCycles: data.totalFlightCycles,
        lastMaintenanceDate: data.lastMaintenanceDate ? new Date(data.lastMaintenanceDate) : null,
        nextScheduledMaintenance: data.nextScheduledMaintenance
          ? new Date(data.nextScheduledMaintenance)
          : null,
        operationalStatus: data.operationalStatus,
        remarks: data.remarks ?? null,
      },
      include: { model: true },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "Aircraft",
      entityId: created.id,
      description: `Added aircraft ${created.registrationNumber} (${created.model.manufacturer} ${created.model.modelName})`,
      updatedValue: created,
    });

    return NextResponse.json({ aircraft: created }, { status: 201 });
  } catch (error) {
    console.error("Create aircraft error:", error);
    return NextResponse.json({ error: "Failed to create aircraft" }, { status: 500 });
  }
}
