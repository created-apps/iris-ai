import { PageHeader } from '@/components/page-header'
import { ExploreClient } from '@/components/explore/explore-client'

export const metadata = {
  title: 'Explore Archive — IRIS AI',
  description:
    'Semantic search across 6,749 historical Regeneron ISEF projects. Filter by category, year, awards, and presentation videos.',
}

export default function ExplorePage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Explore the archive"
        title="Search 6,749 ISEF projects"
        description="See what has already been done in your field. Semantic search surfaces the most relevant historical projects, not just keyword matches."
      />
      <ExploreClient />
    </div>
  )
}
