import dotenv from 'dotenv'
import path from 'node:path'
import { defineConfig } from 'prisma/config'

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') })

const directUrl = process.env.DIRECT_URL?.trim()
const usesConfiguredDatabase = process.argv.includes('migrate') && !process.argv.includes('diff')
if (usesConfiguredDatabase && !directUrl) {
  throw new Error('DIRECT_URL is required for Prisma database operations. Configure the Supabase session/direct connection URL.')
}

export default defineConfig({
  schema: '../prisma/schema.prisma',
  migrations: {
    path: '../prisma/migrations_supabase',
    seed: 'tsx prisma/seed.ts',
  },
  ...(directUrl ? { datasource: { url: directUrl } } : {}),
})
