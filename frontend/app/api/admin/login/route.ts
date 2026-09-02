import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_COOKIE, cookieOptions, issueSession } from '@/lib/admin-session'

const API_URL = process.env.IRIS_API_URL ?? 'http://127.0.0.1:5001'

/**
 * Exchange the admin password for a session cookie. The password is verified
 * by the Flask backend, which owns ADMIN_PASSWORD; this route only turns a
 * successful check into a signed httpOnly cookie.
 */
export async function POST(req: NextRequest) {
  const { password } = await req.json().catch(() => ({ password: '' }))

  if (!password) {
    return NextResponse.json({ error: 'Password is required' }, { status: 400 })
  }

  let upstream: Response
  try {
    upstream = await fetch(`${API_URL}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Preserve the caller's IP so the backend throttles per client
        // rather than treating every attempt as coming from this server.
        'X-Forwarded-For':
          req.headers.get('x-forwarded-for') ?? req.headers.get('x-real-ip') ?? '',
      },
      body: JSON.stringify({ password }),
      cache: 'no-store',
    })
  } catch {
    return NextResponse.json({ error: 'Backend unreachable' }, { status: 502 })
  }

  if (!upstream.ok) {
    const body = await upstream.json().catch(() => ({}))
    return NextResponse.json(
      { error: body.error ?? 'Incorrect password' },
      { status: upstream.status },
    )
  }

  const { value, maxAge } = issueSession()
  const res = NextResponse.json({ ok: true })
  res.cookies.set(ADMIN_COOKIE, value, { ...cookieOptions, maxAge })
  return res
}
