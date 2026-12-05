"""
IRIS AI -- Flask backend.

A single-file API over the ISEF historical archive (6,749 projects, 2022-2026)
stored in ChromaDB, with Claude doing the qualitative work.

    Student : abstract feedback, project search, presentation benchmarking
    Admin   : novelty/competitiveness screening, raw dataset browsing

Run:
    export ANTHROPIC_API_KEY=sk-ant-...
    export CHROMA_API_KEY=ck-...  CHROMA_TENANT=...  CHROMA_DATABASE=iris-ai
    export ADMIN_API_KEY=<any shared secret for the admin routes>
    python app.py

Ingest the archive first with ingest_chroma.py.
"""

from __future__ import annotations

import functools
import json
import os
import secrets
import threading
import time
from typing import Any

import anthropic
import chromadb
from anthropic import beta_tool
from dotenv import load_dotenv
from chromadb.utils import embedding_functions
from flask import Flask, jsonify, request
from flask_cors import CORS
from pydantic import BaseModel, Field

# Load .env before anything reads os.environ. Without this, `python app.py`
# silently ignores the .env file sitting next to it.
load_dotenv()

# ---------------------------------------------------------------------------
# config
# ---------------------------------------------------------------------------

MODEL = "claude-opus-5"
# The archive assistant runs on the current Opus. Its effort is set explicitly
# because claude-opus-5-5 defaults to "medium", unlike earlier Opus models.
CHAT_MODEL = "claude-opus-5-5"
CHAT_MAX_ITERATIONS = 16   # bounds tool-loop cost on a runaway question
CHAT_MAX_TURNS = 20        # conversation turns accepted from the client
COLLECTION_NAME = os.environ.get("CHROMA_COLLECTION", "isef_projects")
ADMIN_API_KEY = os.environ.get("ADMIN_API_KEY")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD")
CURRENT_YEAR = 2026          # newest competition year in the archive
# Chroma Cloud caps a single Get at 300 items; paging above it returns a
# quota error rather than a short page, so this is a hard ceiling, not a hint.
CHROMA_PAGE = 300
RECENT_CUTOFF = 2025         # "recent" == this year or later, for UI markers

CATEGORIES = [
    "Animal Sciences", "Behavioral and Social Sciences", "Biochemistry",
    "Biomedical and Health Sciences", "Biomedical Engineering",
    "Cellular and Molecular Biology", "Chemistry",
    "Computational Biology and Bioinformatics", "Earth and Environmental Sciences",
    "Embedded Systems", "Energy: Sustainable Materials and Design",
    "Engineering Technology: Statics & Dynamics", "Environmental Engineering",
    "Materials Science", "Mathematics", "Microbiology", "Physics and Astronomy",
    "Plant Sciences", "Robotics and Intelligent Machines", "Software Design",
    "Systems Software", "Technology Enhances the Arts",
    "Translational Medical Science",
]

app = Flask(__name__)
CORS(app)

_collection = None
_catalog: list[dict] | None = None      # cached metadata for the admin table
_guidance_cache: dict[str, dict] = {}   # per-category presentation guidance


# ---------------------------------------------------------------------------
# clients
# ---------------------------------------------------------------------------

def get_collection():
    """Lazily connect to Chroma. Must match ingest_chroma.py's embedder."""
    global _collection
    if _collection is not None:
        return _collection

    mode = os.environ.get("CHROMA_CLIENT", "cloud")
    if mode == "cloud":
        client = chromadb.CloudClient(
            api_key=os.environ["CHROMA_API_KEY"],
            tenant=os.environ["CHROMA_TENANT"],
            database=os.environ["CHROMA_DATABASE"],
        )
    elif mode == "http":
        client = chromadb.HttpClient(
            host=os.environ.get("CHROMA_HOST", "localhost"),
            port=int(os.environ.get("CHROMA_PORT", 8000)),
        )
    else:
        client = chromadb.PersistentClient(path=os.environ.get("CHROMA_PATH", "./chroma_db"))

    if os.environ.get("EMBEDDER") == "openai":
        ef = embedding_functions.OpenAIEmbeddingFunction(
            api_key=os.environ["OPENAI_API_KEY"], model_name="text-embedding-3-small"
        )
    else:
        ef = embedding_functions.DefaultEmbeddingFunction()

    _collection = client.get_collection(name=COLLECTION_NAME, embedding_function=ef)
    return _collection


# Brotli is declined deliberately. httpx2 calls the Brotli decompressor with
# an `output_buffer_limit` keyword that the widely installed Brotli 1.1.0 build
# (Anaconda's among them) does not accept, so every compressed response dies as
# an APIConnectionError. gzip costs a few KB on JSON and always works.
claude = anthropic.Anthropic(default_headers={"Accept-Encoding": "gzip, deflate"})


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------

