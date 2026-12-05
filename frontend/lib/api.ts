import type { Project } from '@/lib/mock-data'

// ---------------------------------------------------------------------------
// Real API client for the Flask backend.
//
// Every call goes to /api/iris/* -- a Next route handler that forwards to
// Flask server-side. Nothing here talks to the backend directly, which keeps
// the backend URL and the admin key out of the browser bundle and sidesteps
// CORS entirely.
//
// The exported function signatures match the old mock-api module exactly, so
// components did not need to change shape -- only their import path.
// ---------------------------------------------------------------------------

const BASE = '/api/iris'

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  })

  if (!res.ok) {
    // The backend reports failures as {error, detail}; fall back to the status.
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = body.detail || body.error || detail
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(detail, res.status)
  }

  return res.json() as Promise<T>
}

const post = <T,>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) })

// --- Search -----------------------------------------------------------------

export type ProjectFilters = {
  categories?: string[]
  yearRange?: [number, number]
  winnersOnly?: boolean
  hasVideo?: boolean
}

export async function searchProjects(
  query: string,
  filters: ProjectFilters = {},
): Promise<Project[]> {
  const { results } = await post<{ results: Project[] }>('/search', {
    query,
    limit: 48,
    category: filters.categories?.length ? filters.categories : undefined,
    year_min: filters.yearRange?.[0],
    year_max: filters.yearRange?.[1],
    winners_only: filters.winnersOnly || undefined,
    has_video: filters.hasVideo || undefined,
  })
  return results
}

export async function getProject(uid: string): Promise<Project> {
  return request<Project>(`/projects/${encodeURIComponent(uid)}`)
}

// --- Archive stats ----------------------------------------------------------

export type ArchiveStats = {
  totalProjects: number
  awardWinners: number
  categories: number
  yearsLabel: string
  withVideo: number
  byCategory: [string, number][]
  byYear: { year: number; count: number }[]
}

export async function getArchiveStats(): Promise<ArchiveStats> {
  const s = await request<{
    total_projects: number
    total_winners: number
    total_categories: number
    year_min: number
    year_max: number
    with_video: number
    by_category: { category: string; count: number }[]
    by_year: { year: number; count: number }[]
  }>('/stats')

  return {
    totalProjects: s.total_projects,
    awardWinners: s.total_winners,
    categories: s.total_categories,
    // en dash, matching the original static label
    yearsLabel: `${s.year_min}–${s.year_max}`,
    withVideo: s.with_video,
    // Preserve the backend's ordering: by_category arrives sorted by count.
    byCategory: s.by_category.map((c) => [c.category, c.count] as [string, number]),
    byYear: s.by_year,
  }
}

// --- Abstract feedback (student) -------------------------------------------

export type Criterion = {
  key: string
  label: string
  score: number // 0-5
  verdict: string
  suggestions: string[]
}

export type FeedbackResult = {
  readiness: number // 0-100
  readinessLabel: 'Needs work' | 'Competitive' | 'Strong'
  summary: string
  criteria: Criterion[]
  benchmarks: Project[]
}

export type FeedbackInput = {
  title: string
  category: string
  abstract: string
}

