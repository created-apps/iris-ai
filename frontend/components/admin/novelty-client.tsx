'use client'

import * as React from 'react'
import { Radar, CheckCircle2, AlertTriangle, XCircle, Wand2 } from 'lucide-react'
import { toast } from 'sonner'

import { assessNovelty, type NoveltyResult } from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldLabel, FieldGroup, FieldDescription } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Badge } from '@/components/ui/badge'
import { CategorySelect } from '@/components/category-select'
import { MetricBar } from '@/components/admin/metric-bar'
import { ProjectCard } from '@/components/project-card'
import { ProjectDetailSheet } from '@/components/project-detail-sheet'
import { cn } from '@/lib/utils'

const SAMPLE = {
  idea: 'A CRISPR-based diagnostic paper strip that detects antibiotic-resistant bacteria in wastewater within 30 minutes, using a Cas13 collateral-cleavage readout and a low-cost fluorescence reader built from a smartphone camera.',
  category: 'Microbiology',
}

const VERDICT_META = {
  Pursue: {
    icon: CheckCircle2,
    className: 'bg-primary/10 text-primary border-primary/30',
  },
  'Pursue with differentiation': {
    icon: AlertTriangle,
    className: 'bg-award-muted text-award-foreground border-award/40',
  },
  'Crowded — reconsider': {
    icon: XCircle,
    className: 'bg-destructive/10 text-destructive border-destructive/30',
  },
} as const

export function NoveltyClient() {
  const [idea, setIdea] = React.useState('')
  const [category, setCategory] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [result, setResult] = React.useState<NoveltyResult | null>(null)
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const wordCount = idea.trim() ? idea.trim().split(/\s+/).length : 0

  async function handleAssess(e: React.FormEvent) {
    e.preventDefault()
    if (wordCount < 10) {
      toast.error('Describe the idea in at least 10 words for a useful assessment.')
      return
    }
    if (!category) {
      toast.error('Select the target category.')
      return
    }
    setLoading(true)
    setResult(null)
    try {
      const res = await assessNovelty({ idea, category })
      setResult(res)
    } catch {
      toast.error('Assessment failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function openProject(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
      <Card className="lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle className="font-serif text-xl">Proposed project idea</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAssess} className="flex flex-col gap-5">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="category">Target category</FieldLabel>
                <CategorySelect
                  id="category"
                  value={category}
                  onValueChange={setCategory}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="idea">Describe the idea</FieldLabel>
                <Textarea
                  id="idea"
                  placeholder="Summarize the proposed research question and approach. Be specific about the method and the problem it addresses."
                  className="min-h-48 resize-y leading-relaxed"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                />
                <FieldDescription className="flex items-center justify-between">
                  <span>Compared against all 6,749 archived projects.</span>
                  <span className="font-mono tabular-nums">{wordCount} words</span>
                </FieldDescription>
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={loading}>
                {loading ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Radar data-icon="inline-start" />
                )}
                {loading ? 'Assessing…' : 'Assess novelty'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => {
                  setIdea(SAMPLE.idea)
                  setCategory(SAMPLE.category)
                  setResult(null)
                }}
              >
                <Wand2 data-icon="inline-start" />
                Load sample
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-6">
        {loading ? <NoveltySkeleton /> : null}

        {!loading && !result ? (
          <Card className="flex min-h-96 flex-col items-center justify-center gap-3 border-dashed p-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Radar className="size-7" />
            </span>
            <h2 className="font-serif text-xl font-semibold">Assessment appears here</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              IRIS AI scans the archive for closely competing work and estimates how
              saturated and competitive the proposed idea is.
            </p>
          </Card>
        ) : null}

        {!loading && result ? (
          <NoveltyResultView
            result={result}
            onOpenProject={openProject}
          />
        ) : null}
      </div>

      <ProjectDetailSheet project={active} open={open} onOpenChange={setOpen} />
    </div>
  )
}

function NoveltyResultView({
  result,
  onOpenProject,
}: {
  result: NoveltyResult
  onOpenProject: (p: Project) => void
}) {
  const meta = VERDICT_META[result.verdict]
  const VerdictIcon = meta.icon

  return (
    <>
      <Card className={cn('border', meta.className)}>
        <CardContent className="flex flex-col gap-3 p-6">
          <div className="flex items-center gap-2.5">
            <VerdictIcon className="size-6 shrink-0" />
            <span className="font-serif text-xl font-semibold">{result.verdict}</span>
          </div>
          <p className="text-sm leading-relaxed">{result.rationale}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-lg">Assessment metrics</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <MetricBar
            label="Novelty"
            value={result.novelty}
            tone={result.novelty >= 60 ? 'good' : result.novelty >= 35 ? 'warn' : 'bad'}
            hint="How distinct this is from prior archived work."
          />
          <MetricBar
            label="Field saturation"
            value={result.saturation}
            tone={result.saturation <= 35 ? 'good' : result.saturation <= 60 ? 'warn' : 'bad'}
            hint="How crowded this space already is (lower is better)."
          />
          <MetricBar
            label="Technical depth"
            value={result.technicalDepth}
            tone={result.technicalDepth >= 60 ? 'good' : result.technicalDepth >= 35 ? 'warn' : 'bad'}
            hint="Signal of methodological substance in the description."
          />
          <MetricBar
            label="Competitive strength"
            value={result.competitiveStrength}
            tone={
              result.competitiveStrength >= 60
                ? 'good'
                : result.competitiveStrength >= 40
                  ? 'warn'
                  : 'bad'
            }
            hint="Estimated standing against comparable projects."
          />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-semibold">Closest competing projects</h2>
          <Badge variant="secondary">{result.closest.length} matches</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          The most similar work already in the archive, ranked by overlap and recency.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {result.closest.map((p) => (
            <ProjectCard
              key={p.project_uid}
              project={p}
              onOpen={onOpenProject}
              showSimilarity
            />
          ))}
        </div>
      </div>
    </>
  )
}

function NoveltySkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-28 w-full rounded-xl" />
      <div className="flex flex-col gap-5 rounded-xl border p-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-2.5 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}
