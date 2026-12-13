import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { HttpError } from './errors.js'
import { requirePaymobTestMode } from './paymob-mode.js'

const originalNodeEnv = process.env.NODE_ENV
const originalPaymobMode = process.env.PAYMOB_MODE

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = originalNodeEnv
  if (originalPaymobMode === undefined) delete process.env.PAYMOB_MODE
  else process.env.PAYMOB_MODE = originalPaymobMode
})

test('allows Paymob only when explicitly enabled in non-production', () => {
  process.env.NODE_ENV = 'development'
  process.env.PAYMOB_MODE = 'test'
  assert.doesNotThrow(requirePaymobTestMode)
})

test('rejects Paymob when test mode is not explicitly enabled', () => {
  process.env.NODE_ENV = 'development'
  delete process.env.PAYMOB_MODE
  assert.throws(requirePaymobTestMode, (error: unknown) => error instanceof HttpError && error.status === 503)
})

test('rejects Paymob in production even when test mode is enabled', () => {
  process.env.NODE_ENV = 'production'
  process.env.PAYMOB_MODE = 'test'
  assert.throws(requirePaymobTestMode, (error: unknown) => error instanceof HttpError && error.status === 503)
})
