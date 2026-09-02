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

Then open http://localhost:3000. Use the Student/Admin toggle in the header to
switch surfaces.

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

## Deployment

`backend/railway.toml` runs gunicorn with `--timeout 180` (Claude calls exceed
the 30s default) and health-checks `/api/health`. Set the secrets as Railway
variables. On the frontend host, set `IRIS_API_URL` to the Railway URL and
`ADMIN_API_KEY` to the same value as the backend.
