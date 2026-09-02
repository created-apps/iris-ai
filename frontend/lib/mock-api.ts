import { PROJECTS, type Project } from '@/lib/mock-data'

// ---------------------------------------------------------------------------
// This module simulates a backend. Every function returns a Promise with a
// small artificial delay so the UI can be built against realistic async
// boundaries. Swapping these for real `fetch` calls later requires no UI
// changes — the component contracts stay identical.
// ---------------------------------------------------------------------------

const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'from',
  'using', 'via', 'that', 'this', 'by', 'as', 'at', 'is', 'are', 'be', 'we',
  'our', 'their', 'its', 'into', 'how', 'do', 'does', 'can', 'could',
])

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t))
}

function delay<T>(value: T, ms: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

/** Lightweight keyword-overlap "semantic" similarity in [0, 1]. */
function similarity(query: string, project: Project): number {
  const q = new Set(tokens(query))
  if (q.size === 0) return 0
  const doc = tokens(`${project.title} ${project.category} ${project.abstract}`)
  const docSet = new Set(doc)
  let hits = 0
  for (const t of q) if (docSet.has(t)) hits += 1
  // Weight title/category matches more heavily.
  const titleTokens = new Set(tokens(`${project.title} ${project.category}`))
  let titleHits = 0
  for (const t of q) if (titleTokens.has(t)) titleHits += 1
  const base = hits / q.size
  const boosted = Math.min(1, base * 0.7 + (titleHits / q.size) * 0.5)
  return boosted
}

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
  let results = [...PROJECTS]

  if (filters.categories && filters.categories.length > 0) {
    results = results.filter((p) => filters.categories!.includes(p.category))
  }
  if (filters.yearRange) {
    const [min, max] = filters.yearRange
    results = results.filter((p) => p.year >= min && p.year <= max)
  }
  if (filters.winnersOnly) {
    results = results.filter((p) => p.is_winner)
  }
  if (filters.hasVideo) {
    results = results.filter((p) => p.video_url !== '')
  }

  const trimmed = query.trim()
  if (trimmed.length > 0) {
    results = results
      .map((p) => ({ ...p, similarity: similarity(trimmed, p) }))
      .filter((p) => (p.similarity ?? 0) > 0.05)
      .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
  } else {
    results = results.sort((a, b) => b.year - a.year)
  }

  return delay(results, 550)
}

// --- Abstract feedback (student) -------------------------------------------

export type Criterion = {
  key: string
  label: string
  score: number // 0–5
  verdict: string
  suggestions: string[]
}

export type FeedbackResult = {
  readiness: number // 0–100
  readinessLabel: 'Needs work' | 'Competitive' | 'Strong'
  criteria: Criterion[]
  benchmarks: Project[]
}

export type FeedbackInput = {
  title: string
  category: string
  abstract: string
}

function clamp5(n: number): number {
  return Math.max(0, Math.min(5, Math.round(n)))
}

