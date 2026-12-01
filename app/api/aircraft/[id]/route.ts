import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { aircraftSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { AircraftOperationalStatus, WorkOrderStatus } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("aircraft:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const aircraft = await prisma.aircraft.findUnique({
    where: { id },
    include: {
      model: true,
      maintenanceRecords: {
        orderBy: { scheduledStartDate: "desc" },
        include: {
          supervisor: { select: { name: true, email: true } },
          technicians: { include: { technician: true } },
        },
      },
      workOrders: {
        orderBy: { creationDate: "desc" },
        include: {
          assignedTechnician: true,
          parts: { include: { sparePart: true } },
        },
      },
      defectReports: {
        orderBy: { reportDate: "desc" },
      },
    },
  });

  if (!aircraft) {
    return NextResponse.json({ error: "Aircraft not found" }, { status: 404 });
  }

  return NextResponse.json({ aircraft });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("aircraft:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.aircraft.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Aircraft not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = aircraftSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid aircraft update" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.aircraft.update({
      where: { id },
      data: {
        registrationNumber: d.registrationNumber ?? existing.registrationNumber,
        modelId: d.modelId ?? existing.modelId,
        serialNumber: d.serialNumber ?? existing.serialNumber,
        yearOfManufacture: d.yearOfManufacture ?? existing.yearOfManufacture,
        totalFlightHours: d.totalFlightHours ?? existing.totalFlightHours,
        totalFlightCycles: d.totalFlightCycles ?? existing.totalFlightCycles,
        lastMaintenanceDate:
          d.lastMaintenanceDate !== undefined
            ? d.lastMaintenanceDate
              ? new Date(d.lastMaintenanceDate)
              : null
            : existing.lastMaintenanceDate,
        nextScheduledMaintenance:
          d.nextScheduledMaintenance !== undefined
            ? d.nextScheduledMaintenance
              ? new Date(d.nextScheduledMaintenance)
              : null
            : existing.nextScheduledMaintenance,
        operationalStatus: d.operationalStatus ?? existing.operationalStatus,
        remarks: d.remarks !== undefined ? d.remarks : existing.remarks,
      },
      include: { model: true },
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "Aircraft",
      entityId: id,
      description: `Updated aircraft ${updated.registrationNumber}`,
      previousValue: existing,
      updatedValue: updated,
    });

    return NextResponse.json({ aircraft: updated });
  } catch (error) {
    console.error("Update aircraft error:", error);
    return NextResponse.json({ error: "Failed to update aircraft" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("aircraft:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const existing = await prisma.aircraft.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Aircraft not found" }, { status: 404 });
  }

  const activeWorkOrders = await prisma.workOrder.count({
    where: {
      aircraftId: id,
      status: { notIn: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CANCELLED] },
    },
  });

  if (activeWorkOrders > 0) {
    return NextResponse.json(
      {
        error: `Cannot archive aircraft with ${activeWorkOrders} active work order(s). Complete or cancel them first.`,
      },
      { status: 409 }
    );
  }

  const archived = await prisma.aircraft.update({
    where: { id },
    data: {
      isArchived: true,
      deletedAt: new Date(),
      operationalStatus: AircraftOperationalStatus.ARCHIVED,
    },
  });

  await logAudit({
    userId: auth.user.id,
    action: "ARCHIVE",
    entityType: "Aircraft",
    entityId: id,
    description: `Archived aircraft ${existing.registrationNumber}`,
    previousValue: { isArchived: false, operationalStatus: existing.operationalStatus },
    updatedValue: { isArchived: true, operationalStatus: archived.operationalStatus },
  });

  return NextResponse.json({ aircraft: archived });
}
