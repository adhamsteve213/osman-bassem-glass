import { Governorate, OrderStatus, PaymentMethod, PaymentStatus, Prisma, UserRole } from '../generated/prisma/client.js'
import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { requireUser } from '../lib/auth.js'
import { HttpError } from '../lib/errors.js'
import { startPaymobPayment } from '../lib/paymob.js'
import { prisma } from '../lib/prisma.js'
import { governorateSchema, routeParam } from '../lib/validation.js'

export const customerRouter = Router()
customerRouter.use(requireUser)

const addressInput = z.object({
  label: z.string().trim().min(1).max(80).default('Home'),
  governorate: governorateSchema,
  city: z.string().trim().min(2).max(100),
  street: z.string().trim().min(3).max(255),
  building: z.string().trim().max(80).optional(),
  apartment: z.string().trim().max(80).optional(),
  phone: z.string().trim().min(7).max(32),
  isDefault: z.boolean().default(false),
})

customerRouter.get('/profile', async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: req.auth!.userId },
    select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
  })
  res.json({ user })
})

customerRouter.patch('/profile', async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(160).optional(),
    phone: z.string().trim().min(7).max(32).nullable().optional(),
  }).strict().parse(req.body)
  const user = await prisma.user.update({
    where: { id: req.auth!.userId },
    data: input,
    select: { id: true, name: true, email: true, phone: true, role: true },
  })
  res.json({ user })
})

customerRouter.get('/wishlist', async (req, res) => {
  const items = await prisma.wishlistItem.findMany({
    where: {
      userId: req.auth!.userId,
      product: { isActive: true, category: { isActive: true } },
    },
    include: { product: { include: { category: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ products: items.map((item) => item.product) })
})

customerRouter.post('/wishlist', async (req, res) => {
  const { productId } = z.object({ productId: z.string().min(1).max(191) }).strict().parse(req.body)
  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true, category: { isActive: true } },
    select: { id: true },
  })
  if (!product) throw new HttpError(404, 'Product not found.')
  await prisma.wishlistItem.upsert({
    where: { userId_productId: { userId: req.auth!.userId, productId } },
    create: { userId: req.auth!.userId, productId },
    update: {},
  })
  res.status(204).end()
})

customerRouter.delete('/wishlist/:productId', async (req, res) => {
  await prisma.wishlistItem.deleteMany({
    where: { userId: req.auth!.userId, productId: routeParam(req, 'productId') },
  })
  res.status(204).end()
})

customerRouter.get('/addresses', async (req, res) => {
  const addresses = await prisma.address.findMany({
    where: { userId: req.auth!.userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  })
  res.json({ addresses })
})

customerRouter.post('/addresses', async (req, res) => {
  const input = addressInput.parse(req.body)
  const address = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.address.updateMany({ where: { userId: req.auth!.userId }, data: { isDefault: false } })
    return tx.address.create({ data: { ...input, userId: req.auth!.userId } })
  })
  res.status(201).json({ address })
})

customerRouter.patch('/addresses/:id', async (req, res) => {
  const input = addressInput.partial().strict().parse(req.body)
  const existing = await prisma.address.findUnique({ where: { id: routeParam(req, 'id') } })
  if (!existing || existing.userId !== req.auth!.userId) throw new HttpError(404, 'Address not found.')
  const address = await prisma.$transaction(async (tx) => {
    if (input.isDefault) await tx.address.updateMany({ where: { userId: req.auth!.userId }, data: { isDefault: false } })
    return tx.address.update({ where: { id: existing.id }, data: input })
  })
  res.json({ address })
})

customerRouter.delete('/addresses/:id', async (req, res) => {
  const existing = await prisma.address.findUnique({ where: { id: routeParam(req, 'id') } })
  if (!existing || existing.userId !== req.auth!.userId) throw new HttpError(404, 'Address not found.')
  await prisma.address.delete({ where: { id: existing.id } })
  res.status(204).end()
})

customerRouter.get('/orders', async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.auth!.userId },
    include: { items: true, payment: true },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ orders })
})

customerRouter.get('/orders/:orderNumber', async (req, res) => {
  const order = await prisma.order.findFirst({
    where: { orderNumber: routeParam(req, 'orderNumber'), userId: req.auth!.userId },
    include: { items: true, payment: true },
  })
  if (!order) throw new HttpError(404, 'Order not found.')
  res.json({ order })
})

