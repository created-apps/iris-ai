'use client'

import { cn } from '@/lib/utils'

type Tone = 'good' | 'warn' | 'bad' | 'neutral'

function toneClass(tone: Tone) {
  switch (tone) {
    case 'good':
      return 'bg-primary'
    case 'warn':
      return 'bg-award'
    case 'bad':
      return 'bg-destructive'
    default:
      return 'bg-chart-2'
  }
}

export function MetricBar({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: number
  hint?: string
  tone?: Tone
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-sm tabular-nums text-muted-foreground">
          {value}
          <span className="text-xs">/100</span>
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-all duration-700', toneClass(tone))}
          style={{ width: `${value}%` }}
        />
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
