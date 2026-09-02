'use client'

import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { CategoryPill } from '@/components/category-pill'
import { WinnerBadge } from '@/components/winner-badge'
import type { Project } from '@/lib/mock-data'
import { GraduationCap, MapPin, Play } from 'lucide-react'

type ProjectCardProps = {
  project: Project
  onOpen: (project: Project) => void
  showSimilarity?: boolean
}

export function ProjectCard({ project, onOpen, showSimilarity }: ProjectCardProps) {
  const location = [project.state, project.country].filter(Boolean).join(', ')

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onOpen(project)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(project)
        }
      }}
      className="group flex h-full cursor-pointer flex-col gap-0 overflow-hidden py-0 transition-colors hover:border-ring focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <CardContent className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <CategoryPill category={project.category} />
          <div className="flex items-center gap-2">
            {project.video_url ? (
              <span
                className="flex items-center gap-1 text-xs text-muted-foreground"
                title="Presentation video available"
              >
                <Play className="size-3.5" aria-hidden />
                <span className="sr-only">Has video</span>
              </span>
            ) : null}
            {project.is_winner ? <WinnerBadge awards={project.num_awards} /> : null}
          </div>
        </div>

        <h3 className="text-pretty font-serif text-lg leading-snug text-card-foreground">
          {project.title}
        </h3>

        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
          {project.abstract}
        </p>
      </CardContent>

      <CardFooter className="flex flex-col items-start gap-2 border-t bg-muted/30 px-5 py-3">
        <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 truncate">
            <GraduationCap className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{project.school}</span>
          </span>
          <span className="shrink-0 font-mono tabular-nums">{project.year}</span>
        </div>
        <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 truncate">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{location || '—'}</span>
          </span>
          {showSimilarity && project.similarity != null ? (
            <span className="shrink-0 font-mono tabular-nums text-primary">
              {Math.round(project.similarity * 100)}% match
            </span>
          ) : null}
        </div>
      </CardFooter>
    </Card>
  )
}
