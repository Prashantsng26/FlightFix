import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET() {
  const auth = await requireApiAuth("aircraft:read");
  if (auth.errorResponse) return auth.errorResponse;

  const models = await prisma.aircraftModel.findMany({
    orderBy: [{ manufacturer: "asc" }, { modelName: "asc" }],
  });

  return NextResponse.json({ models });
}
