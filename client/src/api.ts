import type { User as SupabaseUser } from '@supabase/supabase-js'
import { getSupabaseClient } from './supabase'

export type AdminPermission = string

export interface User {
  id: string
  name: string
  email: string
  phone?: string | null
  role: 'CUSTOMER' | 'ADMIN' | 'SUPER_ADMIN'
  permissions: AdminPermission[]
}

export interface Category {
  id: string
  nameEn: string
  nameAr: string
  slug: string
  sortOrder: number
  isActive: boolean
}

export interface Product {
  id: string
  nameEn: string
  nameAr: string
  descriptionEn: string
  descriptionAr: string
  sku?: string | null
  price: string | number
  compareAtPrice?: string | number | null
  stock: number
  imageUrl: string
  categoryId: string
  category?: Category
  isActive: boolean
  isDemo: boolean
}

export interface AboutSection {
  id: string
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  imageUrl?: string | null
  sortOrder: number
  isActive: boolean
}

export interface ContactInfo {
  id?: string
  email: string
  phone: string
  addressEn: string
  addressAr: string
  hoursEn: string
  hoursAr: string
  mapUrl?: string | null
}

export interface SocialLink {
  id: string
  label: string
  url: string
  icon: string
  logoUrl?: string | null
  sortOrder: number
  isActive: boolean
}

export interface StoreSettings {
  deliveryFeeCairo: string | number
  deliveryFeeGiza: string | number
  freeDeliveryAbove?: string | number | null
}

export interface StoreOrder {
  id: string
  orderNumber: string
  status: string
  paymentMethod: string
  total: string | number
  customerName: string
  customerEmail: string
  createdAt: string
  payment?: { status: string; redirectUrl?: string | null } | null
  items?: Array<{ id: string; productNameEn: string; productNameAr: string; quantity: number; unitPrice?: number | string }>
}

export interface AdminUser {
  id: string
  name: string
  email: string
  phone?: string | null
  isActive: boolean
  isPrimarySuperAdmin: boolean
  role: string
  permissions: string[]
}

export interface Analytics {
  summary: {
    revenue: number
    paidOrders: number
    customers: number
    products: number
    orderCounts: Record<string, number>
  }
  monthly: Array<{ month: string; revenue: number; orders: number }>
  recentOrders: StoreOrder[]
}

const adminPermissions = [
  'PRODUCTS_READ', 'PRODUCTS_CREATE', 'PRODUCTS_UPDATE', 'PRODUCTS_DELETE',
  'CATEGORIES_READ', 'CATEGORIES_CREATE', 'CATEGORIES_UPDATE', 'CATEGORIES_DELETE',
  'ABOUT_READ', 'ABOUT_CREATE', 'ABOUT_UPDATE', 'ABOUT_DELETE',
  'CONTACT_READ', 'CONTACT_CREATE', 'CONTACT_UPDATE', 'CONTACT_DELETE',
  'SOCIAL_READ', 'SOCIAL_CREATE', 'SOCIAL_UPDATE', 'SOCIAL_DELETE',
  'SETTINGS_READ', 'SETTINGS_UPDATE', 'ORDERS_READ', 'ORDERS_UPDATE',
  'CUSTOMERS_READ', 'ADMINS_READ', 'ADMINS_CREATE', 'ADMINS_UPDATE',
  'ADMINS_DELETE', 'ANALYTICS_READ',
]

function supabase() {
  const client = getSupabaseClient()
  if (!client) throw new Error('Supabase is not configured. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.')
  return client
}

function raise(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

function id(): string {
  return crypto.randomUUID()
}

function timestamp(): string {
  return new Date().toISOString()
}

function pickFields(source: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter((field) => field in source).map((field) => [field, source[field]]))
}

async function profileForAuthUser(authUser: SupabaseUser): Promise<User> {
  const client = supabase()
  const { data: profile, error } = await client
    .from('User')
    .select('id,name,email,phone,role')
    .eq('supabaseId', authUser.id)
    .single()
  raise(error)
  if (!profile) throw new Error('Your Supabase profile is not available.')
  const { data: grants, error: grantsError } = await client
    .from('AdminGrant')
    .select('permission')
    .eq('userId', profile.id)
  raise(grantsError)
  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    role: profile.role,
    permissions: (grants || []).map((grant) => grant.permission),
  }
}

export async function currentUser(): Promise<User | null> {
  const client = supabase()
  const { data: { user }, error } = await client.auth.getUser()
  raise(error)
  return user ? profileForAuthUser(user) : null
}