customerRouter.post('/orders', async (req, res) => {
  if (req.auth!.role !== UserRole.CUSTOMER) throw new HttpError(403, 'Only customer accounts can place orders.')
  const input = z.object({
    items: z.array(z.object({
      productId: z.string().min(1),
      quantity: z.number().int().min(1).max(100),
    })).min(1).max(50),
    paymentMethod: z.enum([PaymentMethod.CARD, PaymentMethod.VODAFONE_CASH, PaymentMethod.CASH_ON_DELIVERY]),
    addressId: z.string().min(1).optional(),
    address: addressInput.omit({ label: true, isDefault: true }).optional(),
    notes: z.string().trim().max(500).optional(),
  }).refine((value) => Boolean(value.addressId) !== Boolean(value.address), {
    message: 'Provide either a saved address ID or a new delivery address.',
    path: ['address'],
  }).parse(req.body)

  const counts = new Map<string, number>()
  for (const item of input.items) counts.set(item.productId, (counts.get(item.productId) || 0) + item.quantity)
  const productIds = Array.from(counts.keys())
  const settings = await prisma.storeSettings.findUnique({ where: { id: 'store' } })
  if (!settings) throw new HttpError(503, 'Store delivery settings are not configured.')

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: req.auth!.userId } })
    const address = input.addressId
      ? await tx.address.findFirst({ where: { id: input.addressId, userId: user.id } })
      : await tx.address.create({
          data: { ...input.address!, userId: user.id, label: 'Checkout', isDefault: false },
        })
    if (!address) throw new HttpError(404, 'Saved delivery address not found.')

    const products = await tx.product.findMany({
      where: { id: { in: productIds }, isActive: true, category: { isActive: true } },
    })
    if (products.length !== productIds.length) throw new HttpError(400, 'One or more selected products are no longer available.')

    let subtotalCents = 0
    const orderItems: Prisma.OrderItemCreateWithoutOrderInput[] = []
    for (const product of products) {
      const quantity = counts.get(product.id)!
      const unitPriceCents = Math.round(Number(product.price) * 100)
      subtotalCents += unitPriceCents * quantity
      const stockUpdate = await tx.product.updateMany({
        where: { id: product.id, isActive: true, stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      })
      if (stockUpdate.count !== 1) throw new HttpError(409, `${product.nameEn} does not have enough stock.`)
      orderItems.push({
        product: { connect: { id: product.id } },
        productNameEn: product.nameEn,
        productNameAr: product.nameAr,
        unitPrice: new Prisma.Decimal((unitPriceCents / 100).toFixed(2)),
        quantity,
      })
    }

    const deliveryFeeCents = subtotalCents >= cents(settings.freeDeliveryAbove)
      ? 0
      : cents(address.governorate === Governorate.CAIRO ? settings.deliveryFeeCairo : settings.deliveryFeeGiza)
    const orderNumber = `BG-${Date.now().toString(36).toUpperCase()}-${randomBytes(4).toString('hex').toUpperCase()}`
    return tx.order.create({
      data: {
        orderNumber,
        userId: user.id,
        addressId: address.id,
        status: input.paymentMethod === PaymentMethod.CASH_ON_DELIVERY ? OrderStatus.PROCESSING : OrderStatus.PENDING_PAYMENT,
        paymentMethod: input.paymentMethod,
        subtotal: new Prisma.Decimal((subtotalCents / 100).toFixed(2)),
        deliveryFee: new Prisma.Decimal((deliveryFeeCents / 100).toFixed(2)),
        total: new Prisma.Decimal(((subtotalCents + deliveryFeeCents) / 100).toFixed(2)),
        customerName: user.name,
        customerEmail: user.email,
        customerPhone: address.phone,
        governorate: address.governorate,
        deliveryAddress: [address.city, address.street, address.building, address.apartment].filter(Boolean).join(', '),
        notes: input.notes,
        items: { create: orderItems },
        payment: {
          create: {
            method: input.paymentMethod,
            amount: new Prisma.Decimal(((subtotalCents + deliveryFeeCents) / 100).toFixed(2)),
            status: PaymentStatus.PENDING,
          },
        },
      },
      include: { items: true, payment: true },
    })
  })

  if (input.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
    return res.status(201).json({ order: created })
  }
  try {
    const payment = await startPaymobPayment(created.id)
    res.status(201).json({ order: created, payment })
  } catch (error) {
    await prisma.order.update({ where: { id: created.id }, data: { status: OrderStatus.PAYMENT_FAILED } })
    throw error
  }
})

customerRouter.post('/orders/:id/payment', async (req, res) => {
  const order = await prisma.order.findFirst({
    where: { id: routeParam(req, 'id'), userId: req.auth!.userId },
  })
  if (!order) throw new HttpError(404, 'Order not found.')
  if (!new Set<OrderStatus>([OrderStatus.PAYMENT_FAILED, OrderStatus.PENDING_PAYMENT]).has(order.status)) {
    throw new HttpError(409, 'This order is not awaiting payment.')
  }
  const payment = await startPaymobPayment(order.id)
  await prisma.order.update({ where: { id: order.id }, data: { status: OrderStatus.PENDING_PAYMENT } })
  res.json({ payment })
})

function cents(value: Prisma.Decimal | null): number {
  if (!value) return Number.POSITIVE_INFINITY
  return Math.round(Number(value) * 100)
}
