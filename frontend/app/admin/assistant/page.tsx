'use client'

import { useRole } from '@/hooks/use-role'
import { PageHeader } from '@/components/page-header'
import { NotAuthorized } from '@/components/not-authorized'
import { AssistantClient } from '@/components/admin/assistant-client'
import { Badge } from '@/components/ui/badge'

export default function AssistantPage() {
  const { role } = useRole()

  if (role !== 'admin') {
    return <NotAuthorized />
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Admin · Archive assistant"
        title="Interrogate the archive in plain language"
        description="A general-purpose assistant with direct access to the vector index. It decides which lookups to run — semantic search, a single record, category and year distributions, or a saturation score — and shows its working."
      >
        <Badge variant="secondary" className="bg-primary/10 text-primary">
          Admin only
        </Badge>
      </PageHeader>
      <AssistantClient />
    </div>
  )
}
