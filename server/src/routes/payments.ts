import { createHmac, timingSafeEqual } from 'node:crypto'
import { OrderStatus, PaymentMethod, PaymentStatus } from '../generated/prisma/client.js'
import { Router } from 'express'
import { HttpError } from '../lib/errors.js'
import { requirePaymobTestMode } from '../lib/paymob-mode.js'
import { prisma } from '../lib/prisma.js'

export const paymentsRouter = Router()

const hmacFields = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
  'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
  'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending',
  'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
]

paymentsRouter.post('/paymob/webhook', async (req, res) => {
  requirePaymobTestMode()
  const secret = process.env.PAYMOB_HMAC_SECRET
  const received = req.query.hmac
  const transaction = req.body?.obj
  if (!secret || typeof received !== 'string' || typeof transaction !== 'object' || transaction === null) {
    throw new HttpError(400, 'Invalid payment notification.')
  }

  const message = hmacFields.map((field) => String(readPath(transaction, field) ?? '')).join('')
  const expected = createHmac('sha512', secret).update(message).digest('hex')
  if (!safeHexEqual(expected, received)) throw new HttpError(401, 'Payment notification signature is invalid.')

  const merchantOrderId = (transaction as { order?: { merchant_order_id?: unknown } }).order?.merchant_order_id
  if (typeof merchantOrderId !== 'string') throw new HttpError(400, 'Payment notification has no merchant order reference.')

  const order = await prisma.order.findUnique({
    where: { orderNumber: merchantOrderId },
    include: { payment: true },
  })
  if (!order?.payment) throw new HttpError(404, 'Payment order was not found.')
  if (order.payment.status === PaymentStatus.PAID) return res.status(200).json({ received: true })
  if (order.paymentMethod !== PaymentMethod.CARD && order.paymentMethod !== PaymentMethod.VODAFONE_CASH) {
    throw new HttpError(409, 'This order does not use a Paymob payment integration.')
  }

  const reference = String(transaction.id ?? '')
  const expectedIntegration = Number(process.env[
    order.paymentMethod === PaymentMethod.CARD ? 'PAYMOB_CARD_INTEGRATION_ID' : 'PAYMOB_WALLET_INTEGRATION_ID'
  ])
  const success = transaction.success === true || transaction.success === 'true'
  if (
    !/^\d+$/.test(reference) ||
    !Number.isSafeInteger(expectedIntegration) ||
    Number(transaction.integration_id) !== expectedIntegration ||
    Number(transaction.amount_cents) !== Math.round(Number(order.total) * 100) ||
    String(transaction.currency).toUpperCase() !== 'EGP' ||
    transaction.pending === true ||
    transaction.error_occured === true ||
    transaction.is_refunded === true
  ) {
    throw new HttpError(400, 'Payment notification details do not match the order.')
  }

  await prisma.$transaction(async (tx) => {
    const changed = await tx.order.updateMany({
      where: { id: order.id, status: OrderStatus.PENDING_PAYMENT },
      data: { status: success ? OrderStatus.PROCESSING : OrderStatus.PAYMENT_FAILED },
    })
    if (changed.count !== 1) throw new HttpError(409, 'This order is no longer awaiting payment.')
    await tx.payment.update({
      where: { orderId: order.id },
      data: {
        status: success ? PaymentStatus.PAID : PaymentStatus.FAILED,
        providerRef: reference,
        paidAt: success ? new Date() : null,
      },
    })
  })
  res.status(200).json({ received: true })
})

function readPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (typeof current !== 'object' || current === null) return undefined
    return (current as Record<string, unknown>)[segment]
  }, value)
}

function safeHexEqual(expected: string, received: string): boolean {
  if (!/^[\da-f]{128}$/i.test(received)) return false
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(received, 'hex'))
}
