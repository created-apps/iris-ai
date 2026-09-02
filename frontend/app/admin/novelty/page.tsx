'use client'

import { useRole } from '@/hooks/use-role'
import { PageHeader } from '@/components/page-header'
import { NotAuthorized } from '@/components/not-authorized'
import { NoveltyClient } from '@/components/admin/novelty-client'
import { Badge } from '@/components/ui/badge'

export default function NoveltyPage() {
  const { role } = useRole()

  if (role !== 'admin') {
    return <NotAuthorized />
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Admin · Novelty assessment"
        title="Gauge an idea before it becomes a project"
        description="Test a proposed research direction against the full archive to understand saturation, novelty, and competitive standing before students invest a season in it."
      >
        <Badge variant="secondary" className="bg-primary/10 text-primary">
          Admin only
        </Badge>
      </PageHeader>
      <NoveltyClient />
    </div>
  )
}
