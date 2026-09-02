'use client'

import { Lightbulb } from 'lucide-react'
import type { Criterion } from '@/lib/api'
import { cn } from '@/lib/utils'

function ScoreDots({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-1" aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn(
            'size-2.5 rounded-full',
            n <= score
              ? score >= 4
                ? 'bg-primary'
                : score >= 3
                  ? 'bg-chart-2'
                  : 'bg-award'
              : 'bg-muted',
          )}
        />
      ))}
    </div>
  )
}

export function CriterionCard({ criterion }: { criterion: Criterion }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="font-medium text-card-foreground">{criterion.label}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {criterion.verdict}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="font-mono text-sm tabular-nums text-muted-foreground">
            {criterion.score}/5
          </span>
          <ScoreDots score={criterion.score} />
        </div>
      </div>
      <ul className="flex flex-col gap-2 border-t border-border pt-3">
        {criterion.suggestions.map((s, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-foreground">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-award-foreground" aria-hidden />
            <span className="leading-relaxed">{s}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
