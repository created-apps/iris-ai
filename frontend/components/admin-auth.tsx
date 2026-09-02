'use client'

import * as React from 'react'
import { ShieldCheck, LogOut, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { useRole } from '@/hooks/use-role'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

/**
 * Header control: a sign-in dialog for students, a sign-out button for
 * administrators. Replaces the dev role toggle.
 */
export function AdminAuth() {
  const { role, ready, login, logout } = useRole()
  const [open, setOpen] = React.useState(false)
  const [password, setPassword] = React.useState('')
  const [pending, setPending] = React.useState(false)

  // Render nothing until the session check resolves, so the header does not
  // flash "Admin sign-in" at someone who is already signed in.
  if (!ready) return null

  if (role === 'admin') {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          await logout()
          toast.success('Signed out of admin')
        }}
      >
        <LogOut className="size-4" />
        <span className="hidden sm:inline">Sign out</span>
      </Button>
    )
  }

  async function submit(e: React.SyntheticEvent) {
    e.preventDefault()
    setPending(true)
    const result = await login(password)
    setPending(false)

    if (result.ok) {
      setPassword('')
      setOpen(false)
      toast.success('Signed in as administrator')
    } else {
      toast.error(result.error ?? 'Sign in failed')
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <ShieldCheck className="size-4" />
        <span className="hidden sm:inline">Admin</span>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-sm">
        <SheetHeader>
          <SheetTitle className="font-serif">Administrator sign-in</SheetTitle>
          <SheetDescription>
            Staff only. Admin tools include novelty scoring and the full dataset,
            which are not shown to students.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="flex flex-col gap-3 px-4 pb-6">
          <Input
            type="password"
            autoFocus
            autoComplete="current-password"
            placeholder="Admin password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              // Base UI's button primitive renders type="button", so the form
              // never receives an implicit submit -- wire Enter up by hand.
              if (e.key === 'Enter') submit(e)
            }}
          />
          <Button type="submit" disabled={pending || password.length === 0}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Sign in
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
