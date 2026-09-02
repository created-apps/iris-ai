"""
Ingest the ISEF archive CSV into ChromaDB, one document per project row.

Connects to a Chroma server (Cloud by default, or a self-hosted HTTP server).

    export CHROMA_API_KEY=ck-...
    export CHROMA_TENANT=<tenant-uuid>
    export CHROMA_DATABASE=iris-ai

    python ingest_chroma.py --csv ~/Downloads/isef_archive.csv
    python ingest_chroma.py --csv ~/Downloads/isef_archive.csv --embedder openai
    python ingest_chroma.py --csv ~/Downloads/isef_archive.csv --client http --host localhost --port 8000

Embedded text is title + category + abstract. Everything else lands in metadata
so it can be used as a `where` filter at query time (year, category, is_winner,
country, cash prize, recency weight...).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from typing import Any, Iterable

import chromadb
import pandas as pd
from chromadb.utils import embedding_functions

BATCH_SIZE = 300  # Chroma caps a single add/upsert payload; 300 stays under it.
MAX_RETRIES = 5   # batches now cross the network, so transient failures happen
CURRENT_YEAR = 2026  # newest competition year present in the archive


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def parse_json_cell(cell: Any) -> list:
    """`finalists` / `awards` / `poster_urls` are JSON strings in the CSV."""
    if cell is None or (isinstance(cell, float) and math.isnan(cell)):
        return []
    if isinstance(cell, list):
        return cell
    try:
        parsed = json.loads(cell)
        return parsed if isinstance(parsed, list) else []
    except (json.JSONDecodeError, TypeError):
        return []


def clean(value: Any, default: Any = "") -> Any:
    """Chroma metadata takes only non-null str/int/float/bool scalars."""
    if value is None:
        return default
    if isinstance(value, float) and math.isnan(value):
        return default
    if isinstance(value, (bool, int, float)):
        return value
    text = str(value).strip()
    return text if text else default


def recency_weight(year: int) -> float:
    """
    The brief says recent projects should dominate competitiveness scoring.
    Exponential decay, halving roughly every 2 years: 2026 -> 1.0, 2022 -> 0.25.
    Stored as metadata so the app can re-rank without recomputing.
    """
    return round(0.5 ** ((CURRENT_YEAR - int(year)) / 2.0), 4)


def build_document(row: pd.Series) -> str:
    """The text that actually gets embedded."""
    return (
        f"Title: {clean(row.get('title'))}\n"
        f"Category: {clean(row.get('category'))}\n"
        f"Year: {clean(row.get('year'))}\n\n"
        f"{clean(row.get('abstract'))}"
    ).strip()


def build_metadata(row: pd.Series) -> dict:
    finalists = parse_json_cell(row.get("finalists"))
    awards = parse_json_cell(row.get("awards"))
    posters = parse_json_cell(row.get("poster_urls"))

    award_names = [clean(a.get("name")) for a in awards if isinstance(a, dict)]
    award_types = sorted({clean(a.get("award_type")) for a in awards if isinstance(a, dict)} - {""})
    sponsors = sorted({clean(a.get("sponsor")) for a in awards if isinstance(a, dict)} - {""})
    total_cash = sum(
        float(a.get("cash_prize") or 0) for a in awards if isinstance(a, dict)
    )

    year = int(row.get("year"))

    return {
        "project_uid": clean(row.get("project_uid")),
        "competition": clean(row.get("competition")),
        "year": year,
        "recency_weight": recency_weight(year),
        "category": clean(row.get("category")),
        "booth_id": clean(row.get("booth_id")),
        "title": clean(row.get("title")),
        # lists are flattened -- Chroma metadata cannot hold arrays
        "finalist_names": " | ".join(
            clean(f.get("full_name")) for f in finalists if isinstance(f, dict)
        ),
        "num_finalists": int(clean(row.get("num_finalists"), 0)),
        "is_team": int(clean(row.get("num_finalists"), 0)) > 1,
        "is_winner": bool(row.get("is_winner")),
        "award_names": " | ".join(n for n in award_names if n),
        "award_types": " | ".join(award_types),
        "sponsors": " | ".join(sponsors),
        "num_awards": int(clean(row.get("num_awards"), 0)),
        "total_cash_prize": float(total_cash),
        "school": clean(row.get("school")),
        "country": clean(row.get("country")),
        "state": clean(row.get("state")),
        "word_count": int(clean(row.get("word_count"), 0)),
        "video_url": clean(row.get("video_url")),
        "has_video": bool(clean(row.get("video_url"))),
        "pdf_url": clean(row.get("pdf_url")),
        "poster_url_count": len(posters),
        "first_poster_url": clean(posters[0]) if posters else "",
        "abstract_db_url": clean(row.get("abstract_db_url")),
        "isef_net_url": clean(row.get("isef_net_url")),
        "date_archived": clean(row.get("date_archived")),
    }


def chunked(seq: list, size: int) -> Iterable[list]:
    for i in range(0, len(seq), size):
        yield seq[i : i + size]


def get_embedder(name: str):
    if name == "openai":
        key = os.environ.get("OPENAI_API_KEY")
        if not key:
            sys.exit("OPENAI_API_KEY is not set but --embedder openai was requested.")
        return embedding_functions.OpenAIEmbeddingFunction(
            api_key=key, model_name="text-embedding-3-small"
        )
    # Local ONNX all-MiniLM-L6-v2. No API key, no cost, downloads once.
    return embedding_functions.DefaultEmbeddingFunction()


def get_client(args):
    """Chroma Cloud, a self-hosted HTTP server, or on-disk for local dev."""
    if args.client == "cloud":
        api_key = args.api_key or os.environ.get("CHROMA_API_KEY")
        tenant = args.tenant or os.environ.get("CHROMA_TENANT")
        database = args.database or os.environ.get("CHROMA_DATABASE")
        missing = [
            n for n, v in
            (("CHROMA_API_KEY", api_key), ("CHROMA_TENANT", tenant), ("CHROMA_DATABASE", database))
            if not v
        ]
        if missing:
            sys.exit(f"Missing for --client cloud: {', '.join(missing)}")
        print(f"Connecting to Chroma Cloud  tenant={tenant}  database={database}")
        return chromadb.CloudClient(api_key=api_key, tenant=tenant, database=database)

    if args.client == "http":
        print(f"Connecting to Chroma server at {args.host}:{args.port}")
        headers = {}
        api_key = args.api_key or os.environ.get("CHROMA_API_KEY")
        if api_key:
            headers["x-chroma-token"] = api_key
        return chromadb.HttpClient(
            host=args.host, port=args.port, ssl=args.ssl, headers=headers
        )

    print(f"Using local persistent client at {os.path.abspath(args.db)}")
    return chromadb.PersistentClient(path=args.db)


def upsert_with_retry(collection, ids, docs, metas, label: str) -> None:
    """Retry a batch with exponential backoff before giving up."""
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            collection.upsert(ids=ids, documents=docs, metadatas=metas)
            return
        except Exception as exc:
            if attempt == MAX_RETRIES:
                raise
            wait = 2 ** attempt
            print(f"  {label} failed ({type(exc).__name__}: {exc}) -- retry {attempt}/{MAX_RETRIES - 1} in {wait}s", flush=True)
            time.sleep(wait)


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--csv", required=True, help="path to isef_archive.csv")
    ap.add_argument("--client", choices=["cloud", "http", "local"], default="cloud")
    ap.add_argument("--api-key", help="defaults to $CHROMA_API_KEY")
    ap.add_argument("--tenant", help="cloud only; defaults to $CHROMA_TENANT")
    ap.add_argument("--database", help="cloud only; defaults to $CHROMA_DATABASE")
    ap.add_argument("--host", default="localhost", help="http client only")
    ap.add_argument("--port", type=int, default=8000, help="http client only")
    ap.add_argument("--ssl", action="store_true", help="http client only")
    ap.add_argument("--db", default="./chroma_db", help="local client only")
    ap.add_argument("--collection", default="isef_projects")
    ap.add_argument("--embedder", choices=["default", "openai"], default="default")
    ap.add_argument("--batch-size", type=int, default=BATCH_SIZE)
    ap.add_argument("--reset", action="store_true", help="drop the collection first")
    ap.add_argument("--limit", type=int, help="only ingest the first N rows (smoke test)")
    args = ap.parse_args()

    df = pd.read_csv(args.csv)
    if args.limit:
        df = df.head(args.limit)

    # Rows without an abstract have nothing to embed.
    before = len(df)
    df = df[df["abstract"].notna() & (df["abstract"].astype(str).str.strip() != "")]
    df = df.drop_duplicates(subset="project_uid", keep="first")
    print(f"Loaded {before} rows -> {len(df)} ingestable (abstract present, uid unique)")

    client = get_client(args)

    if args.reset:
        try:
            client.delete_collection(args.collection)
            print(f"Dropped existing collection '{args.collection}'")
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=args.collection,
        embedding_function=get_embedder(args.embedder),
        metadata={"hnsw:space": "cosine"},
    )

    # Resume support: skip anything already stored.
    existing = set()
    if not args.reset and collection.count() > 0:
        offset = 0
        while True:
            page = collection.get(limit=BATCH_SIZE, offset=offset, include=[])
            if not page["ids"]:
                break
            existing.update(page["ids"])
            offset += BATCH_SIZE
        print(f"Collection already holds {len(existing)} documents; they will be skipped")

    records = []
    for _, row in df.iterrows():
        uid = clean(row.get("project_uid"))
        if not uid or uid in existing:
            continue
        records.append((uid, build_document(row), build_metadata(row)))

    if not records:
        print("Nothing new to ingest.")
        print(f"Collection '{args.collection}' total: {collection.count()}")
        return

    # Never exceed what this Chroma client will accept in one call.
    max_batch = min(args.batch_size, getattr(client, "get_max_batch_size", lambda: args.batch_size)())
    total_batches = math.ceil(len(records) / max_batch)
    print(f"Upserting {len(records)} documents in {total_batches} batches of {max_batch}")

    for i, batch in enumerate(chunked(records, max_batch), start=1):
        label = f"batch {i}/{total_batches}"
        upsert_with_retry(
            collection,
            ids=[r[0] for r in batch],
            docs=[r[1] for r in batch],
            metas=[r[2] for r in batch],
            label=label,
        )
        print(f"  {label}  (+{len(batch)})", flush=True)

    print(f"\nDone. Collection '{args.collection}' now holds {collection.count()} documents.")


if __name__ == "__main__":
    main()
