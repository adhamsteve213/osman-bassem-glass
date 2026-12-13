import { AdminPermission, OrderStatus, PaymentStatus, Prisma, UserRole } from '../generated/prisma/client.js'
import { Router } from 'express'
import { v2 as cloudinary } from 'cloudinary'
import multer from 'multer'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { z } from 'zod'
import { requireAdmin, requireAnyPermission, requirePermission, requireUser } from '../lib/auth.js'
import { audit } from '../lib/audit.js'
import { HttpError } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { getSupabaseAdminClient } from '../lib/supabase-admin.js'
import { passwordSchema } from '../lib/validation.js'
import { routeParam } from '../lib/validation.js'

export const adminRouter = Router()
adminRouter.use(requireUser, requireAdmin)

const permissions = Object.values(AdminPermission)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return callback(new HttpError(415, 'Upload a JPEG, PNG, or WebP image (maximum 5 MB).'))
    }
    callback(null, true)
  },
})

adminRouter.post(
  '/upload',
  requireAnyPermission([
    AdminPermission.PRODUCTS_CREATE,
    AdminPermission.PRODUCTS_UPDATE,
    AdminPermission.ABOUT_CREATE,
    AdminPermission.ABOUT_UPDATE,
    AdminPermission.CONTACT_UPDATE,
    AdminPermission.SOCIAL_CREATE,
    AdminPermission.SOCIAL_UPDATE,
  ]),
  upload.single('file'),
  async (req, res) => {
    const file = req.file
    if (!file) throw new HttpError(400, 'Choose an image to upload.')
    const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim()
    const cloudinaryApiKey = process.env.CLOUDINARY_API_KEY?.trim()
    const cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET?.trim()
    const hasCloudinaryCredential = Boolean(cloudinaryCloudName || cloudinaryApiKey || cloudinaryApiSecret)
    if (hasCloudinaryCredential && !(cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret)) {
      throw new HttpError(500, 'Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET together.')
    }

    if (cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret) {
      cloudinary.config({
        cloud_name: cloudinaryCloudName,
        api_key: cloudinaryApiKey,
        api_secret: cloudinaryApiSecret,
        secure: true,
      })
      const url = await new Promise<string>((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          { folder: 'bassem-glass', resource_type: 'image' },
          (error, result) => {
            if (error) {
              console.error('Cloudinary image upload failed:', error)
              reject(new HttpError(502, 'Cloudinary image upload failed. Check the server credentials and try again.'))
              return
            }
            if (!result?.secure_url) {
              reject(new HttpError(502, 'Cloudinary did not return an image URL.'))
              return
            }
            resolve(result.secure_url)
          },
        )
        Readable.from([file.buffer]).pipe(uploadStream)
      })
      res.status(201).json({ url })
      return
    }

    const extension = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg'
    const filename = `${randomUUID()}${extension}`
    const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'))
    await mkdir(uploadDir, { recursive: true })
    await writeFile(path.join(uploadDir, filename), file.buffer)
    res.status(201).json({ url: `/uploads/${filename}` })
  },
)

adminRouter.get('/settings', requirePermission(AdminPermission.SETTINGS_READ), async (_req, res) => {
  res.json({ settings: await prisma.storeSettings.findUnique({ where: { id: 'store' } }) })
})

adminRouter.put('/settings', requirePermission(AdminPermission.SETTINGS_UPDATE), async (req, res) => {
  const input = z.object({
    deliveryFeeCairo: z.number().finite().min(0).max(50_000),
    deliveryFeeGiza: z.number().finite().min(0).max(50_000),
    freeDeliveryAbove: z.number().finite().min(0).max(99_999_999.99).nullable(),
  }).strict().parse(req.body)
  const settings = await prisma.storeSettings.upsert({
    where: { id: 'store' },
    create: { id: 'store', ...input, deliveryFeeCairo: new Prisma.Decimal(input.deliveryFeeCairo), deliveryFeeGiza: new Prisma.Decimal(input.deliveryFeeGiza), freeDeliveryAbove: input.freeDeliveryAbove === null ? null : new Prisma.Decimal(input.freeDeliveryAbove) },
    update: {
      deliveryFeeCairo: new Prisma.Decimal(input.deliveryFeeCairo),
      deliveryFeeGiza: new Prisma.Decimal(input.deliveryFeeGiza),
      freeDeliveryAbove: input.freeDeliveryAbove === null ? null : new Prisma.Decimal(input.freeDeliveryAbove),
    },
  })
  await audit(req, 'settings.update', 'store-settings', 'store')
  res.json({ settings })
})

