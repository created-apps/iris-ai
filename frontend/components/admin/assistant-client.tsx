'use client'

import * as React from 'react'
import { Bot, CornerDownLeft, Search, Wrench, User, RotateCcw } from 'lucide-react'

import { askArchive, ApiError, type ChatMessage, type ToolCall } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Spinner } from '@/components/ui/spinner'

// ---------------------------------------------------------------------------
// The archive assistant.
//
// The whole thread is posted on every turn and the backend runs the tool loop
// to completion, so there is one request per question -- no streaming and no
// client-side tool handling. What comes back is the final answer plus a trace
// of the archive lookups behind it, which is rendered above the answer so
// staff can see what the claim rests on rather than taking it on faith.
// ---------------------------------------------------------------------------

type Turn = ChatMessage & { toolCalls?: ToolCall[] }

const SUGGESTIONS = [
  'Which categories have grown fastest since 2022?',
  'Is a microplastics-degrading enzyme project still a fresh idea?',
  'Find 2026 winners that used transformer models on medical imaging.',
  'How many award winners are in Biomedical Engineering?',
]

const TOOL_LABELS: Record<string, string> = {
  search_archive: 'Searched the archive',
  get_project_details: 'Opened a project',
  archive_statistics: 'Counted the archive',
  assess_idea_saturation: 'Scored idea saturation',
}

