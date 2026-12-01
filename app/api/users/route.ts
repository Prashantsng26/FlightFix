import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, requireApiAuth } from "@/lib/auth/session";
import { createUserSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";

export async function GET() {
  const auth = await requireApiAuth("*");
  if (auth.errorResponse) return auth.errorResponse;

  const [users, roles] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        department: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { id: true, name: true, displayName: true } },
      },
    }),
    prisma.role.findMany({ orderBy: { displayName: "asc" } }),
  ]);

  return NextResponse.json({ users, roles });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("*");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid user payload" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
    }

    const role = await prisma.role.findUnique({ where: { name: parsed.data.roleName } });
    if (!role) {
      return NextResponse.json({ error: "Invalid role specified" }, { status: 400 });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const created = await prisma.user.create({
      data: {
        email,
        name: parsed.data.name,
        passwordHash,
        roleId: role.id,
        department: parsed.data.department ?? null,
        phone: parsed.data.phone ?? null,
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
      action: "CREATE",
      entityType: "User",
      entityId: created.id,
      description: `Created user ${created.email} with role ${role.name}`,
      updatedValue: { email: created.email, role: role.name },
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (error) {
    console.error("Create user error:", error);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}