def admin_required(fn):
    """Admin routes are gated on a shared secret sent as X-Admin-Key."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        if not ADMIN_API_KEY:
            return jsonify(error="ADMIN_API_KEY is not configured on the server"), 500
        if request.headers.get("X-Admin-Key") != ADMIN_API_KEY:
            return jsonify(error="Not authorized"), 403
        return fn(*args, **kwargs)
    return wrapper


def build_where(filters: dict) -> dict | None:
    """
    Translate request filters into a Chroma `where` clause.
    Chroma rejects $and with fewer than two operands, so unwrap singletons.
    """
    clauses: list[dict] = []
    if filters.get("category"):
        cats = filters["category"]
        cats = cats if isinstance(cats, list) else [cats]
        clauses.append({"category": {"$in": cats}})
    if filters.get("year_min"):
        clauses.append({"year": {"$gte": int(filters["year_min"])}})
    if filters.get("year_max"):
        clauses.append({"year": {"$lte": int(filters["year_max"])}})
    if filters.get("winners_only"):
        clauses.append({"is_winner": {"$eq": True}})
    if filters.get("has_video"):
        clauses.append({"has_video": {"$eq": True}})
    if filters.get("country"):
        clauses.append({"country": {"$eq": filters["country"]}})

    if not clauses:
        return None
    return clauses[0] if len(clauses) == 1 else {"$and": clauses}


def to_project(meta: dict, document: str | None = None, distance: float | None = None) -> dict:
    """Shape a Chroma record into the JSON the frontend expects."""
    out = dict(meta)
    if document is not None:
        # strip the "Title: ... Category: ... Year: ...\n\n" header we embedded
        out["abstract"] = document.split("\n\n", 1)[-1] if "\n\n" in document else document
    if distance is not None:
        # cosine distance -> similarity, clamped because floats drift past the bounds
        out["similarity"] = round(max(0.0, min(1.0, 1.0 - distance)), 4)
    return out


def semantic_search(query: str, n_results: int, filters: dict) -> list[dict]:
    res = get_collection().query(
        query_texts=[query],
        n_results=n_results,
        where=build_where(filters),
        include=["documents", "metadatas", "distances"],
    )
    if not res["ids"] or not res["ids"][0]:
        return []
    return [
        to_project(m, d, dist)
        for m, d, dist in zip(res["metadatas"][0], res["documents"][0], res["distances"][0])
    ]


def get_catalog() -> list[dict]:
    """All metadata, loaded once. Backs the admin table's sorting and paging."""
    global _catalog
    if _catalog is not None:
        return _catalog

    coll, rows, offset = get_collection(), [], 0
    while True:
        page = coll.get(limit=CHROMA_PAGE, offset=offset, include=["metadatas"])
        if not page["ids"]:
            break
        rows.extend(page["metadatas"])
        offset += CHROMA_PAGE
    _catalog = rows
    return _catalog


# ---------------------------------------------------------------------------
# scoring -- deterministic parts of the novelty assessment
# ---------------------------------------------------------------------------

def score_neighbourhood(neighbours: list[dict]) -> dict:
    """
    Turn the retrieved neighbours into novelty and saturation numbers.

    These are computed here rather than asked of the model: they are properties
    of the archive, and a language model guessing at them would be neither
    reproducible nor defensible. Claude judges technical depth and writes the
    verdict; the geometry stays in Python.

    Recency weighting comes from the `recency_weight` stored at ingest time
    (halves every two years), so a crowded field of 2026 projects registers as
    far more saturated than the same crowd in 2022.
    """
    if not neighbours:
        return {"novelty": 100, "saturation": 0, "closest_similarity": 0.0,
                "winner_density": 0.0, "recent_share": 0.0}

    ranked = sorted(neighbours, key=lambda p: p["similarity"], reverse=True)
    top = ranked[:25]

    # Saturation is about *density of close work*, not average similarity: a
    # mean over the whole neighbourhood is dragged to zero by the distant tail
    # and reports a crowded field as empty. Count how many genuinely similar
    # projects exist, weighted by recency, and treat ~8 recent ones as full.
    NEAR = 0.55        # below this, two abstracts are merely same-domain
    SATURATED_AT = 8.0
    weighted_near = sum(p["recency_weight"] for p in top if p["similarity"] >= NEAR)
    saturation = round(min(1.0, weighted_near / SATURATED_AT) * 100)

    closest = ranked[0]["similarity"]
    novelty = round(max(0.0, min(1.0, (0.90 - closest) / 0.40)) * 100)

    winner_density = sum(1 for p in top if p.get("is_winner")) / len(top)
    recent_share = sum(1 for p in top if p["year"] >= RECENT_CUTOFF) / len(top)

    return {
        "novelty": novelty,
        "saturation": saturation,
        "closest_similarity": round(closest, 4),
        "winner_density": round(winner_density, 3),
        "recent_share": round(recent_share, 3),
    }