function productSelect() {
  return '*, category:Category!inner(id,nameEn,nameAr,slug,sortOrder,isActive)'
}

function orderSelect() {
  return '*, items:OrderItem(*), payment:Payment(*)'
}

async function analytics(): Promise<Analytics> {
  const client = supabase()
  const [ordersResult, usersResult, productsResult] = await Promise.all([
    client.from('Order').select(orderSelect()).order('createdAt', { ascending: false }).returns<StoreOrder[]>(),
    client.from('User').select('id', { count: 'exact', head: true }).eq('role', 'CUSTOMER'),
    client.from('Product').select('id', { count: 'exact', head: true }).eq('isDemo', false),
  ])
  raise(ordersResult.error)
  raise(usersResult.error)
  raise(productsResult.error)

  const orders = ordersResult.data || []
  const now = new Date()
  const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1))
  const monthly = new Map<string, { revenue: number; orders: number }>()
  for (let offset = 0; offset < 12; offset += 1) {
    const month = new Date(Date.UTC(firstMonth.getUTCFullYear(), firstMonth.getUTCMonth() + offset, 1))
    monthly.set(month.toISOString().slice(0, 7), { revenue: 0, orders: 0 })
  }
  const orderCounts: Record<string, number> = {}
  let revenue = 0
  let paidOrders = 0
  for (const order of orders) {
    orderCounts[order.status] = (orderCounts[order.status] || 0) + 1
    const isPaid = order.payment?.status === 'PAID' ||
      (order.paymentMethod === 'CASH_ON_DELIVERY' && order.status === 'DELIVERED')
    if (!isPaid) continue
    const total = Number(order.total)
    revenue += total
    paidOrders += 1
    const point = monthly.get(String(order.createdAt).slice(0, 7))
    if (point) {
      point.revenue += total
      point.orders += 1
    }
  }
  return {
    summary: {
      revenue,
      paidOrders,
      customers: usersResult.count || 0,
      products: productsResult.count || 0,
      orderCounts,
    },
    monthly: Array.from(monthly, ([month, values]) => ({ month, ...values })),
    recentOrders: orders.slice(0, 8),
  }
}

