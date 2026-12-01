import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hasPermission, requireApiAuth } from "@/lib/auth/session";
import { workOrderUpdateSchema } from "@/lib/validations/schemas";
import { calculateWorkOrderTotalCost, validateWorkOrderTransition } from "@/lib/work-orders/workflow";
import { logAudit } from "@/lib/audit/audit";
import { WorkOrderStatus } from "@prisma/client";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("workorders:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const workOrder = await prisma.workOrder.findUnique({
    where: { id },
    include: {
      aircraft: { include: { model: true } },
      maintenanceRecord: true,
      assignedTechnician: true,
      supervisor: { select: { id: true, name: true, email: true } },
      completedBy: { select: { id: true, name: true, email: true } },
      parts: { include: { sparePart: true, batch: true } },
      stockMovements: { orderBy: { movementDate: "desc" }, include: { sparePart: true } },
    },
  });

  if (!workOrder) {
    return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  }

  return NextResponse.json({ workOrder });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("workorders:update_progress");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.workOrder.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Work order not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = workOrderUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid work order update" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nextStatus = d.status ?? existing.status;

    if (nextStatus === WorkOrderStatus.COMPLETED && !hasPermission(auth.user.role, "workorders:complete")) {
      return NextResponse.json(
        { error: "Only Supervisors, MRO Managers, or Admins may mark a work order COMPLETED." },
        { status: 403 }
      );
    }

    const validation = validateWorkOrderTransition({
      currentStatus: existing.status,
      nextStatus,
      completionNotes: d.completionNotes ?? existing.completionNotes,
      completedById: auth.user.id,
    });

    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const actualLaborHours = d.actualLaborHours ?? Number(existing.actualLaborHours);
    const laborRatePerHour = d.laborRatePerHour ?? Number(existing.laborRatePerHour);
    const materialCost = Number(existing.materialCost);
    const costs = calculateWorkOrderTotalCost({
      actualLaborHours,
      laborRatePerHour,
      materialCost,
    });

    const updated = await prisma.workOrder.update({
      where: { id },
      data: {
        title: d.title ?? existing.title,
        description: d.description ?? existing.description,
        workCategory: d.workCategory ?? existing.workCategory,
        priority: d.priority ?? existing.priority,
        assignedTechnicianId:
          d.assignedTechnicianId !== undefined ? d.assignedTechnicianId : existing.assignedTechnicianId,
        supervisorId: d.supervisorId !== undefined ? d.supervisorId : existing.supervisorId,
        dueDate: d.dueDate ? new Date(d.dueDate) : existing.dueDate,
        estimatedLaborHours: d.estimatedLaborHours ?? existing.estimatedLaborHours,
        actualLaborHours,
        laborRatePerHour,
        laborCost: costs.laborCost,
        totalCost: costs.totalCost,
        status: nextStatus,
        findings: d.findings !== undefined ? d.findings : existing.findings,
        completionNotes: d.completionNotes !== undefined ? d.completionNotes : existing.completionNotes,
        startDate:
          nextStatus === WorkOrderStatus.IN_PROGRESS && !existing.startDate
            ? new Date()
            : existing.startDate,
        completionDate:
          nextStatus === WorkOrderStatus.COMPLETED
            ? new Date()
            : existing.completionDate,
        completedById:
          nextStatus === WorkOrderStatus.COMPLETED ? auth.user.id : existing.completedById,
      },
      include: {
        aircraft: { include: { model: true } },
        assignedTechnician: true,
        parts: { include: { sparePart: true } },
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "WorkOrder",
      entityId: id,
      description: `Updated work order ${existing.workOrderNumber} (${existing.status} -> ${updated.status})`,
      previousValue: { status: existing.status, totalCost: existing.totalCost },
      updatedValue: { status: updated.status, totalCost: updated.totalCost },
    });

    return NextResponse.json({ workOrder: updated });
  } catch (error) {
    console.error("Update work order error:", error);
    return NextResponse.json({ error: "Failed to update work order" }, { status: 500 });
  }
}