function ToolTrace({ calls }: { calls: ToolCall[] }) {
  if (!calls.length) return null

  return (
    <div className="mb-3 flex flex-col gap-1.5">
      {calls.map((call, i) => (
        <div
          key={i}
          className="flex flex-wrap items-center gap-2 rounded-md border border-dashed border-border bg-muted/40 px-2.5 py-1.5 text-xs"
        >
          {call.tool === 'search_archive' ? (
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <Wrench className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <span className="font-medium text-foreground">
            {TOOL_LABELS[call.tool] ?? call.tool}
          </span>
          {Object.entries(call.params).map(([k, v]) => (
            <code key={k} className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {k}={String(v)}
            </code>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Light markdown: paragraphs, bullets, and **bold** runs. */
function Answer({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter(Boolean)

  // **bold**, *italic* (project titles come back italicised), and `code`.
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g).map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={i} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        )
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return <em key={i}>{part.slice(1, -1)}</em>
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
            {part.slice(1, -1)}
          </code>
        )
      }
      return <React.Fragment key={i}>{part}</React.Fragment>
    })

  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed">
      {blocks.map((block, bi) => {
        const lines = block.split('\n')

        // Markdown table: a pipe row, a |---|---| separator, then body rows.
        if (lines.length >= 2 && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[1]) && lines[0].includes('|')) {
          const cells = (row: string) =>
            row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim())
          const head = cells(lines[0])
          const body = lines.slice(2).filter((l) => l.includes('|')).map(cells)

          return (
            <div key={bi} className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {head.map((h, i) => (
                      <th
                        key={i}
                        className={cn(
                          'px-3 py-2 font-medium text-muted-foreground',
                          i === 0 ? 'text-left' : 'text-right',
                        )}
                      >
                        {inline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((row, ri) => (
                    <tr key={ri} className="border-b border-border/50 last:border-0">
                      {row.map((c, ci) => (
                        <td
                          key={ci}
                          className={cn(
                            'px-3 py-2',
                            ci === 0
                              ? 'text-left font-medium'
                              : 'text-right font-mono tabular-nums',
                          )}
                        >
                          {inline(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }

        // A block often opens with a lead-in line and then turns into bullets
        // ("What the numbers show:" followed by items), so split at the first
        // bullet rather than requiring the whole block to be a list.
        const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/
        const firstBullet = lines.findIndex((l) => BULLET.test(l))
        const items = firstBullet === -1 ? [] : lines.slice(firstBullet).filter((l) => BULLET.test(l))
        const lead = (firstBullet === -1 ? lines : lines.slice(0, firstBullet)).join(' ').trim()

        return (
          <div key={bi} className="flex flex-col gap-2">
            {lead && <p>{inline(lead)}</p>}
            {items.length > 0 && (
              <ul className="flex flex-col gap-1.5 pl-1">
                {items.map((l, li) => (
                  <li key={li} className="flex items-start gap-2">
                    <span className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                    <span>{inline(l.replace(BULLET, ''))}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Bubble({ turn }: { turn: Turn }) {
  const mine = turn.role === 'user'

  return (
    <div className={cn('flex gap-3', mine && 'flex-row-reverse')}>
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-lg',
          mine ? 'bg-secondary text-secondary-foreground' : 'bg-primary text-primary-foreground',
        )}
        aria-hidden
      >
        {mine ? <User className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div className={cn('max-w-[46rem] min-w-0', mine && 'text-right')}>
        {!mine && <ToolTrace calls={turn.toolCalls ?? []} />}
        <div
          className={cn(
            'inline-block rounded-lg px-4 py-3 text-left',
            mine
              ? 'bg-secondary text-secondary-foreground'
              : 'border border-border bg-card text-card-foreground',
          )}
        >
          {mine ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{turn.content}</p>
          ) : (
            <Answer text={turn.content} />
          )}
        </div>
      </div>
    </div>
  )
}

export function AssistantClient() {
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [draft, setDraft] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const bottom = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns, busy])

  const send = React.useCallback(
    async (question: string) => {
      const text = question.trim()
      if (!text || busy) return

      const next: Turn[] = [...turns, { role: 'user', content: text }]
      setTurns(next)
      setDraft('')
      setError(null)
      setBusy(true)

      try {
        // Strip the trace before replaying history -- the backend only wants
        // role/content, and the tool results are already reflected in the text.
        const res = await askArchive(next.map(({ role, content }) => ({ role, content })))
        if (res.error) setError(res.error)
        setTurns([
          ...next,
          { role: 'assistant', content: res.reply, toolCalls: res.toolCalls },
        ])
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.status === 401
              ? 'Your admin session expired. Sign in again from the header.'
              : err.message
            : 'Could not reach the assistant.'
        setError(msg)
        setTurns(next)
      } finally {
        setBusy(false)
      }
    },
    [busy, turns],
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="min-h-[18rem] rounded-lg border border-border bg-background/40 p-5">
        {turns.length === 0 ? (
          <div className="flex flex-col items-start gap-4 py-6">
            <div className="flex flex-col gap-1">
              <h3 className="font-serif text-lg font-semibold">
                Ask anything about the archive
              </h3>
              <p className="max-w-prose text-sm text-muted-foreground">
                The assistant searches the 6,749-project vector index, reads
                individual records, counts distributions, and scores how
                crowded an idea already is. Every lookup it makes is shown
                above the answer.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <Button
                  key={s}
                  variant="outline"
                  size="sm"
                  className="h-auto whitespace-normal py-1.5 text-left"
                  onClick={() => send(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {turns.map((t, i) => (
              <Bubble key={i} turn={t} />
            ))}
            {busy && (
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Bot className="size-4" aria-hidden />
                </span>
                <Spinner className="size-4" />
                Searching the archive…
              </div>
            )}
            <div ref={bottom} />
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Base UI's button primitive forces type="button", so there is no
            // implicit form submit to rely on -- wire Enter by hand.
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send(draft)
            }
          }}
          placeholder="e.g. Which 2026 Energy projects used perovskite cells, and did any win?"
          rows={3}
          disabled={busy}
          className="resize-none"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Enter to send · Shift+Enter for a new line
          </p>
          <div className="flex items-center gap-2">
            {turns.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setTurns([])
                  setError(null)
                }}
              >
                <RotateCcw className="size-4" aria-hidden />
                New thread
              </Button>
            )}
            <Button size="sm" disabled={busy || !draft.trim()} onClick={() => void send(draft)}>
              {busy ? <Spinner className="size-4" /> : <CornerDownLeft className="size-4" aria-hidden />}
              Ask
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline" className="font-mono text-[11px]">
          4 archive tools
        </Badge>
        <span>
          Answers are grounded in retrieved records. Saturation and novelty
          figures come from the same scoring used by the Novelty screen.
        </span>
      </div>
    </div>
  )
}
