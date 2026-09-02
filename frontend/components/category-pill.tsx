import { cn } from '@/lib/utils'
import { categoryStyle } from '@/lib/categories'

export function CategoryPill({
  category,
  className,
}: {
  category: string
  className?: string
}) {
  const style = categoryStyle(category)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
        style.pill,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden />
      {category}
    </span>
  )
}
