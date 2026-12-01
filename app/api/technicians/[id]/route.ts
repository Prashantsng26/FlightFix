import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { technicianSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("technicians:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.technician.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Technician not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = technicianSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid technician update" },
        { status: 400 }
      );
    }

    const updated = await prisma.technician.update({
      where: { id },
      data: parsed.data,
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "Technician",
      entityId: id,
      description: `Updated technician ${updated.name} (${updated.employeeCode})`,
      previousValue: existing,
      updatedValue: updated,
    });

    return NextResponse.json({ technician: updated });
  } catch (error) {
    console.error("Update technician error:", error);
    return NextResponse.json({ error: "Failed to update technician" }, { status: 500 });
  }
}
