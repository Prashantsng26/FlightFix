import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { workOrderCreateSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { PriorityLevel, WorkOrderStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("workorders:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");
  const q = searchParams.get("q")?.trim();

  const where: Record<string, unknown> = {};
  if (status && Object.values(WorkOrderStatus).includes(status as WorkOrderStatus)) {
    where.status = status;
  }
  if (priority && Object.values(PriorityLevel).includes(priority as PriorityLevel)) {
    where.priority = priority;
  }
  if (q) {
    where.OR = [
      { workOrderNumber: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { aircraft: { registrationNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  const workOrders = await prisma.workOrder.findMany({
    where,
    include: {
      aircraft: { include: { model: true } },
      assignedTechnician: true,
      supervisor: { select: { id: true, name: true } },
      completedBy: { select: { id: true, name: true } },
      parts: { include: { sparePart: true } },
    },
    orderBy: { creationDate: "desc" },
  });

  return NextResponse.json({ workOrders });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("workorders:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = workOrderCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid work order payload" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const count = await prisma.workOrder.count();
    const workOrderNumber = `WO-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
    const status = d.assignedTechnicianId ? WorkOrderStatus.ASSIGNED : WorkOrderStatus.OPEN;

    const created = await prisma.workOrder.create({
      data: {
        workOrderNumber,
        aircraftId: d.aircraftId,
        maintenanceRecordId: d.maintenanceRecordId || null,
        title: d.title,
        description: d.description,
        workCategory: d.workCategory,
        priority: d.priority,
        assignedTechnicianId: d.assignedTechnicianId || null,
        supervisorId: d.supervisorId || auth.user.id,
        createdById: auth.user.id,
        dueDate: new Date(d.dueDate),
        estimatedLaborHours: d.estimatedLaborHours,
        laborRatePerHour: d.laborRatePerHour,
        status,
      },
      include: {
        aircraft: { include: { model: true } },
        assignedTechnician: true,
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "WorkOrder",
      entityId: created.id,
      description: `Created work order ${created.workOrderNumber}: ${created.title}`,
      updatedValue: created,
    });

    return NextResponse.json({ workOrder: created }, { status: 201 });
  } catch (error) {
    console.error("Create work order error:", error);
    return NextResponse.json({ error: "Failed to create work order" }, { status: 500 });
  }
}
