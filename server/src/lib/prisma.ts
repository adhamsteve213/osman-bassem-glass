import './env.js'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import { PrismaClient } from '../generated/prisma/client.js'

function createAdapter(): PrismaBetterSqlite3 {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required to connect Prisma to SQLite.')
  if (!connectionString.startsWith('file:')) throw new Error('DATABASE_URL must use the file: scheme for SQLite.')

  return new PrismaBetterSqlite3({ url: connectionString })
}

export const prisma = new PrismaClient({ adapter: createAdapter() })
