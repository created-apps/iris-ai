import { NextRequest, NextResponse } from 'next/server'
import { ADMIN_COOKIE, isValidSession } from '@/lib/admin-session'

/** Whether the caller currently holds a valid admin session. */
export async function GET(req: NextRequest) {
  return NextResponse.json({
    admin: isValidSession(req.cookies.get(ADMIN_COOKIE)?.value),
  })
}
