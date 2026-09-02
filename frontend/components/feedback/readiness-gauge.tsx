'use client'

import { cn } from '@/lib/utils'

type ReadinessGaugeProps = {
  value: number // 0-100
  label: string
}

export function ReadinessGauge({ value, label }: ReadinessGaugeProps) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference

  const tone =
    value >= 75
      ? 'text-primary'
      : value >= 50
        ? 'text-chart-2'
        : 'text-award'

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex size-32 items-center justify-center">
        <svg
          className="size-32 -rotate-90"
          viewBox="0 0 120 120"
          aria-hidden
        >
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="10"
            className="stroke-muted"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className={cn('transition-all duration-1000 ease-out', tone)}
            stroke="currentColor"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="font-serif text-3xl font-semibold tabular-nums">
            {value}
          </span>
          <span className="text-xs text-muted-foreground">/ 100</span>
        </div>
      </div>
      <span className={cn('text-sm font-semibold', tone)}>{label}</span>
      <span className="sr-only">Readiness score: {value} out of 100</span>
    </div>
  )
}
