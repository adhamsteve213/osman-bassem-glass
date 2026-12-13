import { HttpError } from './errors.js'

export function requirePaymobTestMode(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new HttpError(503, 'Paymob test payments are disabled in production. Run the API with NODE_ENV=development to test.')
  }
  if (process.env.PAYMOB_MODE !== 'test') {
    throw new HttpError(503, 'Set PAYMOB_MODE="test" in the API environment to enable Paymob test payments.')
  }
}
