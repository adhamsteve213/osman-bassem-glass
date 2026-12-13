import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { HttpError } from './errors.js'

let client: SupabaseClient | null = null

export function getSupabaseAdminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !serviceRoleKey) {
    throw new HttpError(503, 'Supabase administrator actions are not configured on the server.')
  }

  if (!client) {
    let projectUrl: URL
    try {
      projectUrl = new URL(url)
    } catch {
      throw new HttpError(503, 'SUPABASE_URL must be a valid HTTPS URL.')
    }
    if (projectUrl.protocol !== 'https:' || projectUrl.username || projectUrl.password) {
      throw new HttpError(503, 'SUPABASE_URL must be a valid HTTPS URL.')
    }
    client = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  }
  return client
}
