import type { Request } from 'express'
import { prisma } from './prisma.js'

export async function audit(
  req: Request,
  action: string,
  entity: string,
  entityId?: string,
  metadata?: object,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: req.auth?.userId,
      action,
      entity,
      entityId,
      metadata,
      ipAddress: req.ip,
    },
  })
}