def format_benchmarks(projects: list[dict], limit: int = 6) -> str:
    """Compact rendering of retrieved projects for the model's context."""
    lines = []
    for i, p in enumerate(projects[:limit], 1):
        award = p.get("award_names") or ("Winner" if p.get("is_winner") else "No award")
        lines.append(
            f"[{i}] {p.get('title')}\n"
            f"    {p.get('year')} | {p.get('category')} | {award} "
            f"| similarity {p.get('similarity', 0):.0%}\n"
            f"    {p.get('abstract', '')[:900]}"
        )
    return "\n\n".join(lines)


# ---------------------------------------------------------------------------
# structured output schemas
# ---------------------------------------------------------------------------

class Criterion(BaseModel):
    name: str
    score: int = Field(ge=0, le=5)
    verdict: str = Field(description="One sentence on how the abstract performs here.")
    suggestions: list[str] = Field(description="Two or three specific, actionable fixes.")


class AbstractFeedback(BaseModel):
    readiness: int = Field(ge=0, le=100, description="Overall submission readiness.")
    readiness_label: str = Field(description="One of: Needs work, Competitive, Strong.")
    summary: str = Field(description="Two sentences on the abstract's overall standing.")
    criteria: list[Criterion] = Field(
        description=(
            "Exactly five, in order: Research Question Clarity, Methodology Strength, "
            "Results & Scientific Communication, Completeness, Competitive Positioning."
        )
    )


class NoveltyAssessment(BaseModel):
    technical_depth: int = Field(ge=0, le=100)
    competitive_strength: int = Field(ge=0, le=100)
    verdict: str = Field(description="One of: Pursue, Pursue with differentiation, Crowded - reconsider.")
    rationale: str = Field(description="Two sentences justifying the verdict.")
    differentiators: list[str] = Field(description="Two or three angles that would set this apart.")


class VideoGuidance(BaseModel):
    structure: list[str]
    technical_depth: list[str]
    visual_clarity: list[str]
    ninety_second_cut: list[str]


# ---------------------------------------------------------------------------
# routes -- shared
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health():
    try:
        count = get_collection().count()
        return jsonify(status="ok", model=MODEL, projects=count)
    except Exception as exc:
        return jsonify(status="degraded", error=str(exc)), 503


@app.get("/api/categories")
def categories():
    return jsonify(categories=CATEGORIES)


@app.get("/api/stats")
def stats():
    rows = get_catalog()
    years = [r["year"] for r in rows]

    by_category: dict[str, int] = {}
    by_year: dict[int, int] = {}
    for r in rows:
        by_category[r["category"]] = by_category.get(r["category"], 0) + 1
        by_year[r["year"]] = by_year.get(r["year"], 0) + 1

    return jsonify(
        total_projects=len(rows),
        total_winners=sum(1 for r in rows if r.get("is_winner")),
        total_categories=len(by_category),
        year_min=min(years) if years else None,
        year_max=max(years) if years else None,
        with_video=sum(1 for r in rows if r.get("has_video")),
        # Distributions for the admin dashboard charts. These are lists, not
        # dicts: jsonify sorts object keys alphabetically, which would silently
        # destroy the ordering the charts depend on.
        by_category=[
            {"category": c, "count": n}
            for c, n in sorted(by_category.items(), key=lambda kv: kv[1], reverse=True)
        ],
        by_year=[{"year": y, "count": n} for y, n in sorted(by_year.items())],
    )


@app.post("/api/search")
def search():
    """Semantic search over the archive. Powers the student Explore page."""
    body = request.get_json(force=True) or {}
    query = (body.get("query") or "").strip()
    limit = min(int(body.get("limit", 24)), 100)

    if query:
        return jsonify(results=semantic_search(query, limit, body), mode="semantic")

    # No query text -- fall back to a filtered browse, newest first.
    res = get_collection().get(
        where=build_where(body), limit=limit, include=["documents", "metadatas"]
    )
    results = [to_project(m, d) for m, d in zip(res["metadatas"], res["documents"])]
    results.sort(key=lambda p: p["year"], reverse=True)
    return jsonify(results=results, mode="browse")


@app.get("/api/projects/<uid>")
def project_detail(uid: str):
    res = get_collection().get(ids=[uid], include=["documents", "metadatas"])
    if not res["ids"]:
        return jsonify(error="Project not found"), 404
    return jsonify(to_project(res["metadatas"][0], res["documents"][0]))


# ---------------------------------------------------------------------------
# routes -- student
# ---------------------------------------------------------------------------

