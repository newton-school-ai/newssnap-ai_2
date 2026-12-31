"""NewsSnap AI - Data Cleanup & 2-Week Retention Scheduler Tests (Issue 31).

Acceptance Criteria Covered:
- [x] Daily cleanup at 3 AM IST
- [x] Articles > 14 days archived, > 21 days hard deleted
- [x] Cascading removal of snaps, snap translations, comments, interactions, embeddings, images
- [x] Interaction aggregates preserved before raw interaction removal
- [x] Meilisearch index updated
- [x] Weekly VACUUM ANALYZE
- [x] Dry run mode available
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta
from unittest.mock import MagicMock

import pytest
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from src.config.settings import Language
from src.models.article import Article, ArticleEmbedding
from src.models.base import Base
from src.models.category import Category
from src.models.interaction import (
    Comment,
    Interaction,
    InteractionAggregate,
    InteractionType,
)
from src.models.snap import Snap, SnapTranslation
from src.models.source import Source
from src.models.user import User
from src.scheduler.cleanup import (
    cleanup_meilisearch_index,
    cleanup_orphan_images,
    hard_delete_expired_articles,
    run_cleanup_cycle,
    run_vacuum_analyze,
    soft_delete_old_articles,
)
from src.scheduler.jobs import (
    DATA_CLEANUP_JOB_ID,
    IST_TIMEZONE,
    WEEKLY_VACUUM_JOB_ID,
    create_scheduler,
)

TEST_DB_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=test_engine)
    yield
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def seed_entities(db):
    source = Source(
        name="Cleanup Test Times",
        slug="cleanup-test-times",
        base_url="https://cleanuptest.example.com",
        article_list_url="https://cleanuptest.example.com/news",
        language=Language.ENGLISH,
    )
    category = Category(slug="technology", name="Technology")
    user = User(
        email="cleanup_reader@example.com",
        name="Cleanup Reader",
        is_active=True,
        is_onboarded=True,
    )
    db.add_all([source, category, user])
    db.commit()
    return {"source": source, "category": category, "user": user}


def _create_article_bundle(
    db,
    seed,
    title: str,
    age_days: int,
    now: datetime,
    images_dir: str,
    url_suffix: str,
    with_interactions: bool = False,
):
    """Create an article with linked snap, translation, embedding, image, comments, interactions."""
    img_path = os.path.join(images_dir, f"{url_suffix}.jpg")
    with open(img_path, "wb") as f:
        f.write(b"fake-image-bytes")

    article = Article(
        title=title,
        body=f"Full body for {title}",
        source_id=seed["source"].id,
        category_id=seed["category"].id,
        language=Language.ENGLISH,
        source_url=f"https://cleanuptest.example.com/{url_suffix}",
        image_url=img_path,
        publish_time=now - timedelta(days=age_days),
        is_duplicate=False,
    )
    db.add(article)
    db.commit()

    snap = Snap(
        article_id=article.id,
        language=Language.ENGLISH,
        summary=f"60-word summary for {title}.",
        image_url=img_path,
    )
    db.add(snap)
    db.commit()

    translation = SnapTranslation(
        snap_id=snap.id,
        language=Language.HINDI,
        summary=f"Hindi translation for {title}.",
    )
    embedding = ArticleEmbedding(
        article_id=article.id,
        embedding=[0.1] * 384,
    )
    db.add_all([translation, embedding])

    if with_interactions:
        user_id = seed["user"].id
        db.add_all(
            [
                Interaction(
                    user_id=user_id,
                    article_id=article.id,
                    type=InteractionType.LIKE.value,
                ),
                Interaction(
                    user_id=user_id,
                    article_id=article.id,
                    type=InteractionType.BOOKMARK.value,
                ),
                Interaction(
                    user_id=user_id,
                    article_id=article.id,
                    type=InteractionType.SHARE.value,
                ),
                Interaction(
                    user_id=user_id,
                    article_id=article.id,
                    type=InteractionType.READ.value,
                    time_spent_seconds=42,
                ),
                Comment(
                    user_id=user_id,
                    article_id=article.id,
                    text="Great coverage!",
                ),
            ]
        )

    db.commit()
    return {"article": article, "snap": snap, "image_path": img_path}


class TestCleanupSchedulerJobs:
    """AC: Daily cleanup at 3 AM IST & Weekly VACUUM ANALYZE."""

    def test_daily_cleanup_and_weekly_vacuum_registered(self):
        scheduler = create_scheduler(async_mode=False)

        cleanup_job = scheduler.get_job(DATA_CLEANUP_JOB_ID)
        vacuum_job = scheduler.get_job(WEEKLY_VACUUM_JOB_ID)

        assert cleanup_job is not None
        assert isinstance(cleanup_job.trigger, CronTrigger)
        assert str(cleanup_job.trigger.timezone) == IST_TIMEZONE
        fields = {f.name: str(f) for f in cleanup_job.trigger.fields}
        assert fields["hour"] == "3"
        assert fields["minute"] == "0"

        assert vacuum_job is not None
        assert isinstance(vacuum_job.trigger, CronTrigger)
        assert str(vacuum_job.trigger.timezone) == IST_TIMEZONE
        v_fields = {f.name: str(f) for f in vacuum_job.trigger.fields}
        assert v_fields["day_of_week"] == "sun"
        assert v_fields["hour"] == "4"


class TestRetentionPolicyAndCascades:
    """AC: >14d soft deleted, >21d hard deleted with full cascade & preserved aggregates."""

    def test_soft_delete_and_hard_delete_with_aggregates_and_cascades(self, db, seed_entities, tmp_path):
        now = datetime.utcnow()
        images_dir = str(tmp_path)

        recent = _create_article_bundle(
            db, seed_entities, "Recent News", age_days=5, now=now, images_dir=images_dir, url_suffix="recent"
        )
        soft_target = _create_article_bundle(
            db, seed_entities, "16-Day News", age_days=16, now=now, images_dir=images_dir, url_suffix="soft"
        )
        expired = _create_article_bundle(
            db,
            seed_entities,
            "25-Day Expired News",
            age_days=25,
            now=now,
            images_dir=images_dir,
            url_suffix="expired",
            with_interactions=True,
        )

        # Unreferenced orphan image
        orphan_img = os.path.join(images_dir, "orphan_unused.jpg")
        with open(orphan_img, "wb") as f:
            f.write(b"orphan")

        expired_id = expired["article"].id
        expired_snap_id = expired["snap"].id

        mock_meili = MagicMock()
        mock_meili.is_healthy.return_value = True

        result = run_cleanup_cycle(
            db=db,
            soft_delete_days=14,
            hard_delete_days=21,
            dry_run=False,
            include_vacuum=True,
            images_dir=images_dir,
            meili_client=mock_meili,
            now=now,
        )

        # Verify soft delete (> 14 days and <= 21 days)
        assert result["soft_delete"]["archived_count"] == 1
        assert str(soft_target["article"].id) in result["soft_delete"]["archived_article_ids"]

        db.refresh(recent["article"])
        db.refresh(soft_target["article"])
        assert recent["article"].is_archived is False
        assert soft_target["article"].is_archived is True
        assert soft_target["article"].archived_at is not None

        # Verify hard delete (> 21 days) and cascading removals
        assert result["hard_delete"]["articles_deleted"] == 1
        assert result["hard_delete"]["snaps_deleted"] == 1
        assert result["hard_delete"]["snap_translations_deleted"] == 1
        assert result["hard_delete"]["comments_deleted"] == 1
        assert result["hard_delete"]["interactions_deleted"] == 4
        assert result["hard_delete"]["embeddings_deleted"] == 1
        assert result["hard_delete"]["aggregates_preserved"] == 1

        assert db.query(Article).filter(Article.id == expired_id).count() == 0
        assert db.query(Snap).filter(Snap.article_id == expired_id).count() == 0
        assert db.query(SnapTranslation).filter(SnapTranslation.snap_id == expired_snap_id).count() == 0
        assert db.query(Comment).filter(Comment.article_id == expired_id).count() == 0
        assert db.query(Interaction).filter(Interaction.article_id == expired_id).count() == 0
        assert db.query(ArticleEmbedding).filter(ArticleEmbedding.article_id == expired_id).count() == 0

        # Verify InteractionAggregate preserved accurately
        agg = db.query(InteractionAggregate).filter(InteractionAggregate.article_id_str == str(expired_id)).first()
        assert agg is not None
        assert agg.like_count == 1
        assert agg.bookmark_count == 1
        assert agg.share_count == 1
        assert agg.read_count == 1
        assert agg.comment_count == 1
        assert agg.total_time_spent_seconds == 42

        # Verify image cleanup: expired + orphan deleted, recent + soft kept
        assert not os.path.exists(expired["image_path"])
        assert not os.path.exists(orphan_img)
        assert os.path.exists(recent["image_path"])
        assert os.path.exists(soft_target["image_path"])
        assert result["orphan_images"]["deleted_count"] == 1

        # Verify Meilisearch de-indexed both archived and hard-deleted IDs
        mock_meili.delete_documents.assert_called_once()
        deleted_meili_ids = mock_meili.delete_documents.call_args[0][0]
        assert str(soft_target["article"].id) in deleted_meili_ids
        assert str(expired_id) in deleted_meili_ids

        # Verify VACUUM/ANALYZE ran cleanly
        assert result["vacuum_analyze"]["executed"] is True


class TestDryRunAndEdgeCases:
    """AC: Dry run mode makes zero mutations & helper edge cases behave safely."""

    def test_dry_run_makes_no_mutations(self, db, seed_entities, tmp_path):
        now = datetime.utcnow()
        images_dir = str(tmp_path)

        soft_target = _create_article_bundle(
            db, seed_entities, "Soft Dry", age_days=15, now=now, images_dir=images_dir, url_suffix="soft_dry"
        )
        expired = _create_article_bundle(
            db,
            seed_entities,
            "Expired Dry",
            age_days=24,
            now=now,
            images_dir=images_dir,
            url_suffix="expired_dry",
            with_interactions=True,
        )
        orphan_img = os.path.join(images_dir, "orphan_dry.jpg")
        with open(orphan_img, "wb") as f:
            f.write(b"orphan")

        mock_meili = MagicMock()
        mock_meili.is_healthy.return_value = True

        dry_res = run_cleanup_cycle(
            db=db,
            dry_run=True,
            include_vacuum=True,
            images_dir=images_dir,
            meili_client=mock_meili,
            now=now,
        )

        assert dry_res["dry_run"] is True
        assert dry_res["soft_delete"]["archived_count"] == 1
        assert dry_res["hard_delete"]["articles_deleted"] == 1
        assert dry_res["hard_delete"]["aggregates_preserved"] == 1
        assert len(dry_res["orphan_images"]["orphan_files"]) == 1
        assert dry_res["orphan_images"]["deleted_count"] == 0
        assert dry_res["meilisearch"]["status"] == "dry_run"
        assert dry_res["meilisearch"]["removed_count"] == 2
        assert dry_res["vacuum_analyze"]["executed"] is False
        assert dry_res["vacuum_analyze"]["dry_run"] is True

        # Confirm NO mutations occurred in DB, disk, or Meilisearch
        db.refresh(soft_target["article"])
        assert soft_target["article"].is_archived is False
        assert db.query(Article).filter(Article.id == expired["article"].id).count() == 1
        assert db.query(InteractionAggregate).count() == 0
        assert os.path.exists(expired["image_path"])
        assert os.path.exists(orphan_img)
        mock_meili.delete_documents.assert_not_called()

    def test_orphan_images_and_meilisearch_unavailable(self, db, tmp_path):
        empty_res = cleanup_orphan_images(db, images_dir=str(tmp_path / "missing"))
        assert empty_res["scanned_files"] == 0

        unhealthy_client = MagicMock()
        unhealthy_client.is_healthy.return_value = False
        meili_res = cleanup_meilisearch_index(["id-1", "id-2"], client=unhealthy_client)
        assert meili_res["status"] == "meilisearch_unavailable"
        assert meili_res["removed_count"] == 0
        unhealthy_client.delete_documents.assert_not_called()

        vac_dry = run_vacuum_analyze(db, dry_run=True)
        assert vac_dry["dry_run"] is True
        assert vac_dry["executed"] is False

        soft_none = soft_delete_old_articles(db)
        hard_none = hard_delete_expired_articles(db)
        assert soft_none["archived_count"] == 0
        assert hard_none["articles_deleted"] == 0
