import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth("defects:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();
  const year = searchParams.get("year");
  const model = searchParams.get("model");
  const component = searchParams.get("component");
  const category = searchParams.get("category");

  const where: Record<string, unknown> = {};
  if (year && !Number.isNaN(Number(year))) where.reportYear = Number(year);
  if (model) where.aircraftModel = { contains: model, mode: "insensitive" };
  if (component) where.componentCategory = { contains: component, mode: "insensitive" };
  if (category) where.defectCategory = { contains: category, mode: "insensitive" };
  if (q) {
    where.OR = [
      { externalReportId: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { aircraftModel: { contains: q, mode: "insensitive" } },
      { componentCategory: { contains: q, mode: "insensitive" } },
    ];
  }

  const [defects, imports, allForAggregation] = await Promise.all([
    prisma.defectReport.findMany({
      where,
      include: {
        sourceDataset: {
          select: { datasetName: true, publisher: true, sourceUrl: true },
        },
        aircraft: { select: { id: true, registrationNumber: true } },
      },
      orderBy: { reportDate: "desc" },
      take: 300,
    }),
    prisma.datasetImport.findMany({
      orderBy: { importTimestamp: "desc" },
      include: { importedBy: { select: { name: true } } },
    }),
    prisma.defectReport.findMany({
      where,
      select: {
        reportYear: true,
        aircraftModel: true,
        componentCategory: true,
        defectCategory: true,
        severity: true,
        isSynthetic: true,
      },
    }),
  ]);

  const byYearMap = new Map<number, number>();
  const byModelMap = new Map<string, number>();
  const byComponentMap = new Map<string, number>();
  const byCategoryMap = new Map<string, number>();

  for (const d of allForAggregation) {
    byYearMap.set(d.reportYear, (byYearMap.get(d.reportYear) ?? 0) + 1);
    byModelMap.set(d.aircraftModel, (byModelMap.get(d.aircraftModel) ?? 0) + 1);
    byComponentMap.set(d.componentCategory, (byComponentMap.get(d.componentCategory) ?? 0) + 1);
    byCategoryMap.set(d.defectCategory, (byCategoryMap.get(d.defectCategory) ?? 0) + 1);
  }

  const toSortedArray = (m: Map<string | number, number>, limit = 10) =>
    Array.from(m.entries())
      .map(([name, count]) => ({ name: String(name), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

  return NextResponse.json({
    defects,
    totalCount: allForAggregation.length,
    imports,
    analytics: {
      byYear: Array.from(byYearMap.entries())
        .map(([yearKey, count]) => ({ year: String(yearKey), count }))
        .sort((a, b) => Number(a.year) - Number(b.year)),
      byModel: toSortedArray(byModelMap, 10),
      byComponent: toSortedArray(byComponentMap, 10),
      byCategory: toSortedArray(byCategoryMap, 10),
    },
  });
}