FEEDBACK_SYSTEM = """You are an experienced ISEF judge reviewing a student's abstract \
before submission. You have seen thousands of Regeneron ISEF abstracts.

You will be given the student's draft abstract and a set of real abstracts from the \
same or an adjacent category, retrieved from the historical archive. Most of the \
retrieved examples placed or won an award.

Judge the student's abstract on its own merits, using the retrieved examples to \
calibrate what "strong" looks like in this category -- not as text to copy.

Score five criteria 0-5, where 3 is a solid but unremarkable ISEF abstract and 5 is \
comparable to a category winner:
  1. Research Question Clarity -- is the problem specific, motivated, and answerable?
  2. Methodology Strength -- controls, sample sizes, replication, instrumentation.
  3. Results & Scientific Communication -- are findings quantified and interpreted?
  4. Completeness -- what a judge would expect that is missing or underdeveloped.
  5. Competitive Positioning -- how it reads against the retrieved benchmarks.

Be specific and concrete. "Add more detail on methodology" is useless; "state your \
sample size and whether you ran replicates -- the retrieved winners all report n" is \
useful. Reference the retrieved examples by what they did, never by student name.

Never tell the student how novel or competitive their idea is on an absolute scale, \
and never produce a novelty score. That assessment is internal to staff."""


@app.post("/api/feedback")
def feedback():
    """Student-facing abstract feedback, grounded in retrieved strong abstracts."""
    body = request.get_json(force=True) or {}
    abstract = (body.get("abstract") or "").strip()
    if len(abstract) < 100:
        return jsonify(error="Abstract is too short to review (minimum 100 characters)."), 400

    title = (body.get("title") or "").strip()
    category = body.get("category")

    # Prefer award-winning neighbours in the same category; widen if too few.
    query = f"{title}\n{abstract}" if title else abstract
    benchmarks = semantic_search(query, 6, {"category": category, "winners_only": True} if category else {"winners_only": True})
    if len(benchmarks) < 3:
        benchmarks = semantic_search(query, 6, {"category": category} if category else {})

    response = claude.messages.parse(
        model=MODEL,
        max_tokens=8000,
        thinking={"type": "adaptive"},
        system=FEEDBACK_SYSTEM,
        messages=[{
            "role": "user",
            "content": (
                f"STUDENT SUBMISSION\n"
                f"Title: {title or '(none given)'}\n"
                f"Category: {category or '(not specified)'}\n"
                f"Word count: {len(abstract.split())}\n\n"
                f"{abstract}\n\n"
                f"---\n\nRETRIEVED BENCHMARKS FROM THE ARCHIVE\n\n"
                f"{format_benchmarks(benchmarks)}"
            ),
        }],
        output_format=AbstractFeedback,
    )

    return jsonify(
        feedback=response.parsed_output.model_dump(),
        benchmarks=benchmarks,
    )


@app.get("/api/videos")
def videos():
    """
    Presentation benchmarking. Returns past projects in a category that have
    video material, plus Claude's guidance on what strong presentations do.

    Note: the current archive stores video *thumbnails* and project pages, not
    video files. `video_url` is a poster image; send students to isef_net_url
    to watch. Swap this once real video is archived.
    """
    category = request.args.get("category")
    limit = min(int(request.args.get("limit", 12)), 50)

    where = build_where({"category": category, "has_video": True, "winners_only": True})
    res = get_collection().get(where=where, limit=limit, include=["metadatas"])
    examples = [to_project(m) for m in res["metadatas"]]
    examples.sort(key=lambda p: (p["year"], p.get("total_cash_prize", 0)), reverse=True)

    # Guidance for a category barely changes between requests, so cache it
    # rather than paying for a model call every time someone flips the filter.
    cache_key = category or "__all__"
    if cache_key in _guidance_cache:
        return jsonify(category=category, examples=examples, guidance=_guidance_cache[cache_key])

    guidance = claude.messages.parse(
        model=MODEL,
        max_tokens=4000,
        thinking={"type": "adaptive"},
        system=(
            "You advise ISEF finalists on their project presentation and their "
            "90-second IRIS video. Be concrete and category-specific. Give three "
            "or four short bullets per area -- no preamble, no filler."
        ),
        messages=[{
            "role": "user",
            "content": (
                f"Category: {category or 'general ISEF'}\n\n"
                f"Award-winning projects in this category:\n"
                + "\n".join(f"- {p['title']} ({p['year']})" for p in examples[:10])
                + "\n\nWhat should a student in this category prioritise?"
            ),
        }],
        output_format=VideoGuidance,
    )

    payload = guidance.parsed_output.model_dump()
    _guidance_cache[cache_key] = payload
    return jsonify(category=category, examples=examples, guidance=payload)


# ---------------------------------------------------------------------------
# routes -- admin
# ---------------------------------------------------------------------------