/** The model returns a free-text label; pin it to the three the UI renders. */
function normaliseReadiness(label: string, score: number): FeedbackResult['readinessLabel'] {
  const l = label.toLowerCase()
  if (l.includes('strong')) return 'Strong'
  if (l.includes('competitive')) return 'Competitive'
  if (l.includes('needs')) return 'Needs work'
  return score >= 75 ? 'Strong' : score >= 50 ? 'Competitive' : 'Needs work'
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export async function getAbstractFeedback(
  input: FeedbackInput,
): Promise<FeedbackResult> {
  const data = await post<{
    feedback: {
      readiness: number
      readiness_label: string
      summary: string
      criteria: { name: string; score: number; verdict: string; suggestions: string[] }[]
    }
    benchmarks: Project[]
  }>('/feedback', {
    title: input.title,
    category: input.category === 'all' ? undefined : input.category,
    abstract: input.abstract,
  })

  const f = data.feedback
  return {
    readiness: f.readiness,
    readinessLabel: normaliseReadiness(f.readiness_label, f.readiness),
    summary: f.summary,
    criteria: f.criteria.map((c) => ({
      key: slug(c.name),
      label: c.name,
      score: c.score,
      verdict: c.verdict,
      suggestions: c.suggestions,
    })),
    benchmarks: data.benchmarks,
  }
}

// --- Novelty & competitiveness (admin) -------------------------------------

/** A full project record plus the recency flag the results table marks rows with. */
export type ClosestProject = Project & { is_recent: boolean }

export type NoveltyResult = {
  novelty: number
  saturation: number
  technicalDepth: number
  competitiveStrength: number
  verdict: 'Pursue' | 'Pursue with differentiation' | 'Crowded — reconsider'
  rationale: string
  differentiators: string[]
  closest: ClosestProject[]
  weightingNote: string
}

export type NoveltyInput = {
  idea: string
  category: string
}

/** The model writes an ASCII hyphen; the UI's union type uses an em dash. */
function normaliseVerdict(v: string): NoveltyResult['verdict'] {
  const l = v.toLowerCase()
  if (l.startsWith('crowded')) return 'Crowded — reconsider'
  if (l.includes('differentiation')) return 'Pursue with differentiation'
  return 'Pursue'
}

export async function assessNovelty(input: NoveltyInput): Promise<NoveltyResult> {
  const data = await post<{
    scores: {
      novelty: number
      saturation: number
      technical_depth: number
      competitive_strength: number
    }
    verdict: string
    rationale: string
    differentiators: string[]
    closest_projects: ClosestProject[]
    weighting_note: string
  }>('/novelty', {
    idea: input.idea,
    category: input.category === 'all' ? undefined : input.category,
  })

  return {
    novelty: data.scores.novelty,
    saturation: data.scores.saturation,
    technicalDepth: data.scores.technical_depth,
    competitiveStrength: data.scores.competitive_strength,
    verdict: normaliseVerdict(data.verdict),
    rationale: data.rationale,
    differentiators: data.differentiators,
    closest: data.closest_projects,
    weightingNote: data.weighting_note,
  }
}

// --- Video & presentation benchmarking -------------------------------------

/**
 * Listing videos does not need the model, so this hits the plain search
 * endpoint. The narrative guidance is a separate, cached call below.
 */
export async function getProjectsWithVideo(category?: string): Promise<Project[]> {
  const { results } = await post<{ results: Project[] }>('/search', {
    query: '',
    limit: 48,
    has_video: true,
    category: category && category !== 'all' ? [category] : undefined,
  })
  return results
}

export type PresentationGuidance = {
  structure: string[]
  technicalDepth: string[]
  visualClarity: string[]
  ninetySecondCut: string[]
}

export async function getPresentationGuidance(
  category?: string,
): Promise<PresentationGuidance> {
  const qs = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : ''
  const data = await request<{
    guidance: {
      structure: string[]
      technical_depth: string[]
      visual_clarity: string[]
      ninety_second_cut: string[]
    }
  }>(`/videos${qs}`)

  return {
    structure: data.guidance.structure,
    technicalDepth: data.guidance.technical_depth,
    visualClarity: data.guidance.visual_clarity,
    ninetySecondCut: data.guidance.ninety_second_cut,
  }
}

// --- Admin dataset browser --------------------------------------------------

export type ArchivePage = {
  results: Project[]
  total: number
  winners: number
  withVideo: number
  page: number
  perPage: number
  pages: number
}

export async function fetchArchive(params: {
  q?: string
  category?: string
  year?: number
  winnersOnly?: boolean
  hasVideo?: boolean
  sort?: string
  order?: 'asc' | 'desc'
  page?: number
  perPage?: number
}): Promise<ArchivePage> {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.category && params.category !== 'all') qs.set('category', params.category)
  if (params.year) qs.set('year', String(params.year))
  if (params.winnersOnly) qs.set('winners_only', 'true')
  if (params.hasVideo) qs.set('has_video', 'true')
  qs.set('sort', params.sort ?? 'year')
  qs.set('order', params.order ?? 'desc')
  qs.set('page', String(params.page ?? 1))
  qs.set('per_page', String(params.perPage ?? 25))

  const data = await request<{
    results: Project[]
    total: number
    winners: number
    with_video: number
    page: number
    per_page: number
    pages: number
  }>(`/admin/projects?${qs.toString()}`)

  return {
    results: data.results,
    total: data.total,
    winners: data.winners,
    withVideo: data.with_video,
    page: data.page,
    perPage: data.per_page,
    pages: data.pages,
  }
}

// --- Archive assistant (admin) ---------------------------------------------

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

/** One archive lookup the model made while answering. */
export type ToolCall = {
  tool: string
  params: Record<string, string | number | boolean>
}

export type ChatReply = {
  reply: string
  toolCalls: ToolCall[]
  stopReason: string | null
  error?: string
}

/**
 * Send the whole thread; the backend runs the tool loop and returns the final
 * answer plus a trace of which archive lookups backed it.
 */
export async function askArchive(messages: ChatMessage[]): Promise<ChatReply> {
  const data = await request<{
    reply?: string
    tool_calls?: ToolCall[]
    stop_reason?: string | null
    error?: string
  }>('/admin/chat', {
    method: 'POST',
    body: JSON.stringify({ messages }),
  })

  return {
    reply: data.reply ?? '',
    toolCalls: data.tool_calls ?? [],
    stopReason: data.stop_reason ?? null,
    error: data.error,
  }
}

export { ApiError }
