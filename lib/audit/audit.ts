import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

interface AuditInput {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  previousValue?: unknown;
  updatedValue?: unknown;
  ipAddress?: string | null;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        description: input.description,
        previousValue: input.previousValue !== undefined ? (input.previousValue as Prisma.InputJsonValue) : undefined,
        updatedValue: input.updatedValue !== undefined ? (input.updatedValue as Prisma.InputJsonValue) : undefined,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
