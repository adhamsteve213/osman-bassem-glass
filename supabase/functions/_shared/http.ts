import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export function createUserClient(request: Request): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  const authorization = request.headers.get('Authorization')
  if (!url || !key || !authorization) throw new Error('Supabase authentication is not configured.')
  return createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function createServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceKey) throw new Error('Supabase Edge Function service credentials are not configured.')
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function requireUser(client: SupabaseClient) {
  const { data: { user }, error } = await client.auth.getUser()
  if (error || !user) throw new Error('Sign in before continuing.')
  return user
}

export function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : 'The Supabase operation failed.'
  console.error(message, error)
  return jsonResponse({ error: message }, 400)
}

export function methodNotAllowed(): Response {
  return jsonResponse({ error: 'Method not allowed.' }, 405)
}
