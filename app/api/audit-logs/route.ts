import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("audit:read");
  if (auth.errorResponse) return auth.errorResponse;

  const entityType = request.nextUrl.searchParams.get("entityType");
  const action = request.nextUrl.searchParams.get("action");

  const where: Record<string, unknown> = {};
  if (entityType) where.entityType = entityType;
  if (action) where.action = action;

  const logs = await prisma.auditLog.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: { select: { name: true, displayName: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ logs });
}
