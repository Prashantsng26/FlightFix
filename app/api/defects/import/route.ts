import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { requireApiAuth } from "@/lib/auth/session";
import { parseAndValidateFaaSdrCsv } from "@/lib/datasets/faa-importer";
import { logAudit } from "@/lib/audit/audit";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth("defects:import");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const csvText = String(body.csvText ?? "");
    const datasetName = String(body.datasetName ?? "FAA Service Difficulty Reports (SDR)");
    const publisher = String(body.publisher ?? "Federal Aviation Administration (FAA)");
    const sourceUrl = String(body.sourceUrl ?? "https://www.faa.gov/av-info/download_SDR");
    const originalFilename = String(body.originalFilename ?? "uploaded_sdr.csv");
    const downloadDate = body.downloadDate ? new Date(body.downloadDate) : new Date();

    if (!csvText.trim()) {
      return NextResponse.json({ error: "CSV content is empty" }, { status: 400 });
    }

    const parsed = parseAndValidateFaaSdrCsv(csvText);
    if (parsed.validRecords.length === 0) {
      return NextResponse.json(
        {
          error: "No valid defect records found in CSV.",
          details: parsed.errors.slice(0, 10),
        },
        { status: 400 }
      );
    }

    const sourceSystem = "FAA_SDR";
    const existingRows = await prisma.defectReport.findMany({
      where: {
        sourceSystem,
        externalReportId: { in: parsed.validRecords.map((r) => r.externalReportId) },
      },
      select: { externalReportId: true },
    });
    const existingSet = new Set(existingRows.map((e) => e.externalReportId));
    const newRecords = parsed.validRecords.filter((r) => !existingSet.has(r.externalReportId));
    const skippedDuplicates = parsed.validRecords.length - newRecords.length + parsed.duplicateCount;

    const datasetImport = await prisma.$transaction(async (tx) => {
      const imp = await tx.datasetImport.create({
        data: {
          datasetName,
          publisher,
          sourceUrl,
          downloadDate,
          originalFilename,
          totalSourceRecords: parsed.totalSourceRecords,
          importedRecords: newRecords.length,
          rejectedRecords: parsed.rejectedCount + (parsed.validRecords.length - newRecords.length),
          transformationNotes: `Cleaned whitespace, normalized dates, deduplicated ${skippedDuplicates} existing/in-file IDs.`,
          importedById: auth.user.id,
        },
      });

      if (newRecords.length > 0) {
        await tx.defectReport.createMany({
          data: newRecords.map((r) => ({
            sourceDatasetId: imp.id,
            externalReportId: r.externalReportId,
            sourceSystem,
            reportDate: r.reportDate,
            reportYear: r.reportYear,
            aircraftMake: r.aircraftMake,
            aircraftModel: r.aircraftModel,
            aircraftCategory: r.aircraftCategory,
            componentCategory: r.componentCategory,
            ataChapter: r.ataChapter,
            defectCategory: r.defectCategory,
            defectClassification: r.defectClassification,
            description: r.description,
            severity: r.severity,
            isConfirmedFailure: false,
            isSynthetic: false,
          })),
        });
      }

      return imp;
    });

    await logAudit({
      userId: auth.user.id,
      action: "IMPORT_DATASET",
      entityType: "DatasetImport",
      entityId: datasetImport.id,
      description: `Imported ${newRecords.length} FAA SDR records from ${originalFilename} (${datasetImport.rejectedRecords} rejected/duplicates)`,
    });

    return NextResponse.json(
      {
        importRecord: datasetImport,
        importedCount: newRecords.length,
        rejectedCount: datasetImport.rejectedRecords,
        errors: parsed.errors.slice(0, 10),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Defect import error:", error);
    return NextResponse.json({ error: "Failed to import defect CSV" }, { status: 500 });
  }
}
