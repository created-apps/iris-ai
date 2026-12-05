# IRIS AI

An AI tool for Regeneron ISEF submissions, backed by a self-owned archive of
6,749 historical projects (2022–2026, 23 categories, 2,089 award winners).

```
backend/    Flask API + ChromaDB retrieval + Claude
frontend/   Next.js 16 App Router + Tailwind + shadcn/ui
```

## Architecture

```
browser  ──►  Next route handler  ──►  Flask  ──►  ChromaDB (vectors)
              app/api/iris/[...path]              └►  Claude (claude-opus-5)
```

The browser never calls Flask directly. Everything is proxied server-side
through `app/api/iris/[...path]/route.ts`, which keeps `IRIS_API_URL` and
`ADMIN_API_KEY` out of the JS bundle and means there is no CORS to configure.

## Running locally

**1. Ingest the archive** (once — skip if Chroma is already populated):

```bash
cd backend && pip install -r requirements.txt
export CHROMA_API_KEY=ck-... CHROMA_TENANT=... CHROMA_DATABASE=iris-ai
python ingest_chroma.py --csv ~/Downloads/isef_archive.csv
```

**2. Backend:**

```bash
cd backend && cp ../.env.example .env && python app.py
```

**3. Frontend:**

```bash
cd frontend && cp .env.local.example .env.local && pnpm install && pnpm dev
```

Then open http://localhost:3000. Sign in with `ADMIN_PASSWORD` via the Admin
button in the header to reach the admin surfaces.

## Endpoints

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/health` | — | Chroma reachable + doc count |
| `GET /api/stats` | — | Totals and category/year distributions |
| `GET /api/categories` | — | The 23 categories |
| `POST /api/search` | — | Semantic search + metadata filters |
| `GET /api/projects/<uid>` | — | One project |
| `POST /api/feedback` | — | Abstract critique against retrieved winners |
| `GET /api/videos` | — | Presentation guidance (cached per category) |
| `POST /api/admin/login` | — | Exchange the admin password for a session |
| `POST /api/novelty` | admin | Novelty & competitiveness screening |
| `GET /api/admin/projects` | admin | Paginated dataset browser |
| `POST /api/admin/chat` | admin | Archive assistant (tool-calling over the vector DB) |

Admin routes require an `X-Admin-Key` header, attached by the Next proxy only
after it validates the caller's admin session cookie.

## Two things to know

**Scoring is computed, not generated.** Novelty and saturation come from
`score_neighbourhood()` in Python, not from the model — they are geometric
properties of the archive, and a model guessing at them would be neither
reproducible nor defensible. Claude judges technical depth and writes the
verdict. Recency weighting halves every two years, so a crowded 2026 field
scores ~4× the saturation of the same crowd in 2022.

**Admin access is a real gate.** Staff post the `ADMIN_PASSWORD` to
`POST /api/admin/login`; the Flask backend verifies it (constant-time, with a
per-client throttle) and Next issues an HMAC-signed httpOnly cookie. The proxy
refuses any admin path without a valid cookie, so `ADMIN_API_KEY` is never
attached to an unauthenticated request and neither secret reaches the browser.
`useRole()` only decides what the UI offers -- it grants nothing.

**The 2025 award data is missing.** All 1,327 projects from 2025 have
`is_winner` false -- not a result, a gap in the scrape. Any win-rate figure
that includes 2025 understates the truth by roughly 7 points, and every
`winners_only` filter silently drops that year. Worth re-scraping before these
numbers are shown to students.

| Year | Projects | Winners |
|---|---|---|
| 2022 | 1,399 | 501 |
| 2023 | 1,316 | 536 |
| 2024 | 1,342 | 513 |
| 2025 | 1,327 | **0** |
| 2026 | 1,365 | 539 |

## The archive assistant

`/admin/assistant` is a chat surface with four tools over the vector index:
`search_archive`, `get_project_details`, `archive_statistics`, and
`assess_idea_saturation`. The backend runs the whole tool loop per request via
the SDK's `tool_runner`, so there is one HTTP call per question; the response
carries a trace of the lookups, which the UI renders above each answer.

Two guards keep the loop from burning its budget: an identical repeat call is
refused rather than re-run, and grouping by a field a filter has already pinned
to one value pivots to the other field instead of returning a single bucket. If
the iteration ceiling is still reached, one tools-free call turns what was
gathered into an answer rather than showing the user nothing.

## Deployment

`backend/railway.toml` runs gunicorn with `--timeout 180` (Claude calls exceed
the 30s default) and health-checks `/api/health`. Set the secrets as Railway
variables. On the frontend host, set `IRIS_API_URL` to the Railway URL and
`ADMIN_API_KEY` to the same value as the backend.
