import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import bcrypt from "bcryptjs";
import {
  AircraftOperationalStatus,
  ApprovalStatus,
  EmploymentStatus,
  MaintenanceStatus,
  MaintenanceType,
  NotificationSeverity,
  POApprovalStatus,
  PaymentStatus,
  PriorityLevel,
  PrismaClient,
  PurchaseOrderStatus,
  RoleName,
  ServiceabilityStatus,
  StockMovementType,
  StockStatus,
  SupplierStatus,
  WorkOrderStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

function readCsv<T extends Record<string, string>>(filename: string): T[] {
  const filePath = path.join(process.cwd(), "data", "synthetic", filename);
  const content = fs.readFileSync(filePath, "utf-8");
  const parsed = Papa.parse<T>(content, { header: true, skipEmptyLines: true });
  return parsed.data;
}

async function main() {
  console.log("Seeding FlightFix PostgreSQL database...");

  // Clear existing data in dependency-safe order for idempotent re-seeding
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.workOrderPart.deleteMany();
  await prisma.workOrderTechnician.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.maintenanceTechnician.deleteMany();
  await prisma.maintenancePart.deleteMany();
  await prisma.maintenanceRecord.deleteMany();
  await prisma.inventoryBatch.deleteMany();
  await prisma.supplierPart.deleteMany();
  await prisma.sparePart.deleteMany();
  await prisma.defectReport.deleteMany();
  await prisma.datasetImport.deleteMany();
  await prisma.aircraft.deleteMany();
  await prisma.aircraftModel.deleteMany();
  await prisma.technician.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.inventoryLocation.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  // 1. Roles
  const roleDefs: { name: RoleName; displayName: string; description: string }[] = [
    { name: RoleName.SYSTEM_ADMIN, displayName: "System Administrator", description: "Full system & user access" },
    { name: RoleName.MRO_MANAGER, displayName: "MRO Manager", description: "Overall maintenance, fleet, procurement & analytics oversight" },
    { name: RoleName.MAINTENANCE_SUPERVISOR, displayName: "Maintenance Supervisor", description: "Schedules maintenance, assigns technicians & signs off work orders" },
    { name: RoleName.MAINTENANCE_TECHNICIAN, displayName: "Maintenance Technician", description: "Executes assigned work orders & logs findings" },
    { name: RoleName.INVENTORY_MANAGER, displayName: "Inventory Manager", description: "Manages spare parts catalog, batches, stock movements & reorder points" },
    { name: RoleName.PROCUREMENT_OFFICER, displayName: "Procurement Officer", description: "Manages suppliers, purchase orders & deliveries" },
  ];

  const roleMap = new Map<RoleName, string>();
  for (const r of roleDefs) {
    const created = await prisma.role.create({ data: r });
    roleMap.set(r.name, created.id);
  }

  // 2. Demo Users
  const passwordHash = await bcrypt.hash("FlightFix@2026", 10);
  const userDefs = [
    { email: "admin@flightfix.local", name: "Alex Mercer", role: RoleName.SYSTEM_ADMIN, department: "IT & Governance" },
    { email: "manager@flightfix.local", name: "Dr. Kavita Rao", role: RoleName.MRO_MANAGER, department: "MRO Operations" },
    { email: "supervisor@flightfix.local", name: "Marcus Vance", role: RoleName.MAINTENANCE_SUPERVISOR, department: "Line Maintenance" },
    { email: "tech@flightfix.local", name: "Aarav Sharma", role: RoleName.MAINTENANCE_TECHNICIAN, department: "Airframe & Structures" },
    { email: "inventory@flightfix.local", name: "Elena Rostova", role: RoleName.INVENTORY_MANAGER, department: "Stores & Logistics" },
    { email: "procurement@flightfix.local", name: "Daniel Chen", role: RoleName.PROCUREMENT_OFFICER, department: "Supply Chain" },
  ];

  const userMap = new Map<RoleName, string>();
  for (const u of userDefs) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        name: u.name,
        passwordHash,
        roleId: roleMap.get(u.role)!,
        department: u.department,
      },
    });
    userMap.set(u.role, created.id);
  }

  // 3. Inventory Locations
  const locationDefs = [
    { code: "WH-A1", name: "Main Hangar Bay A1", warehouse: "Central Hangar", zone: "Airframe", description: "Structural panels & fuselage assemblies" },
    { code: "WH-B2", name: "Powerplant Vault B2", warehouse: "Central Hangar", zone: "Engine", description: "Turbine, fuel & oil components" },
    { code: "WH-C1", name: "Avionics ESD Room C1", warehouse: "Avionics Lab", zone: "ESD Safe", description: "Temperature & static controlled avionics" },
    { code: "WH-D3", name: "Landing Gear & Hydraulics D3", warehouse: "Heavy Bay", zone: "Hydraulics", description: "Actuators, tires, brakes & pumps" },
    { code: "WH-E1", name: "Hazmat & Consumables E1", warehouse: "Chemical Store", zone: "Shelf-Life", description: "Oils, fluids, sealants & inhibitors" },
    { code: "WH-Q9", name: "Quarantine Cage Q9", warehouse: "Inspection Bay", zone: "Quarantine", description: "Hold area for unserviceable/expired parts" },
  ];
  const locations: { id: string }[] = [];
  for (const loc of locationDefs) {
    locations.push(await prisma.inventoryLocation.create({ data: loc }));
  }

  // 4. Aircraft Models
  const modelRows = readCsv<Record<string, string>>("aircraft_models.csv");
  const modelIdByCode = new Map<string, string>();
  for (const m of modelRows) {
    const created = await prisma.aircraftModel.create({
      data: {
        manufacturer: m.manufacturer,
        modelName: m.model_name,
        category: m.category,
        engineType: m.engine_type,
        engineManufacturer: m.engine_manufacturer,
        typicalSeats: Number(m.typical_seats) || 0,
        maxTakeoffWeightKg: Number(m.max_takeoff_weight_kg) || 0,
      },
    });
    modelIdByCode.set(m.model_code, created.id);
  }

  // 5. Aircraft
  const aircraftRows = readCsv<Record<string, string>>("aircraft.csv");
  const aircraftIdByReg = new Map<string, string>();
  for (const a of aircraftRows) {
    const created = await prisma.aircraft.create({
      data: {
        registrationNumber: a.registration_number,
        modelId: modelIdByCode.get(a.model_code)!,
        serialNumber: a.serial_number,
        yearOfManufacture: Number(a.year_of_manufacture),
        totalFlightHours: Number(a.total_flight_hours),
        totalFlightCycles: Number(a.total_flight_cycles),
        lastMaintenanceDate: a.last_maintenance_date ? new Date(a.last_maintenance_date) : null,
        nextScheduledMaintenance: a.next_scheduled_maintenance ? new Date(a.next_scheduled_maintenance) : null,
        operationalStatus: a.operational_status as AircraftOperationalStatus,
        remarks: a.remarks,
      },
    });
    aircraftIdByReg.set(a.registration_number, created.id);
  }

  // 6. Technicians
  const techRows = readCsv<Record<string, string>>("technicians.csv");
  const techIdByCode = new Map<string, string>();
  for (let i = 0; i < techRows.length; i++) {
    const t = techRows[i];
    const created = await prisma.technician.create({
      data: {
        employeeCode: t.employee_code,
        userId: i === 0 ? userMap.get(RoleName.MAINTENANCE_TECHNICIAN) : null,
        name: t.name,
        department: t.department,
        designation: t.designation,
        skillCategory: t.skill_category,
        qualificationDesc: t.qualification_desc,
        trainingRecords: t.training_records,
        email: t.email,
        phone: t.phone,
        employmentStatus: t.employment_status as EmploymentStatus,
      },
    });
    techIdByCode.set(t.employee_code, created.id);
  }

  // 7. Suppliers
  const supplierRows = readCsv<Record<string, string>>("suppliers.csv");
  const supplierIdByCode = new Map<string, string>();
  for (const s of supplierRows) {
    const created = await prisma.supplier.create({
      data: {
        supplierCode: s.supplier_code,
        companyName: s.company_name,
        contactPerson: s.contact_person,
        email: s.email,
        phone: s.phone,
        address: s.address,
        country: s.country,
        category: s.category,
        averageDeliveryDays: Number(s.average_delivery_days),
        paymentTerms: s.payment_terms,
        status: s.status as SupplierStatus,
        remarks: s.remarks,
      },
    });
    supplierIdByCode.set(s.supplier_code, created.id);
  }

  // 8. Spare Parts
  const partRows = readCsv<Record<string, string>>("spare_parts.csv");
  const partIdByNumber = new Map<string, string>();
  for (let i = 0; i < partRows.length; i++) {
    const p = partRows[i];
    const loc = locations[i % 5];
    const created = await prisma.sparePart.create({
      data: {
        partNumber: p.part_number,
        partName: p.part_name,
        description: p.description,
        category: p.category,
        ataChapter: p.ata_chapter,
        manufacturer: p.manufacturer,
        unitOfMeasurement: p.unit_of_measurement,
        unitPrice: Number(p.unit_price),
        currentQuantity: Number(p.current_quantity),
        minimumStockLevel: Number(p.minimum_stock_level),
        reorderQuantity: Number(p.reorder_quantity),
        safetyStock: Number(p.safety_stock),
        averageDailyDemand: Number(p.average_daily_demand),
        leadTimeDays: Number(p.lead_time_days),
        orderingCost: Number(p.ordering_cost),
        holdingCostPerUnit: Number(p.holding_cost_per_unit),
        locationId: loc.id,
        primarySupplierId: supplierIdByCode.get(p.primary_supplier_code) ?? null,
        condition: p.condition,
        traceabilityRef: p.traceability_ref,
        stockStatus: p.stock_status as StockStatus,
      },
    });
    partIdByNumber.set(p.part_number, created.id);
  }

  // 9. Inventory Batches
  const batchRows = readCsv<Record<string, string>>("inventory_batches.csv");
  await prisma.inventoryBatch.createMany({
    data: batchRows.map((b, i) => ({
      batchNumber: b.batch_number,
      sparePartId: partIdByNumber.get(b.part_number)!,
      supplierId: supplierIdByCode.get(b.supplier_code) ?? null,
      locationId: b.serviceability_status === "SERVICEABLE" ? locations[i % 5].id : locations[5].id,
      serialNumber: b.serial_number || null,
      quantityReceived: Number(b.quantity_received),
      quantityAvailable: Number(b.quantity_available),
      quantityReserved: Number(b.quantity_reserved),
      expiryDate: b.expiry_date ? new Date(b.expiry_date) : null,
      receivedDate: new Date(b.received_date),
      traceabilityDocRef: b.traceability_doc_ref,
      serviceabilityStatus: b.serviceability_status as ServiceabilityStatus,
      approvalStatus: b.approval_status as ApprovalStatus,
    })),
  });

  // 10. Maintenance Records
  const maintRows = readCsv<Record<string, string>>("maintenance_records.csv");
  const maintIdByCode = new Map<string, string>();
  const supervisorId = userMap.get(RoleName.MAINTENANCE_SUPERVISOR)!;
  for (const m of maintRows) {
    const created = await prisma.maintenanceRecord.create({
      data: {
        maintenanceCode: m.maintenance_code,
        aircraftId: aircraftIdByReg.get(m.registration_number)!,
        maintenanceType: m.maintenance_type as MaintenanceType,
        description: m.description,
        priority: m.priority as PriorityLevel,
        scheduledStartDate: new Date(m.scheduled_start_date),
        scheduledEndDate: new Date(m.scheduled_end_date),
        actualStartDate: m.actual_start_date ? new Date(m.actual_start_date) : null,
        actualEndDate: m.actual_end_date ? new Date(m.actual_end_date) : null,
        supervisorId,
        status: m.status as MaintenanceStatus,
        findings: m.findings || null,
        estimatedCost: Number(m.estimated_cost),
        actualCost: Number(m.actual_cost),
        isSimulatedData: true,
      },
    });
    maintIdByCode.set(m.maintenance_code, created.id);
  }

  // 11. Work Orders
  const woRows = readCsv<Record<string, string>>("work_orders.csv");
  const managerId = userMap.get(RoleName.MRO_MANAGER)!;
  await prisma.workOrder.createMany({
    data: woRows.map((w) => ({
      workOrderNumber: w.work_order_number,
      aircraftId: aircraftIdByReg.get(w.registration_number)!,
      maintenanceRecordId: maintIdByCode.get(w.maintenance_code) ?? null,
      title: w.title,
      description: w.description,
      workCategory: w.work_category as MaintenanceType,
      priority: w.priority as PriorityLevel,
      assignedTechnicianId: techIdByCode.get(w.technician_code) ?? null,
      supervisorId,
      createdById: managerId,
      completedById: w.status === "COMPLETED" ? supervisorId : null,
      creationDate: new Date(w.creation_date),
      dueDate: new Date(w.due_date),
      completionDate: w.completion_date ? new Date(w.completion_date) : null,
      estimatedLaborHours: Number(w.estimated_labor_hours),
      actualLaborHours: Number(w.actual_labor_hours),
      laborRatePerHour: Number(w.labor_rate_per_hour),
      laborCost: Number(w.labor_cost),
      materialCost: Number(w.material_cost),
      totalCost: Number(w.total_cost),
      status: w.status as WorkOrderStatus,
      completionNotes: w.completion_notes || null,
    })),
  });

  // 12. Purchase Orders
  const poRows = readCsv<Record<string, string>>("purchase_orders.csv");
  const procId = userMap.get(RoleName.PROCUREMENT_OFFICER)!;
  for (const po of poRows) {
    await prisma.purchaseOrder.create({
      data: {
        poNumber: po.po_number,
        supplierId: supplierIdByCode.get(po.supplier_code)!,
        requestedById: procId,
        approvedById: po.approval_status === "APPROVED" ? managerId : null,
        orderDate: new Date(po.order_date),
        expectedDeliveryDate: new Date(po.expected_delivery_date),
        actualDeliveryDate: po.actual_delivery_date ? new Date(po.actual_delivery_date) : null,
        totalAmount: Number(po.total_amount),
        approvalStatus: po.approval_status as POApprovalStatus,
        orderStatus: po.order_status as PurchaseOrderStatus,
        paymentStatus: po.payment_status as PaymentStatus,
        items: {
          create: [
            {
              sparePartId: partIdByNumber.get(po.part_number)!,
              orderedQuantity: Number(po.ordered_quantity),
              receivedQuantity: Number(po.received_quantity),
              unitPrice: Number(po.unit_price),
              lineTotal: Number(po.total_amount),
            },
          ],
        },
      },
    });
  }

  // 13. Stock Movements
  const movRows = readCsv<Record<string, string>>("stock_movements.csv");
  const invUserId = userMap.get(RoleName.INVENTORY_MANAGER)!;
  await prisma.stockMovement.createMany({
    data: movRows.map((m) => ({
      movementNumber: m.movement_number,
      sparePartId: partIdByNumber.get(m.part_number)!,
      movementType: m.movement_type as StockMovementType,
      quantity: Number(m.quantity),
      previousQuantity: Number(m.previous_quantity),
      newQuantity: Number(m.new_quantity),
      unitCost: Number(m.unit_cost),
      referenceNumber: m.reference_number,
      performedById: invUserId,
      movementDate: new Date(m.movement_date),
    })),
  });

  // 14. Synthetic Defect Reports + DatasetImport provenance
  const defectRows = readCsv<Record<string, string>>("synthetic_defect_reports.csv");
  const synImport = await prisma.datasetImport.create({
    data: {
      datasetName: "FlightFix Synthetic Defect Demonstration Set",
      publisher: "FlightFix Academic Dataset Generator (seed=42)",
      sourceUrl: "local://data/synthetic/synthetic_defect_reports.csv",
      downloadDate: new Date(),
      originalFilename: "synthetic_defect_reports.csv",
      totalSourceRecords: defectRows.length,
      importedRecords: defectRows.length,
      rejectedRecords: 0,
      transformationNotes: "Clearly labeled synthetic demonstration defect data; not sourced from FAA or NASA.",
      importedById: userMap.get(RoleName.SYSTEM_ADMIN)!,
    },
  });

  await prisma.defectReport.createMany({
    data: defectRows.map((d) => ({
      sourceDatasetId: synImport.id,
      externalReportId: d.external_report_id,
      sourceSystem: d.source_system,
      reportDate: new Date(d.report_date),
      reportYear: Number(d.report_year),
      aircraftMake: d.aircraft_make,
      aircraftModel: d.aircraft_model,
      componentCategory: d.component_category,
      ataChapter: d.ata_chapter,
      defectCategory: d.defect_category,
      defectClassification: d.defect_classification,
      description: d.description,
      severity: d.severity as PriorityLevel,
      isConfirmedFailure: false,
      isSynthetic: true,
    })),
  });

  // 15. Initial Notifications & Audit Log
  await prisma.notification.createMany({
    data: [
      {
        title: "FlightFix Academic MRO Platform Initialized",
        message: "Seeded 50 aircraft, 300 maintenance records, 500 work orders, 250 spare parts, and 1,500 stock movements.",
        type: "SYSTEM",
        severity: NotificationSeverity.INFO,
      },
      {
        title: "Quarantined & Expired Inventory Batches Detected",
        message: "Review Warehouse Q9 quarantine cage; restricted batches are blocked from work-order issue.",
        type: "INVENTORY",
        severity: NotificationSeverity.WARNING,
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      userId: userMap.get(RoleName.SYSTEM_ADMIN)!,
      action: "SEED_DATABASE",
      entityType: "System",
      entityId: "seed-v1",
      description: "Seeded FlightFix PostgreSQL database from data/synthetic/ (random seed 42).",
    },
  });

  console.log("Database seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
