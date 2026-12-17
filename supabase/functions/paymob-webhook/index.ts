import { createServiceClient, errorResponse, jsonResponse, methodNotAllowed } from '../_shared/http.ts'

const hmacFields = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
  'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
  'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending',
  'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
]

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
  if (request.method !== 'POST') return methodNotAllowed()

  try {
    if (Deno.env.get('PAYMOB_MODE') !== 'test' || Deno.env.get('APP_ENV') !== 'development') {
      throw new Error('Paymob test payment callbacks are disabled in production.')
    }
    const secret = Deno.env.get('PAYMOB_HMAC_SECRET')
    const received = new URL(request.url).searchParams.get('hmac')
    const body = await request.json()
    const transaction = body?.obj
    if (!secret || !received || typeof transaction !== 'object' || transaction === null) {
      throw new Error('Invalid payment notification.')
    }
    const message = hmacFields.map((field) => String(readPath(transaction, field) ?? '')).join('')
    if (!await validHmac(secret, message, received)) throw new Error('Payment notification signature is invalid.')

    const merchantOrderId = transaction.order?.merchant_order_id
    if (typeof merchantOrderId !== 'string') throw new Error('Payment notification has no merchant order reference.')
    const reference = String(transaction.id ?? '')
    const amountCents = Number(transaction.amount_cents)
    const success = transaction.success === true || transaction.success === 'true'
    const service = createServiceClient()
    const { data: order, error: orderError } = await service.from('Order')
      .select('id,paymentMethod').eq('orderNumber', merchantOrderId).maybeSingle()
    if (orderError) throw new Error(orderError.message)
    if (!order) throw new Error('Payment order was not found.')
    if (order.paymentMethod !== 'CARD' && order.paymentMethod !== 'VODAFONE_CASH') {
      throw new Error('This order does not use a Paymob payment integration.')
    }
    const integrationName = order.paymentMethod === 'CARD'
      ? 'PAYMOB_CARD_INTEGRATION_ID'
      : 'PAYMOB_WALLET_INTEGRATION_ID'
    const expectedIntegration = Number(Deno.env.get(integrationName))
    if (
      !/^\d+$/.test(reference) ||
      !Number.isSafeInteger(expectedIntegration) ||
      Number(transaction.integration_id) !== expectedIntegration ||
      !Number.isSafeInteger(amountCents) ||
      String(transaction.currency).toUpperCase() !== 'EGP' ||
      transaction.pending === true || transaction.pending === 'true' ||
      transaction.error_occured === true || transaction.error_occured === 'true' ||
      transaction.is_refunded === true || transaction.is_refunded === 'true'
    ) throw new Error('Payment notification details do not match the order.')

    const { error } = await service.rpc('settle_paymob_payment', {
      merchant_order_number: merchantOrderId,
      transaction_reference: reference,
      transaction_succeeded: success,
      transaction_amount_cents: amountCents,
    })
    if (error) throw new Error(error.message)
    return jsonResponse({ received: true })
  } catch (error) {
    return errorResponse(error)
  }
})

function readPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (typeof current !== 'object' || current === null) return undefined
    return (current as Record<string, unknown>)[segment]
  }, value)
}

async function validHmac(secret: string, message: string, received: string): Promise<boolean> {
  if (!/^[\da-f]{128}$/i.test(received)) return false
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign'],
  )
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)))
  const candidate = Uint8Array.from(received.match(/.{2}/g) || [], (byte) => Number.parseInt(byte, 16))
  let difference = 0
  for (let index = 0; index < digest.length; index += 1) difference |= digest[index] ^ candidate[index]
  return difference === 0
}
