import dotenv from 'dotenv'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { AdminPermission, UserRole } from '../src/generated/prisma/client.js'
import type { PrismaClient } from '../src/generated/prisma/client.js'

dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') })

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.toLowerCase()
const username = process.env.BOOTSTRAP_ADMIN_USERNAME?.trim().toLowerCase() || email?.split('@')[0]
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD
const name = process.env.BOOTSTRAP_ADMIN_NAME || 'Store Owner'

async function seed(prisma: PrismaClient) {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before seeding.')
  if (!email || !username || !/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username) || !password || password.length < 12) {
    throw new Error('Set BOOTSTRAP_ADMIN_EMAIL, a valid BOOTSTRAP_ADMIN_USERNAME, and a BOOTSTRAP_ADMIN_PASSWORD of at least 12 characters.')
  }

  const primary = await prisma.user.findFirst({ where: { isPrimarySuperAdmin: true } })
  if (!primary) {
    await prisma.user.create({
      data: {
        email,
        username,
        name,
        role: UserRole.SUPER_ADMIN,
        passwordHash: await bcrypt.hash(password, 12),
        emailVerifiedAt: new Date(),
        isPrimarySuperAdmin: true,
        permissionGrants: { create: Object.values(AdminPermission).map((permission) => ({ permission })) },
      },
    })
    console.info(`Created primary administrator: ${email}`)
  } else {
    console.info(`Primary administrator already exists: ${primary.email}`)
  }

  const categories = [
    { nameEn: 'Mirrors', nameAr: 'مرايا', slug: 'mirrors', sortOrder: 1 },
    { nameEn: 'Glass Decor', nameAr: 'ديكورات زجاجية', slug: 'glass-decor', sortOrder: 2 },
    { nameEn: 'Tableware', nameAr: 'أدوات المائدة', slug: 'tableware', sortOrder: 3 },
  ]
  for (const category of categories) {
    await prisma.category.upsert({ where: { slug: category.slug }, create: category, update: {} })
  }

  const mirrors = await prisma.category.findUniqueOrThrow({ where: { slug: 'mirrors' } })
  const demos = [
    { sku: 'DEMO-MIRROR-01', nameEn: 'Arc Wall Mirror', nameAr: 'مرآة حائط مقوسة', descriptionEn: 'A graceful statement mirror for a brighter, more spacious room.', descriptionAr: 'مرآة أنيقة تضيف إشراقاً واتساعاً إلى منزلك.', price: 1850, stock: 8, imageUrl: 'https://picsum.photos/seed/bassem-glass-mirror-1/900/900' },
    { sku: 'DEMO-MIRROR-02', nameEn: 'Round Vanity Mirror', nameAr: 'مرآة دائرية أنيقة', descriptionEn: 'A timeless round mirror, finished with a clean polished edge.', descriptionAr: 'مرآة دائرية كلاسيكية بحافة زجاجية مصقولة.', price: 1250, stock: 12, imageUrl: 'https://picsum.photos/seed/bassem-glass-mirror-2/900/900' },
    { sku: 'DEMO-MIRROR-03', nameEn: 'Sculpted Glass Vase', nameAr: 'مزهرية زجاجية فنية', descriptionEn: 'Hand-finished decorative glass for a thoughtful modern home.', descriptionAr: 'قطعة زجاجية ديكورية بتشطيب أنيق لمنزل عصري.', price: 690, stock: 20, imageUrl: 'https://picsum.photos/seed/bassem-glass-vase-1/900/900' },
  ]
  for (const product of demos) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      create: { ...product, categoryId: mirrors.id, isDemo: true, price: product.price },
      update: {},
    })
  }

  await prisma.storeSettings.upsert({ where: { id: 'store' }, create: { id: 'store' }, update: {} })
  if (await prisma.aboutSection.count() === 0) {
    await prisma.aboutSection.create({
      data: {
        titleEn: 'A clearer view of home',
        titleAr: 'رؤية أجمل لمنزلك',
        bodyEn: 'Bassem Glass brings thoughtful Egyptian craftsmanship to mirrors and glass decor, made to be part of your everyday spaces.',
        bodyAr: 'باسم جلاس يقدم لكم لمسات من الحرفية المصرية في المرايا والديكورات الزجاجية لترافق تفاصيل يومكم.',
        sortOrder: 1,
      },
    })
  }
  await prisma.contactInfo.upsert({
    where: { key: 'main' },
    create: {
      key: 'main',
      email: 'hello@example.com',
      phone: '+20 100 000 0000',
      addressEn: 'Cairo, Egypt',
      addressAr: 'القاهرة، مصر',
      hoursEn: 'Saturday–Thursday, 10:00–18:00',
      hoursAr: 'السبت–الخميس، 10:00–18:00',
    },
    update: {},
  })

  console.info('Store categories, demo products, delivery settings, and starter pages are ready.')
}

async function main() {
  const { prisma } = await import('../src/lib/prisma.js')
  try {
    await seed(prisma)
  } finally {
    await prisma.$disconnect()
  }
}

main()
  .catch((error: unknown) => {
    console.error(error)
    process.exitCode = 1
  })
