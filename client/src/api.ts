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

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData)) headers.set('content-type', 'application/json')
  const response = await fetch(path.startsWith('/api') ? path : `/api${path}`, {
    ...init,
    headers,
    credentials: 'include',
  })
  if (response.status === 204) return undefined as T
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `Request failed (${response.status}).`
    throw new Error(message)
  }
  return body as T
}

export function money(value: number | string, locale = 'en-EG'): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 0,
  }).format(Number(value))
}
