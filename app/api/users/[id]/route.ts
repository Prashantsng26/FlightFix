import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit/audit";
import { RoleName } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("*");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const body = await request.json();
    const existing = await prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    let roleId = existing.roleId;
    if (body.roleName && Object.values(RoleName).includes(body.roleName)) {
      const role = await prisma.role.findUnique({ where: { name: body.roleName } });
      if (role) roleId = role.id;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name: typeof body.name === "string" ? body.name : existing.name,
        department: body.department !== undefined ? body.department : existing.department,
        phone: body.phone !== undefined ? body.phone : existing.phone,
        isActive: typeof body.isActive === "boolean" ? body.isActive : existing.isActive,
        roleId,
      },
      select: {
        id: true,
        email: true,
        name: true,
        department: true,
        phone: true,
        isActive: true,
        role: { select: { id: true, name: true, displayName: true } },
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "User",
      entityId: id,
      description: `Updated user ${existing.email}`,
      previousValue: { isActive: existing.isActive, role: existing.role.name },
      updatedValue: { isActive: updated.isActive, role: updated.role.name },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error("Update user error:", error);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}
