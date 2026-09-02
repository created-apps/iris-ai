'use client'

import * as React from 'react'
import { Sparkles, RotateCcw, Wand2, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'

import {
  getAbstractFeedback,
  type FeedbackResult,
} from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldLabel, FieldGroup, FieldDescription } from '@/components/ui/field'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { CategorySelect } from '@/components/category-select'
import { ReadinessGauge } from '@/components/feedback/readiness-gauge'
import { CriterionCard } from '@/components/feedback/criterion-card'
import { ProjectCard } from '@/components/project-card'
import { ProjectDetailSheet } from '@/components/project-detail-sheet'

const SAMPLE = {
  title: 'Low-Cost Microplastic Filtration Using Chitosan-Coated Sand Columns',
  category: 'Environmental Engineering',
  abstract:
    'Microplastic contamination in freshwater is a growing threat, yet most removal methods are too expensive for community-scale use. We asked whether a chitosan-coated sand column could remove microplastics affordably. We fabricated columns using shrimp-shell-derived chitosan and tested them against 1–50 micron polystyrene beads at three flow rates. Our best configuration removed 92% of particles at 0.5 L/min, outperforming an uncoated control by 3.4x. The materials cost under $4 per liter of treatment capacity, suggesting a scalable, low-cost option for rural water systems.',
}

type Draft = { title: string; category: string; abstract: string }

const EMPTY: Draft = { title: '', category: '', abstract: '' }

export function FeedbackClient() {
  const [draft, setDraft] = React.useState<Draft>(EMPTY)
  const [loading, setLoading] = React.useState(false)
  const [result, setResult] = React.useState<FeedbackResult | null>(null)
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const wordCount = draft.abstract.trim()
    ? draft.abstract.trim().split(/\s+/).length
    : 0

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault()
    if (wordCount < 20) {
      toast.error('Please enter at least 20 words for a meaningful analysis.')
      return
    }
    if (!draft.category) {
      toast.error('Select a category so we can benchmark against the right field.')
      return
    }
    setLoading(true)
    setResult(null)
    try {
      const res = await getAbstractFeedback(draft)
      setResult(res)
    } catch {
      toast.error('Something went wrong analyzing your abstract.')
    } finally {
      setLoading(false)
    }
  }

  function loadSample() {
    setDraft(SAMPLE)
    setResult(null)
  }

  function reset() {
    setDraft(EMPTY)
    setResult(null)
  }

  function openProject(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
      {/* Form */}
      <Card className="lg:sticky lg:top-24">
        <CardHeader>
          <CardTitle className="font-serif text-xl">Your abstract draft</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze} className="flex flex-col gap-5">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="title">Project title</FieldLabel>
                <Input
                  id="title"
                  placeholder="e.g. A Novel Biosensor for Early Sepsis Detection"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="category">Category</FieldLabel>
                <CategorySelect
                  id="category"
                  value={draft.category}
                  onValueChange={(v) => setDraft((d) => ({ ...d, category: v }))}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="abstract">Abstract</FieldLabel>
                <Textarea
                  id="abstract"
                  placeholder="Paste your draft abstract here. Aim to cover your research question, method, key results, and why it matters."
                  className="min-h-56 resize-y leading-relaxed"
                  value={draft.abstract}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, abstract: e.target.value }))
                  }
                />
                <FieldDescription className="flex items-center justify-between">
                  <span>Analyzed against past ISEF winners in your category.</span>
                  <span className="font-mono tabular-nums">{wordCount} words</span>
                </FieldDescription>
              </Field>
            </FieldGroup>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={loading}>
                {loading ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Sparkles data-icon="inline-start" />
                )}
                {loading ? 'Analyzing…' : 'Analyze abstract'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={loadSample}
                disabled={loading}
              >
                <Wand2 data-icon="inline-start" />
                Load sample
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={reset}
                disabled={loading}
              >
                <RotateCcw data-icon="inline-start" />
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Results */}
      <div className="flex flex-col gap-6">
        {loading ? <FeedbackSkeleton /> : null}

        {!loading && !result ? (
          <Card className="flex min-h-96 flex-col items-center justify-center gap-3 border-dashed p-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <Sparkles className="size-7" />
            </span>
            <h2 className="font-serif text-xl font-semibold">
              Feedback appears here
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Enter your draft and IRIS AI will score it across five criteria used
              by ISEF judges, then surface winning projects to benchmark against.
            </p>
          </Card>
        ) : null}

        {!loading && result ? (
          <>
            <Card>
              <CardContent className="flex flex-col items-center gap-6 p-6 sm:flex-row sm:items-center sm:gap-8">
                <ReadinessGauge
                  value={result.readiness}
                  label={result.readinessLabel}
                />
                <div className="flex flex-1 flex-col gap-2 text-center sm:text-left">
                  <h2 className="font-serif text-xl font-semibold">
                    Submission readiness
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    This composite score reflects how your abstract performs across
                    the five criteria below. Address the lowest-scoring areas first
                    for the biggest gains.
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="flex flex-col gap-3">
              <h2 className="font-serif text-lg font-semibold">
                Criterion breakdown
              </h2>
              {result.criteria.map((c) => (
                <CriterionCard key={c.key} criterion={c} />
              ))}
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 font-serif text-lg font-semibold">
                <TrendingUp className="size-5 text-primary" />
                Benchmark against these winners
              </h2>
              <p className="text-sm text-muted-foreground">
                Winning projects most comparable to your topic. Study how they framed
                their question and reported results.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {result.benchmarks.map((p) => (
                  <ProjectCard
                    key={p.project_uid}
                    project={p}
                    onOpen={openProject}
                    showSimilarity
                  />
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>

      <ProjectDetailSheet project={active} open={open} onOpenChange={setOpen} />
    </div>
  )
}

function FeedbackSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex items-center gap-8 p-6">
          <Skeleton className="size-32 rounded-full" />
          <div className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </CardContent>
      </Card>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-lg border p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-4 w-12" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  )
}
