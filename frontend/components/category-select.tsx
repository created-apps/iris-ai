'use client'

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { CATEGORIES } from '@/lib/mock-data'
import { cn } from '@/lib/utils'

type CategorySelectProps = {
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  includeAll?: boolean
  className?: string
  id?: string
}

export function CategorySelect({
  value,
  onValueChange,
  placeholder = 'Select a category',
  includeAll = false,
  className,
  id,
}: CategorySelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onValueChange(v as string)}>
      <SelectTrigger id={id} className={cn('w-full', className)}>
        {/* Base UI renders the raw value by default, which would show the
            literal "all" instead of the option's label. */}
        <SelectValue placeholder={placeholder}>
          {(v: string) => (!v ? placeholder : v === 'all' ? 'All categories' : v)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectGroup>
          {includeAll ? <SelectItem value="all">All categories</SelectItem> : null}
          {CATEGORIES.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
