import { AdminPermission } from '../generated/prisma/client.js'
import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requirePermission, requireUser } from '../lib/auth.js'
import { audit } from '../lib/audit.js'
import { detectSocialIcon } from '../lib/social-icon.js'
import { prisma } from '../lib/prisma.js'
import { routeParam } from '../lib/validation.js'

export const contentAdminRouter = Router()
contentAdminRouter.use(requireUser, requireAdmin)

const aboutInput = z.object({
  titleEn: z.string().trim().min(2).max(160),
  titleAr: z.string().trim().min(2).max(160),
  bodyEn: z.string().trim().min(1).max(10_000),
  bodyAr: z.string().trim().min(1).max(10_000),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
})

contentAdminRouter.get('/about', requirePermission(AdminPermission.ABOUT_READ), async (_req, res) => {
  res.json({ sections: await prisma.aboutSection.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }) })
})

contentAdminRouter.post('/about', requirePermission(AdminPermission.ABOUT_CREATE), async (req, res) => {
  const section = await prisma.aboutSection.create({ data: aboutInput.parse(req.body) })
  await audit(req, 'about.create', 'about-section', section.id)
  res.status(201).json({ section })
})

contentAdminRouter.patch('/about/:id', requirePermission(AdminPermission.ABOUT_UPDATE), async (req, res) => {
  const id = routeParam(req, 'id')
  const section = await prisma.aboutSection.update({
    where: { id },
    data: aboutInput.partial().strict().parse(req.body),
  })
  await audit(req, 'about.update', 'about-section', section.id)
  res.json({ section })
})

contentAdminRouter.delete('/about/:id', requirePermission(AdminPermission.ABOUT_DELETE), async (req, res) => {
  const id = routeParam(req, 'id')
  await prisma.aboutSection.delete({ where: { id } })
  await audit(req, 'about.delete', 'about-section', id)
  res.status(204).end()
})

const webUrl = z.string().url().max(500).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol))
const contactFields = {
  email: z.email().max(191),
  phone: z.string().trim().min(7).max(32),
  addressEn: z.string().trim().min(2).max(255),
  addressAr: z.string().trim().min(2).max(255),
  hoursEn: z.string().trim().min(2).max(255),
  hoursAr: z.string().trim().min(2).max(255),
  mapUrl: webUrl.nullable().optional(),
}

contentAdminRouter.get('/contact', requirePermission(AdminPermission.CONTACT_READ), async (_req, res) => {
  res.json({ contact: await prisma.contactInfo.findUnique({ where: { key: 'main' } }) })
})

contentAdminRouter.post('/contact', requirePermission(AdminPermission.CONTACT_CREATE), async (req, res) => {
  const input = z.object(contactFields).strict().parse(req.body)
  const contact = await prisma.contactInfo.create({
    data: { key: 'main', ...input },
  })
  await audit(req, 'contact.create', 'contact', contact.id)
  res.status(201).json({ contact })
})

contentAdminRouter.put('/contact', requirePermission(AdminPermission.CONTACT_UPDATE), async (req, res) => {
  const input = z.object(contactFields).strict().parse(req.body)
  const existing = await prisma.contactInfo.findUniqueOrThrow({ where: { key: 'main' } })
  const contact = await prisma.contactInfo.update({ where: { id: existing.id }, data: input })
  await audit(req, 'contact.update', 'contact', contact.id)
  res.json({ contact })
})

contentAdminRouter.delete('/contact', requirePermission(AdminPermission.CONTACT_DELETE), async (req, res) => {
  await prisma.contactInfo.deleteMany({ where: { key: 'main' } })
  await audit(req, 'contact.delete', 'contact', 'main')
  res.status(204).end()
})

const socialFields = {
  label: z.string().trim().min(1).max(80),
  url: webUrl,
  logoUrl: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
}

contentAdminRouter.get('/social', requirePermission(AdminPermission.SOCIAL_READ), async (_req, res) => {
  res.json({ links: await prisma.socialLink.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }) })
})

contentAdminRouter.post('/social', requirePermission(AdminPermission.SOCIAL_CREATE), async (req, res) => {
  const input = z.object(socialFields).parse(req.body)
  const link = await prisma.socialLink.create({
    data: { ...input, icon: input.logoUrl ? 'custom' : detectSocialIcon(input.url) },
  })
  await audit(req, 'social.create', 'social-link', link.id)
  res.status(201).json({ link })
})

contentAdminRouter.patch('/social/:id', requirePermission(AdminPermission.SOCIAL_UPDATE), async (req, res) => {
  const id = routeParam(req, 'id')
  const input = z.object(socialFields).partial().strict().parse(req.body)
  const previous = await prisma.socialLink.findUniqueOrThrow({ where: { id } })
  const url = input.url ?? previous.url
  const logoUrl = input.logoUrl === undefined ? previous.logoUrl : input.logoUrl
  const link = await prisma.socialLink.update({
    where: { id },
    data: { ...input, icon: logoUrl ? 'custom' : detectSocialIcon(url) },
  })
  await audit(req, 'social.update', 'social-link', link.id)
  res.json({ link })
})

contentAdminRouter.delete('/social/:id', requirePermission(AdminPermission.SOCIAL_DELETE), async (req, res) => {
  const id = routeParam(req, 'id')
  await prisma.socialLink.delete({ where: { id } })
  await audit(req, 'social.delete', 'social-link', id)
  res.status(204).end()
})
