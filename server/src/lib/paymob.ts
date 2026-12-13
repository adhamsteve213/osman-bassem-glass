import { Governorate, PaymentMethod, PaymentStatus } from '../generated/prisma/client.js'
import { HttpError } from './errors.js'
import { requirePaymobTestMode } from './paymob-mode.js'
import { prisma } from './prisma.js'

const paymobCheckoutBase = 'https://accept.paymob.com/unifiedcheckout/'
const paymobApiBase = 'https://accept.paymob.com'

export async function startPaymobPayment(orderId: string): Promise<{ redirectUrl: string }> {
  requirePaymobTestMode()
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payment: true, items: true },
  })
  if (!order?.payment) throw new HttpError(404, 'Order payment was not found.')
  if (order.paymentMethod !== PaymentMethod.CARD && order.paymentMethod !== PaymentMethod.VODAFONE_CASH) {
    throw new HttpError(409, 'This order does not use a Paymob payment method.')
  }
  if (order.payment.status === PaymentStatus.PAID) throw new HttpError(409, 'This order has already been paid.')

  const secretKey = process.env.PAYMOB_SECRET_KEY
  const publicKey = process.env.PAYMOB_PUBLIC_KEY
  const integrationSetting = order.paymentMethod === PaymentMethod.CARD
    ? 'PAYMOB_CARD_INTEGRATION_ID'
    : 'PAYMOB_WALLET_INTEGRATION_ID'
  const integrationId = Number(process.env[integrationSetting])
  const hmacSecret = process.env.PAYMOB_HMAC_SECRET
  if (!secretKey || !publicKey || !hmacSecret || !Number.isSafeInteger(integrationId) || integrationId < 1) {
    throw new HttpError(503, `Configure the Paymob API keys, ${integrationSetting}, and HMAC secret to enable this payment method.`)
  }

  const apiBase = configuredUrl(process.env.PAYMOB_API_BASE_URL, paymobApiBase, 'PAYMOB_API_BASE_URL')
  const checkoutBase = configuredUrl(process.env.PAYMOB_UNIFIED_CHECKOUT_URL, paymobCheckoutBase, 'PAYMOB_UNIFIED_CHECKOUT_URL')
  if (apiBase.protocol !== 'https:' || checkoutBase.protocol !== 'https:') {
    throw new HttpError(503, 'Paymob API and checkout URLs must use HTTPS.')
  }

  const returnUrl = configuredUrl(
    process.env.PAYMOB_RETURN_URL,
    `${process.env.CLIENT_URL || 'http://localhost:5173'}/payment/return`,
    'PAYMOB_RETURN_URL',
  )
  if (returnUrl.protocol !== 'https:' && returnUrl.protocol !== 'http:') {
    throw new HttpError(503, 'PAYMOB_RETURN_URL must use HTTP or HTTPS.')
  }
  returnUrl.searchParams.set('order', order.orderNumber)

  const notificationUrl = configuredUrl(
    process.env.PAYMOB_WEBHOOK_URL,
    `${process.env.API_URL || 'http://localhost:4000'}/api/payments/paymob/webhook`,
    'PAYMOB_WEBHOOK_URL',
  )
  if (notificationUrl.protocol !== 'https:') {
    throw new HttpError(503, 'PAYMOB_WEBHOOK_URL must be a publicly reachable HTTPS URL. Paymob cannot send callbacks to localhost.')
  }
  const names = order.customerName.trim().split(/\s+/)
  const intention = await paymobPost<{ id: string | number; client_secret: string }>(
    new URL('/v1/intention/', apiBase).toString(),
    secretKey,
    {
      amount: Math.round(Number(order.total) * 100),
      currency: 'EGP',
      payment_methods: [integrationId],
      items: [
        ...order.items.map((item) => ({
          name: item.productNameEn,
          amount: Math.round(Number(item.unitPrice) * 100),
          description: item.productNameEn,
          quantity: item.quantity,
        })),
        ...(Number(order.deliveryFee) > 0
          ? [{ name: 'Cairo and Giza delivery', amount: Math.round(Number(order.deliveryFee) * 100), quantity: 1 }]
          : []),
      ],
      billing_data: {
        apartment: 'NA',
        email: order.customerEmail,
        floor: 'NA',
        first_name: names[0] || 'Customer',
        last_name: names.slice(1).join(' ') || 'Customer',
        phone_number: order.customerPhone,
        street: order.deliveryAddress,
        building: 'NA',
        city: order.governorate === Governorate.CAIRO ? 'Cairo' : 'Giza',
        country: 'EG',
        state: order.governorate === Governorate.CAIRO ? 'Cairo' : 'Giza',
      },
      special_reference: order.orderNumber,
      expiration: 1800,
      notification_url: notificationUrl.toString(),
      redirection_url: returnUrl.toString(),
    },
  )
  if (!intention.client_secret || intention.id === '' || intention.id === undefined || intention.id === null) {
    throw new HttpError(502, 'Paymob did not return a valid checkout session.')
  }

  checkoutBase.searchParams.set('publicKey', publicKey)
  checkoutBase.searchParams.set('clientSecret', intention.client_secret)
  const redirectUrl = checkoutBase.toString()
  await prisma.payment.update({
    where: { orderId: order.id },
    data: { status: PaymentStatus.PENDING, providerRef: String(intention.id), redirectUrl },
  })
  return { redirectUrl }
}

async function paymobPost<T>(url: string, secretKey: string, payload: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Token ${secretKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(502, 'Paymob could not be reached. Please retry payment.')
  }
  if (!response.ok) throw new HttpError(502, `Paymob rejected the payment request (${response.status}).`)
  return response.json() as Promise<T>
}

function configuredUrl(value: string | undefined, fallback: string, setting: string): URL {
  try {
    return new URL(value || fallback)
  } catch {
    throw new HttpError(503, `${setting} must be a valid URL.`)
  }
}
