import { PageHeader } from '@/components/page-header'
import { FeedbackClient } from '@/components/feedback/feedback-client'

export const metadata = {
  title: 'Abstract Feedback — IRIS AI',
  description:
    'Get AI-guided, criterion-by-criterion feedback on your ISEF abstract, benchmarked against past winning projects.',
}

export default function FeedbackPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Abstract feedback"
        title="Sharpen your abstract before you submit"
        description="Paste your draft and IRIS AI scores it across the criteria ISEF judges care about, then benchmarks it against comparable winning projects."
      />
      <FeedbackClient />
    </div>
  )
}