NOVELTY_SYSTEM = """You are screening project ideas for a team deciding what to enter \
into ISEF. This is an internal tool -- students never see your output, so be blunt.

You will receive a proposed idea, the closest projects already in the ISEF archive, \
and precomputed statistics about that neighbourhood. Trust the statistics for how \
crowded the field is; your job is to judge technical depth and make the call.

Technical depth means the sophistication of the methods relative to what recent \
finalists in this category actually did -- not how impressive the topic sounds. A \
survey study in a category where winners run wet-lab work scores low.

Competitive strength is your overall read on whether this places at ISEF: depth, \
differentiation from the retrieved work, and the calibre of the neighbourhood.

Weight recent projects far more heavily. A near-identical 2026 winner is close to \
disqualifying; a similar 2022 project is context, not a blocker.

Choose exactly one verdict: "Pursue", "Pursue with differentiation", or \
"Crowded - reconsider"."""


LOGIN_WINDOW = 300      # seconds
LOGIN_MAX_ATTEMPTS = 8  # per window, per client
_login_attempts: dict[str, list[float]] = {}


@app.post("/api/admin/login")
def admin_login():
    """
    Verify the admin password. The caller (the Next proxy) turns a success
    into a session cookie; this endpoint issues no session of its own and
    never returns ADMIN_API_KEY.
    """
    if not ADMIN_PASSWORD:
        return jsonify(error="ADMIN_PASSWORD is not configured on the server"), 500

    # Throttle brute force. In-process only, so it resets on redeploy and is
    # per-worker -- put a real rate limiter in front of this if it is exposed.
    client = request.headers.get("X-Forwarded-For", request.remote_addr or "unknown")
    now = time.time()
    attempts = [t for t in _login_attempts.get(client, []) if now - t < LOGIN_WINDOW]
    if len(attempts) >= LOGIN_MAX_ATTEMPTS:
        _login_attempts[client] = attempts
        return jsonify(error="Too many attempts. Try again in a few minutes."), 429

    supplied = (request.get_json(force=True, silent=True) or {}).get("password") or ""
    # compare_digest keeps the check constant-time so the response latency
    # does not leak how much of the password matched.
    if not secrets.compare_digest(str(supplied), ADMIN_PASSWORD):
        _login_attempts[client] = attempts + [now]
        return jsonify(error="Incorrect password"), 401

    _login_attempts.pop(client, None)
    return jsonify(ok=True)


@app.post("/api/novelty")
@admin_required
def novelty():
    """Admin-only screening: how novel and competitive is this idea?"""
    body = request.get_json(force=True) or {}
    idea = (body.get("idea") or "").strip()
    if len(idea) < 40:
        return jsonify(error="Describe the idea in at least 40 characters."), 400

    category = body.get("category")

    # Cast wide for the statistics, show a shorter list in the UI.
    neighbours = semantic_search(idea, 40, {"category": category} if category else {})
    metrics = score_neighbourhood(neighbours)

    assessment = claude.messages.parse(
        model=MODEL,
        max_tokens=8000,
        thinking={"type": "adaptive"},
        system=NOVELTY_SYSTEM,
        messages=[{
            "role": "user",
            "content": (
                f"PROPOSED IDEA\nCategory: {category or '(not specified)'}\n\n{idea}\n\n"
                f"---\n\nNEIGHBOURHOOD STATISTICS (computed from the archive)\n"
                f"Novelty (0=identical work exists, 100=nothing close): {metrics['novelty']}\n"
                f"Saturation (recency-weighted crowding): {metrics['saturation']}\n"
                f"Closest match similarity: {metrics['closest_similarity']:.0%}\n"
                f"Award winners among nearest 25: {metrics['winner_density']:.0%}\n"
                f"From {RECENT_CUTOFF} or later: {metrics['recent_share']:.0%}\n\n"
                f"---\n\nCLOSEST EXISTING PROJECTS\n\n"
                f"{format_benchmarks(neighbours, limit=10)}"
            ),
        }],
        output_format=NoveltyAssessment,
    )

    # Return whole project records, not a trimmed projection: the UI renders
    # these with the same card and detail sheet as everywhere else, which needs
    # the abstract and school fields. We already hold them, so sending a subset
    # only forces the client into a second round of lookups.
    closest = [
        {**p, "is_recent": p["year"] >= RECENT_CUTOFF}
        for p in sorted(neighbours, key=lambda x: x["similarity"], reverse=True)[:15]
    ]

    return jsonify(
        scores={**metrics, **assessment.parsed_output.model_dump(
            include={"technical_depth", "competitive_strength"})},
        verdict=assessment.parsed_output.verdict,
        rationale=assessment.parsed_output.rationale,
        differentiators=assessment.parsed_output.differentiators,
        closest_projects=closest,
        weighting_note=(
            f"Projects from {RECENT_CUTOFF}+ are weighted most heavily; "
            f"weight halves roughly every two years back to 2022."
        ),
    )


# ---------------------------------------------------------------------------
# archive assistant -- tools Claude calls to query the vector DB
# ---------------------------------------------------------------------------

# Each request records the tool calls it makes so the UI can show its work.
# Thread-local because gunicorn runs threaded workers and the tool functions
# are module-level singletons shared across requests.
_trace = threading.local()


