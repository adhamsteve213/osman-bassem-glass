import path from 'node:path'
import { existsSync } from 'node:fs'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { adminRouter } from './routes/admin.js'
import { authRouter } from './routes/auth.js'
import { catalogRouter } from './routes/catalog.js'
import { contentAdminRouter } from './routes/content-admin.js'
import { customerRouter } from './routes/orders.js'
import { paymentsRouter } from './routes/payments.js'
import { prisma } from './lib/prisma.js'

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') })

const app = express()
const port = Number(process.env.PORT || 4000)
const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173'
const uploadsDirectory = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'))

app.disable('x-powered-by')
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'img-src': ["'self'", 'data:', 'https:'],
    },
  },
}))
app.use(cors({ origin: clientUrl, credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/uploads', express.static(uploadsDirectory, { dotfiles: 'deny', maxAge: '1d', immutable: true }))

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok', database: 'connected' })
  } catch {
    console.error('The PostgreSQL health check failed.')
    res.status(503).json({ status: 'degraded', database: 'unavailable' })
  }
})

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again later.' },
})
app.use('/api/auth', authLimiter, authRouter)
app.use('/api', catalogRouter)
app.use('/api/customer', customerRouter)
app.use('/api/admin', adminRouter)
app.use('/api/admin/content', contentAdminRouter)
app.use('/api/payments', paymentsRouter)

const clientBuildDirectory = path.resolve(process.cwd(), '..', 'client', 'dist')
if (process.env.NODE_ENV === 'production') {
  if (!existsSync(path.join(clientBuildDirectory, 'index.html'))) {
    throw new Error('Production client build is missing. Run npm run build before starting the API.')
  }
  app.use(express.static(clientBuildDirectory, { index: false, maxAge: '1h' }))
  app.get('/{*path}', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next()
    res.sendFile(path.join(clientBuildDirectory, 'index.html'))
  })
}

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' })
})

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (res.headersSent) return
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({ error: 'Request body contains invalid JSON.' })
  }
  if (error && typeof error === 'object' && 'name' in error && error.name === 'ZodError') {
    const issues = 'issues' in error && Array.isArray(error.issues)
      ? error.issues.map((issue: { path?: unknown; message?: unknown }) => ({
          path: Array.isArray(issue.path) ? issue.path.join('.') : '',
          message: typeof issue.message === 'string' ? issue.message : 'Invalid value.',
        }))
      : []
    return res.status(400).json({ error: 'Request validation failed.', details: issues })
  }
  if (error && typeof error === 'object' && 'code' in error) {
    const code = error.code
    if (code === 'P2002') return res.status(409).json({ error: 'A record with this value already exists.' })
    if (code === 'P2025') return res.status(404).json({ error: 'The requested record was not found.' })
    if (code === 'P2003') return res.status(409).json({ error: 'This record is referenced by other data and cannot be changed.' })
  }
  if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') {
    const requestError = error as Error & { status: number }
    return res.status(requestError.status).json({
      error: typeof requestError.message === 'string' ? requestError.message : 'Request failed.',
    })
  }

  console.error(error)
  res.status(500).json({ error: 'An unexpected server error occurred.' })
})

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure Supabase Postgres.')
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with a random value of at least 32 characters.')
}

app.listen(port, () => {
  console.info(`Bassem Glass API listening on http://localhost:${port}`)
})
