'use client'

import * as React from 'react'

export type Role = 'student' | 'admin'

type RoleContextValue = {
  role: Role
  /** False until the session check has returned, so the UI can avoid flicker. */
  ready: boolean
  login: (password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
}

const RoleContext = React.createContext<RoleContextValue | null>(null)

/**
 * Role is derived from a real admin session, not a client toggle: the browser
 * holds an httpOnly cookie it cannot read or forge, and every admin request is
 * re-checked server-side by the proxy. Flipping `role` here only changes what
 * the UI offers -- it grants nothing.
 */
export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = React.useState<Role>('student')
  const [ready, setReady] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    fetch('/api/admin/session')
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setRole(d.admin ? 'admin' : 'student')
      })
      .catch(() => {
        /* stay a student if the check fails */
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const login = React.useCallback(async (password: string) => {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, error: body.error ?? 'Sign in failed' }
    setRole('admin')
    return { ok: true }
  }, [])

  const logout = React.useCallback(async () => {
    await fetch('/api/admin/logout', { method: 'POST' })
    setRole('student')
  }, [])

  const value = React.useMemo(
    () => ({ role, ready, login, logout }),
    [role, ready, login, logout],
  )

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>
}

export function useRole(): RoleContextValue {
  const ctx = React.useContext(RoleContext)
  if (!ctx) {
    throw new Error('useRole must be used within a RoleProvider')
  }
  return ctx
}
