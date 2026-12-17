import { createServiceClient, createUserClient, errorResponse, jsonResponse, methodNotAllowed, requireUser } from '../_shared/http.ts'
import { startPaymobPayment } from '../_shared/paymob.ts'

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
  if (request.method !== 'POST') return methodNotAllowed()

  try {
    const userClient = createUserClient(request)
    await requireUser(userClient)
    const input = await request.json()
    if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
      throw new Error('Provide between 1 and 50 order items.')
    }
    if (input.items.some((item: unknown) =>
      typeof item !== 'object' || item === null ||
      typeof (item as Record<string, unknown>).productId !== 'string' ||
      !Number.isInteger((item as Record<string, unknown>).quantity) ||
      Number((item as Record<string, unknown>).quantity) < 1 ||
      Number((item as Record<string, unknown>).quantity) > 100
    )) throw new Error('Each item must have a valid product and quantity.')
    if (typeof input.paymentMethod !== 'string' || typeof input.address !== 'object' || input.address === null) {
      throw new Error('Provide a payment method and delivery address.')
    }

    const { data, error } = await userClient.rpc('place_store_order', {
      order_items: input.items,
      order_payment_method: input.paymentMethod,
      delivery_address: input.address,
    })
    if (error) throw new Error(error.message)

    const created = data as {
      order: Record<string, unknown>
      items: Array<Record<string, unknown>>
      payment: Record<string, unknown>
    }
    const order = { ...created.order, items: created.items, payment: created.payment }
    if (input.paymentMethod === 'CASH_ON_DELIVERY') return jsonResponse({ order }, 201)

    const service = createServiceClient()
    try {
      const payment = await startPaymobPayment(service, {
        ...created.order,
        items: created.items,
      } as Parameters<typeof startPaymobPayment>[1])
      return jsonResponse({ order, payment }, 201)
    } catch (error) {
      const { error: updateError } = await service.from('Order').update({
        status: 'PAYMENT_FAILED',
        updatedAt: new Date().toISOString(),
      }).eq('id', String(created.order.id))
      if (updateError) console.error('Could not mark the order payment as failed.', updateError)
      throw error
    }
  } catch (error) {
    return errorResponse(error)
  }
})
