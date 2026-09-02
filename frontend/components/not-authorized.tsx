'use client'

import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Button } from '@/components/ui/button'

export function NotAuthorized() {
  return (
    <Empty className="min-h-[60vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShieldAlert />
        </EmptyMedia>
        <EmptyTitle className="font-serif">Not authorized</EmptyTitle>
        <EmptyDescription>
          This is an admin-only screening tool. Sign in with the admin password
          using the Admin button in the header to access it.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button nativeButton={false} render={<Link href="/" />}>
          Back to dashboard
        </Button>
      </EmptyContent>
    </Empty>
  )
}
