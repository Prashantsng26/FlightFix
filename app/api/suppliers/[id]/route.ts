import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { supplierSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth("suppliers:write");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  try {
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    const body = await request.json();
    const parsed = supplierSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid supplier update" },
        { status: 400 }
      );
    }

    const updated = await prisma.supplier.update({
      where: { id },
      data: parsed.data,
    });

    await logAudit({
      userId: auth.user.id,
      action: "UPDATE",
      entityType: "Supplier",
      entityId: id,
      description: `Updated supplier ${updated.companyName}`,
      previousValue: existing,
      updatedValue: updated,
    });

    return NextResponse.json({ supplier: updated });
  } catch (error) {
    console.error("Update supplier error:", error);
    return NextResponse.json({ error: "Failed to update supplier" }, { status: 500 });
  }
}
