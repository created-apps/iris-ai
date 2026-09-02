'use client'

import * as React from 'react'
import useSWR from 'swr'
import { Play, Clock, GraduationCap, ExternalLink } from 'lucide-react'

import { getProjectsWithVideo } from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { CATEGORIES } from '@/lib/mock-data'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { CategoryPill } from '@/components/category-pill'
import { GuidancePanel } from '@/components/videos/guidance-panel'
import { WinnerBadge } from '@/components/winner-badge'
import { categoryStyle } from '@/lib/categories'
import { cn } from '@/lib/utils'

// Deterministic pseudo-duration so the same project always shows the same
// runtime. These stand in for real presentation lengths.
function duration(uid: string): string {
  let h = 0
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) % 1000
  const mins = 5 + (h % 8)
  const secs = h % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

const COMM_TAGS = [
  'Clear framing',
  'Strong visuals',
  'Confident delivery',
  'Data storytelling',
  'Concise scope',
  'Real-world hook',
]

function commTags(uid: string): string[] {
  let h = 0
  for (let i = 0; i < uid.length; i++) h = (h * 17 + uid.charCodeAt(i)) % 9973
  return [COMM_TAGS[h % COMM_TAGS.length], COMM_TAGS[(h * 3 + 2) % COMM_TAGS.length]].filter(
    (v, i, a) => a.indexOf(v) === i,
  )
}

function PresentationThumb({ project }: { project: Project }) {
  const style = categoryStyle(project.category)
  return (
    <div
      className={cn(
        'relative flex aspect-video w-full items-center justify-center overflow-hidden',
        style.pill,
      )}
    >
      <span className="absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_1px_1px,currentColor_1px,transparent_0)] [background-size:16px_16px]" />
      <span className="relative flex size-14 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur transition-transform group-hover:scale-110">
        <Play className="size-6 translate-x-0.5 fill-current" />
      </span>
      <span className="absolute right-2 bottom-2 rounded bg-background/85 px-1.5 py-0.5 font-mono text-xs tabular-nums text-foreground backdrop-blur">
        {duration(project.project_uid)}
      </span>
    </div>
  )
}

export function PresentationsClient() {
  const [category, setCategory] = React.useState('all')
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const { data, isLoading } = useSWR(['videos', category], () =>
    getProjectsWithVideo(category),
  )

  const results = data ?? []

  function openPresentation(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? 'Loading presentations…'
            : `${results.length} finalist ${results.length === 1 ? 'presentation' : 'presentations'}`}
        </p>
        <Select value={category} onValueChange={(v) => setCategory(v as string)}>
          <SelectTrigger className="w-full sm:w-64">
            <SelectValue placeholder="All categories">
              {(v: string) => (!v || v === 'all' ? 'All categories' : v)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-72">
            <SelectGroup>
              <SelectItem value="all">All categories</SelectItem>
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <GuidancePanel category={category} />

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="aspect-video w-full rounded-xl" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((p) => (
            <Card
              key={p.project_uid}
              role="button"
              tabIndex={0}
              onClick={() => openPresentation(p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  openPresentation(p)
                }
              }}
              className="group cursor-pointer gap-0 overflow-hidden py-0 transition-colors hover:border-ring focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <PresentationThumb project={p} />
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <CategoryPill category={p.category} />
                  {p.is_winner ? <WinnerBadge awards={p.num_awards} /> : null}
                </div>
                <h3 className="line-clamp-2 text-pretty font-serif text-base leading-snug">
                  {p.title}
                </h3>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 truncate">
                    <GraduationCap className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{p.school}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{p.year}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {commTags(p.project_uid).map((tag) => (
                    <Badge key={tag} variant="secondary" className="font-normal">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-xl">
          {active ? (
            <>
              <SheetHeader className="border-b">
                <SheetTitle className="text-pretty font-serif text-lg leading-snug">
                  {active.title}
                </SheetTitle>
              </SheetHeader>
              <div className="flex flex-col gap-5 p-4">
                <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-foreground/90 text-background">
                  <span className="flex flex-col items-center gap-2 text-center">
                    <Play className="size-10 fill-current" />
                    <span className="text-sm text-background/80">
                      Presentation preview
                    </span>
                    <span className="flex items-center gap-1.5 font-mono text-xs text-background/60">
                      <Clock className="size-3.5" />
                      {duration(active.project_uid)}
                    </span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <CategoryPill category={active.category} />
                  {active.is_winner ? <WinnerBadge awards={active.num_awards} /> : null}
                  <Badge variant="secondary">{active.year}</Badge>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Finalists
                  </span>
                  <p className="text-sm">{active.finalist_names}</p>
                  <p className="text-sm text-muted-foreground">{active.school}</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    What to study here
                  </span>
                  <ul className="flex flex-col gap-1.5">
                    {commTags(active.project_uid).map((tag) => (
                      <li key={tag} className="flex items-center gap-2 text-sm">
                        <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                        {tag}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Abstract
                  </span>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {active.abstract}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    nativeButton={false}
                    render={
                      <a
                        href={active.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                  >
                    <ExternalLink data-icon="inline-start" />
                    Open full video
                  </Button>
                  <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
