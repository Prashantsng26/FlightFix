import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { supplierSchema } from "@/lib/validations/schemas";
import { logAudit } from "@/lib/audit/audit";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("suppliers:read");
  if (auth.errorResponse) return auth.errorResponse;

  const q = request.nextUrl.searchParams.get("q")?.trim();
  const where: Record<string, unknown> = {};
  if (q) {
    where.OR = [
      { companyName: { contains: q, mode: "insensitive" } },
      { supplierCode: { contains: q, mode: "insensitive" } },
      { country: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
    ];
  }

  const suppliers = await prisma.supplier.findMany({
    where,
    include: {
      _count: {
        select: {
          primaryParts: true,
          purchaseOrders: true,
        },
      },
      purchaseOrders: {
        select: {
          id: true,
          totalAmount: true,
          orderDate: true,
          expectedDeliveryDate: true,
          actualDeliveryDate: true,
          orderStatus: true,
        },
      },
    },
    orderBy: { companyName: "asc" },
  });

  return NextResponse.json({ suppliers });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("suppliers:write");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = supplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid supplier data" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const count = await prisma.supplier.count();
    const supplierCode = `SUP-${String(count + 1).padStart(4, "0")}`;

    const created = await prisma.supplier.create({
      data: {
        supplierCode,
        companyName: d.companyName,
        contactPerson: d.contactPerson,
        email: d.email,
        phone: d.phone,
        address: d.address,
        country: d.country,
        category: d.category,
        averageDeliveryDays: d.averageDeliveryDays,
        paymentTerms: d.paymentTerms,
        status: d.status,
        remarks: d.remarks ?? null,
      },
    });

    await logAudit({
      userId: auth.user.id,
      action: "CREATE",
      entityType: "Supplier",
      entityId: created.id,
      description: `Added supplier ${created.companyName} (${created.supplierCode})`,
      updatedValue: created,
    });

    return NextResponse.json({ supplier: created }, { status: 201 });
  } catch (error) {
    console.error("Create supplier error:", error);
    return NextResponse.json({ error: "Failed to create supplier" }, { status: 500 });
  }
}
