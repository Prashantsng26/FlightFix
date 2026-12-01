import { WorkOrderStatus } from "@prisma/client";

export const VALID_WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  OPEN: [
    WorkOrderStatus.ASSIGNED,
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.CANCELLED,
  ],
  ASSIGNED: [
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.WAITING_PARTS,
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.CANCELLED,
  ],
  IN_PROGRESS: [
    WorkOrderStatus.WAITING_PARTS,
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.COMPLETED,
    WorkOrderStatus.CANCELLED,
  ],
  WAITING_PARTS: [
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.CANCELLED,
  ],
  ON_HOLD: [
    WorkOrderStatus.ASSIGNED,
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.WAITING_PARTS,
    WorkOrderStatus.CANCELLED,
  ],
  COMPLETED: [],
  CANCELLED: [],
};

export function validateWorkOrderTransition(params: {
  currentStatus: WorkOrderStatus;
  nextStatus: WorkOrderStatus;
  completionNotes?: string | null;
  completedById?: string | null;
}): { valid: boolean; error?: string } {
  const { currentStatus, nextStatus, completionNotes, completedById } = params;
  if (currentStatus === nextStatus) {
    return { valid: true };
  }
  const allowed = VALID_WORK_ORDER_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(nextStatus)) {
    return {
      valid: false,
      error: `Invalid work order status transition from ${currentStatus} to ${nextStatus}.`,
    };
  }
  if (nextStatus === WorkOrderStatus.COMPLETED) {
    if (!completionNotes || completionNotes.trim().length < 5) {
      return {
        valid: false,
        error: "Completion notes (at least 5 characters) are required to complete a work order.",
      };
    }
    if (!completedById) {
      return {
        valid: false,
        error: "An authorized completing user is required to complete a work order.",
      };
    }
  }
  return { valid: true };
}

export function calculateWorkOrderTotalCost(params: {
  actualLaborHours: number;
  laborRatePerHour: number;
  materialCost: number;
}): { laborCost: number; materialCost: number; totalCost: number } {
  const laborCost = Math.round(Math.max(0, params.actualLaborHours) * Math.max(0, params.laborRatePerHour) * 100) / 100;
  const materialCost = Math.round(Math.max(0, params.materialCost) * 100) / 100;
  return {
    laborCost,
    materialCost,
    totalCost: Math.round((laborCost + materialCost) * 100) / 100,
  };
}