export async function getAbstractFeedback(
  input: FeedbackInput,
): Promise<FeedbackResult> {
  const abstract = input.abstract.trim()
  const words = abstract ? abstract.split(/\s+/).length : 0
  const lower = abstract.toLowerCase()

  const hasQuestion = /(whether|investigat|hypothes|we asked|aimed to|sought to|test)/.test(lower)
  const hasMethod = /(method|measured|assay|design|fabricat|trained|sampl|protocol|optimiz)/.test(lower)
  const hasResults = /(\d|%|reduc|increas|achiev|improv|outperform|significant)/.test(lower)
  const hasImpact = /(suggest|enable|scalable|low-cost|access|potential|offers|application)/.test(lower)
  const numberCount = (abstract.match(/\d+(\.\d+)?%?/g) ?? []).length

  const clarity = clamp5(
    2 + (hasQuestion ? 2 : 0) + (words > 60 ? 1 : 0),
  )
  const method = clamp5(
    1.5 + (hasMethod ? 2 : 0) + (words > 90 ? 1 : 0) + (numberCount > 2 ? 0.5 : 0),
  )
  const results = clamp5(
    1 + (hasResults ? 2.5 : 0) + (numberCount > 3 ? 1.5 : numberCount > 0 ? 0.5 : 0),
  )
  const completeness = clamp5(
    1 + (hasQuestion ? 1 : 0) + (hasMethod ? 1 : 0) + (hasResults ? 1 : 0) + (hasImpact ? 1 : 0),
  )
  const positioning = clamp5(
    1.5 + (hasImpact ? 2 : 0) + (words > 120 ? 1 : 0) + (numberCount > 4 ? 0.5 : 0),
  )

  const criteria: Criterion[] = [
    {
      key: 'clarity',
      label: 'Research Question Clarity',
      score: clarity,
      verdict:
        clarity >= 4
          ? 'Your central question is easy to locate and specific.'
          : clarity >= 3
            ? 'The question is present but could be sharpened.'
            : 'The reader has to infer what you are actually asking.',
      suggestions: [
        'State the question or hypothesis explicitly in the first two sentences.',
        'Name the specific variable or outcome you are testing.',
        ...(clarity < 3 ? ['Avoid opening with only background — lead with the gap.'] : []),
      ],
    },
    {
      key: 'method',
      label: 'Methodology Strength',
      score: method,
      verdict:
        method >= 4
          ? 'Methods are concrete and reproducible as described.'
          : method >= 3
            ? 'Methods are outlined but missing key parameters.'
            : 'Methods are too vague to evaluate or reproduce.',
      suggestions: [
        'Specify sample sizes, controls, and how you measured each outcome.',
        'Name instruments, assays, or models rather than describing them generically.',
        ...(method < 3 ? ['Add at least one sentence on your experimental design.'] : []),
      ],
    },
    {
      key: 'results',
      label: 'Results & Scientific Communication',
      score: results,
      verdict:
        results >= 4
          ? 'Quantitative results are reported clearly with direction and magnitude.'
          : results >= 3
            ? 'Results are present but under-quantified.'
            : 'Results are qualitative or missing concrete numbers.',
      suggestions: [
        'Report effect sizes with units and a comparison baseline.',
        'Include at least one statistic that conveys significance or confidence.',
        ...(results < 3 ? ['Replace phrases like "worked well" with measured values.'] : []),
      ],
    },
    {
      key: 'completeness',
      label: 'Completeness',
      score: completeness,
      verdict:
        completeness >= 4
          ? 'All four moves — question, method, result, impact — are present.'
          : 'One or more of question, method, result, or impact is thin or absent.',
      suggestions: [
        'Ensure the abstract closes with the significance of the finding.',
        'Balance the four sections so none dominates the word budget.',
        ...(completeness < 4 ? ['Audit for any missing move and add one sentence for it.'] : []),
      ],
    },
    {
      key: 'positioning',
      label: 'Competitive Positioning',
      score: positioning,
      verdict:
        positioning >= 4
          ? 'The abstract makes a clear case for why the work matters.'
          : positioning >= 3
            ? 'Impact is stated but could be more distinctive.'
            : 'It is unclear how this stands out from prior work.',
      suggestions: [
        'Articulate what a judge could not have read in an existing project.',
        'Tie the outcome to a concrete real-world stakeholder or use.',
        ...(positioning < 3 ? ['End with a forward-looking implication, not a summary.'] : []),
      ],
    },
  ]

  const readiness = Math.round(
    (criteria.reduce((sum, c) => sum + c.score, 0) / (criteria.length * 5)) * 100,
  )
  const readinessLabel: FeedbackResult['readinessLabel'] =
    readiness >= 75 ? 'Strong' : readiness >= 50 ? 'Competitive' : 'Needs work'

  // Benchmarks: winning projects, prefer same category, attach similarity.
  const query = `${input.title} ${input.abstract}`.trim() || input.category
  const benchmarks = PROJECTS.filter((p) => p.is_winner)
    .map((p) => ({
      ...p,
      similarity: Math.min(
        0.98,
        similarity(query, p) * 0.6 +
          (p.category === input.category ? 0.4 : 0.12) +
          0.2,
      ),
    }))
    .sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))
    .slice(0, 3)

  return delay({ readiness, readinessLabel, criteria, benchmarks }, 2000)
}

