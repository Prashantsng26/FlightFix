import { describe, expect, it } from "vitest";
import {
  ApprovalStatus,
  RoleName,
  ServiceabilityStatus,
  StockStatus,
  WorkOrderStatus,
} from "@prisma/client";
import {
  createSessionToken,
  hasPermission,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "../lib/auth/session";
import {
  calculateEOQ,
  calculateReorderPoint,
  deriveStockStatus,
  forecastDemandMovingAverage,
  isBatchIssuable,
} from "../lib/inventory/calculations";
import {
  calculateWorkOrderTotalCost,
  validateWorkOrderTransition,
} from "../lib/work-orders/workflow";
import {
  maintenanceSchema,
  purchaseOrderCreateSchema,
} from "../lib/validations/schemas";
import { parseAndValidateFaaSdrCsv } from "../lib/datasets/faa-importer";

describe("1. Authentication & Role Authorization", () => {
  it("hashes and verifies passwords with bcrypt", async () => {
    const hash = await hashPassword("FlightFix@2026");
    expect(hash).not.toBe("FlightFix@2026");
    expect(await verifyPassword("FlightFix@2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("creates and verifies signed JWT session tokens", async () => {
    const token = await createSessionToken({
      id: "user-1",
      email: "manager@flightfix.local",
      name: "Dr. Kavita Rao",
      role: RoleName.MRO_MANAGER,
      roleDisplayName: "MRO Manager",
    });
    const decoded = await verifySessionToken(token);
    expect(decoded?.email).toBe("manager@flightfix.local");
    expect(decoded?.role).toBe(RoleName.MRO_MANAGER);
  });

  it("enforces role-based permissions accurately", () => {
    expect(hasPermission(RoleName.SYSTEM_ADMIN, "anything:delete")).toBe(true);
    expect(hasPermission(RoleName.PROCUREMENT_OFFICER, "procurement:approve")).toBe(true);
    expect(hasPermission(RoleName.MAINTENANCE_TECHNICIAN, "procurement:approve")).toBe(false);
    expect(hasPermission(RoleName.MAINTENANCE_TECHNICIAN, "workorders:complete")).toBe(false);
    expect(hasPermission(RoleName.MAINTENANCE_SUPERVISOR, "workorders:complete")).toBe(true);
  });
});

describe("2. Inventory Calculations & Serviceability Safety", () => {
  it("calculates Reorder Point (ROP) and Economic Order Quantity (EOQ)", () => {
    // ROP = 0.5 * 14 + 3 = 10
    expect(calculateReorderPoint(0.5, 14, 3)).toBe(10);
    // D = 1 * 365 = 365, S = 50, H = 10 => sqrt(3650) = 60.41 -> 61
    expect(calculateEOQ(1, 50, 10)).toBe(61);
  });

  it("derives stock status from current quantity and minimum level", () => {
    expect(deriveStockStatus(0, 5)).toBe(StockStatus.OUT_OF_STOCK);
    expect(deriveStockStatus(5, 5)).toBe(StockStatus.LOW_STOCK);
    expect(deriveStockStatus(12, 5)).toBe(StockStatus.IN_STOCK);
  });

  it("blocks quarantined, expired, unapproved, or fully reserved batches from issue", () => {
    expect(
      isBatchIssuable({
        quantityAvailable: 10,
        quantityReserved: 0,
        serviceabilityStatus: ServiceabilityStatus.QUARANTINED,
        approvalStatus: ApprovalStatus.APPROVED,
        expiryDate: null,
      }).issuable
    ).toBe(false);

    expect(
      isBatchIssuable({
        quantityAvailable: 10,
        quantityReserved: 0,
        serviceabilityStatus: ServiceabilityStatus.SERVICEABLE,
        approvalStatus: ApprovalStatus.PENDING_INSPECTION,
        expiryDate: null,
      }).issuable
    ).toBe(false);

    expect(
      isBatchIssuable({
        quantityAvailable: 10,
        quantityReserved: 0,
        serviceabilityStatus: ServiceabilityStatus.SERVICEABLE,
        approvalStatus: ApprovalStatus.APPROVED,
        expiryDate: new Date("2020-01-01"),
      }).issuable
    ).toBe(false);

    expect(
      isBatchIssuable({
        quantityAvailable: 5,
        quantityReserved: 2,
        serviceabilityStatus: ServiceabilityStatus.SERVICEABLE,
        approvalStatus: ApprovalStatus.APPROVED,
        expiryDate: new Date("2030-01-01"),
      }).issuable
    ).toBe(true);
  });
});

describe("3. Work-Order Workflow & Cost Calculations", () => {
  it("rejects invalid state transitions and missing completion notes", () => {
    const invalidJump = validateWorkOrderTransition({
      currentStatus: WorkOrderStatus.OPEN,
      nextStatus: WorkOrderStatus.COMPLETED,
      completionNotes: "Done",
      completedById: "sup-1",
    });
    expect(invalidJump.valid).toBe(false);

    const missingNotes = validateWorkOrderTransition({
      currentStatus: WorkOrderStatus.IN_PROGRESS,
      nextStatus: WorkOrderStatus.COMPLETED,
      completionNotes: "ok",
      completedById: "sup-1",
    });
    expect(missingNotes.valid).toBe(false);

    const validComplete = validateWorkOrderTransition({
      currentStatus: WorkOrderStatus.IN_PROGRESS,
      nextStatus: WorkOrderStatus.COMPLETED,
      completionNotes: "Replaced actuator and verified hydraulic pressure.",
      completedById: "sup-1",
    });
    expect(validComplete.valid).toBe(true);
  });

  it("calculates labor, material, and total cost", () => {
    expect(
      calculateWorkOrderTotalCost({
        actualLaborHours: 4.5,
        laborRatePerHour: 100,
        materialCost: 350.25,
      })
    ).toEqual({
      laborCost: 450,
      materialCost: 350.25,
      totalCost: 800.25,
    });
  });
});

describe("4. Maintenance & Procurement Validation", () => {
  it("rejects maintenance where scheduledEndDate precedes scheduledStartDate", () => {
    const res = maintenanceSchema.safeParse({
      aircraftId: "ac-1",
      maintenanceType: "SCHEDULED",
      description: "A-Check inspection",
      scheduledStartDate: "2026-11-20",
      scheduledEndDate: "2026-11-10",
    });
    expect(res.success).toBe(false);
  });

  it("validates purchase order items", () => {
    const res = purchaseOrderCreateSchema.safeParse({
      supplierId: "sup-1",
      expectedDeliveryDate: "2026-12-15",
      items: [{ sparePartId: "part-1", orderedQuantity: 10, unitPrice: 120 }],
    });
    expect(res.success).toBe(true);
  });
});

describe("5. FAA SDR Dataset Import Validation & Analytics Forecasting", () => {
  it("cleans, deduplicates, and rejects invalid FAA SDR rows", () => {
    const csv = [
      "CONTROL_NUMBER,DIFFICULTY_DATE,AIRCRAFT_MAKE,AIRCRAFT_MODEL,PART_NAME,NATURE_OF_CONDITION,NARRATIVE",
      "20250101001,20250114,BOEING,737-800,HYDRAULIC ACTUATOR,FLUID LEAK,Observed hydraulic fluid leak on actuator.",
      "20250101001,20250114,BOEING,737-800,HYDRAULIC ACTUATOR,FLUID LEAK,Duplicate ID should be rejected.",
      ",20250115,AIRBUS,A320,FUEL VALVE,CRACK,Missing control number should be rejected.",
    ].join("\n");

    const result = parseAndValidateFaaSdrCsv(csv);
    expect(result.totalSourceRecords).toBe(3);
    expect(result.validRecords.length).toBe(1);
    expect(result.duplicateCount).toBe(1);
    expect(result.rejectedCount).toBe(2);
    expect(result.validRecords[0].reportYear).toBe(2025);
  });

  it("computes moving average demand forecast and stockout risk", () => {
    const forecast = forecastDemandMovingAverage([2, 4, 6, 8, 10, 12], 5, 3);
    expect(forecast.forecastDemand).toBe(10); // avg(8,10,12)
    expect(forecast.suggestedReorderQty).toBe(5);
    expect(forecast.stockoutRisk).toBe("MEDIUM");
  });
});
