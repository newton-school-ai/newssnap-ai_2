"""NewsSnap AI - Data Cleanup & 2-Week Retention Scheduler (Issue 31).

Implements:
- Daily cleanup policy:
  - Soft delete (archive) articles > 14 days old
  - Hard delete articles > 21 days old
- Interaction aggregation preserved in interaction_aggregates before raw event deletion
- Cascading removal of snaps, snap translations, comments, interactions, and embeddings
- Orphan image cleanup from data/snaps
- Meilisearch search index cleanup
- Weekly VACUUM ANALYZE maintenance
- Full Dry-Run mode returning audit counts without mutating data
"""

from __future__ import annotations

import logging
import os
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Set
from urllib.parse import urlparse

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.config.settings import settings
from src.models.article import Article, ArticleEmbedding
from src.models.interaction import Comment, Interaction, InteractionAggregate, InteractionType
from src.models.snap import Snap, SnapTranslation
from src.models.story import Story, StoryArticle
from src.search.meilisearch_client import meilisearch_client
from src.utils.cache import invalidate_feed_cache

logger = logging.getLogger(__name__)


def _extract_local_image_candidates(raw_url: Optional[str], images_dir: str) -> List[str]:
    """Resolve candidate local filesystem paths for an article/snap image URL."""
    if not raw_url:
        return []

    candidates: List[str] = []
    clean = str(raw_url).strip()
    if not clean:
        return candidates

    parsed = urlparse(clean)
    if parsed.scheme in ("http", "https"):
        filename = os.path.basename(parsed.path)
        if filename:
            candidates.append(os.path.join(images_dir, filename))
        return candidates

    candidates.append(clean)
    if not os.path.isabs(clean):
        candidates.append(os.path.join(images_dir, os.path.basename(clean)))
    return candidates


def aggregate_interactions_for_articles(
    db: Session,
    articles: List[Article],
    dry_run: bool = False,
) -> Dict[str, int]:
    """Aggregate raw Interaction & Comment counts into InteractionAggregate before deletion."""
    if not articles:
        return {"articles_aggregated": 0, "raw_interactions_aggregated": 0}

    article_ids = [art.id for art in articles]
    raw_interactions = db.query(Interaction).filter(Interaction.article_id.in_(article_ids)).all()
    comments = db.query(Comment).filter(Comment.article_id.in_(article_ids)).all()

    stats_by_article: Dict[str, Dict[str, int]] = {
        str(art.id): {
            "like": 0,
            "bookmark": 0,
            "share": 0,
            "read": 0,
            "comment": 0,
            "time_spent": 0,
        }
        for art in articles
    }

    for inter in raw_interactions:
        bucket = stats_by_article.get(str(inter.article_id))
        if not bucket:
            continue
        if inter.type == InteractionType.LIKE.value:
            bucket["like"] += 1
        elif inter.type == InteractionType.BOOKMARK.value:
            bucket["bookmark"] += 1
        elif inter.type == InteractionType.SHARE.value:
            bucket["share"] += 1
        elif inter.type == InteractionType.READ.value:
            bucket["read"] += 1
            bucket["time_spent"] += int(inter.time_spent_seconds or 0)

    for cmt in comments:
        bucket = stats_by_article.get(str(cmt.article_id))
        if bucket:
            bucket["comment"] += 1

    if dry_run:
        return {
            "articles_aggregated": len(articles),
            "raw_interactions_aggregated": len(raw_interactions),
        }

    aggregated_count = 0
    now = datetime.utcnow()

    for art in articles:
        art_id_str = str(art.id)
        bucket = stats_by_article[art_id_str]
        lang_val = art.language.value if hasattr(art.language, "value") else str(art.language or "en")

        existing = db.query(InteractionAggregate).filter(InteractionAggregate.article_id_str == art_id_str).first()
        if existing:
            existing.like_count = max(existing.like_count, bucket["like"])
            existing.bookmark_count = max(existing.bookmark_count, bucket["bookmark"])
            existing.share_count = max(existing.share_count, bucket["share"])
            existing.read_count = max(existing.read_count, bucket["read"])
            existing.comment_count = max(existing.comment_count, bucket["comment"])
            existing.total_time_spent_seconds = max(existing.total_time_spent_seconds, bucket["time_spent"])
            existing.aggregated_at = now
        else:
            agg = InteractionAggregate(
                article_id_str=art_id_str,
                category_id=art.category_id,
                source_id=art.source_id,
                language=lang_val,
                like_count=bucket["like"],
                bookmark_count=bucket["bookmark"],
                share_count=bucket["share"],
                read_count=bucket["read"],
                comment_count=bucket["comment"],
                total_time_spent_seconds=bucket["time_spent"],
                publish_time=art.publish_time,
                aggregated_at=now,
            )
            db.add(agg)
        aggregated_count += 1

    db.flush()
    return {
        "articles_aggregated": aggregated_count,
        "raw_interactions_aggregated": len(raw_interactions),
    }


