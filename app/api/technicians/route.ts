import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { technicianSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";
import { WorkOrderStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("technicians:read");
  if (auth.errorResponse) return auth.errorResponse;

  const q = request.nextUrl.searchParams.get("q")?.trim();
  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { employeeCode: { contains: q, mode: "insensitive" } },
      { department: { contains: q, mode: "insensitive" } },
      { skillCategory: { contains: q, mode: "insensitive" } },
    ];
  }

  const technicians = await prisma.technician.findMany({
    where,
    include: {
      primaryWorkOrders: {
        select: {
          id: true,
          workOrderNumber: true,
          title: true,
          status: true,
          priority: true,
          actualLaborHours: true,
          dueDate: true,
        },
      },
    },
    orderBy: { employeeCode: "asc" },
  });

  const enriched = technicians.map((t) => {
    const activeTasks = t.primaryWorkOrders.filter(
      (w) => w.status !== WorkOrderStatus.COMPLETED && w.status !== WorkOrderStatus.CANCELLED
    ).length;
    const completedTasks = t.primaryWorkOrders.filter(
      (w) => w.status === WorkOrderStatus.COMPLETED
    ).length;
    const totalLaborHours = t.primaryWorkOrders.reduce(
      (sum, w) => sum + Number(w.actualLaborHours),
      0
    );
    return {
      ...t,
      activeTasks,
      completedTasks,
      totalLaborHours: Math.round(totalLaborHours * 10) / 10,
    };
  });

  return NextResponse.json({ technicians: enriched });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("technicians:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = technicianSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid technician data" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existing = await prisma.technician.findUnique({
      where: { employeeCode: d.employeeCode },
    });
    if (existing) {
      return NextResponse.json({ error: "Employee code already exists" }, { status: 409 });
    }

    const created = await prisma.technician.create({ data: d });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "Technician",
      entityId: created.id,
      description: `Added technician ${created.name} (${created.employeeCode})`,
      updatedValue: created,
    });

    return NextResponse.json({ technician: created }, { status: 201 });
  } catch (error) {
    console.error("Create technician error:", error);
    return NextResponse.json({ error: "Failed to create technician" }, { status: 500 });
  }
}
