'use client'

import * as React from 'react'
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Trophy,
  Video,
  FileText,
} from 'lucide-react'

import useSWR from 'swr'

import { fetchArchive } from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from '@/components/ui/input-group'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty'
import { CategorySelect } from '@/components/category-select'
import { CategoryPill } from '@/components/category-pill'
import { ProjectDetailSheet } from '@/components/project-detail-sheet'

const PAGE_SIZE = 12

function useDebounced<T>(value: T, ms: number): T {
  const [d, setD] = React.useState(value)
  React.useEffect(() => {
    const id = setTimeout(() => setD(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return d
}

export function ArchiveClient() {
  const [query, setQuery] = React.useState('')
  const [category, setCategory] = React.useState('all')
  const [page, setPage] = React.useState(0)
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const debounced = useDebounced(query, 250)

  // Paging, filtering and counting all happen server-side: the archive is
  // ~6,700 rows, so shipping it to the browser to slice locally is wasteful.
  const { data, isLoading, error } = useSWR(
    ['archive', debounced, category, page],
    () =>
      fetchArchive({
        q: debounced.trim() || undefined,
        category,
        page: page + 1, // the table is 0-indexed, the API is 1-indexed
        perPage: PAGE_SIZE,
        sort: 'year',
        order: 'desc',
      }),
    { keepPreviousData: true },
  )

  React.useEffect(() => {
    setPage(0)
  }, [debounced, category])

  const pageItems = data?.results ?? []
  const totalPages = data?.pages ?? 1
  const filtered = { length: data?.total ?? 0 }
  const summary = {
    total: data?.total ?? 0,
    winners: data?.winners ?? 0,
    withVideo: data?.withVideo ?? 0,
  }

  function openProject(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <FileText className="size-5" />
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-2xl font-semibold tabular-nums">
                {summary.total.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">records shown</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-lg bg-award-muted text-award-foreground">
              <Trophy className="size-5" />
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-2xl font-semibold tabular-nums">
                {summary.winners.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">award winners</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Video className="size-5" />
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-2xl font-semibold tabular-nums">
                {summary.withVideo.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">with video</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <InputGroup className="h-10 flex-1">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Search by title, school, or finalist…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </InputGroup>
        <div className="sm:w-64">
          <CategorySelect
            value={category}
            onValueChange={setCategory}
            includeAll
            placeholder="All categories"
          />
        </div>
      </div>

      {error ? (
        <Empty className="min-h-72 border border-dashed border-destructive/40">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle className="font-serif">Could not load the archive</EmptyTitle>
            <EmptyDescription>
              {(error as Error).message ?? 'The backend did not respond.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : isLoading && pageItems.length === 0 ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Empty className="min-h-72 border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle className="font-serif">No matching records</EmptyTitle>
            <EmptyDescription>
              Adjust your search or category filter to see records.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="min-w-64">Project</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden lg:table-cell">School</TableHead>
                <TableHead className="text-right">Year</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageItems.map((p) => (
                <TableRow
                  key={p.project_uid}
                  className="cursor-pointer"
                  onClick={() => openProject(p)}
                >
                  <TableCell className="max-w-md">
                    <span className="line-clamp-2 font-medium text-foreground">
                      {p.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground lg:hidden">
                      {p.school}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <CategoryPill category={p.category} />
                  </TableCell>
                  <TableCell className="hidden max-w-48 truncate lg:table-cell">
                    <span className="text-sm text-muted-foreground">{p.school}</span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm tabular-nums text-muted-foreground">
                    {p.year}
                  </TableCell>
                  <TableCell className="text-right">
                    {p.is_winner ? (
                      <Badge className="bg-award-muted text-award-foreground">
                        Winner
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="font-normal">
                        Finalist
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-muted-foreground">
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft data-icon="inline-start" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              Next
              <ChevronRight data-icon="inline-end" />
            </Button>
          </div>
        </div>
      ) : null}

      <ProjectDetailSheet project={active} open={open} onOpenChange={setOpen} />
    </div>
  )
}
