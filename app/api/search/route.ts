import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const [aircraft, workOrders, parts, suppliers, technicians] = await Promise.all([
    prisma.aircraft.findMany({
      where: {
        isArchived: false,
        OR: [
          { registrationNumber: { contains: q, mode: "insensitive" } },
          { serialNumber: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
      include: { model: true },
    }),
    prisma.workOrder.findMany({
      where: {
        OR: [
          { workOrderNumber: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
    }),
    prisma.sparePart.findMany({
      where: {
        OR: [
          { partNumber: { contains: q, mode: "insensitive" } },
          { partName: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
    }),
    prisma.supplier.findMany({
      where: {
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { supplierCode: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
    }),
    prisma.technician.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { employeeCode: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
    }),
  ]);

  const results = [
    ...aircraft.map((a) => ({
      type: "Aircraft",
      id: a.id,
      title: a.registrationNumber,
      subtitle: `${a.model.manufacturer} ${a.model.modelName}`,
      href: `/aircraft/${a.id}`,
    })),
    ...workOrders.map((w) => ({
      type: "Work Order",
      id: w.id,
      title: w.workOrderNumber,
      subtitle: w.title,
      href: `/work-orders?highlight=${w.id}`,
    })),
    ...parts.map((p) => ({
      type: "Spare Part",
      id: p.id,
      title: p.partNumber,
      subtitle: p.partName,
      href: `/spare-parts?q=${encodeURIComponent(p.partNumber)}`,
    })),
    ...suppliers.map((s) => ({
      type: "Supplier",
      id: s.id,
      title: s.companyName,
      subtitle: `${s.supplierCode} · ${s.country}`,
      href: `/suppliers?q=${encodeURIComponent(s.companyName)}`,
    })),
    ...technicians.map((t) => ({
      type: "Technician",
      id: t.id,
      title: t.name,
      subtitle: `${t.employeeCode} · ${t.designation}`,
      href: `/technicians?q=${encodeURIComponent(t.employeeCode)}`,
    })),
  ];

  return NextResponse.json({ results });
}
