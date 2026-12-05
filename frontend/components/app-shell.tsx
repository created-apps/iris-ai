'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import {
  Aperture,
  LayoutDashboard,
  MessageSquareText,
  Search,
  PlaySquare,
  Radar,
  Database,
  Bot,
  Sun,
  Moon,
  Menu,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { useRole } from '@/hooks/use-role'
import { AdminAuth } from '@/components/admin-auth'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  admin?: boolean
}

const NAV: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/feedback', label: 'Abstract Feedback', icon: MessageSquareText },
  { href: '/explore', label: 'Explore Archive', icon: Search },
  { href: '/videos', label: 'Presentations', icon: PlaySquare },
  { href: '/admin/novelty', label: 'Novelty', icon: Radar, admin: true },
  { href: '/admin/archive', label: 'Dataset', icon: Database, admin: true },
  { href: '/admin/assistant', label: 'Assistant', icon: Bot, admin: true },
]

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Aperture className="size-5" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-serif text-lg font-semibold tracking-tight">
          IRIS AI
        </span>
        <span className="text-[11px] text-muted-foreground">
          ISEF Submission Studio
        </span>
      </span>
    </Link>
  )
}


function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle color theme"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      {mounted && resolvedTheme === 'dark' ? (
        <Sun className="size-5" />
      ) : (
        <Moon className="size-5" />
      )}
    </Button>
  )
}

function NavLinks({
  items,
  pathname,
  onNavigate,
  orientation = 'horizontal',
}: {
  items: NavItem[]
  pathname: string
  onNavigate?: () => void
  orientation?: 'horizontal' | 'vertical'
}) {
  return (
    <nav
      className={cn(
        'flex gap-1',
        orientation === 'vertical' ? 'flex-col' : 'flex-row items-center',
      )}
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href)
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
              orientation === 'horizontal' && 'lg:px-2.5',
              active
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className={cn(orientation === 'horizontal' && 'hidden xl:inline')}>
              {item.label}
            </span>
            {item.admin && (
              <Badge
                variant="secondary"
                className="hidden bg-primary/10 px-1.5 py-0 text-[10px] text-primary xl:inline-flex"
              >
                Admin
              </Badge>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { role } = useRole()
  const [mobileOpen, setMobileOpen] = React.useState(false)

  const items = NAV.filter((item) => !item.admin || role === 'admin')

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Brand />

          <div className="mx-auto hidden lg:flex">
            <NavLinks items={items} pathname={pathname} />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden sm:block">
              <AdminAuth />
            </div>
            <ThemeToggle />

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Open navigation"
                  />
                }
              >
                <Menu className="size-5" />
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <SheetHeader>
                  <SheetTitle className="font-serif">Navigation</SheetTitle>
                </SheetHeader>
                <div className="flex flex-col gap-6 px-4 pb-6">
                  <NavLinks
                    items={items}
                    pathname={pathname}
                    orientation="vertical"
                    onNavigate={() => setMobileOpen(false)}
                  />
                  <div className="sm:hidden">
                    <AdminAuth />
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
        {children}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-1 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            IRIS AI — an ISEF preparation tool. Not affiliated with Regeneron or
            Society for Science.
          </p>
          <p className="text-xs">Archive: 6,749 projects · 2022–2026</p>
        </div>
      </footer>
    </div>
  )
}
