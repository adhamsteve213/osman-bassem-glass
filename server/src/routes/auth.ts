import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { clearSession, issueSession, requireUser } from '../lib/auth.js'
import { HttpError } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { emailSchema, passwordSchema } from '../lib/validation.js'

export const authRouter = Router()
const supabaseUserSchema = z.object({
  id: z.string().uuid(),
  email: emailSchema,
  email_confirmed_at: z.string().nullable().optional(),
  confirmed_at: z.string().nullable().optional(),
  app_metadata: z.object({
    provider: z.string().optional(),
    providers: z.array(z.string()).optional(),
  }).passthrough().optional(),
  user_metadata: z.record(z.string(), z.unknown()).nullable().optional(),
})

authRouter.post('/register', async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(160),
    email: emailSchema,
    phone: z.string().trim().min(7).max(32).optional(),
    password: passwordSchema,
  }).parse(req.body)

  const email = input.email.toLowerCase()
  const passwordHash = await bcrypt.hash(input.password, 12)
  const user = await prisma.user.create({
    data: {
      name: input.name,
      email,
      phone: input.phone,
      passwordHash,
    },
    include: { permissionGrants: { select: { permission: true } } },
  })
  issueSession(user, res)
  res.status(201).json({ user: publicUser(user) })
})

authRouter.post('/login', async (req, res) => {
  const input = z.object({
    identifier: z.string().trim().min(1).max(191).optional(),
    email: emailSchema.optional(),
    password: z.string().min(1).max(128),
  }).parse(req.body)
  const loginIdentifier = input.identifier || input.email
  if (!loginIdentifier) throw new HttpError(400, 'Enter your email or username.')
  const identifier = loginIdentifier.toLowerCase()
  const user = await prisma.user.findUnique({
    where: { email: identifier },
    include: { permissionGrants: { select: { permission: true } } },
  }) ?? await prisma.user.findUnique({
    where: { username: identifier },
    include: { permissionGrants: { select: { permission: true } } },
  })
  const matches = user?.passwordHash ? await bcrypt.compare(input.password, user.passwordHash) : false
  if (!user || !matches) throw new HttpError(401, 'Email or password is incorrect.')
  if (!user.isActive) throw new HttpError(403, 'This account has been disabled.')
  issueSession(user, res)
  res.json({ user: publicUser(user) })
})

authRouter.post('/logout', (_req, res) => {
  clearSession(res)
  res.status(204).end()
})

authRouter.get('/me', requireUser, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.auth!.userId },
    include: { permissionGrants: { select: { permission: true } } },
  })
  res.json({ user: publicUser(user) })
})

authRouter.post('/supabase', async (req, res) => {
  const { accessToken } = z.object({ accessToken: z.string().min(1).max(8192) }).strict().parse(req.body)
  const supabaseUrl = process.env.SUPABASE_URL
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !publishableKey) throw new HttpError(503, 'Supabase sign-in is not configured.')

  let userEndpoint: URL
  try {
    userEndpoint = new URL('/auth/v1/user', supabaseUrl)
  } catch {
    throw new HttpError(503, 'SUPABASE_URL must be a valid HTTPS URL.')
  }
  if (userEndpoint.protocol !== 'https:' || userEndpoint.username || userEndpoint.password) {
    throw new HttpError(503, 'SUPABASE_URL must be a valid HTTPS URL.')
  }

  let response: Response
  try {
    response = await fetch(userEndpoint, {
      headers: { apikey: publishableKey, authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new HttpError(502, 'Supabase could not be reached. Please retry Google sign-in.')
  }
  if (response.status === 401 || response.status === 403) {
    throw new HttpError(401, 'The Supabase sign-in session is invalid or expired.')
  }
  if (!response.ok) throw new HttpError(502, `Supabase could not validate the sign-in (${response.status}).`)

  let responseBody: unknown
  try {
    responseBody = await response.json()
  } catch {
    throw new HttpError(502, 'Supabase returned an invalid sign-in response.')
  }
  const parsedUser = supabaseUserSchema.safeParse(responseBody)
  if (!parsedUser.success) throw new HttpError(502, 'Supabase returned an invalid sign-in response.')
  const identity = parsedUser.data
  const isGoogleIdentity = identity.app_metadata?.provider === 'google' ||
    identity.app_metadata?.providers?.includes('google') === true
  if (!isGoogleIdentity || !(identity.email_confirmed_at || identity.confirmed_at)) {
    throw new HttpError(401, 'A verified Google account is required to sign in.')
  }

  const email = identity.email.toLowerCase()
  const existing = await prisma.user.findFirst({
    where: { OR: [{ supabaseId: identity.id }, { email }] },
  })
  if (existing && !existing.isActive) throw new HttpError(403, 'This account has been disabled.')
  if (existing?.supabaseId && existing.supabaseId !== identity.id) {
    throw new HttpError(409, 'This account is linked to a different Supabase identity.')
  }

  const metadata = identity.user_metadata ?? {}
  const displayName = [metadata.full_name, metadata.name, metadata.display_name]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
    ?.trim()
    .slice(0, 160)
  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          supabaseId: identity.id,
          emailVerifiedAt: existing.emailVerifiedAt ?? new Date(),
        },
        include: { permissionGrants: { select: { permission: true } } },
      })
    : await prisma.user.create({
        data: {
          name: displayName || email,
          email,
          supabaseId: identity.id,
          emailVerifiedAt: new Date(),
        },
        include: { permissionGrants: { select: { permission: true } } },
      })
  issueSession(user, res)
  res.json({ user: publicUser(user) })
})

function publicUser(user: {
  id: string
  name: string
  email: string
  role: string
  permissionGrants: { permission: string }[]
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    permissions: user.permissionGrants.map(({ permission }) => permission),
  }
}
