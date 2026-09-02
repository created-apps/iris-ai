'use client'

import * as React from 'react'
import Link from 'next/link'
import { Radar, Database, ArrowRight, TrendingUp } from 'lucide-react'

import useSWR from 'swr'

import { getArchiveStats } from '@/lib/api'
import { CATEGORIES, YEARS } from '@/lib/mock-data'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { categoryStyle } from '@/lib/categories'
import { cn } from '@/lib/utils'

function useArchiveInsights() {
  const { data: stats } = useSWR('stats', getArchiveStats)

  const insights = React.useMemo(() => {
    const topCategories = (stats?.byCategory ?? []).slice(0, 6)
    const maxCat = Math.max(...topCategories.map(([, n]) => n), 1)
    // Prefer the years the archive actually contains over the hardcoded list.
    const yearCounts =
      stats?.byYear?.length
        ? stats.byYear
        : YEARS.map((y) => ({ year: y, count: 0 }))
    const maxYear = Math.max(...yearCounts.map((y) => y.count), 1)
    return { topCategories, maxCat, yearCounts, maxYear }
  }, [stats])

  const ARCHIVE_STATS = {
    totalProjects: stats?.totalProjects ?? 0,
    awardWinners: stats?.awardWinners ?? 0,
    categories: stats?.categories ?? 23,
    yearsLabel: stats?.yearsLabel ?? '—',
  }

  return { ...insights, ARCHIVE_STATS }
}

const ADMIN_TOOLS = [
  {
    href: '/admin/novelty',
    icon: Radar,
    title: 'Novelty Assessment',
    body: 'Test a proposed project idea against the archive to gauge saturation and competitive strength.',
    cta: 'Assess an idea',
  },
  {
    href: '/admin/archive',
    icon: Database,
    title: 'Dataset Manager',
    body: 'Inspect, filter, and audit every project record powering IRIS AI search and feedback.',
    cta: 'Open dataset',
  },
] as const

export function AdminDashboard() {
  const { topCategories, maxCat, yearCounts, maxYear, ARCHIVE_STATS } =
    useArchiveInsights()

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow="Administrator"
        title="Archive intelligence overview"
        description="Monitor the corpus that powers IRIS AI, assess emerging idea saturation, and maintain the dataset behind student-facing feedback."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total projects', value: ARCHIVE_STATS.totalProjects.toLocaleString() },
          { label: 'Award winners', value: ARCHIVE_STATS.awardWinners.toLocaleString() },
          { label: 'Categories', value: String(ARCHIVE_STATS.categories) },
          { label: 'Years covered', value: ARCHIVE_STATS.yearsLabel },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex flex-col gap-1 p-5">
              <span className="text-sm text-muted-foreground">{stat.label}</span>
              <span className="font-serif text-3xl font-semibold tabular-nums">
                {stat.value}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-serif text-xl">
              Most represented categories
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {topCategories.map(([category, count]) => (
              <div key={category} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate text-foreground">{category}</span>
                  <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full rounded-full', categoryStyle(category).dot)}
                    style={{ width: `${(count / maxCat) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl">
              <TrendingUp className="size-5 text-primary" />
              Submissions by year
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-40 items-end justify-between gap-2">
              {yearCounts.map((y) => (
                <div key={y.year} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {y.count}
                  </span>
                  <div
                    className="w-full rounded-t-md bg-primary/80 transition-all"
                    style={{ height: `${Math.max(8, (y.count / maxYear) * 100)}%` }}
                  />
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {y.year}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {ADMIN_TOOLS.map((tool) => {
          const Icon = tool.icon
          return (
            <Card key={tool.href} className="flex flex-col">
              <CardHeader>
                <span className="mb-1 flex size-11 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-5" />
                </span>
                <CardTitle className="font-serif text-xl">{tool.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {tool.body}
                </p>
                <Button
                  variant="ghost"
                  className="justify-start px-0 text-primary hover:bg-transparent hover:text-primary/80"
                  nativeButton={false}
                  render={<Link href={tool.href} />}
                >
                  {tool.cta}
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