adminRouter.get('/orders', requirePermission(AdminPermission.ORDERS_READ), async (req, res) => {
  const query = z.object({
    status: z.nativeEnum(OrderStatus).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }).parse(req.query)
  const where = query.status ? { status: query.status } : {}
  const [orders, total] = await prisma.$transaction([
    prisma.order.findMany({
      where,
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.order.count({ where }),
  ])
  res.json({ orders, pagination: { page: query.page, limit: query.limit, total } })
})

adminRouter.patch('/orders/:id/status', requirePermission(AdminPermission.ORDERS_UPDATE), async (req, res) => {
  const { status } = z.object({ status: z.nativeEnum(OrderStatus) }).parse(req.body)
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: routeParam(req, 'id') },
    include: { payment: true },
  })
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    PENDING_PAYMENT: [OrderStatus.PAYMENT_FAILED, OrderStatus.CANCELLED],
    PROCESSING: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
    SHIPPED: [OrderStatus.DELIVERED],
    DELIVERED: [],
    CANCELLED: [],
    PAYMENT_FAILED: [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED],
  }
  if (!allowed[order.status].includes(status)) throw new HttpError(409, 'This order status transition is not allowed.')
  if (status === OrderStatus.CANCELLED && order.payment?.status === PaymentStatus.PAID) {
    throw new HttpError(409, 'Issue any required refund through Paymob before cancelling this paid order.')
  }
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status },
    })
    if (changed.count !== 1) throw new HttpError(409, 'This order changed while you were updating it. Refresh and retry.')
    if (status === OrderStatus.CANCELLED) {
      const items = await tx.orderItem.findMany({ where: { orderId: order.id } })
      for (const item of items) {
        if (item.productId) await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        })
      }
    }
    return tx.order.findUniqueOrThrow({ where: { id: order.id } })
  })
  await audit(req, 'order.status', 'order', order.id, { from: order.status, to: status })
  res.json({ order: updated })
})

adminRouter.get('/customers', requirePermission(AdminPermission.CUSTOMERS_READ), async (req, res) => {
  const page = z.coerce.number().int().min(1).default(1).parse(req.query.page)
  const [customers, total] = await prisma.$transaction([
    prisma.user.findMany({
      where: { role: UserRole.CUSTOMER },
      select: {
        id: true, name: true, email: true, phone: true, isActive: true, emailVerifiedAt: true, createdAt: true,
        _count: { select: { orders: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * 25,
      take: 25,
    }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
  ])
  res.json({ customers, pagination: { page, limit: 25, total } })
})

adminRouter.get('/admins', requirePermission(AdminPermission.ADMINS_READ), async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] } },
    include: { permissionGrants: { select: { permission: true } } },
    orderBy: { createdAt: 'asc' },
  })
  res.json({
    admins: users.map(({ permissionGrants, ...user }) => ({
      ...user,
      permissions: permissionGrants.map(({ permission }) => permission),
    })),
    availablePermissions: permissions,
  })
})

adminRouter.post('/admins', requirePermission(AdminPermission.ADMINS_CREATE), async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(160),
    email: z.email().max(191),
    phone: z.string().trim().min(7).max(32).optional(),
    password: passwordSchema,
    permissions: z.array(z.nativeEnum(AdminPermission)).max(permissions.length).default([]),
  }).parse(req.body)
  assertCanGrant(req.auth!, input.permissions)
  const supabase = getSupabaseAdminClient()
  const email = input.email.toLowerCase()
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { name: input.name, phone: input.phone },
  })
  if (authError) {
    if (authError.code === 'email_exists') throw new HttpError(409, 'An authentication account already exists for this email.')
    throw new HttpError(502, 'Supabase could not create the administrator authentication account.')
  }
  let user
  try {
    user = await prisma.user.create({
      data: {
        name: input.name,
        email,
        phone: input.phone,
        supabaseId: authData.user.id,
        role: UserRole.ADMIN,
        permissionGrants: { create: input.permissions.map((permission) => ({ permission })) },
      },
    })
  } catch (error) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(authData.user.id)
    if (cleanupError) console.error('Could not remove the orphaned Supabase Auth user after admin creation failed.', cleanupError)
    throw error
  }
  await audit(req, 'admin.create', 'user', user.id, { permissions: input.permissions })
  res.status(201).json({ message: 'Administrator account created.' })
})

