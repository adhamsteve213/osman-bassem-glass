import { Router } from 'express'
import { AdminPermission, Prisma } from '../generated/prisma/client.js'
import { z } from 'zod'
import { requireAdmin, requirePermission, requireUser } from '../lib/auth.js'
import { audit } from '../lib/audit.js'
import { HttpError } from '../lib/errors.js'
import { prisma } from '../lib/prisma.js'
import { moneySchema, routeParam } from '../lib/validation.js'

export const catalogRouter = Router()
const slugSchema = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const imageSchema = z.string().trim().min(1).max(500).refine(
  (value) => value.startsWith('/uploads/') || /^https?:\/\//i.test(value),
  'Image must be an HTTP(S) URL or an uploaded store image.',
)
const productShape = {
  nameEn: z.string().trim().min(2).max(160),
  nameAr: z.string().trim().min(2).max(160),
  descriptionEn: z.string().trim().max(8000),
  descriptionAr: z.string().trim().max(8000),
  sku: z.string().trim().max(80).nullable().optional(),
  price: moneySchema,
  compareAtPrice: moneySchema.nullable().optional(),
  stock: z.number().int().min(0).max(1_000_000),
  imageUrl: imageSchema,
  categoryId: z.string().min(1),
  isActive: z.boolean().optional(),
}

catalogRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    select: { id: true, nameEn: true, nameAr: true, slug: true, sortOrder: true },
  })
  res.json({ categories })
})

catalogRouter.get('/products', async (req, res) => {
  const query = z.object({
    category: z.string().optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(48).default(12),
  }).parse(req.query)
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    category: { isActive: true },
    ...(query.category ? { category: { slug: query.category, isActive: true } } : {}),
    ...(query.search
      ? {
          OR: [
            { nameEn: { contains: query.search } },
            { nameAr: { contains: query.search } },
            { descriptionEn: { contains: query.search } },
            { descriptionAr: { contains: query.search } },
          ],
        }
      : {}),
  }
  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: { category: { select: { id: true, nameEn: true, nameAr: true, slug: true } } },
      orderBy: [{ createdAt: 'desc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.product.count({ where }),
  ])
  res.json({ products, pagination: { page: query.page, limit: query.limit, total } })
})

catalogRouter.get('/products/:id', async (req, res) => {
  const product = await prisma.product.findFirst({
    where: { id: routeParam(req, 'id'), isActive: true, category: { isActive: true } },
    include: { category: { select: { id: true, nameEn: true, nameAr: true, slug: true } } },
  })
  if (!product) throw new HttpError(404, 'Product not found.')
  res.json({ product })
})

catalogRouter.get('/content/about', async (_req, res) => {
  const sections = await prisma.aboutSection.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  res.json({ sections })
})

catalogRouter.get('/content/contact', async (_req, res) => {
  const contact = await prisma.contactInfo.findUnique({ where: { key: 'main' } })
  res.json({ contact })
})

catalogRouter.get('/content/social', async (_req, res) => {
  const links = await prisma.socialLink.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
  res.json({ links })
})

catalogRouter.get('/storefront/settings', async (_req, res) => {
  const settings = await prisma.storeSettings.findUnique({ where: { id: 'store' } })
  res.json({ currency: 'EGP', deliveryGovernates: ['CAIRO', 'GIZA'], settings })
})

const admin = Router()
admin.use(requireUser, requireAdmin)

admin.get('/products', requirePermission(AdminPermission.PRODUCTS_READ), async (_req, res) => {
  const products = await prisma.product.findMany({
    include: { category: { select: { id: true, nameEn: true, nameAr: true } } },
    orderBy: { createdAt: 'desc' },
  })
  res.json({ products })
})

admin.post('/products', requirePermission(AdminPermission.PRODUCTS_CREATE), async (req, res) => {
  const input = z.object(productShape).parse(req.body)
  const product = await prisma.$transaction(async (tx) => {
    await tx.product.deleteMany({ where: { isDemo: true } })
    return tx.product.create({
      data: { ...input, price: new Prisma.Decimal(input.price), compareAtPrice: input.compareAtPrice == null ? null : new Prisma.Decimal(input.compareAtPrice), isDemo: false },
    })
  })
  await audit(req, 'product.create', 'product', product.id)
  res.status(201).json({ product })
})

admin.patch('/products/:id', requirePermission(AdminPermission.PRODUCTS_UPDATE), async (req, res) => {
  const input = z.object(productShape).partial().strict().parse(req.body)
  const id = routeParam(req, 'id')
  const product = await prisma.product.update({
    where: { id },
    data: {
      ...input,
      ...(input.price !== undefined ? { price: new Prisma.Decimal(input.price) } : {}),
      ...(input.compareAtPrice !== undefined ? { compareAtPrice: input.compareAtPrice === null ? null : new Prisma.Decimal(input.compareAtPrice) } : {}),
    },
  })
  await audit(req, 'product.update', 'product', product.id)
  res.json({ product })
})

admin.delete('/products/:id', requirePermission(AdminPermission.PRODUCTS_DELETE), async (req, res) => {
  const id = routeParam(req, 'id')
  await prisma.product.delete({ where: { id } })
  await audit(req, 'product.delete', 'product', id)
  res.status(204).end()
})

admin.get('/categories', requirePermission(AdminPermission.CATEGORIES_READ), async (_req, res) => {
  res.json({ categories: await prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] }) })
})

admin.post('/categories', requirePermission(AdminPermission.CATEGORIES_CREATE), async (req, res) => {
  const input = z.object({
    nameEn: z.string().trim().min(2).max(100),
    nameAr: z.string().trim().min(2).max(100),
    slug: slugSchema,
    sortOrder: z.number().int().min(0).default(0),
    isActive: z.boolean().default(true),
  }).parse(req.body)
  const category = await prisma.category.create({ data: input })
  await audit(req, 'category.create', 'category', category.id)
  res.status(201).json({ category })
})

admin.patch('/categories/:id', requirePermission(AdminPermission.CATEGORIES_UPDATE), async (req, res) => {
  const id = routeParam(req, 'id')
  const input = z.object({
    nameEn: z.string().trim().min(2).max(100).optional(),
    nameAr: z.string().trim().min(2).max(100).optional(),
    slug: slugSchema.optional(),
    sortOrder: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  }).strict().parse(req.body)
  const category = await prisma.category.update({ where: { id }, data: input })
  await audit(req, 'category.update', 'category', category.id)
  res.json({ category })
})

admin.delete('/categories/:id', requirePermission(AdminPermission.CATEGORIES_DELETE), async (req, res) => {
  const id = routeParam(req, 'id')
  const productCount = await prisma.product.count({ where: { categoryId: id } })
  if (productCount > 0) throw new HttpError(409, 'Move or delete this category’s products before deleting it.')
  await prisma.category.delete({ where: { id } })
  await audit(req, 'category.delete', 'category', id)
  res.status(204).end()
})

catalogRouter.use('/admin', admin)
