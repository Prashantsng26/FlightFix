import Papa from "papaparse";
import { PriorityLevel } from "@prisma/client";

export interface ParsedDefectRow {
  externalReportId: string;
  reportDate: Date;
  reportYear: number;
  aircraftMake: string;
  aircraftModel: string;
  aircraftCategory: string | null;
  componentCategory: string;
  ataChapter: string | null;
  defectCategory: string;
  defectClassification: string;
  description: string;
  severity: PriorityLevel;
}

export interface CsvImportValidationResult {
  totalSourceRecords: number;
  validRecords: ParsedDefectRow[];
  rejectedCount: number;
  duplicateCount: number;
  errors: string[];
}

function cleanText(val: unknown, fallback = "UNKNOWN"): string {
  if (val === null || val === undefined) return fallback;
  const trimmed = String(val).replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function normalizeDate(val: unknown): Date | null {
  if (!val) return null;
  const raw = String(val).trim();
  if (!raw) return null;
  // Support YYYYMMDD (common in FAA SDR), YYYY-MM-DD, MM/DD/YYYY
  if (/^\d{8}$/.test(raw)) {
    const y = raw.slice(0, 4);
    const m = raw.slice(4, 6);
    const d = raw.slice(6, 8);
    const parsed = new Date(`${y}-${m}-${d}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function deriveSeverity(text: string): PriorityLevel {
  const lower = text.toLowerCase();
  if (
    lower.includes("fire") ||
    lower.includes("smoke") ||
    lower.includes("uncontained") ||
    lower.includes("in-flight shutdown") ||
    lower.includes("structural failure")
  ) {
    return PriorityLevel.CRITICAL;
  }
  if (
    lower.includes("crack") ||
    lower.includes("corrosion") ||
    lower.includes("leak") ||
    lower.includes("failure") ||
    lower.includes("fracture")
  ) {
    return PriorityLevel.HIGH;
  }
  if (lower.includes("wear") || lower.includes("loose") || lower.includes("chafing")) {
    return PriorityLevel.MEDIUM;
  }
  return PriorityLevel.LOW;
}

/**
 * Parses and cleans FAA Service Difficulty Report (SDR) CSV files or compatible
 * aviation defect CSV exports. Never fabricates FAA report IDs: rows without
 * a valid source control/report ID or description are rejected and counted.
 */
export function parseAndValidateFaaSdrCsv(csvText: string): CsvImportValidationResult {
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toUpperCase(),
  });

  const rows = parsed.data ?? [];
  const seenIds = new Set<string>();
  const validRecords: ParsedDefectRow[] = [];
  const errors: string[] = [];
  let rejectedCount = 0;
  let duplicateCount = 0;

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const rawId =
      row["CONTROL_NUMBER"] ??
      row["SDR_CONTROL_NUMBER"] ??
      row["REPORT_ID"] ??
      row["EXTERNAL_REPORT_ID"] ??
      row["UNIQUE_CONTROL_NUMBER"];

    const externalReportId = cleanText(rawId, "");
    if (!externalReportId) {
      rejectedCount++;
      if (errors.length < 25) {
        errors.push(`Row ${rowNum}: Missing source report identifier (CONTROL_NUMBER / REPORT_ID).`);
      }
      return;
    }

    if (seenIds.has(externalReportId)) {
      duplicateCount++;
      rejectedCount++;
      return;
    }
    seenIds.add(externalReportId);

    const rawDate =
      row["DIFFICULTY_DATE"] ??
      row["REPORT_DATE"] ??
      row["RECEIVED_DATE"] ??
      row["DATE"];
    const reportDate = normalizeDate(rawDate);
    if (!reportDate) {
      rejectedCount++;
      if (errors.length < 25) {
        errors.push(`Row ${rowNum} (${externalReportId}): Invalid or missing report date.`);
      }
      return;
    }

    const description = cleanText(
      row["NARRATIVE"] ?? row["DISCREPANCY"] ?? row["DESCRIPTION"] ?? row["DEFECT_DESCRIPTION"],
      ""
    );
    if (!description || description.length < 5) {
      rejectedCount++;
      if (errors.length < 25) {
        errors.push(`Row ${rowNum} (${externalReportId}): Missing or too-short defect narrative.`);
      }
      return;
    }

    const aircraftMake = cleanText(row["AIRCRAFT_MAKE"] ?? row["MAKE"] ?? row["MANUFACTURER"], "UNKNOWN");
    const aircraftModel = cleanText(row["AIRCRAFT_MODEL"] ?? row["MODEL"], "UNKNOWN");
    const componentCategory = cleanText(
      row["PART_NAME"] ?? row["COMPONENT_NAME"] ?? row["COMPONENT_CATEGORY"] ?? row["SYSTEM"],
      "General Component"
    );
    const ataChapterRaw = cleanText(row["JASC_CODE"] ?? row["ATA_CHAPTER"] ?? row["ATA_CODE"], "");
    const ataChapter = ataChapterRaw ? ataChapterRaw.slice(0, 12) : null;
    const defectCategory = cleanText(
      row["NATURE_OF_CONDITION"] ?? row["DEFECT_CATEGORY"] ?? row["CONDITION"],
      "Unspecified Condition"
    );
    const defectClassification = cleanText(
      row["PRECAUTIONARY_PROCEDURE"] ?? row["DEFECT_CLASSIFICATION"] ?? row["CLASSIFICATION"],
      "Reported Discrepancy"
    );
    const aircraftCategory = cleanText(row["AIRCRAFT_CATEGORY"] ?? row["OPERATOR_TYPE"], "");

    validRecords.push({
      externalReportId,
      reportDate,
      reportYear: reportDate.getUTCFullYear(),
      aircraftMake,
      aircraftModel,
      aircraftCategory: aircraftCategory || null,
      componentCategory,
      ataChapter,
      defectCategory,
      defectClassification,
      description: description.slice(0, 2000),
      severity: deriveSeverity(`${defectCategory} ${description}`),
    });
  });

  return {
    totalSourceRecords: rows.length,
    validRecords,
    rejectedCount,
    duplicateCount,
    errors,
  };
}