function socialIcon(value: string, customLogo: unknown): string {
  if (customLogo) return 'custom'
  try {
    const host = new URL(value).hostname.toLowerCase()
    const icons: Array<[RegExp, string]> = [
      [/(^|\.)instagram\.com$/, 'instagram'],
      [/(^|\.)facebook\.com$/, 'facebook'],
      [/(^|\.)tiktok\.com$/, 'tiktok'],
      [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, 'youtube'],
      [/(^|\.)x\.com$|(^|\.)twitter\.com$/, 'x'],
      [/(^|\.)linkedin\.com$/, 'linkedin'],
      [/(^|\.)pinterest\.com$/, 'pinterest'],
      [/(^|\.)wa\.me$|(^|\.)whatsapp\.com$/, 'whatsapp'],
      [/(^|\.)t\.me$|(^|\.)telegram\.org$/, 'telegram'],
    ]
    return icons.find(([pattern]) => pattern.test(host))?.[1] || 'link'
  } catch {
    return 'link'
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const client = supabase()
  const url = new URL(path, window.location.origin)
  const endpoint = url.pathname
  const method = (init.method || 'GET').toUpperCase()
  const formBody = init.body instanceof FormData ? init.body : null
  const body: Record<string, unknown> = typeof init.body === 'string'
      ? JSON.parse(init.body) as Record<string, unknown>
      : {}
  const done = (value: unknown) => Promise.resolve(value as T)
  const noContent = () => Promise.resolve(undefined as T)

  if (endpoint === '/auth/logout') {
    const { error } = await client.auth.signOut()
    raise(error)
    return noContent()
  }

  if (endpoint === '/categories' && method === 'GET') {
    const { data, error } = await client.from('Category').select('*').eq('isActive', true)
      .order('sortOrder').order('nameEn')
    raise(error)
    return done({ categories: data || [] })
  }
  if (endpoint === '/products' && method === 'GET') {
    const limit = Math.min(Number(url.searchParams.get('limit') || 24), 48)
    let request = client.from('Product').select(productSelect())
      .eq('isActive', true).order('createdAt', { ascending: false }).limit(limit)
    const category = url.searchParams.get('category')
    if (category) request = request.eq('category.slug', category)
    const search = url.searchParams.get('search')?.trim()
    if (search) {
      const term = search.replace(/[,%()"]/g, ' ').trim()
      if (term) request = request.or(
        `nameEn.ilike.%${term}%,nameAr.ilike.%${term}%,descriptionEn.ilike.%${term}%,descriptionAr.ilike.%${term}%`,
      )
    }
    const { data, error } = await request
    raise(error)
    return done({ products: data || [] })
  }
  if (endpoint === '/content/about' && method === 'GET') {
    const { data, error } = await client.from('AboutSection').select('*').eq('isActive', true)
      .order('sortOrder').order('createdAt')
    raise(error)
    return done({ sections: data || [] })
  }
  if (endpoint === '/content/contact' && method === 'GET') {
    const { data, error } = await client.from('ContactInfo').select('*').eq('key', 'main').maybeSingle()
    raise(error)
    return done({ contact: data })
  }
  if (endpoint === '/content/social' && method === 'GET') {
    const { data, error } = await client.from('SocialLink').select('*').eq('isActive', true)
      .order('sortOrder').order('createdAt')
    raise(error)
    return done({ links: data || [] })
  }
  if (endpoint === '/storefront/settings' && method === 'GET') {
    const { data, error } = await client.from('StoreSettings').select('*').eq('id', 'store').maybeSingle()
    raise(error)
    return done({ settings: data })
  }

  if (endpoint === '/customer/wishlist' && method === 'GET') {
    const user = await currentUser()
    if (!user) throw new Error('Sign in to view your wishlist.')
    const { data, error } = await client.from('WishlistItem').select(`product:Product(${productSelect()})`)
      .eq('userId', user.id).order('createdAt', { ascending: false })
      .returns<Array<{ product: Product | null }>>()
    raise(error)
    return done({ products: (data || []).map((item) => item.product).filter(Boolean) })
  }
  if (endpoint === '/customer/wishlist' && method === 'POST') {
    const user = await currentUser()
    if (!user) throw new Error('Sign in to save products to your wishlist.')
    const { error } = await client.from('WishlistItem').upsert({
      id: id(), userId: user.id, productId: String(body.productId), createdAt: timestamp(),
    }, { onConflict: 'userId,productId', ignoreDuplicates: true })
    raise(error)
    return noContent()
  }
  const wishlistItem = endpoint.match(/^\/customer\/wishlist\/([^/]+)$/)
  if (wishlistItem && method === 'DELETE') {
    const user = await currentUser()
    if (!user) throw new Error('Sign in to update your wishlist.')
    const { error } = await client.from('WishlistItem').delete()
      .eq('userId', user.id).eq('productId', decodeURIComponent(wishlistItem[1]))
    raise(error)
    return noContent()
  }
  if (endpoint === '/customer/orders' && method === 'GET') {
    const { data, error } = await client.from('Order').select(orderSelect()).order('createdAt', { ascending: false })
    raise(error)
    return done({ orders: data || [] })
  }
  if (endpoint === '/customer/orders' && method === 'POST') {
    const { data, error } = await client.functions.invoke('create-order', { body })
    if (error) throw new Error(await edgeFunctionError(error))
    return done(data)
  }
  const orderPayment = endpoint.match(/^\/customer\/orders\/([^/]+)\/payment$/)
  if (orderPayment && method === 'POST') {
    const { data, error } = await client.functions.invoke('create-payment', {
      body: { orderId: decodeURIComponent(orderPayment[1]) },
    })
    if (error) throw new Error(await edgeFunctionError(error))
    return done(data)
  }
  const customerOrder = endpoint.match(/^\/customer\/orders\/([^/]+)$/)
  if (customerOrder && method === 'GET') {
    const { data, error } = await client.from('Order').select(orderSelect())
      .eq('orderNumber', decodeURIComponent(customerOrder[1])).maybeSingle()
    raise(error)
    if (!data) throw new Error('Order not found.')
    return done({ order: data })
  }

  if (endpoint === '/admin/analytics' && method === 'GET') return done(await analytics())
  if (endpoint === '/admin/products' && method === 'GET') {
    const { data, error } = await client.from('Product').select(productSelect()).order('createdAt', { ascending: false })
    raise(error)
    return done({ products: data || [] })
  }
  if (endpoint === '/admin/categories' && method === 'GET') {
    const { data, error } = await client.from('Category').select('*').order('sortOrder').order('nameEn')
    raise(error)
    return done({ categories: data || [] })
  }
  if (endpoint === '/admin/orders' && method === 'GET') {
    let request = client.from('Order').select(orderSelect()).order('createdAt', { ascending: false })
      .limit(Math.min(Number(url.searchParams.get('limit') || 25), 100))
    const status = url.searchParams.get('status')
    if (status) request = request.eq('status', status)
    const { data, error } = await request
    raise(error)
    return done({ orders: data || [] })
  }
  if (endpoint === '/admin/content/about' && method === 'GET') {
    const { data, error } = await client.from('AboutSection').select('*').order('sortOrder').order('createdAt')
    raise(error)
    return done({ sections: data || [] })
  }
  if (endpoint === '/admin/content/contact' && method === 'GET') {
    const { data, error } = await client.from('ContactInfo').select('*').eq('key', 'main').maybeSingle()
    raise(error)
    return done({ contact: data })
  }
  if (endpoint === '/admin/content/social' && method === 'GET') {
    const { data, error } = await client.from('SocialLink').select('*').order('sortOrder').order('createdAt')
    raise(error)
    return done({ links: data || [] })
  }
  if (endpoint === '/admin/settings' && method === 'GET') {
    const { data, error } = await client.from('StoreSettings').select('*').eq('id', 'store').maybeSingle()
    raise(error)
    return done({ settings: data })
  }
  if (endpoint === '/admin/admins' && method === 'GET') {
    const { data: users, error } = await client.from('User').select('id,name,email,phone,isActive,isPrimarySuperAdmin,role')
      .in('role', ['ADMIN', 'SUPER_ADMIN']).order('createdAt')
    raise(error)
    const { data: grants, error: grantError } = await client.from('AdminGrant').select('userId,permission')
      .in('userId', (users || []).map((user) => user.id))
    raise(grantError)
    const admins = (users || []).map((user) => ({
      ...user,
      permissions: (grants || []).filter((grant) => grant.userId === user.id).map((grant) => grant.permission),
    }))
    return done({ admins, availablePermissions: adminPermissions })
  }

  if (endpoint === '/admin/upload' && method === 'POST' && formBody) {
    const file = formBody.get('file')
    if (!(file instanceof File)) throw new Error('Choose an image to upload.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      throw new Error('Upload a JPEG, PNG, or WebP image (maximum 5 MB).')
    }
    const user = await currentUser()
    if (!user) throw new Error('Sign in as an administrator to upload images.')
    const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const { data, error } = await client.storage.from('store-media')
      .upload(`${(await client.auth.getUser()).data.user?.id}/${id()}.${extension}`, file, {
        contentType: file.type, upsert: false,
      })
    raise(error)
    if (!data) throw new Error('Supabase Storage did not return an uploaded file.')
    const { data: publicUrl } = client.storage.from('store-media').getPublicUrl(data.path)
    return done({ url: publicUrl.publicUrl })
  }

  if (endpoint === '/admin/products' && method === 'POST') {
    const productInput = pickFields(body, [
      'nameEn', 'nameAr', 'descriptionEn', 'descriptionAr', 'sku', 'price',
      'compareAtPrice', 'stock', 'imageUrl', 'categoryId', 'isActive',
    ])
    const { error } = await client.rpc('create_catalog_product', { product_input: productInput })
    raise(error)
    return noContent()
  }
  const productMatch = endpoint.match(/^\/admin\/products\/([^/]+)$/)
  if (productMatch) {
    const productId = decodeURIComponent(productMatch[1])
    if (method === 'PATCH') {
      const productUpdate = pickFields(body, [
        'nameEn', 'nameAr', 'descriptionEn', 'descriptionAr', 'sku', 'price',
        'compareAtPrice', 'stock', 'imageUrl', 'categoryId', 'isActive',
      ])
      const { error } = await client.from('Product').update({ ...productUpdate, updatedAt: timestamp() }).eq('id', productId)
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.from('Product').delete().eq('id', productId)
      raise(error)
      return noContent()
    }
  }

  const orderStatus = endpoint.match(/^\/admin\/orders\/([^/]+)\/status$/)
  if (orderStatus && method === 'PATCH') {
    const { error } = await client.rpc('set_store_order_status', {
      order_id: decodeURIComponent(orderStatus[1]), next_status: String(body.status),
    })
    raise(error)
    return noContent()
  }

  if (endpoint === '/admin/categories' && method === 'POST') {
    const fields = pickFields(body, ['nameEn', 'nameAr', 'slug', 'sortOrder', 'isActive'])
    const { error } = await client.from('Category').insert({ id: id(), ...fields, createdAt: timestamp(), updatedAt: timestamp() })
    raise(error)
    return noContent()
  }
  const categoryMatch = endpoint.match(/^\/admin\/categories\/([^/]+)$/)
  if (categoryMatch) {
    const categoryId = decodeURIComponent(categoryMatch[1])
    if (method === 'PATCH') {
      const fields = pickFields(body, ['nameEn', 'nameAr', 'slug', 'sortOrder', 'isActive'])
      const { error } = await client.from('Category').update({ ...fields, updatedAt: timestamp() }).eq('id', categoryId)
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.from('Category').delete().eq('id', categoryId)
      raise(error)
      return noContent()
    }
  }

  const aboutBase = endpoint === '/admin/content/about'
  const aboutMatch = endpoint.match(/^\/admin\/content\/about\/([^/]+)$/)
  if (aboutBase && method === 'POST') {
    const fields = pickFields(body, ['titleEn', 'titleAr', 'bodyEn', 'bodyAr', 'imageUrl', 'sortOrder', 'isActive'])
    const { error } = await client.from('AboutSection').insert({ id: id(), ...fields, createdAt: timestamp(), updatedAt: timestamp() })
    raise(error)
    return noContent()
  }
  if (aboutMatch) {
    const sectionId = decodeURIComponent(aboutMatch[1])
    if (method === 'PATCH') {
      const fields = pickFields(body, ['titleEn', 'titleAr', 'bodyEn', 'bodyAr', 'imageUrl', 'sortOrder', 'isActive'])
      const { error } = await client.from('AboutSection').update({ ...fields, updatedAt: timestamp() }).eq('id', sectionId)
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.from('AboutSection').delete().eq('id', sectionId)
      raise(error)
      return noContent()
    }
  }

  if (endpoint === '/admin/content/contact') {
    if (method === 'POST' || method === 'PUT') {
      const { error } = await client.from('ContactInfo').upsert({
        id: typeof body.id === 'string' ? body.id : id(),
        key: 'main', ...body, updatedAt: timestamp(),
      }, { onConflict: 'key' })
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.from('ContactInfo').delete().eq('key', 'main')
      raise(error)
      return noContent()
    }
  }

  if (endpoint === '/admin/content/social' && method === 'POST') {
    const fields = pickFields(body, ['label', 'url', 'logoUrl', 'sortOrder', 'isActive'])
    const { error } = await client.from('SocialLink').insert({
      id: id(), ...fields, icon: socialIcon(String(body.url || ''), body.logoUrl), createdAt: timestamp(), updatedAt: timestamp(),
    })
    raise(error)
    return noContent()
  }
  const socialMatch = endpoint.match(/^\/admin\/content\/social\/([^/]+)$/)
  if (socialMatch) {
    const linkId = decodeURIComponent(socialMatch[1])
    if (method === 'PATCH') {
      const { data: existing, error: findError } = await client.from('SocialLink').select('url,logoUrl').eq('id', linkId).single()
      raise(findError)
      if (!existing) throw new Error('Social media link not found.')
      const update: Record<string, unknown> = {
        ...pickFields(body, ['label', 'url', 'logoUrl', 'sortOrder', 'isActive']),
        updatedAt: timestamp(),
      }
      update.icon = socialIcon(String(update.url ?? existing.url), update.logoUrl ?? existing.logoUrl)
      const { error } = await client.from('SocialLink').update(update).eq('id', linkId)
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.from('SocialLink').delete().eq('id', linkId)
      raise(error)
      return noContent()
    }
  }

  if (endpoint === '/admin/settings' && method === 'PUT') {
    const { error } = await client.from('StoreSettings').upsert({
      id: 'store', currency: 'EGP', ...body, updatedAt: timestamp(),
    }, { onConflict: 'id' })
    raise(error)
    return noContent()
  }

  if (endpoint === '/admin/admins' && method === 'POST') {
    const { data, error } = await client.functions.invoke('create-admin', { body })
    if (error) throw new Error(await edgeFunctionError(error))
    return done(data)
  }
  const adminMatch = endpoint.match(/^\/admin\/admins\/([^/]+)$/)
  if (adminMatch) {
    const userId = decodeURIComponent(adminMatch[1])
    if (method === 'PATCH') {
      const { error } = await client.rpc('update_store_admin', {
        target_user_id: userId,
        details: { isActive: body.isActive },
        permissions: body.permissions,
      })
      raise(error)
      return noContent()
    }
    if (method === 'DELETE') {
      const { error } = await client.rpc('remove_store_admin', { target_user_id: userId })
      raise(error)
      return noContent()
    }
  }

  throw new Error(`Unsupported Supabase operation: ${method} ${endpoint}`)
}

async function edgeFunctionError(error: { context?: unknown; message: string }): Promise<string> {
  if (error.context instanceof Response) {
    const body: unknown = await error.context.json().catch(() => null)
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') return body.error
  }
  return error.message
}

export function money(value: number | string, locale = 'en-EG'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(Number(value))
}
