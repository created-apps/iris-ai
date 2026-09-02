'use client'

import {
  FileText,
  Image as ImageIcon,
  Video,
  GraduationCap,
  MapPin,
  Users,
  Award,
} from 'lucide-react'

import type { Project } from '@/lib/mock-data'
import { CategoryPill } from '@/components/category-pill'
import { WinnerBadge } from '@/components/winner-badge'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

function fmtLocation(project: Project) {
  const parts = [project.state, project.country].filter(Boolean)
  return parts.length ? parts.join(', ') : '—'
}

export function ProjectDetailSheet({
  project,
  open,
  onOpenChange,
}: {
  project: Project | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
        {project && (
          <>
            <SheetHeader className="gap-3 border-b border-border">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryPill category={project.category} />
                <Badge variant="outline">{project.year}</Badge>
                {project.is_winner && <WinnerBadge />}
              </div>
              <SheetTitle className="font-serif text-xl leading-snug text-pretty">
                {project.title}
              </SheetTitle>
              <SheetDescription className="sr-only">
                Full details for project {project.project_uid}
              </SheetDescription>
              <p className="font-mono text-xs text-muted-foreground">
                {project.project_uid}
              </p>
            </SheetHeader>

            <ScrollArea className="flex-1">
              <div className="flex flex-col gap-6 p-4">
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <MetaRow
                    icon={Users}
                    label={project.num_finalists > 1 ? 'Finalists' : 'Finalist'}
                    value={project.finalist_names.replace(/\|/g, ', ')}
                  />
                  <MetaRow
                    icon={GraduationCap}
                    label="School"
                    value={project.school}
                  />
                  <MetaRow
                    icon={MapPin}
                    label="Location"
                    value={fmtLocation(project)}
                  />
                  <MetaRow
                    icon={Award}
                    label="Cash prize"
                    value={
                      project.total_cash_prize > 0
                        ? `$${project.total_cash_prize.toLocaleString()}`
                        : '—'
                    }
                  />
                </dl>

                {project.is_winner && project.award_names && (
                  <div className="rounded-lg bg-award-muted/60 p-3">
                    <p className="text-xs font-semibold tracking-wide text-award-foreground uppercase">
                      Award
                    </p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {project.award_names}
                    </p>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-serif text-base font-semibold">
                      Abstract
                    </h3>
                    <span className="text-xs text-muted-foreground">
                      {project.word_count} words
                    </span>
                  </div>
                  <p className="text-sm/relaxed text-foreground/90">
                    {project.abstract}
                  </p>
                </div>

                <Separator />

                <div className="flex flex-col gap-2">
                  <h3 className="font-serif text-base font-semibold">
                    Materials
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a href={project.pdf_url} target="_blank" rel="noreferrer" />
                      }
                    >
                      <FileText data-icon="inline-start" />
                      Full PDF
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a
                          href={project.first_poster_url}
                          target="_blank"
                          rel="noreferrer"
                        />
                      }
                    >
                      <ImageIcon data-icon="inline-start" />
                      Poster
                    </Button>
                    {project.video_url ? (
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={
                          <a
                            href={project.video_url}
                            target="_blank"
                            rel="noreferrer"
                          />
                        }
                      >
                        <Video data-icon="inline-start" />
                        Presentation video
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" disabled>
                        <Video data-icon="inline-start" />
                        No video
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function MetaRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-sm font-medium text-foreground">{value}</dd>
      </div>
    </div>
  )
}
