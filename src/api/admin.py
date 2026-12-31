"""NewsSnap AI - Admin and Health Monitoring API (Issues 8, 12, and 32).

Provides admin monitoring endpoints:
  Legacy / Issue 8 & 12 endpoints:
    GET    /api/admin/scrape-health: per-source health metrics and pipeline throughput
    GET    /api/admin/recent-articles: recent articles fetched by the scraper
    POST   /api/admin/trigger-scrape: manually trigger a scrape cycle
    GET    /api/admin/rejected-articles: recent articles rejected by QualityFilter
    DELETE /api/admin/rejected-articles/clear: clear in-memory rejection log

  Issue 32 Dashboard endpoints (protected by admin role via require_admin):
    GET    /api/admin/dashboard: full aggregated dashboard payload (60s auto-refresh)
    GET    /api/admin/sources-health: detailed per-source status, last scrape, error count
    GET    /api/admin/throughput: pipeline throughput time series (articles per hour)
    GET    /api/admin/content-stats: article & snap counts by language and category
    GET    /api/admin/errors: error log of last 100 pipeline/scraper failures
    DELETE /api/admin/errors/clear: clear in-memory failure log
    GET    /api/admin/system-health: DB size, Redis memory, Meilisearch index stats
    POST   /api/admin/dashboard/trigger-scrape: admin-protected manual scrape trigger
"""

from __future__ import annotations

import logging
import sys
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from src.agents.quality_filter import QualityFilter, RejectionRecord
from src.api.middleware import require_admin
from src.config.database import get_db
from src.config.settings import Language, settings
from src.models.article import Article
from src.models.category import Category
from src.models.snap import Snap
from src.models.source import Source
from src.models.user import User
from src.scheduler.scrape_pipeline import pipeline_instance
from src.search.meilisearch_client import meilisearch_client
from src.utils.cache import _in_memory_kv, _in_memory_zsets, get_redis_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/admin", tags=["admin"])

LANGUAGE_LABELS: Dict[str, str] = {
    Language.ENGLISH.value: "English",
    Language.HINDI.value: "Hindi",
    Language.TAMIL.value: "Tamil",
    Language.TELUGU.value: "Telugu",
    Language.KANNADA.value: "Kannada",
}

AUTO_REFRESH_INTERVAL_SECONDS = 60

# ---------------------------------------------------------------------------
# In-process singleton filter instance (shared with the pipeline).
# ---------------------------------------------------------------------------
_filter_instance: Optional[QualityFilter] = None


def get_filter() -> QualityFilter:
    """Return (or lazily create) the shared QualityFilter instance."""
    global _filter_instance
    if _filter_instance is None:
        _filter_instance = QualityFilter()
    return _filter_instance


def _record_to_dict(record: RejectionRecord) -> Dict[str, Any]:
    return {
        "article_id": record.article_id,
        "source": record.source,
        "title": record.title,
        "rejection_reason": record.rejection_reason,
        "score": record.score,
    }


def _format_bytes(num_bytes: Optional[int]) -> str:
    """Convert byte count to a readable unit string."""
    if num_bytes is None or num_bytes < 0:
        return "0 B"
    units = ["B", "KB", "MB", "GB", "TB"]
    value = float(num_bytes)
    idx = 0
    while value >= 1024.0 and idx < len(units) - 1:
        value /= 1024.0
        idx += 1
    if idx == 0:
        return f"{int(value)} {units[idx]}"
    return f"{value:.2f} {units[idx]}"


# ---------------------------------------------------------------------------
# Issue 32 Telemetry Builders
# ---------------------------------------------------------------------------


