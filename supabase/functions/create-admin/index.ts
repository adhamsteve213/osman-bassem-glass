import { createServiceClient, createUserClient, errorResponse, jsonResponse, methodNotAllowed, requireUser } from '../_shared/http.ts'

const validPermissions = new Set([
  'PRODUCTS_READ', 'PRODUCTS_CREATE', 'PRODUCTS_UPDATE', 'PRODUCTS_DELETE',
  'CATEGORIES_READ', 'CATEGORIES_CREATE', 'CATEGORIES_UPDATE', 'CATEGORIES_DELETE',
  'ABOUT_READ', 'ABOUT_CREATE', 'ABOUT_UPDATE', 'ABOUT_DELETE',
  'CONTACT_READ', 'CONTACT_CREATE', 'CONTACT_UPDATE', 'CONTACT_DELETE',
  'SOCIAL_READ', 'SOCIAL_CREATE', 'SOCIAL_UPDATE', 'SOCIAL_DELETE',
  'SETTINGS_READ', 'SETTINGS_UPDATE', 'ORDERS_READ', 'ORDERS_UPDATE',
  'CUSTOMERS_READ', 'ADMINS_READ', 'ADMINS_CREATE', 'ADMINS_UPDATE',
  'ADMINS_DELETE', 'ANALYTICS_READ',
])

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
  if (request.method !== 'POST') return methodNotAllowed()

  let authUserId: string | undefined
  try {
    const caller = createUserClient(request)
    const callerUser = await requireUser(caller)
    const { data: mayCreate, error: permissionError } = await caller.rpc('has_admin_permission', {
      permission_name: 'ADMINS_CREATE',
    })
    if (permissionError) throw new Error(permissionError.message)
    if (!mayCreate) throw new Error('You do not have permission to create administrators.')

    const input = await request.json()
    if (typeof input.name !== 'string' || input.name.trim().length < 2 || input.name.trim().length > 160) {
      throw new Error('Enter a valid administrator name.')
    }
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191) throw new Error('Enter a valid email address.')
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 128) {
      throw new Error('Administrator passwords must be between 12 and 128 characters.')
    }
    if (input.phone !== undefined && input.phone !== null && input.phone !== '' &&
      (typeof input.phone !== 'string' || input.phone.trim().length < 7 || input.phone.trim().length > 32)) {
      throw new Error('Administrator phone numbers must be between 7 and 32 characters.')
    }
    if (!Array.isArray(input.permissions) || input.permissions.some((value: unknown) =>
      typeof value !== 'string' || !validPermissions.has(value)
    )) throw new Error('The requested administrator permissions are invalid.')

    for (const permission of input.permissions as string[]) {
      const { data: canGrant, error } = await caller.rpc('has_admin_permission', { permission_name: permission })
      if (error) throw new Error(error.message)
      if (!canGrant) throw new Error('You may only grant permissions you currently hold.')
    }

    const service = createServiceClient()
    const { data: createdAuth, error: createError } = await service.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: { name: input.name.trim(), phone: input.phone || null },
    })
    if (createError || !createdAuth.user) {
      if (createError?.code === 'email_exists') throw new Error('An authentication account already exists for this email.')
      throw new Error(createError?.message || 'Supabase could not create the administrator authentication account.')
    }
    authUserId = createdAuth.user.id

    const { data: profile, error: profileError } = await service.from('User')
      .update({ role: 'ADMIN', name: input.name.trim(), phone: input.phone || null, updatedAt: new Date().toISOString() })
      .eq('supabaseId', authUserId).select('id').single()
    if (profileError || !profile) throw new Error(profileError?.message || 'The administrator profile was not created.')

    if (input.permissions.length) {
      const createdAt = new Date().toISOString()
      const rows = [...new Set(input.permissions as string[])].map((permission) => ({
        id: crypto.randomUUID(),
        userId: profile.id,
        permission,
        createdAt,
      }))
      const { error: grantError } = await service.from('AdminGrant').insert(rows)
      if (grantError) throw new Error(grantError.message)
    }
    return jsonResponse({ message: 'Administrator account created.' }, 201)
  } catch (error) {
    if (authUserId) {
      const service = createServiceClient()
      const { data: profile } = await service.from('User').select('id').eq('supabaseId', authUserId).maybeSingle()
      if (profile) {
        const { error: grantCleanupError } = await service.from('AdminGrant').delete().eq('userId', profile.id)
        if (grantCleanupError) console.error('Could not remove incomplete administrator grants.', grantCleanupError)
        const { error: profileCleanupError } = await service.from('User').delete().eq('id', profile.id)
        if (profileCleanupError) console.error('Could not remove incomplete administrator profile.', profileCleanupError)
      }
      const { error: cleanupError } = await service.auth.admin.deleteUser(authUserId)
      if (cleanupError) console.error('Could not remove the incomplete administrator Auth user.', cleanupError)
    }
    return errorResponse(error)
  }
})
