import { z } from "zod";
import {
  AircraftOperationalStatus,
  EmploymentStatus,
  MaintenanceStatus,
  MaintenanceType,
  PriorityLevel,
  PurchaseOrderStatus,
  RoleName,
  SupplierStatus,
  WorkOrderStatus,
} from "@prisma/client";

export const loginSchema = z.object({
  email: z.string().email("Valid email address is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(100),
  password: z.string().min(8, "Password must be at least 8 characters"),
  roleName: z.nativeEnum(RoleName),
  department: z.string().optional(),
  phone: z.string().optional(),
});

export const aircraftSchema = z.object({
  registrationNumber: z.string().min(2).max(20).trim().toUpperCase(),
  modelId: z.string().min(1, "Aircraft model is required"),
  serialNumber: z.string().min(2).max(50).trim(),
  yearOfManufacture: z.coerce.number().int().min(1960).max(2030),
  totalFlightHours: z.coerce.number().min(0).default(0),
  totalFlightCycles: z.coerce.number().int().min(0).default(0),
  lastMaintenanceDate: z.string().optional().nullable(),
  nextScheduledMaintenance: z.string().optional().nullable(),
  operationalStatus: z.nativeEnum(AircraftOperationalStatus).default(AircraftOperationalStatus.OPERATIONAL),
  remarks: z.string().max(1000).optional().nullable(),
});

export const maintenanceSchema = z.object({
  aircraftId: z.string().min(1, "Aircraft is required"),
  maintenanceType: z.nativeEnum(MaintenanceType),
  description: z.string().min(5).max(1000),
  priority: z.nativeEnum(PriorityLevel).default(PriorityLevel.MEDIUM),
  scheduledStartDate: z.string().min(1, "Scheduled start date is required"),
  scheduledEndDate: z.string().min(1, "Scheduled completion date is required"),
  actualStartDate: z.string().optional().nullable(),
  actualEndDate: z.string().optional().nullable(),
  supervisorId: z.string().optional().nullable(),
  technicianIds: z.array(z.string()).optional(),
  status: z.nativeEnum(MaintenanceStatus).default(MaintenanceStatus.PLANNED),
  findings: z.string().max(2000).optional().nullable(),
  estimatedCost: z.coerce.number().min(0).default(0),
  actualCost: z.coerce.number().min(0).default(0),
  remarks: z.string().max(1000).optional().nullable(),
}).refine(
  (data) => new Date(data.scheduledEndDate) >= new Date(data.scheduledStartDate),
  {
    message: "Scheduled completion date must be on or after scheduled start date",
    path: ["scheduledEndDate"],
  }
);

export const workOrderCreateSchema = z.object({
  aircraftId: z.string().min(1, "Aircraft is required"),
  maintenanceRecordId: z.string().optional().nullable(),
  title: z.string().min(3).max(200),
  description: z.string().min(5).max(2000),
  workCategory: z.nativeEnum(MaintenanceType).default(MaintenanceType.CORRECTIVE),
  priority: z.nativeEnum(PriorityLevel).default(PriorityLevel.MEDIUM),
  assignedTechnicianId: z.string().optional().nullable(),
  supervisorId: z.string().optional().nullable(),
  dueDate: z.string().min(1, "Due date is required"),
  estimatedLaborHours: z.coerce.number().min(0).default(0),
  laborRatePerHour: z.coerce.number().min(0).default(95),
});

export const workOrderUpdateSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  description: z.string().min(5).max(2000).optional(),
  workCategory: z.nativeEnum(MaintenanceType).optional(),
  priority: z.nativeEnum(PriorityLevel).optional(),
  assignedTechnicianId: z.string().optional().nullable(),
  supervisorId: z.string().optional().nullable(),
  dueDate: z.string().optional(),
  estimatedLaborHours: z.coerce.number().min(0).optional(),
  actualLaborHours: z.coerce.number().min(0).optional(),
  laborRatePerHour: z.coerce.number().min(0).optional(),
  status: z.nativeEnum(WorkOrderStatus).optional(),
  findings: z.string().max(2000).optional().nullable(),
  completionNotes: z.string().max(2000).optional().nullable(),
});

