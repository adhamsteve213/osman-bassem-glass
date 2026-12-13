import Database from 'better-sqlite3'
import dotenv from 'dotenv'
import path from 'node:path'
import {
  AdminPermission,
  Governorate,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  UserRole,
} from '../src/generated/prisma/client.js'

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') })

type Row = Record<string, unknown>

function requiredText(row: Row, key: string): string {
  const value = row[key]
  if (typeof value !== 'string') throw new Error(`SQLite migration found an invalid ${key} value.`)
  return value
}

function optionalText(row: Row, key: string): string | null {
  const value = row[key]
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error(`SQLite migration found an invalid ${key} value.`)
  return value
}

function requiredNumber(row: Row, key: string): number {
  const value = row[key]
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isFinite(number)) throw new Error(`SQLite migration found an invalid ${key} value.`)
  return number
}

function requiredBoolean(row: Row, key: string): boolean {
  const value = row[key]
  if (value === true || value === 1) return true
  if (value === false || value === 0) return false
  throw new Error(`SQLite migration found an invalid ${key} value.`)
}

function requiredDate(row: Row, key: string): Date {
  const value = row[key]
  const timestamp = String(value)
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
    ? timestamp
    : `${timestamp.replace(' ', 'T')}Z`
  const date = value instanceof Date ? value : new Date(normalized)
  if (value === null || value === undefined || !Number.isFinite(date.getTime())) {
    throw new Error(`SQLite migration found an invalid ${key} value.`)
  }
  return date
}

function optionalDate(row: Row, key: string): Date | null {
  const value = row[key]
  if (value === null || value === undefined) return null
  return requiredDate(row, key)
}

function enumValue<const T extends readonly string[]>(row: Row, key: string, values: T): T[number] {
  const value = row[key]
  const match = values.find((candidate) => candidate === value)
  if (!match) throw new Error(`SQLite migration found an invalid ${key} value.`)
  return match
}

function jsonValue(row: Row, key: string): Prisma.InputJsonValue | typeof Prisma.DbNull | typeof Prisma.JsonNull {
  const value = row[key]
  if (value === null || value === undefined) return Prisma.DbNull
  if (typeof value !== 'string') throw new Error(`SQLite migration found an invalid ${key} value.`)
  const parsed = JSON.parse(value)
  return parsed === null ? Prisma.JsonNull : parsed
}

function readRows(database: Database.Database, table: string): Row[] {
  return database.prepare(`SELECT * FROM "${table}"`).all() as Row[]
}

async function insertRows<T>(
  name: string,
  rows: T[],
  insert: (data: T[]) => Promise<{ count: number }>,
): Promise<void> {
  if (!rows.length) {
    console.info(`Imported 0 ${name} records.`)
    return
  }
  const result = await insert(rows)
  console.info(`Imported ${result.count} ${name} records.`)
}

