import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_COOKIE, isValidSession } from '@/lib/admin-session'

// ---------------------------------------------------------------------------
// Server-side proxy to the Flask backend.
//
// The browser never talks to Flask directly. Everything is forwarded from
// here, which means:
//   - IRIS_API_URL and ADMIN_API_KEY stay server-side, out of the JS bundle
//   - there is no cross-origin request, so no CORS configuration to maintain
//   - the admin gate lives in one place
//
// Admin paths require a valid signed session cookie, obtained by posting the
// admin password to /api/admin/login. Without it the request is refused here
// and the admin key is never attached.
// ---------------------------------------------------------------------------

const API_URL = process.env.IRIS_API_URL ?? 'http://127.0.0.1:5001'
const ADMIN_KEY = process.env.ADMIN_API_KEY

/** Paths that require the admin key, matched against the joined path segments. */
const ADMIN_PATHS = [/^novelty$/, /^admin\//]

function isAdminPath(path: string): boolean {
  return ADMIN_PATHS.some((re) => re.test(path))
}

async function forward(req: NextRequest, segments: string[]): Promise<NextResponse> {
  const path = segments.join('/')
  const search = req.nextUrl.search
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }

  if (isAdminPath(path)) {
    if (!isValidSession(req.cookies.get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json(
        { error: 'Not authorized', detail: 'Sign in as an administrator to continue.' },
        { status: 401 },
      )
    }
    if (!ADMIN_KEY) {
      return NextResponse.json(
        { error: 'ADMIN_API_KEY is not configured on the server' },
        { status: 500 },
      )
    }
    headers['X-Admin-Key'] = ADMIN_KEY
  }

  const body = req.method === 'POST' ? await req.text() : undefined

  try {
    const upstream = await fetch(`${API_URL}/api/${path}${search}`, {
      method: req.method,
      headers,
      body,
      // Claude calls on /feedback and /novelty routinely take 30s+.
      signal: AbortSignal.timeout(120_000),
      cache: 'no-store',
    })

    const text = await upstream.text()
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError'
    return NextResponse.json(
      {
        error: timedOut ? 'The backend took too long to respond' : 'Backend unreachable',
        detail: timedOut
          ? 'Try again, or narrow the request.'
          : `Could not reach the IRIS API at ${API_URL}. Is the Flask server running?`,
      },
      { status: timedOut ? 504 : 502 },
    )
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return forward(req, (await params).path)
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return forward(req, (await params).path)
}
