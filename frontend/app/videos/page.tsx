import { PageHeader } from '@/components/page-header'
import { PresentationsClient } from '@/components/videos/presentations-client'

export const metadata = {
  title: 'Presentations — IRIS AI',
  description:
    'Study finalist presentation videos and benchmark how top ISEF projects communicate their research.',
}

export default function VideosPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Presentation benchmarks"
        title="Learn how finalists present"
        description="Communication is half the score. Watch how finalist projects frame their question, walk through methods, and land their impact — then apply it to your own talk."
      />
      <PresentationsClient />
    </div>
  )
}
