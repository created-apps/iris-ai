import { Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'

export function WinnerBadge({
  className,
  awards,
}: {
  className?: string
  /** Number of awards; shown only when a project took more than one. */
  awards?: number
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-award px-2 py-0.5 text-xs font-semibold text-award-foreground',
        className,
      )}
    >
      <Trophy className="size-3" />
      {awards && awards > 1 ? `Winner · ${awards} awards` : 'Winner'}
    </span>
  )
}
