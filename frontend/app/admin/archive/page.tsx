'use client'

import { useRole } from '@/hooks/use-role'
import { PageHeader } from '@/components/page-header'
import { NotAuthorized } from '@/components/not-authorized'
import { ArchiveClient } from '@/components/admin/archive-client'
import { Badge } from '@/components/ui/badge'

export default function ArchivePage() {
  const { role } = useRole()

  if (role !== 'admin') {
    return <NotAuthorized />
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Admin · Dataset"
        title="Archive dataset manager"
        description="Inspect and audit the project records that power IRIS AI search, feedback, and novelty assessment. Click any row to view the full record."
      >
        <Badge variant="secondary" className="bg-primary/10 text-primary">
          Admin only
        </Badge>
      </PageHeader>
      <ArchiveClient />
    </div>
  )
}