def _record(name: str, **params) -> str | None:
    """Log a tool call for the UI trace, and refuse an exact repeat.

    A model that finds one answer unhelpful will sometimes re-issue the
    identical call until the iteration budget is gone and no text is ever
    produced. Returning a result it has already seen cannot help it, so the
    second identical call is answered with a nudge instead of the data, and
    does not appear again in the trace.
    """
    if getattr(_trace, "calls", None) is None:
        _trace.calls = []
    call = {"tool": name, "params": {k: v for k, v in params.items() if v is not None}}
    if call in _trace.calls:
        return json.dumps({
            "error": "duplicate_call",
            "detail": (
                "You already made this exact call and have its result above. "
                "Repeating it cannot return anything new. Change the arguments "
                "or answer from what you have."
            ),
        })
    _trace.calls.append(call)
    return None


def _brief(p: dict, abstract_chars: int = 320) -> dict:
    """Compact projection -- full abstracts would blow up the context window."""
    return {
        "project_uid": p.get("project_uid"),
        "title": p.get("title"),
        "year": p.get("year"),
        "category": p.get("category"),
        "is_winner": p.get("is_winner"),
        "awards": p.get("award_names") or None,
        "school": p.get("school") or None,
        "country": p.get("country") or None,
        "similarity": p.get("similarity"),
        "abstract_excerpt": (p.get("abstract") or "")[:abstract_chars],
    }


@beta_tool(strict=True)
def search_archive(
    query: str,
    category: str | None = None,
    year_min: int | None = None,
    year_max: int | None = None,
    winners_only: bool = False,
    has_video: bool = False,
    limit: int = 8,
) -> str:
    """Search the ISEF archive by meaning, not keywords.

    Use this for any question about what projects exist, what has been done in
    a research area, or which projects resemble an idea. Describe the research
    topic in the query; the search is semantic, so phrase it as a description
    rather than keywords. Returns an abstract excerpt per hit -- call
    get_project_details for the full text of a specific project.

    Args:
        query: What to look for, e.g. "microplastic filtration using biochar".
        category: Restrict to one of the 23 ISEF categories, exact name.
        year_min: Earliest competition year to include (2022-2026).
        year_max: Latest competition year to include (2022-2026).
        winners_only: Only projects that won an award.
        has_video: Only projects with presentation video material.
        limit: How many results, 1-25.
    """
    limit = max(1, min(int(limit), 25))
    dup = _record("search_archive", query=query, category=category, year_min=year_min,
            year_max=year_max, winners_only=winners_only or None,
            has_video=has_video or None, limit=limit)
    if dup:
        return dup

    results = semantic_search(query, limit, {
        "category": category, "year_min": year_min, "year_max": year_max,
        "winners_only": winners_only, "has_video": has_video,
    })
    if not results:
        return json.dumps({"count": 0, "note": "No projects matched. Try a broader query or drop a filter."})
    return json.dumps({"count": len(results), "results": [_brief(p) for p in results]})


@beta_tool(strict=True)
def get_project_details(project_uid: str) -> str:
    """Fetch one project's complete record, including its full abstract.

    Use after search_archive when you need the whole abstract, the award list,
    or the source links for a specific project.

    Args:
        project_uid: The project's archive id, e.g. "ISEF-2023-EAEV042".
    """
    dup = _record("get_project_details", project_uid=project_uid)
    if dup:
        return dup
    res = get_collection().get(ids=[project_uid], include=["documents", "metadatas"])
    if not res["ids"]:
        return json.dumps({"error": f"No project with uid {project_uid}."})
    return json.dumps(to_project(res["metadatas"][0], res["documents"][0]))