export const sparePartSchema = z.object({
  partNumber: z.string().min(2).max(60).trim().toUpperCase(),
  partName: z.string().min(2).max(150),
  description: z.string().max(1000).optional().nullable(),
  category: z.string().min(2).max(80),
  ataChapter: z.string().max(20).optional().nullable(),
  manufacturer: z.string().min(2).max(120),
  unitOfMeasurement: z.string().min(1).max(20).default("EA"),
  unitPrice: z.coerce.number().min(0),
  minimumStockLevel: z.coerce.number().int().min(0).default(5),
  reorderQuantity: z.coerce.number().int().min(1).default(10),
  safetyStock: z.coerce.number().int().min(0).default(3),
  averageDailyDemand: z.coerce.number().min(0).default(0.25),
  leadTimeDays: z.coerce.number().int().min(1).default(14),
  orderingCost: z.coerce.number().min(0).default(50),
  holdingCostPerUnit: z.coerce.number().min(0.01).default(12),
  locationId: z.string().optional().nullable(),
  primarySupplierId: z.string().optional().nullable(),
  condition: z.string().default("NEW"),
  traceabilityRef: z.string().max(120).optional().nullable(),
});

export const stockMovementSchema = z.object({
  sparePartId: z.string().min(1),
  batchId: z.string().optional().nullable(),
  workOrderId: z.string().optional().nullable(),
  movementType: z.enum(["RECEIVE", "ISSUE", "RESERVE", "RELEASE_RESERVATION", "RETURN", "ADJUSTMENT", "QUARANTINE"]),
  quantity: z.coerce.number().int().positive("Quantity must be greater than 0"),
  unitCost: z.coerce.number().min(0).optional(),
  batchNumber: z.string().optional(),
  serialNumber: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  traceabilityDocRef: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  referenceNumber: z.string().max(100).optional().nullable(),
  reason: z.string().max(500).optional().nullable(),
});

export const supplierSchema = z.object({
  companyName: z.string().min(2).max(150),
  contactPerson: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(5).max(40),
  address: z.string().min(3).max(300),
  country: z.string().min(2).max(80),
  category: z.string().min(2).max(80),
  averageDeliveryDays: z.coerce.number().int().min(1).max(365).default(14),
  paymentTerms: z.string().min(2).max(60).default("Net 30"),
  status: z.nativeEnum(SupplierStatus).default(SupplierStatus.ACTIVE),
  remarks: z.string().max(1000).optional().nullable(),
});

export const purchaseOrderCreateSchema = z.object({
  supplierId: z.string().min(1, "Supplier is required"),
  expectedDeliveryDate: z.string().min(1, "Expected delivery date is required"),
  notes: z.string().max(1000).optional().nullable(),
  submitForApproval: z.boolean().default(true),
  items: z
    .array(
      z.object({
        sparePartId: z.string().min(1),
        orderedQuantity: z.coerce.number().int().positive(),
        unitPrice: z.coerce.number().min(0),
      })
    )
    .min(1, "At least one spare part item is required"),
});

export const purchaseOrderActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "MARK_ORDERED", "RECEIVE", "CANCEL"]),
  orderStatus: z.nativeEnum(PurchaseOrderStatus).optional(),
  receivedItems: z
    .array(
      z.object({
        itemId: z.string().min(1),
        receiveQty: z.coerce.number().int().min(0),
        batchNumber: z.string().optional(),
        traceabilityDocRef: z.string().optional(),
      })
    )
    .optional(),
});

export const technicianSchema = z.object({
  employeeCode: z.string().min(2).max(30).trim().toUpperCase(),
  name: z.string().min(2).max(120),
  department: z.string().min(2).max(80),
  designation: z.string().min(2).max(80),
  skillCategory: z.string().min(2).max(80),
  qualificationDesc: z.string().min(2).max(500),
  trainingRecords: z.string().max(1000).optional().nullable(),
  email: z.string().email(),
  phone: z.string().min(5).max(40),
  employmentStatus: z.nativeEnum(EmploymentStatus).default(EmploymentStatus.ACTIVE),
});
