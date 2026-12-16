"""NewsSnap AI - Admin Monitoring Dashboard API Tests (Issue 32).

Acceptance Criteria Covered:
- [x] Source health with status, last scrape, error count
- [x] Pipeline throughput chart (articles per hour)
- [x] Content stats by language and category
- [x] Error log (last 100 failures)
- [x] System health (DB size, Redis memory, Meilisearch index)
- [x] Admin role protection (401 unauthenticated, 403 non-admin, 200 admin)
- [x] Auto-refresh every 60 seconds (API metadata + React dashboard UI)
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from src.api.main import app
from src.config.database import get_db
from src.config.settings import Language, ScrapeType, UserRole
from src.models.article import Article
from src.models.base import Base
from src.models.category import Category
from src.models.snap import Snap
from src.models.source import Source
from src.models.user import User
from src.scheduler.scrape_pipeline import pipeline_instance
from src.utils.auth_utils import create_token

TEST_DB_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(autouse=True)
def setup_db_and_pipeline():
    Base.metadata.create_all(bind=test_engine)
    orig_health = {k: dict(v) for k, v in pipeline_instance.source_health.items()}
    orig_errors = list(pipeline_instance.error_log)
    yield
    pipeline_instance.source_health = orig_health
    pipeline_instance.error_log = orig_errors
    Base.metadata.drop_all(bind=test_engine)


@pytest.fixture
def db():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db):
    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def reader_user(db):
    user = User(
        email="reader@newssnap.ai",
        name="Standard Reader",
        role=UserRole.READER,
        is_active=True,
        is_onboarded=True,
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture
def admin_user(db):
    user = User(
        email="admin@newssnap.ai",
        name="Pipeline Admin",
        role=UserRole.ADMIN,
        is_active=True,
        is_onboarded=True,
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture
def reader_headers(reader_user):
    token = create_token({"sub": str(reader_user.id)})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin_headers(admin_user):
    token = create_token({"sub": str(admin_user.id)})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def seeded_monitoring_data(db):
    src_ok = Source(
        name="The Hindu",
        slug="the_hindu_test",
        base_url="https://thehindu.com",
        article_list_url="https://thehindu.com/news",
        language=Language.ENGLISH,
        scrape_type=ScrapeType.RSS,
        is_active=True,
        is_healthy=True,
        success_count=12,
        error_count=1,
        last_scrape_time=datetime.utcnow() - timedelta(minutes=10),
    )
    src_bad = Source(
        name="Broken Wire",
        slug="broken_wire_test",
        base_url="https://broken.example.com",
        article_list_url="https://broken.example.com/rss",
        language=Language.HINDI,
        scrape_type=ScrapeType.PLAYWRIGHT,
        is_active=True,
        is_healthy=False,
        success_count=2,
        error_count=6,
        last_scrape_time=datetime.utcnow() - timedelta(minutes=45),
    )
    cat_tech = Category(slug="technology", name="Technology")
    cat_sports = Category(slug="sports", name="Sports")
    db.add_all([src_ok, src_bad, cat_tech, cat_sports])
    db.commit()

    now_naive = datetime.utcnow().replace(minute=15, second=0, microsecond=0)
    a1 = Article(
        title="Tech AI Launch",
        body="Full technical article body for AI benchmark coverage.",
        source_id=src_ok.id,
        category_id=cat_tech.id,
        language=Language.ENGLISH,
        source_url="https://thehindu.com/tech-ai-1",
        publish_time=now_naive - timedelta(hours=1),
        created_at=now_naive - timedelta(hours=1),
        is_duplicate=False,
    )
    a2 = Article(
        title="Hindi Tech Update",
        body="Full technical Hindi article body for testing language stats.",
        source_id=src_bad.id,
        category_id=cat_tech.id,
        language=Language.HINDI,
        source_url="https://broken.example.com/hi-tech-2",
        publish_time=now_naive - timedelta(hours=3),
        created_at=now_naive - timedelta(hours=3),
        is_duplicate=False,
    )
    a3 = Article(
        title="Cricket Match Recap",
        body="Full sports article body in Tamil covering championship win.",
        source_id=src_ok.id,
        category_id=cat_sports.id,
        language=Language.TAMIL,
        source_url="https://thehindu.com/sports-3",
        publish_time=now_naive - timedelta(hours=3),
        created_at=now_naive - timedelta(hours=3),
        is_duplicate=True,
    )
    # Old article outside 24h throughput window
    a_old = Article(
        title="Last Week Story",
        body="Older story body outside the 24-hour window.",
        source_id=src_ok.id,
        category_id=cat_sports.id,
        language=Language.TELUGU,
        source_url="https://thehindu.com/old-4",
        publish_time=now_naive - timedelta(days=3),
        created_at=now_naive - timedelta(days=3),
        is_duplicate=False,
    )
    db.add_all([a1, a2, a3, a_old])
    db.commit()

    snap1 = Snap(
        article_id=a1.id,
        language=Language.ENGLISH,
        summary="Summary 1 for tech launch.",
    )
    snap2 = Snap(
        article_id=a2.id,
        language=Language.HINDI,
        summary="Summary 2 in Hindi.",
    )
    db.add_all([snap1, snap2])
    db.commit()
    return {"sources": [src_ok, src_bad], "articles": [a1, a2, a3, a_old]}


class TestAdminRoleProtection:
    """AC: Protected by admin role (401 without JWT, 403 for non-admin, 200 for admin)."""

    @pytest.mark.parametrize(
        "method,path",
        [
            ("GET", "/api/admin/dashboard"),
            ("GET", "/api/admin/sources-health"),
            ("GET", "/api/admin/throughput"),
            ("GET", "/api/admin/content-stats"),
            ("GET", "/api/admin/errors"),
            ("GET", "/api/admin/system-health"),
            ("DELETE", "/api/admin/errors/clear"),
        ],
    )
    def test_requires_authentication_and_admin_role(self, client, reader_headers, admin_headers, method, path):
        # 1. Unauthenticated -> 401
        r_anon = client.request(method, path)
        assert r_anon.status_code == 401

        # 2. Reader role -> 403
        r_reader = client.request(method, path, headers=reader_headers)
        assert r_reader.status_code == 403

        # 3. Admin role -> 200
        r_admin = client.request(method, path, headers=admin_headers)
        assert r_admin.status_code == 200


class TestMonitoringEndpoints:
    """AC: Source health, throughput chart, content stats, error log, and system health."""

    def test_source_health_panel(self, client, admin_headers, seeded_monitoring_data):
        pipeline_instance.record_failure("broken_wire_test", "HTTP 503 Timeout", now=datetime.now(timezone.utc))
        res = client.get("/api/admin/sources-health", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()

        assert "sources" in data
        assert "summary" in data
        assert data["summary"]["total_sources"] >= 2

        by_slug = {s["slug"]: s for s in data["sources"]}
        assert "the_hindu_test" in by_slug
        assert "broken_wire_test" in by_slug
        assert by_slug["broken_wire_test"]["error_count"] >= 1
        assert by_slug["broken_wire_test"]["last_error"] == "HTTP 503 Timeout"
        assert by_slug["broken_wire_test"]["is_healthy"] is False

    def test_throughput_articles_per_hour(self, client, admin_headers, seeded_monitoring_data):
        res = client.get("/api/admin/throughput?hours=24", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()

        assert data["hours"] == 24
        assert len(data["series"]) == 24
        # 3 articles created within last 24h; 1 created 3 days ago excluded
        assert data["total_articles"] == 3
        assert data["peak_per_hour"] == 2
        assert data["avg_per_hour"] == round(3 / 24, 2)

    def test_content_stats_by_language_and_category(self, client, admin_headers, seeded_monitoring_data):
        res = client.get("/api/admin/content-stats", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()

        assert data["totals"]["articles"] == 4
        assert data["totals"]["duplicate_articles"] == 1
        assert data["totals"]["unique_articles"] == 3
        assert data["totals"]["snaps"] == 2

        lang_map = {item["language"]: item for item in data["by_language"]}
        assert lang_map["en"]["articles"] == 1
        assert lang_map["hi"]["articles"] == 1
        assert lang_map["ta"]["articles"] == 1
        assert lang_map["te"]["articles"] == 1
        assert lang_map["kn"]["articles"] == 0

        cat_map = {item["category"]: item for item in data["by_category"]}
        assert cat_map["technology"]["articles"] == 2
        assert cat_map["sports"]["articles"] == 2

    def test_error_log_keeps_last_100_failures(self, client, admin_headers):
        pipeline_instance.clear_error_log()
        base = datetime(2026, 6, 10, 0, 0, tzinfo=timezone.utc)
        for i in range(125):
            pipeline_instance.record_failure(
                slug="stress_source",
                error_msg=f"Failure #{i}",
                now=base + timedelta(seconds=i),
            )

        res = client.get("/api/admin/errors", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()

        assert data["total_recorded"] == 100
        assert data["returned"] == 100
        assert data["max_entries"] == 100
        assert data["errors"][0]["error_message"] == "Failure #124"
        assert data["errors"][-1]["error_message"] == "Failure #25"

        clear_res = client.delete("/api/admin/errors/clear", headers=admin_headers)
        assert clear_res.status_code == 200
        after_res = client.get("/api/admin/errors", headers=admin_headers).json()
        assert after_res["total_recorded"] == 0
        assert after_res["errors"] == []

    def test_system_health_db_redis_and_meilisearch(self, client, admin_headers, seeded_monitoring_data):
        mock_redis = MagicMock()
        mock_redis.info.side_effect = lambda section="": (
            {"used_memory": 4194304, "used_memory_human": "4.00M", "used_memory_peak_human": "5.00M"}
            if section == "memory"
            else {"connected_clients": 3}
        )
        mock_redis.dbsize.return_value = 42

        mock_meili_index = MagicMock()
        mock_meili_index.get_stats.return_value = {
            "numberOfDocuments": 128,
            "isIndexing": False,
        }

        with (
            patch("src.api.admin.get_redis_client", return_value=mock_redis),
            patch("src.api.admin.meilisearch_client.is_healthy", return_value=True),
            patch(
                "src.api.admin.meilisearch_client.get_index",
                return_value=mock_meili_index,
            ),
        ):
            res = client.get("/api/admin/system-health", headers=admin_headers)

        assert res.status_code == 200
        data = res.json()

        assert data["overall_status"] == "healthy"
        assert data["database"]["status"] == "healthy"
        assert data["database"]["dialect"] == "sqlite"
        assert data["database"]["size_bytes"] > 0
        assert data["database"]["counts"]["articles"] == 4

        assert data["redis"]["status"] == "healthy"
        assert data["redis"]["used_memory_human"] == "4.00M"
        assert data["redis"]["keys_count"] == 42

        assert data["meilisearch"]["status"] == "healthy"
        assert data["meilisearch"]["number_of_documents"] == 128

    def test_unified_dashboard_and_frontend_files(self, client, admin_headers, seeded_monitoring_data):
        res = client.get("/api/admin/dashboard?hours=24", headers=admin_headers)
        assert res.status_code == 200
        payload = res.json()

        assert payload["refresh_interval_seconds"] == 60
        assert payload["admin"]["email"] == "admin@newssnap.ai"
        for key in (
            "source_health",
            "throughput",
            "content_stats",
            "error_log",
            "system_health",
        ):
            assert key in payload

        # Verify React web admin dashboard artifacts & 60s auto-refresh exist
        admin_dir = os.path.join("frontend", "admin")
        expected_files = [
            "package.json",
            "tsconfig.json",
            "vite.config.ts",
            "index.html",
            os.path.join("src", "App.tsx"),
            os.path.join("src", "api.ts"),
            os.path.join("src", "types.ts"),
            os.path.join("src", "styles.css"),
            os.path.join("src", "components", "SourceHealthTable.tsx"),
            os.path.join("src", "components", "ThroughputChart.tsx"),
            os.path.join("src", "components", "ContentStatsPanel.tsx"),
            os.path.join("src", "components", "ErrorLogPanel.tsx"),
            os.path.join("src", "components", "SystemHealthPanel.tsx"),
        ]
        for rel_path in expected_files:
            assert os.path.isfile(os.path.join(admin_dir, rel_path))

        with open(os.path.join(admin_dir, "src", "App.tsx"), encoding="utf-8") as f:
            app_src = f.read()
        assert "AUTO_REFRESH_SECONDS = 60" in app_src