def soft_delete_old_articles(
    db: Session,
    soft_delete_days: int = 14,
    hard_delete_days: int = 21,
    dry_run: bool = False,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Soft-delete (archive) active articles older than 14 days (and <= 21 days)."""
    ref_time = now or datetime.utcnow()
    soft_cutoff = ref_time - timedelta(days=soft_delete_days)
    hard_cutoff = ref_time - timedelta(days=hard_delete_days)

    candidates = (
        db.query(Article)
        .filter(
            Article.publish_time < soft_cutoff,
            Article.publish_time >= hard_cutoff,
            Article.is_archived.is_(False),
        )
        .all()
    )

    archived_ids = [str(art.id) for art in candidates]

    if not dry_run and candidates:
        for art in candidates:
            art.is_archived = True
            art.archived_at = ref_time
        db.commit()

    return {
        "archived_count": len(archived_ids),
        "archived_article_ids": archived_ids,
        "soft_cutoff": soft_cutoff.isoformat(),
    }


def hard_delete_expired_articles(
    db: Session,
    hard_delete_days: int = 21,
    dry_run: bool = False,
    now: Optional[datetime] = None,
    images_dir: Optional[str] = None,
) -> Dict[str, Any]:
    """Hard-delete articles older than 21 days with full cascade & interaction aggregation."""
    ref_time = now or datetime.utcnow()
    hard_cutoff = ref_time - timedelta(days=hard_delete_days)
    resolved_images_dir = images_dir or settings.SNAPS_IMAGE_DIR

    expired_articles = db.query(Article).filter(Article.publish_time < hard_cutoff).all()
    if not expired_articles:
        return {
            "articles_deleted": 0,
            "snaps_deleted": 0,
            "snap_translations_deleted": 0,
            "comments_deleted": 0,
            "interactions_deleted": 0,
            "embeddings_deleted": 0,
            "aggregates_preserved": 0,
            "deleted_article_ids": [],
            "image_files_removed": [],
        }

    article_ids = [art.id for art in expired_articles]
    article_id_strs = [str(aid) for aid in article_ids]

    # 1. Preserve interaction aggregates BEFORE removing raw events
    agg_stats = aggregate_interactions_for_articles(db, expired_articles, dry_run=dry_run)

    # Gather related rows for counting & explicit cleanup
    snaps = db.query(Snap).filter(Snap.article_id.in_(article_ids)).all()
    snap_ids = [s.id for s in snaps]
    translations_count = (
        db.query(SnapTranslation).filter(SnapTranslation.snap_id.in_(snap_ids)).count() if snap_ids else 0
    )
    comments_count = db.query(Comment).filter(Comment.article_id.in_(article_ids)).count()
    interactions_count = db.query(Interaction).filter(Interaction.article_id.in_(article_ids)).count()
    embeddings_count = db.query(ArticleEmbedding).filter(ArticleEmbedding.article_id.in_(article_ids)).count()

    # Collect local image files referenced by expired articles/snaps
    image_candidates: Set[str] = set()
    for art in expired_articles:
        for p in _extract_local_image_candidates(art.image_url, resolved_images_dir):
            if os.path.isfile(p):
                image_candidates.add(p)
    for snap in snaps:
        for p in _extract_local_image_candidates(snap.image_url, resolved_images_dir):
            if os.path.isfile(p):
                image_candidates.add(p)

    if dry_run:
        return {
            "articles_deleted": len(expired_articles),
            "snaps_deleted": len(snaps),
            "snap_translations_deleted": translations_count,
            "comments_deleted": comments_count,
            "interactions_deleted": interactions_count,
            "embeddings_deleted": embeddings_count,
            "aggregates_preserved": agg_stats["articles_aggregated"],
            "deleted_article_ids": article_id_strs,
            "image_files_removed": sorted(image_candidates),
        }

    # 2. Detach non-cascading self/story references cleanly
    db.query(Story).filter(Story.primary_article_id.in_(article_ids)).update(
        {Story.primary_article_id: None}, synchronize_session=False
    )
    db.query(Article).filter(Article.primary_article_id.in_(article_ids)).update(
        {Article.primary_article_id: None}, synchronize_session=False
    )
    db.query(StoryArticle).filter(StoryArticle.article_id.in_(article_ids)).delete(synchronize_session=False)

    # 3. Cascade delete dependent rows explicitly (ensures SQLite & Postgres consistency)
    if snap_ids:
        db.query(SnapTranslation).filter(SnapTranslation.snap_id.in_(snap_ids)).delete(synchronize_session=False)
    db.query(Snap).filter(Snap.article_id.in_(article_ids)).delete(synchronize_session=False)
    db.query(Comment).filter(Comment.article_id.in_(article_ids)).delete(synchronize_session=False)
    db.query(Interaction).filter(Interaction.article_id.in_(article_ids)).delete(synchronize_session=False)
    db.query(ArticleEmbedding).filter(ArticleEmbedding.article_id.in_(article_ids)).delete(synchronize_session=False)
    db.query(Article).filter(Article.id.in_(article_ids)).delete(synchronize_session=False)

    db.commit()

    # 4. Remove image files tied to hard-deleted articles
    removed_files: List[str] = []
    for path in sorted(image_candidates):
        try:
            if os.path.isfile(path):
                os.remove(path)
                removed_files.append(path)
        except OSError as exc:
            logger.warning("Failed to remove image file %s: %s", path, exc)

    # Invalidate feed caches
    invalidate_feed_cache()

    return {
        "articles_deleted": len(expired_articles),
        "snaps_deleted": len(snaps),
        "snap_translations_deleted": translations_count,
        "comments_deleted": comments_count,
        "interactions_deleted": interactions_count,
        "embeddings_deleted": embeddings_count,
        "aggregates_preserved": agg_stats["articles_aggregated"],
        "deleted_article_ids": article_id_strs,
        "image_files_removed": removed_files,
    }


def cleanup_orphan_images(
    db: Session,
    images_dir: Optional[str] = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """Remove local image files in images_dir not referenced by any active Article or Snap."""
    target_dir = images_dir or settings.SNAPS_IMAGE_DIR
    if not os.path.isdir(target_dir):
        return {
            "images_dir": target_dir,
            "scanned_files": 0,
            "orphan_files": [],
            "deleted_count": 0,
        }

    referenced_paths: Set[str] = set()
    referenced_names: Set[str] = set()

    for (img_url,) in db.query(Article.image_url).filter(Article.image_url.isnot(None)).all():
        for p in _extract_local_image_candidates(img_url, target_dir):
            referenced_paths.add(os.path.abspath(p))
            referenced_names.add(os.path.basename(p))

    for (snap_img,) in db.query(Snap.image_url).filter(Snap.image_url.isnot(None)).all():
        for p in _extract_local_image_candidates(snap_img, target_dir):
            referenced_paths.add(os.path.abspath(p))
            referenced_names.add(os.path.basename(p))

    scanned_files = 0
    orphan_files: List[str] = []
    deleted_count = 0

    for entry in sorted(os.listdir(target_dir)):
        if entry.startswith("."):
            continue
        full_path = os.path.join(target_dir, entry)
        if not os.path.isfile(full_path):
            continue

        scanned_files += 1
        abs_path = os.path.abspath(full_path)
        if abs_path not in referenced_paths and entry not in referenced_names:
            orphan_files.append(full_path)
            if not dry_run:
                try:
                    os.remove(full_path)
                    deleted_count += 1
                except OSError as exc:
                    logger.warning("Failed to delete orphan image %s: %s", full_path, exc)

    return {
        "images_dir": target_dir,
        "scanned_files": scanned_files,
        "orphan_files": orphan_files,
        "deleted_count": 0 if dry_run else deleted_count,
    }


def cleanup_meilisearch_index(
    article_ids: List[str],
    client: Optional[Any] = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """Delete archived and hard-deleted article documents from Meilisearch."""
    unique_ids = list(dict.fromkeys([str(aid) for aid in article_ids if aid]))
    if not unique_ids:
        return {"removed_count": 0, "document_ids": [], "status": "no_documents"}

    if dry_run:
        return {
            "removed_count": len(unique_ids),
            "document_ids": unique_ids,
            "status": "dry_run",
        }

    search_client = client or meilisearch_client
    try:
        if search_client.is_healthy():
            search_client.delete_documents(unique_ids)
            return {
                "removed_count": len(unique_ids),
                "document_ids": unique_ids,
                "status": "deleted",
            }
        return {
            "removed_count": 0,
            "document_ids": unique_ids,
            "status": "meilisearch_unavailable",
        }
    except Exception as exc:
        logger.warning("Meilisearch cleanup failed: %s", exc)
        return {
            "removed_count": 0,
            "document_ids": unique_ids,
            "status": f"error: {exc}",
        }


def run_vacuum_analyze(
    db: Session,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """Run weekly VACUUM ANALYZE on PostgreSQL (or ANALYZE/VACUUM on SQLite)."""
    bind = db.get_bind()
    dialect_name = bind.dialect.name if bind is not None else "unknown"
    sql_cmd = "VACUUM ANALYZE;" if dialect_name == "postgresql" else "VACUUM;"

    if dry_run:
        return {
            "executed": False,
            "dry_run": True,
            "dialect": dialect_name,
            "sql": sql_cmd,
        }

    try:
        db.commit()
        if dialect_name == "postgresql":
            with bind.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
                conn.execute(text("VACUUM ANALYZE"))
        else:
            with bind.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
                conn.execute(text("ANALYZE"))
                if bind.url.database and bind.url.database != ":memory:":
                    conn.execute(text("VACUUM"))

        return {
            "executed": True,
            "dry_run": False,
            "dialect": dialect_name,
            "sql": sql_cmd,
        }
    except Exception as exc:
        logger.warning("VACUUM ANALYZE skipped/failed (%s): %s", dialect_name, exc)
        return {
            "executed": False,
            "dry_run": False,
            "dialect": dialect_name,
            "sql": sql_cmd,
            "error": str(exc),
        }


def run_cleanup_cycle(
    db: Session,
    soft_delete_days: Optional[int] = None,
    hard_delete_days: Optional[int] = None,
    dry_run: bool = False,
    include_vacuum: bool = False,
    images_dir: Optional[str] = None,
    meili_client: Optional[Any] = None,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Execute the full 2-week retention cleanup cycle."""
    soft_days = soft_delete_days if soft_delete_days is not None else settings.CLEANUP_SOFT_DELETE_DAYS
    hard_days = hard_delete_days if hard_delete_days is not None else settings.CLEANUP_HARD_DELETE_DAYS
    ref_time = now or datetime.utcnow()

    soft_result = soft_delete_old_articles(
        db=db,
        soft_delete_days=soft_days,
        hard_delete_days=hard_days,
        dry_run=dry_run,
        now=ref_time,
    )

    hard_result = hard_delete_expired_articles(
        db=db,
        hard_delete_days=hard_days,
        dry_run=dry_run,
        now=ref_time,
        images_dir=images_dir,
    )

    orphan_result = cleanup_orphan_images(
        db=db,
        images_dir=images_dir,
        dry_run=dry_run,
    )

    ids_to_deindex = soft_result["archived_article_ids"] + hard_result["deleted_article_ids"]
    meili_result = cleanup_meilisearch_index(
        article_ids=ids_to_deindex,
        client=meili_client,
        dry_run=dry_run,
    )

    vacuum_result = (
        run_vacuum_analyze(db=db, dry_run=dry_run) if include_vacuum else {"executed": False, "skipped": True}
    )

    return {
        "dry_run": dry_run,
        "schedule": "03:00 IST",
        "retention_policy": {
            "soft_delete_days": soft_days,
            "hard_delete_days": hard_days,
        },
        "soft_delete": soft_result,
        "hard_delete": hard_result,
        "orphan_images": orphan_result,
        "meilisearch": meili_result,
        "vacuum_analyze": vacuum_result,
    }