def build_sources_health(db: Session) -> Dict[str, Any]:
    """Combine live pipeline health metrics with persisted DB source metadata."""
    live = pipeline_instance.get_health_metrics(db=db)
    by_slug: Dict[str, Dict[str, Any]] = {src["slug"]: dict(src) for src in live.get("sources", [])}

    db_sources = db.query(Source).order_by(Source.name.asc()).all()
    for db_src in db_sources:
        lang_val = db_src.language.value if hasattr(db_src.language, "value") else str(db_src.language)
        scrape_val = db_src.scrape_type.value if hasattr(db_src.scrape_type, "value") else str(db_src.scrape_type)
        last_scrape_iso = (
            db_src.last_scrape_time.replace(tzinfo=timezone.utc).isoformat() if db_src.last_scrape_time else None
        )

        if db_src.slug in by_slug:
            entry = by_slug[db_src.slug]
            entry["language"] = lang_val
            entry["scrape_type"] = scrape_val
            entry["is_active"] = db_src.is_active
            if not entry.get("last_scrape_time") and last_scrape_iso:
                entry["last_scrape_time"] = last_scrape_iso
            if entry.get("success_count", 0) == 0 and db_src.success_count:
                entry["success_count"] = db_src.success_count
            if entry.get("error_count", 0) == 0 and db_src.error_count:
                entry["error_count"] = db_src.error_count
            if not db_src.is_healthy and entry.get("is_healthy", True):
                entry["is_healthy"] = False
                entry["status"] = "unhealthy"
        else:
            total_attempts = (db_src.success_count or 0) + (db_src.error_count or 0)
            err_rate = round((db_src.error_count or 0) / total_attempts, 2) if total_attempts > 0 else 0.0
            status_str = "healthy" if db_src.is_healthy else "unhealthy"
            by_slug[db_src.slug] = {
                "slug": db_src.slug,
                "name": db_src.name,
                "language": lang_val,
                "scrape_type": scrape_val,
                "is_active": db_src.is_active,
                "is_healthy": db_src.is_healthy,
                "status": status_str,
                "consecutive_failures": 0,
                "success_count": db_src.success_count or 0,
                "error_count": db_src.error_count or 0,
                "error_rate": err_rate,
                "articles_scraped": 0,
                "last_scrape_time": last_scrape_iso,
                "cooldown_until": None,
                "last_error": None,
            }

    sources_list = sorted(
        by_slug.values(),
        key=lambda item: (item.get("is_healthy", True), item.get("name", "").lower()),
    )

    healthy_count = sum(1 for s in sources_list if s.get("status") == "healthy")
    degraded_count = sum(1 for s in sources_list if s.get("status") == "degraded")
    unhealthy_count = sum(1 for s in sources_list if s.get("status") == "unhealthy")

    return {
        "sources": sources_list,
        "summary": {
            "total_sources": len(sources_list),
            "healthy_sources": healthy_count,
            "degraded_sources": degraded_count,
            "unhealthy_sources": unhealthy_count,
        },
        "pipeline": live.get("pipeline", {}),
    }


def build_pipeline_throughput(db: Session, hours: int = 24) -> Dict[str, Any]:
    """Compute hourly ingested article throughput for the last `hours` hours."""
    now_utc = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    start_utc = now_utc - timedelta(hours=hours - 1)
    start_naive = start_utc.replace(tzinfo=None)

    buckets: Dict[str, int] = {}
    ordered_keys: List[str] = []
    for i in range(hours):
        bucket_dt = start_utc + timedelta(hours=i)
        key = bucket_dt.isoformat()
        ordered_keys.append(key)
        buckets[key] = 0

    rows = db.query(Article.created_at, Article.publish_time).filter(Article.created_at >= start_naive).all()

    for created_at, publish_time in rows:
        ts = created_at or publish_time
        if ts is None:
            continue
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        else:
            ts = ts.astimezone(timezone.utc)
        bucket_key = ts.replace(minute=0, second=0, microsecond=0).isoformat()
        if bucket_key in buckets:
            buckets[bucket_key] += 1

    series = [
        {
            "hour": key,
            "label": key[11:16],
            "articles_count": buckets[key],
        }
        for key in ordered_keys
    ]
    total_articles = sum(buckets.values())
    avg_per_hour = round(total_articles / hours, 2) if hours > 0 else 0.0
    peak_per_hour = max((pt["articles_count"] for pt in series), default=0)

    return {
        "hours": hours,
        "total_articles": total_articles,
        "avg_per_hour": avg_per_hour,
        "peak_per_hour": peak_per_hour,
        "series": series,
    }


