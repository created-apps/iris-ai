'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  MessageSquareText,
  Search,
  PlaySquare,
  ArrowRight,
  Trophy,
  Sparkles,
  BookOpenCheck,
} from 'lucide-react'

import useSWR from 'swr'

import { getArchiveStats, searchProjects } from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/page-header'
import { ProjectCard } from '@/components/project-card'
import { ProjectDetailSheet } from '@/components/project-detail-sheet'
import { CategoryPill } from '@/components/category-pill'

const TOOLS = [
  {
    href: '/feedback',
    icon: MessageSquareText,
    title: 'Get Abstract Feedback',
    body: 'Paste your draft and receive a criterion-by-criterion critique scored against past winners.',
    cta: 'Analyze my abstract',
  },
  {
    href: '/explore',
    icon: Search,
    title: 'Explore the Archive',
    body: 'Semantic search across 6,749 historical ISEF projects to see what has already been done.',
    cta: 'Search projects',
  },
  {
    href: '/videos',
    icon: PlaySquare,
    title: 'Study Presentations',
    body: 'Watch finalist presentation videos and benchmark how top projects communicate.',
    cta: 'Watch benchmarks',
  },
] as const

const CHECKLIST = [
  { label: 'Draft a one-paragraph abstract', done: true },
  { label: 'Run it through Abstract Feedback', done: false },
  { label: 'Find 3 comparable winning projects', done: false },
  { label: 'Watch 2 finalist presentations in your category', done: false },
]

export function StudentDashboard() {
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const { data: stats } = useSWR('stats', getArchiveStats)

  const { data: recentWinners } = useSWR('featured-winners', () =>
    searchProjects('', { winnersOnly: true, yearRange: [2025, 2026] }),
  )

  const featured = React.useMemo(
    () =>
      [...(recentWinners ?? [])]
        .sort((a, b) => b.total_cash_prize - a.total_cash_prize)
        .slice(0, 3),
    [recentWinners],
  )

  // Fall back to placeholders until /api/stats resolves, so the tiles do not
  // collapse to zero on first paint.
  const ARCHIVE_STATS = {
    totalProjects: stats?.totalProjects ?? 0,
    awardWinners: stats?.awardWinners ?? 0,
    categories: stats?.categories ?? 23,
    yearsLabel: stats?.yearsLabel ?? '—',
  }

  function openProject(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow="Your submission studio"
        title="Build an ISEF submission that stands out"
        description="IRIS AI helps you sharpen your abstract, understand the competitive landscape, and learn from projects that have already reached the finals."
      >
        <Button nativeButton={false} render={<Link href="/feedback" />}>
          Analyze my abstract
          <ArrowRight data-icon="inline-end" />
        </Button>
      </PageHeader>

      {/* Tool cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {TOOLS.map((tool) => {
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

      {/* Prep checklist + archive stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl">
              <BookOpenCheck className="size-5 text-primary" />
              Your prep checklist
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {CHECKLIST.map((item) => (
                <li key={item.label} className="flex items-center gap-3">
                  <span
                    className={
                      item.done
                        ? 'flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground'
                        : 'flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] text-muted-foreground'
                    }
                    aria-hidden
                  >
                    {item.done ? '✓' : ''}
                  </span>
                  <span
                    className={
                      item.done
                        ? 'text-sm text-muted-foreground line-through'
                        : 'text-sm text-foreground'
                    }
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="bg-primary text-primary-foreground">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-xl">
              <Sparkles className="size-5" />
              The archive
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-baseline gap-2">
              <span className="font-serif text-4xl font-semibold tabular-nums">
                {ARCHIVE_STATS.totalProjects.toLocaleString()}
              </span>
              <span className="text-sm text-primary-foreground/80">projects</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="flex flex-col">
                <span className="font-medium tabular-nums">
                  {ARCHIVE_STATS.awardWinners.toLocaleString()}
                </span>
                <span className="text-primary-foreground/70">award winners</span>
              </div>
              <div className="flex flex-col">
                <span className="font-medium tabular-nums">
                  {ARCHIVE_STATS.categories}
                </span>
                <span className="text-primary-foreground/70">categories</span>
              </div>
              <div className="flex flex-col">
                <span className="font-medium">{ARCHIVE_STATS.yearsLabel}</span>
                <span className="text-primary-foreground/70">years covered</span>
              </div>
              <div className="flex flex-col">
                <span className="font-medium">Semantic</span>
                <span className="text-primary-foreground/70">search</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Featured winners */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-tight">
            <Trophy className="size-5 text-award" />
            Recent top winners
          </h2>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/explore" />}
          >
            Browse all
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {featured.map((p) => (
            <ProjectCard key={p.project_uid} project={p} onOpen={openProject} />
          ))}
        </div>
      </section>

      <ProjectDetailSheet project={active} open={open} onOpenChange={setOpen} />
    </div>
  )
}
