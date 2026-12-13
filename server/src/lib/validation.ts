import { z } from 'zod'
import type { Request } from 'express'
import { HttpError } from './errors.js'

export const emailSchema = z.email().max(191)
export const idSchema = z.string().min(1).max(191)
export const passwordSchema = z.string().min(12).max(128)
export const moneySchema = z.coerce.number().finite().min(0).max(99_999_999.99)
export const governorateSchema = z.enum(['CAIRO', 'GIZA'])

export function parseBody<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  return schema.parse(value)
}

export function routeParam(req: Request, name: string): string {
  const value = req.params[name]
  if (typeof value !== 'string' || value.length < 1) throw new HttpError(400, 'A required route parameter is missing.')
  return value
}