def build_content_stats(db: Session) -> Dict[str, Any]:
    """Aggregate total articles, snaps, and breakdowns by language and category."""
    total_articles = db.query(func.count(Article.id)).scalar() or 0
    duplicate_articles = db.query(func.count(Article.id)).filter(Article.is_duplicate.is_(True)).scalar() or 0
    archived_col = getattr(Article, "is_archived", None)
    archived_articles = (
        db.query(func.count(Article.id)).filter(archived_col.is_(True)).scalar() or 0 if archived_col is not None else 0
    )
    total_snaps = db.query(func.count(Snap.id)).scalar() or 0

    # Language breakdown across articles & snaps
    art_lang_rows = db.query(Article.language, func.count(Article.id)).group_by(Article.language).all()
    snap_lang_rows = db.query(Snap.language, func.count(Snap.id)).group_by(Snap.language).all()

    art_by_lang: Dict[str, int] = {}
    for lang, cnt in art_lang_rows:
        code = lang.value if hasattr(lang, "value") else str(lang)
        art_by_lang[code] = int(cnt or 0)

    snap_by_lang: Dict[str, int] = {}
    for lang, cnt in snap_lang_rows:
        code = lang.value if hasattr(lang, "value") else str(lang)
        snap_by_lang[code] = int(cnt or 0)

    all_lang_codes = list(LANGUAGE_LABELS.keys())
    for code in list(art_by_lang.keys()) + list(snap_by_lang.keys()):
        if code not in all_lang_codes:
            all_lang_codes.append(code)

    by_language = [
        {
            "language": code,
            "label": LANGUAGE_LABELS.get(code, code.upper()),
            "articles": art_by_lang.get(code, 0),
            "snaps": snap_by_lang.get(code, 0),
        }
        for code in all_lang_codes
    ]

    # Category breakdown
    cat_rows = (
        db.query(Category.slug, Category.name, func.count(Article.id))
        .outerjoin(Article, Article.category_id == Category.id)
        .group_by(Category.id, Category.slug, Category.name)
        .order_by(func.count(Article.id).desc(), Category.name.asc())
        .all()
    )
    by_category = [
        {
            "category": slug,
            "name": name,
            "articles": int(cnt or 0),
        }
        for slug, name, cnt in cat_rows
    ]

    return {
        "totals": {
            "articles": int(total_articles),
            "unique_articles": int(total_articles - duplicate_articles),
            "duplicate_articles": int(duplicate_articles),
            "archived_articles": int(archived_articles),
            "snaps": int(total_snaps),
        },
        "by_language": by_language,
        "by_category": by_category,
    }


def build_error_log(limit: int = 100) -> Dict[str, Any]:
    """Return up to last 100 recorded scraper/pipeline failures."""
    errors = pipeline_instance.get_error_log(limit=limit)
    sources_affected = len({err.get("source_slug") for err in errors if err.get("source_slug")})
    return {
        "total_recorded": len(pipeline_instance.error_log),
        "returned": len(errors),
        "max_entries": 100,
        "sources_affected": sources_affected,
        "errors": errors,
    }


