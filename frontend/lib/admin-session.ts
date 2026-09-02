import { createHmac, timingSafeEqual } from 'node:crypto'

// ---------------------------------------------------------------------------
// Admin session cookie.
//
// Server-only. The cookie is an HMAC-signed expiry stamp -- it carries no
// secret and cannot be forged without ADMIN_API_KEY, so a stolen cookie is
// useless past its expiry and the password itself never leaves the backend.
// ---------------------------------------------------------------------------

export const ADMIN_COOKIE = 'iris_admin'
const TTL_SECONDS = 60 * 60 * 8 // one working day

function secret(): string {
  const key = process.env.ADMIN_API_KEY
  if (!key) throw new Error('ADMIN_API_KEY must be set to sign admin sessions')
  return key
}

function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('hex')
}

/** `<expiry-epoch-seconds>.<hmac>` */
export function issueSession(): { value: string; maxAge: number } {
  const exp = String(Math.floor(Date.now() / 1000) + TTL_SECONDS)
  return { value: `${exp}.${sign(exp)}`, maxAge: TTL_SECONDS }
}

export function isValidSession(cookie: string | undefined): boolean {
  if (!cookie) return false

  const [exp, mac] = cookie.split('.')
  if (!exp || !mac) return false

  const expected = sign(exp)
  // Both sides are fixed-length hex, so length mismatch means tampering.
  if (mac.length !== expected.length) return false
  if (!timingSafeEqual(Buffer.from(mac, 'hex'), Buffer.from(expected, 'hex'))) {
    return false
  }

  return Number(exp) > Math.floor(Date.now() / 1000)
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
}
