import type { AdminPermission, UserRole } from '../generated/prisma/client.js'
import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { prisma } from './prisma.js'
import { HttpError } from './errors.js'

const cookieName = 'bassem_session'

function sessionSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.')
  }
  return secret
}

export function issueSession(user: {
  id: string
  role: UserRole
  permissionGrants: { permission: AdminPermission }[]
}, res: Response): void {
  const token = jwt.sign(
    { role: user.role },
    sessionSecret(),
    { subject: user.id, expiresIn: '7d', issuer: 'bassem-glass' },
  )
  res.cookie(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

export function clearSession(res: Response): void {
  res.clearCookie(cookieName, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
}

export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[cookieName]
    if (typeof token !== 'string') throw new HttpError(401, 'Please sign in to continue.')

    const payload = jwt.verify(token, sessionSecret(), {
      issuer: 'bassem-glass',
    })
    if (typeof payload === 'string' || !payload.sub) {
      throw new HttpError(401, 'Your session is invalid. Please sign in again.')
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        isActive: true,
        permissionGrants: { select: { permission: true } },
      },
    })
    if (!user || !user.isActive) throw new HttpError(401, 'This account is unavailable.')

    req.auth = {
      userId: user.id,
      role: user.role,
      permissions: user.permissionGrants.map(({ permission }) => permission),
    }
    next()
  } catch (error) {
    next(error instanceof jwt.JsonWebTokenError ? new HttpError(401, 'Your session has expired.') : error)
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth || !['ADMIN', 'SUPER_ADMIN'].includes(req.auth.role)) {
    return next(new HttpError(403, 'Administrator access is required.'))
  }
  next()
}

export function requirePermission(permission: AdminPermission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (
      req.auth?.role === 'SUPER_ADMIN' ||
      req.auth?.permissions.includes(permission)
    ) {
      return next()
    }
    next(new HttpError(403, 'You do not have permission to perform this action.'))
  }
}

export function requireAnyPermission(permissions: AdminPermission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (
      req.auth?.role === 'SUPER_ADMIN' ||
      permissions.some((permission) => req.auth?.permissions.includes(permission))
    ) {
      return next()
    }
    next(new HttpError(403, 'You do not have permission to perform this action.'))
  }
}
