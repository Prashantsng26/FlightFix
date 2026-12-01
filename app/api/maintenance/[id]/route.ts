import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit/audit";
import { MaintenanceStatus } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("maintenance:update_progress");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.maintenanceRecord.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Maintenance record not found" }, { status: 404 });
    }

    const body = await request.json();
    const nextStatus = body.status as MaintenanceStatus | undefined;

    const updated = await prisma.maintenanceRecord.update({
      where: { id },
      data: {
        status: nextStatus && Object.values(MaintenanceStatus).includes(nextStatus) ? nextStatus : existing.status,
        findings: body.findings !== undefined ? body.findings : existing.findings,
        actualCost: body.actualCost !== undefined ? Number(body.actualCost) : existing.actualCost,
        remarks: body.remarks !== undefined ? body.remarks : existing.remarks,
        actualStartDate:
          nextStatus === MaintenanceStatus.IN_PROGRESS && !existing.actualStartDate
            ? new Date()
            : existing.actualStartDate,
        actualEndDate:
          nextStatus === MaintenanceStatus.COMPLETED && !existing.actualEndDate
            ? new Date()
            : existing.actualEndDate,
      },
      include: {
        aircraft: { include: { model: true } },
        technicians: { include: { technician: true } },
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "MaintenanceRecord",
      entityId: id,
      description: `Updated maintenance ${existing.maintenanceCode} (${existing.status} -> ${updated.status})`,
      previousValue: { status: existing.status, actualCost: existing.actualCost },
      updatedValue: { status: updated.status, actualCost: updated.actualCost },
    });

    return NextResponse.json({ record: updated });
  } catch (error) {
    console.error("Update maintenance error:", error);
    return NextResponse.json({ error: "Failed to update maintenance record" }, { status: 500 });
  }
}