@beta_tool(strict=True)
def archive_statistics(
    group_by: str = "category",
    category: str | None = None,
    year: int | None = None,
    winners_only: bool = False,
) -> str:
    """Count projects exactly, over the whole archive or any slice of it.

    Use for "how many", "which category has most", distribution questions, and
    win-rate comparisons. Counting this way is exact; counting search results is
    not, because search returns only the closest matches. The filters compose
    with group_by, so a cross-tab such as "winners per year within one category"
    is a single call.

    Every response reports the size of the slice and how many of it won an
    award, so a win rate never needs a second call.

    Args:
        group_by: Field to break the counts down by -- "category", "year",
            "country", or "none" for the slice totals only. Grouping by a field
            your filter already pins to one value is pointless, so that pivots
            to the other field automatically.
        category: Restrict to one category (exact name).
        year: Restrict to one competition year.
        winners_only: Restrict to award winners.
    """
    dup = _record("archive_statistics", group_by=group_by, category=category,
            year=year, winners_only=winners_only or None)
    if dup:
        return dup

    rows = get_catalog()
    if category:
        rows = [r for r in rows if r.get("category") == category]
    if year:
        rows = [r for r in rows if r.get("year") == year]
    if winners_only:
        rows = [r for r in rows if r.get("is_winner")]

    slice_info = {
        "matched": len(rows),
        "winners": sum(1 for r in rows if r.get("is_winner")),
        "filters": {k: v for k, v in
                    (("category", category), ("year", year),
                     ("winners_only", winners_only or None)) if v},
    }

    # Grouping by a field a filter has already pinned to one value produces a
    # single bucket -- a non-answer the model tends to retry. Collapse it to the
    # slice totals and say so, rather than handing back a degenerate breakdown.
    pivot = None
    if group_by == "category" and category:
        pivot, group_by = "year", "year"
    elif group_by == "year" and year:
        pivot, group_by = "category", "category"

    # "winners" was the old name for the slice-totals-only mode; keep it working.
    if group_by in ("none", "winners"):
        return json.dumps(slice_info)

    field = {"category": "category", "year": "year", "country": "country"}.get(group_by)
    if not field:
        return json.dumps({
            "error": 'group_by must be "category", "year", "country" or "none".'
        })

    counts: dict = {}
    for r in rows:
        key = r.get(field) or "(unknown)"
        bucket = counts.setdefault(key, {"count": 0, "winners": 0})
        bucket["count"] += 1
        if r.get("is_winner"):
            bucket["winners"] += 1

    ordered = sorted(counts.items(), key=lambda kv: (-kv[1]["count"], str(kv[0])))
    if group_by == "year":
        ordered = sorted(counts.items(), key=lambda kv: str(kv[0]))

    return json.dumps({
        **slice_info,
        "group_by": group_by,
        **({"note": f'Your filter already pinned that field to one value, so '
                    f'the breakdown is by "{pivot}" instead.'} if pivot else {}),
        "counts": [
            {"value": k, "count": v["count"], "winners": v["winners"]}
            for k, v in ordered[:40]
        ],
    })


@beta_tool(strict=True)
def assess_idea_saturation(idea: str, category: str | None = None) -> str:
    """Measure how crowded the archive is around a proposed project idea.

    Returns computed novelty and saturation scores plus the closest existing
    projects. The numbers come from the archive's own geometry, weighted so
    recent projects count far more than old ones -- report them as given
    rather than estimating your own.

    Args:
        idea: Description of the proposed project.
        category: Restrict the comparison to one ISEF category, exact name.
    """
    dup = _record("assess_idea_saturation", idea=idea[:120], category=category)
    if dup:
        return dup
    neighbours = semantic_search(idea, 40, {"category": category} if category else {})
    metrics = score_neighbourhood(neighbours)
    closest = sorted(neighbours, key=lambda p: p["similarity"], reverse=True)[:8]
    return json.dumps({
        "metrics": metrics,
        "interpretation": (
            "novelty 0 = near-identical work exists, 100 = nothing close. "
            "saturation 0 = empty field, 100 = heavily worked recently."
        ),
        "closest_projects": [_brief(p, 200) for p in closest],
    })


CHAT_TOOLS = [search_archive, get_project_details, archive_statistics, assess_idea_saturation]

CHAT_SYSTEM = """You are the IRIS AI archive assistant, an internal tool for staff \
who select and develop ISEF projects. You have search access to an archive of 6,749 \
Regeneron ISEF finalist projects from 2022 to 2026, covering 23 categories.

Always ground answers in the archive. Call a tool before making any claim about what \
projects exist, how common something is, or how a field looks -- never answer from \
background knowledge about ISEF and never invent a project, title, student or award. \
If the tools return nothing useful, say so plainly.

Use archive_statistics for counts, distributions and win rates. Its filters compose \
with its grouping, so one call answers a cross-tab: to see a category's trend over \
time, filter to that category and group by year -- do not call it once per year. \
Search results only show the closest matches, so counting them answers "what is \
similar", not "how many exist".

Never repeat a call you have already made with the same arguments; it returns the \
same thing. If a result is not what you wanted, change the arguments or answer from \
what you have. Your lookups are limited, so plan them before you spend them.

Cite projects as: Title (Year, Category) with the award if it won. Keep answers tight \
-- a few sentences plus a short list beats an essay. You are talking to staff, so skip \
the encouragement and give the direct read, including when an idea looks weak.

The archive covers 2022-2026 only, so you cannot speak to earlier years. Note that \
video material is thumbnails and links, not watchable footage."""


def _text_of(message) -> str:
    return "\n\n".join(
        b.text for b in message.content if b.type == "text" and b.text
    ).strip()


