import './env.js'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.js'

function createAdapter(): PrismaPg {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required to connect Prisma to Supabase Postgres.')
  if (!connectionString.startsWith('postgres://') && !connectionString.startsWith('postgresql://')) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection string.')
  }

  return new PrismaPg({ connectionString })
}

export const prisma = new PrismaClient({ adapter: createAdapter() })
