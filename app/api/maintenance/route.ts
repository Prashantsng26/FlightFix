import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { maintenanceSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { MaintenanceStatus, MaintenanceType } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("maintenance:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const type = searchParams.get("type");
  const aircraftId = searchParams.get("aircraftId");
  const overdueOnly = searchParams.get("overdue") === "true";

  const where: Record<string, unknown> = {};
  if (status && Object.values(MaintenanceStatus).includes(status as MaintenanceStatus)) {
    where.status = status;
  }
  if (type && Object.values(MaintenanceType).includes(type as MaintenanceType)) {
    where.maintenanceType = type;
  }
  if (aircraftId) {
    where.aircraftId = aircraftId;
  }
  if (overdueOnly) {
    where.scheduledEndDate = { lt: new Date() };
    where.status = { notIn: [MaintenanceStatus.COMPLETED, MaintenanceStatus.CANCELLED] };
  }

  const records = await prisma.maintenanceRecord.findMany({
    where,
    include: {
      aircraft: { include: { model: true } },
      supervisor: { select: { id: true, name: true, email: true } },
      technicians: { include: { technician: true } },
      _count: { select: { workOrders: true } },
    },
    orderBy: { scheduledStartDate: "desc" },
  });

  return NextResponse.json({ records });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("maintenance:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = maintenanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid maintenance record" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const count = await prisma.maintenanceRecord.count();
    const maintenanceCode = `MNT-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const created = await prisma.maintenanceRecord.create({
      data: {
        maintenanceCode,
        aircraftId: d.aircraftId,
        maintenanceType: d.maintenanceType,
        description: d.description,
        priority: d.priority,
        scheduledStartDate: new Date(d.scheduledStartDate),
        scheduledEndDate: new Date(d.scheduledEndDate),
        actualStartDate: d.actualStartDate ? new Date(d.actualStartDate) : null,
        actualEndDate: d.actualEndDate ? new Date(d.actualEndDate) : null,
        supervisorId: d.supervisorId || auth.user.id,
        status: d.status,
        findings: d.findings ?? null,
        estimatedCost: d.estimatedCost,
        actualCost: d.actualCost,
        remarks: d.remarks ?? null,
        technicians: d.technicianIds?.length
          ? {
              create: d.technicianIds.map((technicianId) => ({ technicianId })),
            }
          : undefined,
      },
      include: {
        aircraft: { include: { model: true } },
        technicians: { include: { technician: true } },
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "MaintenanceRecord",
      entityId: created.id,
      description: `Scheduled ${created.maintenanceCode} for ${created.aircraft.registrationNumber}`,
      updatedValue: created,
    });

    return NextResponse.json({ record: created }, { status: 201 });
  } catch (error) {
    console.error("Create maintenance error:", error);
    return NextResponse.json({ error: "Failed to create maintenance record" }, { status: 500 });
  }
}