def build_system_health(db: Session) -> Dict[str, Any]:
    """Inspect health and capacity metrics for PostgreSQL/SQLite, Redis, and Meilisearch."""
    # 1. Database health & size
    db_status = "healthy"
    db_dialect = "unknown"
    db_size_bytes: Optional[int] = None
    db_error: Optional[str] = None
    counts = {"articles": 0, "snaps": 0, "sources": 0, "users": 0}

    try:
        db.execute(text("SELECT 1"))
        bind = db.get_bind()
        db_dialect = bind.dialect.name if bind is not None else "unknown"

        if db_dialect == "postgresql":
            db_size_bytes = db.execute(text("SELECT pg_database_size(current_database())")).scalar()
        elif db_dialect == "sqlite":
            page_count = db.execute(text("PRAGMA page_count")).scalar() or 0
            page_size = db.execute(text("PRAGMA page_size")).scalar() or 0
            db_size_bytes = int(page_count) * int(page_size)

        counts = {
            "articles": int(db.query(func.count(Article.id)).scalar() or 0),
            "snaps": int(db.query(func.count(Snap.id)).scalar() or 0),
            "sources": int(db.query(func.count(Source.id)).scalar() or 0),
            "users": int(db.query(func.count(User.id)).scalar() or 0),
        }
    except Exception as exc:
        logger.warning("Database health check failed: %s", exc)
        db_status = "unhealthy"
        db_error = str(exc)

    database_info: Dict[str, Any] = {
        "status": db_status,
        "dialect": db_dialect,
        "size_bytes": db_size_bytes,
        "size_human": _format_bytes(db_size_bytes) if db_size_bytes is not None else "N/A",
        "counts": counts,
    }
    if db_error:
        database_info["error"] = db_error

    # 2. Redis memory & connectivity
    redis_client = get_redis_client()
    redis_info: Dict[str, Any]
    if redis_client is not None:
        try:
            mem_stats = redis_client.info("memory") or {}
            client_stats = redis_client.info("clients") or {}
            used_bytes = int(mem_stats.get("used_memory", 0))
            keys_count = int(redis_client.dbsize())
            redis_info = {
                "status": "healthy",
                "mode": "redis",
                "used_memory_bytes": used_bytes,
                "used_memory_human": mem_stats.get("used_memory_human") or _format_bytes(used_bytes),
                "used_memory_peak_human": mem_stats.get("used_memory_peak_human") or _format_bytes(used_bytes),
                "connected_clients": int(client_stats.get("connected_clients", 1)),
                "keys_count": keys_count,
            }
        except Exception as exc:
            logger.warning("Redis info query failed: %s", exc)
            redis_info = {
                "status": "unhealthy",
                "mode": "redis",
                "used_memory_bytes": 0,
                "used_memory_human": "0 B",
                "keys_count": 0,
                "error": str(exc),
            }
    else:
        approx_bytes = sys.getsizeof(_in_memory_kv) + sys.getsizeof(_in_memory_zsets)
        redis_info = {
            "status": "fallback",
            "mode": "in_memory",
            "used_memory_bytes": approx_bytes,
            "used_memory_human": _format_bytes(approx_bytes),
            "used_memory_peak_human": _format_bytes(approx_bytes),
            "connected_clients": 0,
            "keys_count": len(_in_memory_kv) + len(_in_memory_zsets),
        }

    # 3. Meilisearch index health
    meili_info: Dict[str, Any] = {
        "status": "unhealthy",
        "index_name": settings.MEILISEARCH_INDEX_NAME,
        "number_of_documents": 0,
        "is_indexing": False,
    }
    try:
        if meilisearch_client.is_healthy():
            index = meilisearch_client.get_index(settings.MEILISEARCH_INDEX_NAME)
            stats = index.get_stats()
            if hasattr(stats, "number_of_documents"):
                num_docs = int(stats.number_of_documents)
                is_indexing = bool(getattr(stats, "is_indexing", False))
            elif isinstance(stats, dict):
                num_docs = int(stats.get("numberOfDocuments", 0))
                is_indexing = bool(stats.get("isIndexing", False))
            else:
                num_docs = 0
                is_indexing = False
            meili_info = {
                "status": "healthy",
                "index_name": settings.MEILISEARCH_INDEX_NAME,
                "number_of_documents": num_docs,
                "is_indexing": is_indexing,
            }
    except Exception as exc:
        logger.debug("Meilisearch health check failed: %s", exc)
        meili_info["error"] = str(exc)

    if db_status != "healthy":
        overall = "unhealthy"
    elif redis_info["status"] == "healthy" and meili_info["status"] == "healthy":
        overall = "healthy"
    else:
        overall = "degraded"

    return {
        "overall_status": overall,
        "database": database_info,
        "redis": redis_info,
        "meilisearch": meili_info,
    }


# ---------------------------------------------------------------------------
# Issue 32 Protected Admin Dashboard Endpoints (Admin Role Required)
# ---------------------------------------------------------------------------