// --- Novelty & competitiveness (admin) -------------------------------------

export type NoveltyResult = {
  novelty: number
  saturation: number
  technicalDepth: number
  competitiveStrength: number
  verdict: 'Pursue' | 'Pursue with differentiation' | 'Crowded — reconsider'
  rationale: string
  closest: Project[]
}

export type NoveltyInput = {
  idea: string
  category: string
}

const CURRENT_YEAR = 2026

export async function assessNovelty(
  input: NoveltyInput,
): Promise<NoveltyResult> {
  const idea = input.idea.trim()
  const query = `${idea} ${input.category}`

  // Score every project, weighting recent years more heavily.
  const scored = PROJECTS.map((p) => {
    const raw = similarity(query, p)
    const recencyWeight = 1 + Math.max(0, (p.year - (CURRENT_YEAR - 4))) * 0.12
    const categoryBoost = p.category === input.category ? 0.15 : 0
    return {
      ...p,
      similarity: Math.min(0.99, raw * recencyWeight + categoryBoost),
    }
  }).sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0))

  const closest = scored.slice(0, 6)
  const topSim = closest[0]?.similarity ?? 0
  const recentClose = closest.filter(
    (p) => p.year >= CURRENT_YEAR - 1 && (p.similarity ?? 0) > 0.3,
  ).length

  // Saturation: driven by how crowded (and how recent) the closest work is.
  const saturation = Math.round(
    Math.min(100, topSim * 55 + recentClose * 14 + (closest.filter((p) => (p.similarity ?? 0) > 0.25).length) * 4),
  )
  // Novelty is the inverse of saturation, softened.
  const novelty = Math.round(Math.max(4, 100 - saturation * 0.9))

  // Technical depth from linguistic signals in the idea text.
  const words = idea ? idea.split(/\s+/).length : 0
  const numberCount = (idea.match(/\d+(\.\d+)?%?/g) ?? []).length
  const depthHits = (idea.toLowerCase().match(
    /(model|assay|catalyst|neural|sensor|synthes|algorithm|protein|spectr|reactor|dataset|enzyme|nanoparticle|crispr)/g,
  ) ?? []).length
  const technicalDepth = Math.round(
    Math.min(100, 25 + Math.min(30, words) + numberCount * 6 + depthHits * 9),
  )

  const competitiveStrength = Math.round(
    Math.max(5, Math.min(100, novelty * 0.45 + technicalDepth * 0.45 - recentClose * 5)),
  )

  let verdict: NoveltyResult['verdict']
  let rationale: string
  if (saturation >= 65 || recentClose >= 2) {
    verdict = 'Crowded — reconsider'
    rationale =
      'Several closely related projects appear in the archive, including recent entries that judges will remember. Without a sharp new angle this idea is likely to read as incremental.'
  } else if (saturation >= 38 || competitiveStrength < 55) {
    verdict = 'Pursue with differentiation'
    rationale =
      'The space has adjacent prior work but no exact match. Pursue it while carving out a clear methodological or application difference from the closest projects below.'
  } else {
    verdict = 'Pursue'
    rationale =
      'The archive shows little closely competing work, and the described approach has enough technical substance to stand out. This is a promising direction to develop.'
  }

  return delay(
    {
      novelty,
      saturation,
      technicalDepth,
      competitiveStrength,
      verdict,
      rationale,
      closest,
    },
    2000,
  )
}

// --- Video benchmarks -------------------------------------------------------

export async function getProjectsWithVideo(category?: string): Promise<Project[]> {
  let results = PROJECTS.filter((p) => p.video_url !== '')
  if (category && category !== 'all') {
    results = results.filter((p) => p.category === category)
  }
  return delay(results.sort((a, b) => b.year - a.year), 400)
}
