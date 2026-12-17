import { createServiceClient, createUserClient, errorResponse, jsonResponse, methodNotAllowed, requireUser } from '../_shared/http.ts'
import { startPaymobPayment } from '../_shared/paymob.ts'

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' } })
  if (request.method !== 'POST') return methodNotAllowed()

  try {
    const userClient = createUserClient(request)
    const authUser = await requireUser(userClient)
    const input = await request.json()
    if (typeof input.orderId !== 'string' || !input.orderId) throw new Error('An order ID is required.')

    const { data: appUser, error: profileError } = await userClient.from('User')
      .select('id,role').eq('supabaseId', authUser.id).single()
    if (profileError) throw new Error(profileError.message)
    if (!appUser || appUser.role !== 'CUSTOMER') throw new Error('Only customer accounts can retry payment.')

    const { data: order, error: orderError } = await userClient.from('Order')
      .select('*, items:OrderItem(*), payment:Payment(*)')
      .eq('id', input.orderId).eq('userId', appUser.id).maybeSingle()
    if (orderError) throw new Error(orderError.message)
    if (!order) throw new Error('Order not found.')
    if (!['PAYMENT_FAILED', 'PENDING_PAYMENT'].includes(order.status)) {
      throw new Error('This order is not awaiting payment.')
    }
    if (!order.payment || order.payment.status === 'PAID') throw new Error('This order has already been paid.')

    const service = createServiceClient()
    const { error: updateError } = await service.from('Order').update({
      status: 'PENDING_PAYMENT',
      updatedAt: new Date().toISOString(),
    }).eq('id', order.id)
    if (updateError) throw new Error(`Order status could not be updated: ${updateError.message}`)
    let payment: { redirectUrl: string }
    try {
      payment = await startPaymobPayment(service, {
        ...order,
        items: order.items || [],
      })
    } catch (error) {
      const { error: restoreError } = await service.from('Order').update({
        status: 'PAYMENT_FAILED',
        updatedAt: new Date().toISOString(),
      }).eq('id', order.id)
      if (restoreError) console.error('Could not restore the failed order status.', restoreError)
      throw error
    }
    return jsonResponse({ payment })
  } catch (error) {
    return errorResponse(error)
  }
})