async function main() {
  const sourceUrl = process.env.SQLITE_MIGRATION_URL?.trim() || 'file:../dev.db'
  const dryRun = process.argv.includes('--dry-run')
  if (!sourceUrl.startsWith('file:')) throw new Error('SQLITE_MIGRATION_URL must use the file: scheme.')
  const sourceFile = path.resolve(process.cwd(), sourceUrl.slice('file:'.length))
  const database = new Database(sourceFile, { readonly: true, fileMustExist: true })

  try {
    const users = readRows(database, 'User').map((row) => ({
      id: requiredText(row, 'id'),
      name: requiredText(row, 'name'),
      email: requiredText(row, 'email'),
      username: optionalText(row, 'username'),
      phone: optionalText(row, 'phone'),
      supabaseId: optionalText(row, 'supabaseId'),
      role: enumValue(row, 'role', Object.values(UserRole)),
      isPrimarySuperAdmin: requiredBoolean(row, 'isPrimarySuperAdmin'),
      isActive: requiredBoolean(row, 'isActive'),
      emailVerifiedAt: optionalDate(row, 'emailVerifiedAt'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const adminGrants = readRows(database, 'AdminGrant').map((row) => ({
      id: requiredText(row, 'id'),
      userId: requiredText(row, 'userId'),
      permission: enumValue(row, 'permission', Object.values(AdminPermission)),
      createdAt: requiredDate(row, 'createdAt'),
    }))
    const categories = readRows(database, 'Category').map((row) => ({
      id: requiredText(row, 'id'),
      nameEn: requiredText(row, 'nameEn'),
      nameAr: requiredText(row, 'nameAr'),
      slug: requiredText(row, 'slug'),
      sortOrder: requiredNumber(row, 'sortOrder'),
      isActive: requiredBoolean(row, 'isActive'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const products = readRows(database, 'Product').map((row) => ({
      id: requiredText(row, 'id'),
      nameEn: requiredText(row, 'nameEn'),
      nameAr: requiredText(row, 'nameAr'),
      descriptionEn: requiredText(row, 'descriptionEn'),
      descriptionAr: requiredText(row, 'descriptionAr'),
      sku: optionalText(row, 'sku'),
      price: requiredNumber(row, 'price'),
      compareAtPrice: row.compareAtPrice === null ? null : requiredNumber(row, 'compareAtPrice'),
      stock: requiredNumber(row, 'stock'),
      imageUrl: requiredText(row, 'imageUrl'),
      isActive: requiredBoolean(row, 'isActive'),
      isDemo: requiredBoolean(row, 'isDemo'),
      categoryId: requiredText(row, 'categoryId'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const wishlists = readRows(database, 'WishlistItem').map((row) => ({
      id: requiredText(row, 'id'),
      userId: requiredText(row, 'userId'),
      productId: requiredText(row, 'productId'),
      createdAt: requiredDate(row, 'createdAt'),
    }))
    const aboutSections = readRows(database, 'AboutSection').map((row) => ({
      id: requiredText(row, 'id'),
      titleEn: requiredText(row, 'titleEn'),
      titleAr: requiredText(row, 'titleAr'),
      bodyEn: requiredText(row, 'bodyEn'),
      bodyAr: requiredText(row, 'bodyAr'),
      imageUrl: optionalText(row, 'imageUrl'),
      sortOrder: requiredNumber(row, 'sortOrder'),
      isActive: requiredBoolean(row, 'isActive'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const contactInfos = readRows(database, 'ContactInfo').map((row) => ({
      id: requiredText(row, 'id'),
      key: requiredText(row, 'key'),
      email: requiredText(row, 'email'),
      phone: requiredText(row, 'phone'),
      addressEn: requiredText(row, 'addressEn'),
      addressAr: requiredText(row, 'addressAr'),
      hoursEn: requiredText(row, 'hoursEn'),
      hoursAr: requiredText(row, 'hoursAr'),
      mapUrl: optionalText(row, 'mapUrl'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const socialLinks = readRows(database, 'SocialLink').map((row) => ({
      id: requiredText(row, 'id'),
      label: requiredText(row, 'label'),
      url: requiredText(row, 'url'),
      icon: requiredText(row, 'icon'),
      logoUrl: optionalText(row, 'logoUrl'),
      sortOrder: requiredNumber(row, 'sortOrder'),
      isActive: requiredBoolean(row, 'isActive'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const storeSettings = readRows(database, 'StoreSettings').map((row) => ({
      id: requiredText(row, 'id'),
      deliveryFeeCairo: requiredNumber(row, 'deliveryFeeCairo'),
      deliveryFeeGiza: requiredNumber(row, 'deliveryFeeGiza'),
      freeDeliveryAbove: row.freeDeliveryAbove === null ? null : requiredNumber(row, 'freeDeliveryAbove'),
      currency: requiredText(row, 'currency'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const addresses = readRows(database, 'Address').map((row) => ({
      id: requiredText(row, 'id'),
      userId: requiredText(row, 'userId'),
      label: requiredText(row, 'label'),
      governorate: enumValue(row, 'governorate', Object.values(Governorate)),
      city: requiredText(row, 'city'),
      street: requiredText(row, 'street'),
      building: optionalText(row, 'building'),
      apartment: optionalText(row, 'apartment'),
      phone: requiredText(row, 'phone'),
      isDefault: requiredBoolean(row, 'isDefault'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const orders = readRows(database, 'Order').map((row) => ({
      id: requiredText(row, 'id'),
      orderNumber: requiredText(row, 'orderNumber'),
      userId: requiredText(row, 'userId'),
      addressId: optionalText(row, 'addressId'),
      status: enumValue(row, 'status', Object.values(OrderStatus)),
      paymentMethod: enumValue(row, 'paymentMethod', Object.values(PaymentMethod)),
      subtotal: requiredNumber(row, 'subtotal'),
      deliveryFee: requiredNumber(row, 'deliveryFee'),
      total: requiredNumber(row, 'total'),
      customerName: requiredText(row, 'customerName'),
      customerEmail: requiredText(row, 'customerEmail'),
      customerPhone: requiredText(row, 'customerPhone'),
      governorate: enumValue(row, 'governorate', Object.values(Governorate)),
      deliveryAddress: requiredText(row, 'deliveryAddress'),
      notes: optionalText(row, 'notes'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const orderItems = readRows(database, 'OrderItem').map((row) => ({
      id: requiredText(row, 'id'),
      orderId: requiredText(row, 'orderId'),
      productId: optionalText(row, 'productId'),
      productNameEn: requiredText(row, 'productNameEn'),
      productNameAr: requiredText(row, 'productNameAr'),
      unitPrice: requiredNumber(row, 'unitPrice'),
      quantity: requiredNumber(row, 'quantity'),
    }))
    const payments = readRows(database, 'Payment').map((row) => ({
      id: requiredText(row, 'id'),
      orderId: requiredText(row, 'orderId'),
      method: enumValue(row, 'method', Object.values(PaymentMethod)),
      status: enumValue(row, 'status', Object.values(PaymentStatus)),
      amount: requiredNumber(row, 'amount'),
      providerRef: optionalText(row, 'providerRef'),
      redirectUrl: optionalText(row, 'redirectUrl'),
      providerData: jsonValue(row, 'providerData'),
      paidAt: optionalDate(row, 'paidAt'),
      createdAt: requiredDate(row, 'createdAt'),
      updatedAt: requiredDate(row, 'updatedAt'),
    }))
    const auditLogs = readRows(database, 'AuditLog').map((row) => ({
      id: requiredText(row, 'id'),
      actorId: optionalText(row, 'actorId'),
      action: requiredText(row, 'action'),
      entity: requiredText(row, 'entity'),
      entityId: optionalText(row, 'entityId'),
      metadata: jsonValue(row, 'metadata'),
      ipAddress: optionalText(row, 'ipAddress'),
      createdAt: requiredDate(row, 'createdAt'),
    }))

    const records = [
      ['users', users.length],
      ['admin grants', adminGrants.length],
      ['categories', categories.length],
      ['products', products.length],
      ['wishlist items', wishlists.length],
      ['about sections', aboutSections.length],
      ['contact records', contactInfos.length],
      ['social links', socialLinks.length],
      ['store settings', storeSettings.length],
      ['addresses', addresses.length],
      ['orders', orders.length],
      ['order items', orderItems.length],
      ['payments', payments.length],
      ['audit logs', auditLogs.length],
    ] as const
    if (dryRun) {
      for (const [name, count] of records) console.info(`Validated ${count} ${name} records.`)
      console.info('Dry run complete. No Supabase connection or database writes were made.')
      return
    }

    const { prisma } = await import('../src/lib/prisma.js')
    try {
      await insertRows('users', users, (data) => prisma.user.createMany({ data, skipDuplicates: true }))
      await insertRows('admin grants', adminGrants, (data) => prisma.adminGrant.createMany({ data, skipDuplicates: true }))
      await insertRows('categories', categories, (data) => prisma.category.createMany({ data, skipDuplicates: true }))
      await insertRows('products', products, (data) => prisma.product.createMany({ data, skipDuplicates: true }))
      await insertRows('wishlist items', wishlists, (data) => prisma.wishlistItem.createMany({ data, skipDuplicates: true }))
      await insertRows('about sections', aboutSections, (data) => prisma.aboutSection.createMany({ data, skipDuplicates: true }))
      await insertRows('contact records', contactInfos, (data) => prisma.contactInfo.createMany({ data, skipDuplicates: true }))
      await insertRows('social links', socialLinks, (data) => prisma.socialLink.createMany({ data, skipDuplicates: true }))
      await insertRows('store settings', storeSettings, (data) => prisma.storeSettings.createMany({ data, skipDuplicates: true }))
      await insertRows('addresses', addresses, (data) => prisma.address.createMany({ data, skipDuplicates: true }))
      await insertRows('orders', orders, (data) => prisma.order.createMany({ data, skipDuplicates: true }))
      await insertRows('order items', orderItems, (data) => prisma.orderItem.createMany({ data, skipDuplicates: true }))
      await insertRows('payments', payments, (data) => prisma.payment.createMany({ data, skipDuplicates: true }))
      await insertRows('audit logs', auditLogs, (data) => prisma.auditLog.createMany({ data, skipDuplicates: true }))
      await prisma.$disconnect()
    } catch (error) {
      await prisma.$disconnect()
      throw error
    }
    console.info('SQLite records imported. Password hashes are intentionally not migrated; users must authenticate with Supabase Auth.')
  } finally {
    database.close()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
