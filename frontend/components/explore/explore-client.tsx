'use client'

import * as React from 'react'
import useSWR from 'swr'
import { Search, SlidersHorizontal, ArrowUpDown } from 'lucide-react'

import { searchProjects } from '@/lib/api'
import type { Project } from '@/lib/mock-data'
import { Button } from '@/components/ui/button'
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
} from '@/components/ui/input-group'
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
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty'
import { ProjectCard } from '@/components/project-card'
import { ProjectDetailSheet } from '@/components/project-detail-sheet'
import {
  ExploreFilters,
  EMPTY_FILTERS,
  type Filters,
} from '@/components/explore/explore-filters'

type SortKey = 'relevance' | 'year-desc' | 'year-asc' | 'prize-desc'

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = React.useState(value)
  React.useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return debounced
}

export function ExploreClient() {
  const [query, setQuery] = React.useState('')
  const [filters, setFilters] = React.useState<Filters>(EMPTY_FILTERS)
  const [sort, setSort] = React.useState<SortKey>('relevance')
  const [active, setActive] = React.useState<Project | null>(null)
  const [open, setOpen] = React.useState(false)

  const debouncedQuery = useDebounced(query, 300)

  // The mock API handles category + winner + video filtering and relevance
  // ranking. Year filtering (multi-select) is applied client-side.
  const swrKey = React.useMemo(
    () => ({
      q: debouncedQuery,
      categories: filters.categories,
      winnersOnly: filters.winnersOnly,
      hasVideo: filters.hasVideo,
    }),
    [debouncedQuery, filters.categories, filters.winnersOnly, filters.hasVideo],
  )

  const { data, isLoading } = useSWR(
    ['explore', swrKey],
    () =>
      searchProjects(swrKey.q, {
        categories: swrKey.categories,
        winnersOnly: swrKey.winnersOnly,
        hasVideo: swrKey.hasVideo,
      }),
    { keepPreviousData: true },
  )

  const results = React.useMemo(() => {
    let list = data ?? []
    if (filters.years.length > 0) {
      list = list.filter((p) => filters.years.includes(p.year))
    }
    const sorted = [...list]
    switch (sort) {
      case 'year-desc':
        sorted.sort((a, b) => b.year - a.year)
        break
      case 'year-asc':
        sorted.sort((a, b) => a.year - b.year)
        break
      case 'prize-desc':
        sorted.sort((a, b) => b.total_cash_prize - a.total_cash_prize)
        break
      default:
        break // API already sorts by relevance/recency
    }
    return sorted
  }, [data, filters.years, sort])

  const hasSearch = debouncedQuery.trim().length > 0
  const activeFilterCount =
    filters.categories.length +
    filters.years.length +
    (filters.winnersOnly ? 1 : 0) +
    (filters.hasVideo ? 1 : 0)

  function openProject(p: Project) {
    setActive(p)
    setOpen(true)
  }

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <ExploreFilters filters={filters} onChange={setFilters} />
        </div>
      </aside>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <InputGroup className="h-10 flex-1">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Search 6,749 projects by topic, method, or keyword…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </InputGroup>

          <div className="flex items-center gap-2">
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger className="h-10 w-full sm:w-44" size="default">
                <ArrowUpDown className="text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="relevance">Relevance</SelectItem>
                  <SelectItem value="year-desc">Newest first</SelectItem>
                  <SelectItem value="year-asc">Oldest first</SelectItem>
                  <SelectItem value="prize-desc">Highest prize</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>

            {/* Mobile filter trigger */}
            <Sheet>
              <SheetTrigger
                render={
                  <Button variant="outline" className="h-10 lg:hidden" />
                }
              >
                <SlidersHorizontal data-icon="inline-start" />
                Filters
                {activeFilterCount > 0 ? (
                  <Badge variant="secondary" className="ml-1">
                    {activeFilterCount}
                  </Badge>
                ) : null}
              </SheetTrigger>
              <SheetContent side="left" className="w-80 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="font-serif">Filters</SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-6">
                  <ExploreFilters filters={filters} onChange={setFilters} />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {isLoading
              ? 'Searching…'
              : `${results.length} ${results.length === 1 ? 'project' : 'projects'}`}
            {hasSearch ? (
              <>
                {' '}
                for <span className="font-medium text-foreground">“{debouncedQuery}”</span>
              </>
            ) : null}
          </span>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-3 rounded-xl border p-5">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="mt-3 h-4 w-1/2" />
              </div>
            ))}
          </div>
        ) : results.length === 0 ? (
          <Empty className="min-h-80 border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Search />
              </EmptyMedia>
              <EmptyTitle className="font-serif">No projects found</EmptyTitle>
              <EmptyDescription>
                Try a broader keyword or clear some filters to widen your search.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((p) => (
              <ProjectCard
                key={p.project_uid}
                project={p}
                onOpen={openProject}
                showSimilarity={hasSearch && sort === 'relevance'}
              />
            ))}
          </div>
        )}
      </div>

      <ProjectDetailSheet project={active} open={open} onOpenChange={setOpen} />
    </div>
  )
}
