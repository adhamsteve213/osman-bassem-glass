import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

interface OrderForCheckout {
  id: string
  orderNumber: string
  paymentMethod: 'CARD' | 'VODAFONE_CASH' | 'CASH_ON_DELIVERY'
  total: number | string
  deliveryFee: number | string
  customerName: string
  customerEmail: string
  customerPhone: string
  governorate: 'CAIRO' | 'GIZA'
  deliveryAddress: string
  items: Array<{
    productNameEn: string
    unitPrice: number | string
    quantity: number
  }>
}

export async function startPaymobPayment(
  service: SupabaseClient,
  order: OrderForCheckout,
): Promise<{ redirectUrl: string }> {
  if (Deno.env.get('PAYMOB_MODE') !== 'test' || Deno.env.get('APP_ENV') !== 'development') {
    throw new Error('Paymob test payments are disabled in production. Set PAYMOB_MODE="test" in a non-production environment.')
  }
  if (order.paymentMethod !== 'CARD' && order.paymentMethod !== 'VODAFONE_CASH') {
    throw new Error('This order does not use a Paymob payment method.')
  }

  const secretKey = Deno.env.get('PAYMOB_SECRET_KEY')
  const publicKey = Deno.env.get('PAYMOB_PUBLIC_KEY')
  const hmacSecret = Deno.env.get('PAYMOB_HMAC_SECRET')
  const integrationName = order.paymentMethod === 'CARD'
    ? 'PAYMOB_CARD_INTEGRATION_ID'
    : 'PAYMOB_WALLET_INTEGRATION_ID'
  const integrationId = Number(Deno.env.get(integrationName))
  if (!secretKey || !publicKey || !hmacSecret || !Number.isSafeInteger(integrationId) || integrationId < 1) {
    throw new Error(`Configure the Paymob API keys, ${integrationName}, and HMAC secret to enable this payment method.`)
  }

  const apiBase = configuredUrl(Deno.env.get('PAYMOB_API_BASE_URL'), 'https://accept.paymob.com')
  const checkoutBase = configuredUrl(
    Deno.env.get('PAYMOB_UNIFIED_CHECKOUT_URL'),
    'https://accept.paymob.com/unifiedcheckout/',
  )
  if (apiBase.protocol !== 'https:' || checkoutBase.protocol !== 'https:') {
    throw new Error('Paymob API and checkout URLs must use HTTPS.')
  }

  const returnUrl = configuredUrl(
    Deno.env.get('PAYMOB_RETURN_URL'),
    `${Deno.env.get('CLIENT_URL') || 'http://localhost:5173'}/payment/return`,
  )
  if (returnUrl.protocol !== 'https:' && returnUrl.protocol !== 'http:') {
    throw new Error('PAYMOB_RETURN_URL must use HTTP or HTTPS.')
  }
  returnUrl.searchParams.set('order', order.orderNumber)

  const webhookUrlValue = Deno.env.get('PAYMOB_WEBHOOK_URL')
  if (!webhookUrlValue) throw new Error('Set PAYMOB_WEBHOOK_URL to the deployed Supabase paymob-webhook function URL.')
  const webhookUrl = configuredUrl(webhookUrlValue, webhookUrlValue)
  if (webhookUrl.protocol !== 'https:') {
    throw new Error('PAYMOB_WEBHOOK_URL must be a publicly reachable HTTPS URL.')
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
        city: order.governorate === 'CAIRO' ? 'Cairo' : 'Giza',
        country: 'EG',
        state: order.governorate === 'CAIRO' ? 'Cairo' : 'Giza',
      },
      special_reference: order.orderNumber,
      expiration: 1800,
      notification_url: webhookUrl.toString(),
      redirection_url: returnUrl.toString(),
    },
  )
  if (!intention.client_secret || intention.id === '' || intention.id === undefined || intention.id === null) {
    throw new Error('Paymob did not return a valid checkout session.')
  }

  checkoutBase.searchParams.set('publicKey', publicKey)
  checkoutBase.searchParams.set('clientSecret', intention.client_secret)
  const redirectUrl = checkoutBase.toString()
  const { error } = await service.from('Payment').update({
    status: 'PENDING',
    providerRef: String(intention.id),
    redirectUrl,
    updatedAt: new Date().toISOString(),
  }).eq('orderId', order.id)
  if (error) throw new Error(`Could not save the Paymob checkout session: ${error.message}`)
  return { redirectUrl }
}

async function paymobPost<T>(url: string, secretKey: string, payload: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Token ${secretKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new Error('Paymob could not be reached. Please retry payment.')
  }
  if (!response.ok) throw new Error(`Paymob rejected the payment request (${response.status}).`)
  return await response.json() as T
}

function configuredUrl(value: string | undefined, fallback: string): URL {
  try {
    return new URL(value || fallback)
  } catch {
    throw new Error('A configured Paymob URL is invalid.')
  }
}