adminRouter.patch('/admins/:id', requirePermission(AdminPermission.ADMINS_UPDATE), async (req, res) => {
  const id = routeParam(req, 'id')
  const input = z.object({
    name: z.string().trim().min(2).max(160).optional(),
    phone: z.string().trim().min(7).max(32).nullable().optional(),
    isActive: z.boolean().optional(),
    permissions: z.array(z.nativeEnum(AdminPermission)).max(permissions.length).optional(),
  }).strict().parse(req.body)
  const target = await prisma.user.findUniqueOrThrow({
    where: { id },
    include: { permissionGrants: { select: { permission: true } } },
  })
  protectPrimaryAdmin(target.isPrimarySuperAdmin)
  if (target.role !== UserRole.ADMIN) throw new HttpError(409, 'Only administrator accounts can be changed here.')
  if (input.permissions) assertCanGrant(req.auth!, input.permissions)
  const user = await prisma.$transaction(async (tx) => {
    if (input.permissions) {
      await tx.adminGrant.deleteMany({ where: { userId: target.id } })
      await tx.adminGrant.createMany({ data: input.permissions.map((permission) => ({ userId: target.id, permission })) })
    }
    return tx.user.update({
      where: { id: target.id },
      data: { name: input.name, phone: input.phone, isActive: input.isActive },
      select: { id: true, name: true, email: true, phone: true, isActive: true },
    })
  })
  await audit(req, 'admin.update', 'user', user.id, { changedPermissions: input.permissions !== undefined })
  res.json({ admin: user, permissions: input.permissions ?? target.permissionGrants.map(({ permission }) => permission) })
})

adminRouter.delete('/admins/:id', requirePermission(AdminPermission.ADMINS_DELETE), async (req, res) => {
  const target = await prisma.user.findUniqueOrThrow({ where: { id: routeParam(req, 'id') } })
  protectPrimaryAdmin(target.isPrimarySuperAdmin)
  if (target.role !== UserRole.ADMIN) throw new HttpError(409, 'Only administrator accounts can be deleted here.')
  if (target.id === req.auth!.userId) throw new HttpError(409, 'You cannot delete your own administrator account.')
  await prisma.user.delete({ where: { id: target.id } })
  await audit(req, 'admin.delete', 'user', target.id)
  res.status(204).end()
})

adminRouter.get('/analytics', requirePermission(AdminPermission.ANALYTICS_READ), async (_req, res) => {
  const since = new Date()
  since.setMonth(since.getMonth() - 11, 1)
  since.setHours(0, 0, 0, 0)
  const [orderCounts, paidOrders, customerCount, productCount, recentOrders] = await Promise.all([
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.order.findMany({
      where: {
        createdAt: { gte: since },
        OR: [
          { payment: { is: { status: PaymentStatus.PAID } } },
          { paymentMethod: 'CASH_ON_DELIVERY', status: OrderStatus.DELIVERED },
        ],
      },
      select: { createdAt: true, total: true, status: true },
    }),
    prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
    prisma.product.count({ where: { isDemo: false } }),
    prisma.order.findMany({
      take: 8,
      orderBy: { createdAt: 'desc' },
      select: { id: true, orderNumber: true, status: true, total: true, createdAt: true, customerName: true },
    }),
  ])
  const monthly = new Map<string, { revenue: number; orders: number }>()
  for (let offset = 0; offset < 12; offset += 1) {
    const month = new Date(since.getFullYear(), since.getMonth() + offset, 1)
    monthly.set(month.toISOString().slice(0, 7), { revenue: 0, orders: 0 })
  }
  for (const order of paidOrders) {
    const key = order.createdAt.toISOString().slice(0, 7)
    const point = monthly.get(key)
    if (point) {
      point.revenue += Number(order.total)
      point.orders += 1
    }
  }
  const revenue = paidOrders.reduce((sum, order) => sum + Number(order.total), 0)
  res.json({
    summary: {
      revenue,
      paidOrders: paidOrders.length,
      customers: customerCount,
      products: productCount,
      orderCounts: Object.fromEntries(orderCounts.map(({ status, _count }) => [status, _count._all])),
    },
    monthly: Array.from(monthly, ([month, values]) => ({ month, ...values })),
    recentOrders,
  })
})

function assertCanGrant(auth: NonNullable<Express.Request['auth']>, requested: AdminPermission[]): void {
  if (auth.role === UserRole.SUPER_ADMIN) return
  const own = new Set(auth.permissions)
  if (requested.some((permission) => !own.has(permission))) {
    throw new HttpError(403, 'You may only grant permissions you currently hold.')
  }
}

function protectPrimaryAdmin(isPrimarySuperAdmin: boolean): void {
  if (isPrimarySuperAdmin) throw new HttpError(409, 'The primary super administrator is protected.')
}