def _wrap_up(runner) -> str:
    """Make one tools-free call so the gathered results become an answer."""
    thread = getattr(runner, "_thread", None)
    messages = list(getattr(thread, "messages", []) or [])
    if not messages:
        return ""

    # A trailing assistant turn whose tool_use blocks were never answered is not
    # a valid prefix to continue from; drop it.
    last = messages[-1]
    role = last.get("role") if isinstance(last, dict) else getattr(last, "role", None)
    if role == "assistant":
        messages.pop()
    if not messages:
        return ""

    messages.append({
        "role": "user",
        "content": (
            "You have used your lookup budget. Answer now from what you already "
            "retrieved. If something is genuinely unknown, say so in one line "
            "rather than asking for more lookups."
        ),
    })

    try:
        closing = claude.beta.messages.create(
            model=CHAT_MODEL,
            max_tokens=4000,
            system=CHAT_SYSTEM,
            messages=messages,
            thinking={"type": "adaptive"},
            output_config={"effort": "low"},
        )
    except anthropic.APIError:
        app.logger.exception("Wrap-up call failed")
        return ""
    return _text_of(closing)


@app.post("/api/admin/chat")
@admin_required
def admin_chat():
    """
    Open-ended assistant over the archive. Claude decides which tools to call;
    the SDK's tool runner drives the loop and we return the final answer plus a
    trace of what it looked up.
    """
    body = request.get_json(force=True) or {}
    history = body.get("messages") or []
    if not history:
        return jsonify(error="No messages supplied."), 400

    messages = [
        {"role": m["role"], "content": str(m["content"])}
        for m in history[-CHAT_MAX_TURNS:]
        if m.get("role") in ("user", "assistant") and str(m.get("content") or "").strip()
    ]
    if not messages or messages[-1]["role"] != "user":
        return jsonify(error="The last message must be from the user."), 400

    _trace.calls = []
    try:
        runner = claude.beta.messages.tool_runner(
            model=CHAT_MODEL,
            max_tokens=20000,
            system=CHAT_SYSTEM,
            messages=messages,
            tools=CHAT_TOOLS,
            max_iterations=CHAT_MAX_ITERATIONS,
            thinking={"type": "adaptive"},
            output_config={"effort": "medium"},
        )
        final = runner.until_done()
    finally:
        calls = list(getattr(_trace, "calls", []))
        _trace.calls = []

    if final.stop_reason == "refusal":
        return jsonify(error="The model declined to answer that.", tool_calls=calls), 200

    reply = _text_of(final)

    # The runner stops the moment it hits the iteration ceiling, which can land
    # between a tool result and the answer -- leaving a final message with no
    # text in it at all. The work is done by then, so rather than show the user
    # nothing, ask once more with the tools withdrawn to force a written answer.
    if not reply:
        reply = _wrap_up(runner) or (
            "I ran out of lookups before I could answer. Try a narrower question."
        )
    return jsonify(
        reply=reply or "(no answer produced)",
        tool_calls=calls,
        stop_reason=final.stop_reason,
    )


@app.get("/api/admin/projects")
@admin_required
def admin_projects():
    """Paginated, sortable, filterable browse over the whole dataset."""
    rows = get_catalog()

    category = request.args.get("category")
    year = request.args.get("year")
    winners_only = request.args.get("winners_only") == "true"
    has_video = request.args.get("has_video") == "true"
    q = (request.args.get("q") or "").strip().lower()

    if category:
        rows = [r for r in rows if r.get("category") == category]
    if year:
        rows = [r for r in rows if r.get("year") == int(year)]
    if winners_only:
        rows = [r for r in rows if r.get("is_winner")]
    if has_video:
        rows = [r for r in rows if r.get("has_video")]
    if q:
        rows = [
            r for r in rows
            if q in str(r.get("title", "")).lower()
            or q in str(r.get("finalist_names", "")).lower()
            or q in str(r.get("school", "")).lower()
        ]

    sort_by = request.args.get("sort", "year")
    rows = sorted(
        rows,
        key=lambda r: (r.get(sort_by) is None, r.get(sort_by, "")),
        reverse=request.args.get("order", "desc") == "desc",
    )

    page = max(int(request.args.get("page", 1)), 1)
    per_page = min(int(request.args.get("per_page", 25)), 200)
    start = (page - 1) * per_page

    return jsonify(
        results=rows[start:start + per_page],
        total=len(rows),
        # Counts across the whole filtered set, not just this page -- the table
        # header summarises the filter, which the page slice cannot answer.
        winners=sum(1 for r in rows if r.get("is_winner")),
        with_video=sum(1 for r in rows if r.get("has_video")),
        page=page,
        per_page=per_page,
        pages=max(1, (len(rows) + per_page - 1) // per_page),
    )


# ---------------------------------------------------------------------------

@app.errorhandler(Exception)
def handle_error(exc: Exception):
    if isinstance(exc, anthropic.APIStatusError):
        return jsonify(error="Claude API error", detail=exc.message), 502
    if isinstance(exc, anthropic.APIConnectionError):
        return jsonify(error="Could not reach the Claude API"), 503
    app.logger.exception("Unhandled error")
    return jsonify(error=type(exc).__name__, detail=str(exc)), 500


if __name__ == "__main__":
    app.run(port=int(os.environ.get("PORT", 5001)), debug=True)
