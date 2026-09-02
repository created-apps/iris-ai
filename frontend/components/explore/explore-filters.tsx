'use client'

import { X } from 'lucide-react'
import { CATEGORIES, YEARS } from '@/lib/mock-data'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { categoryStyle } from '@/lib/categories'
import { cn } from '@/lib/utils'

export type Filters = {
  categories: string[]
  years: number[]
  winnersOnly: boolean
  hasVideo: boolean
}

export const EMPTY_FILTERS: Filters = {
  categories: [],
  years: [],
  winnersOnly: false,
  hasVideo: false,
}

type ExploreFiltersProps = {
  filters: Filters
  onChange: (filters: Filters) => void
}

export function ExploreFilters({ filters, onChange }: ExploreFiltersProps) {
  const activeCount =
    filters.categories.length +
    filters.years.length +
    (filters.winnersOnly ? 1 : 0) +
    (filters.hasVideo ? 1 : 0)

  function toggleCategory(c: string) {
    const next = filters.categories.includes(c)
      ? filters.categories.filter((x) => x !== c)
      : [...filters.categories, c]
    onChange({ ...filters, categories: next })
  }

  function toggleYear(y: number) {
    const next = filters.years.includes(y)
      ? filters.years.filter((x) => x !== y)
      : [...filters.years, y]
    onChange({ ...filters, years: next })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg font-semibold">Filters</h2>
        {activeCount > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(EMPTY_FILTERS)}
          >
            <X data-icon="inline-start" />
            Clear ({activeCount})
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
          <Label htmlFor="winners-only" className="cursor-pointer text-sm font-normal">
            Award winners only
          </Label>
          <Switch
            id="winners-only"
            checked={filters.winnersOnly}
            onCheckedChange={(v) => onChange({ ...filters, winnersOnly: v })}
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
          <Label htmlFor="has-video" className="cursor-pointer text-sm font-normal">
            Has presentation video
          </Label>
          <Switch
            id="has-video"
            checked={filters.hasVideo}
            onCheckedChange={(v) => onChange({ ...filters, hasVideo: v })}
          />
        </div>
      </div>

      <Separator />

      <div className="flex flex-col gap-3">
        <span className="text-sm font-medium">Year</span>
        <div className="flex flex-wrap gap-2">
          {YEARS.map((y) => {
            const active = filters.years.includes(y)
            return (
              <button
                key={y}
                type="button"
                onClick={() => toggleYear(y)}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm tabular-nums transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:border-ring hover:text-foreground',
                )}
              >
                {y}
              </button>
            )
          })}
        </div>
      </div>

      <Separator />

      <div className="flex flex-col gap-3">
        <span className="text-sm font-medium">Category</span>
        <ScrollArea className="h-72 pr-3">
          <div className="flex flex-col gap-1">
            {CATEGORIES.map((c) => {
              const checked = filters.categories.includes(c)
              return (
                <label
                  key={c}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleCategory(c)}
                  />
                  <span
                    className={cn('size-2 shrink-0 rounded-full', categoryStyle(c).dot)}
                    aria-hidden
                  />
                  <span className="leading-snug">{c}</span>
                </label>
              )
            })}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}