@router.get("/dashboard")
def get_admin_dashboard(
    hours: int = Query(default=24, ge=1, le=168, description="Throughput lookback hours"),
    error_limit: int = Query(default=100, ge=1, le=100, description="Max error log entries"),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return full real-time pipeline monitoring dashboard snapshot (admin-only)."""
    source_health = build_sources_health(db)
    throughput = build_pipeline_throughput(db, hours=hours)
    content_stats = build_content_stats(db)
    errors = build_error_log(limit=error_limit)
    system_health = build_system_health(db)

    qf = get_filter()
    rejected_log = qf.get_rejection_log()

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "refresh_interval_seconds": AUTO_REFRESH_INTERVAL_SECONDS,
        "admin": {
            "id": str(admin_user.id),
            "email": admin_user.email,
            "name": admin_user.name,
        },
        "source_health": source_health,
        "throughput": throughput,
        "content_stats": content_stats,
        "error_log": errors,
        "system_health": system_health,
        "rejected_summary": {
            "total": len(rejected_log),
            "recent": [_record_to_dict(r) for r in rejected_log[-10:][::-1]],
        },
    }


@router.get("/sources-health")
def get_admin_sources_health(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return per-source health panel (status, last scrape, error count) for admins."""
    return build_sources_health(db)


@router.get("/throughput")
def get_pipeline_throughput(
    hours: int = Query(default=24, ge=1, le=168, description="Number of hours to aggregate"),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return hourly article ingestion throughput chart series (admin-only)."""
    return build_pipeline_throughput(db, hours=hours)


@router.get("/content-stats")
def get_content_stats(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return content breakdown across languages and categories (admin-only)."""
    return build_content_stats(db)


@router.get("/errors")
def get_pipeline_errors(
    limit: int = Query(default=100, ge=1, le=100, description="Max failures to return (up to 100)"),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return the last 100 scraper/pipeline failures (admin-only)."""
    return build_error_log(limit=limit)


@router.delete("/errors/clear")
def clear_pipeline_errors(
    admin_user: User = Depends(require_admin),
) -> Dict[str, str]:
    """Clear the in-memory pipeline error log (admin-only)."""
    pipeline_instance.clear_error_log()
    return {"status": "cleared"}


@router.get("/system-health")
def get_system_health(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Return system infrastructure health: DB size, Redis memory, Meilisearch index (admin-only)."""
    return build_system_health(db)


@router.post("/dashboard/trigger-scrape")
async def trigger_admin_scrape(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
) -> Dict[str, Any]:
    """Admin-protected manual trigger for a scraping cycle."""
    result = await pipeline_instance.run_scrape_cycle(db=db)
    return {"status": "completed", "triggered_by": admin_user.email, "result": result}


# ---------------------------------------------------------------------------
# Existing Endpoints (Issues 8 & 12 backwards-compatible)
# ---------------------------------------------------------------------------


@router.get("/scrape-health")
def get_scrape_health(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Get comprehensive health metrics for the news scraping pipeline.

    Returns per-source health status, success/error counts, cooldown status, and throughput.
    """
    return pipeline_instance.get_health_metrics(db=db)


@router.get("/recent-articles")
def get_recent_articles(
    limit: int = Query(default=10, ge=1, le=100, description="Max number of articles to return"),
    source_slug: Optional[str] = Query(default=None, description="Filter by source slug"),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    """Get the most recently scraped articles stored in the database."""
    return pipeline_instance.get_recent_articles(db=db, limit=limit, source_slug=source_slug)


@router.post("/trigger-scrape")
async def trigger_scrape(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Manually trigger an immediate scraping cycle across all sources."""
    result = await pipeline_instance.run_scrape_cycle(db=db)
    return {"status": "completed", "result": result}


@router.get("/rejected-articles")
def get_rejected_articles(
    limit: int = Query(default=50, ge=1, le=500, description="Max records to return"),
) -> Dict[str, Any]:
    """Return recent articles rejected by the quality filter.

    Returns:
        JSON with total count and list of rejection records (most-recent first).
    """
    qf = get_filter()
    log = qf.get_rejection_log()
    recent = log[-limit:][::-1]
    return {
        "total": len(log),
        "returned": len(recent),
        "rejections": [_record_to_dict(r) for r in recent],
    }


@router.delete("/rejected-articles/clear")
def clear_rejected_articles() -> Dict[str, str]:
    """Clear the in-memory rejection log (admin use only)."""
    get_filter().clear_log()
    return {"status": "cleared"}
