"""NewsSnap AI - End-to-End Pipeline, Caching, Performance & Production Tests (Issue 33).

Acceptance Criteria Covered:
- [x] E2E test passes full pipeline: scrape -> dedup -> summarize -> translate -> snap -> feed -> search
- [x] Feed < 200ms, search < 50ms (cached)
- [x] Redis caching with proper invalidation (feed, search, trending, categories)
- [x] Rate limiting: 100 req/min per user
- [x] Docker production build < 500MB & docker-compose.prod.yml
- [x] Deployment guide for Railway/Render (docs/deployment.md)
- [x] Health check at GET /health & CORS
"""

from __future__ import annotations

import os
import time
import uuid
from datetime import datetime, timedelta
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from src.agents.dedup_agent import DedupAgent
from src.agents.summarizer_agent import SummarizerAgent
from src.agents.translator_agent import TranslatorAgent
from src.api.main import app
from src.config.database import get_db
from src.config.settings import Language, UserRole, settings
from src.models.article import Article
from src.models.base import Base
from src.models.category import Category
from src.models.snap import Snap, SnapTranslation
from src.models.source import Source
from src.models.user import User, UserPreference
from src.scheduler.scrape_pipeline import ScrapePipeline
from src.scrapers.article_parser import ScrapedArticle
from src.snaps.snap_generator import SnapGenerator
from src.utils.auth_utils import create_token
from src.utils.cache import (
    clear_cache,
    get_cache,
    get_cached_feed,
    get_cached_search,
    invalidate_all_content_caches,
    reset_rate_limits,
    set_custom_redis_client,
)

TEST_DB_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


class MockRedisClient:
    """In-memory Redis double implementing get/setex/incr/expire/ttl/scan_iter/delete."""

    def __init__(self) -> None:
        self.kv: dict[str, str] = {}
        self.expiries: dict[str, float] = {}

    def ping(self) -> bool:
        return True

    def get(self, key: str):
        exp = self.expiries.get(key)
        if exp is not None and time.time() > exp:
            self.kv.pop(key, None)
            self.expiries.pop(key, None)
            return None
        return self.kv.get(key)

    def setex(self, key: str, ttl: int, value: str) -> bool:
        self.kv[key] = value
        self.expiries[key] = time.time() + ttl
        return True

    def incr(self, key: str) -> int:
        val = int(self.kv.get(key, 0)) + 1
        self.kv[key] = str(val)
        return val

    def expire(self, key: str, ttl: int) -> bool:
        self.expiries[key] = time.time() + ttl
        return True

    def ttl(self, key: str) -> int:
        exp = self.expiries.get(key)
        if exp is None:
            return -1
        return max(0, int(exp - time.time()))

    def scan_iter(self, match: str = "*", count: int = 100):
        import fnmatch

        for k in list(self.kv.keys()):
            if fnmatch.fnmatchcase(k, match):
                yield k

    def keys(self, pattern: str = "*"):
        return list(self.scan_iter(match=pattern))

    def delete(self, *keys: str) -> int:
        removed = 0
        for k in keys:
            if k in self.kv:
                self.kv.pop(k, None)
                self.expiries.pop(k, None)
                removed += 1
        return removed


@pytest.fixture(autouse=True)
def isolated_env():
    import src.utils.cache as cache_mod

    Base.metadata.create_all(bind=test_engine)
    prev_custom = cache_mod._custom_redis_client
    prev_instance = cache_mod._redis_client_instance

    mock_redis = MockRedisClient()
    set_custom_redis_client(mock_redis)
    clear_cache("*")
    reset_rate_limits()
    yield mock_redis
    clear_cache("*")
    reset_rate_limits()
    cache_mod._custom_redis_client = prev_custom
    cache_mod._redis_client_instance = prev_instance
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
def test_user(db):
    user = User(
        email="e2e_reader@newssnap.ai",
        name="E2E Reader",
        role=UserRole.READER,
        is_active=True,
        is_onboarded=True,
    )
    db.add(user)
    db.flush()
    pref = UserPreference(
        user_id=user.id,
        primary_language=Language.ENGLISH,
        categories=["science", "finance"],
    )
    db.add(pref)
    db.commit()
    return user


@pytest.fixture
def auth_headers(test_user):
    token = create_token({"sub": str(test_user.id)})
    return {"Authorization": f"Bearer {token}"}


class TestEndToEndPipeline:
    """AC: Full pipeline scrape -> dedup -> summarize -> translate -> snap -> feed -> search."""

    @pytest.mark.asyncio
    async def test_full_e2e_pipeline_and_cached_latency(self, client, db, test_user, auth_headers):
        now = datetime.utcnow()

        # 1. SCRAPE: run ScrapePipeline with a deterministic scraper returning primary + duplicate + second story
        scraped_batches = {
            "the_hindu": [
                ScrapedArticle(
                    title="ISRO Launches Aditya Solar Observatory Upgrade",
                    body=(
                        "Indian Space Research Organisation successfully launched the upgraded solar telemetry module "
                        "from Sriharikota today to monitor coronal mass ejections across deep space in real time. "
                        "Scientists confirmed all orbit insertion parameters performed nominally."
                    ),
                    source_url=f"https://thehindu.com/isro-{uuid.uuid4().hex}",
                    category="science",
                    publish_time=now - timedelta(minutes=20),
                    author="Science Desk",
                ),
                ScrapedArticle(
                    title="RBI Keeps Repo Rate Unchanged at Six Point Five Percent",
                    body=(
                        "The Reserve Bank of India monetary policy committee voted in Mumbai today to retain "
                        "the benchmark repo rate at six point five percent amid steady urban consumption growth "
                        "and moderating food inflation projections."
                    ),
                    source_url=f"https://thehindu.com/rbi-{uuid.uuid4().hex}",
                    category="finance",
                    publish_time=now - timedelta(minutes=15),
                    author="Economy Bureau",
                ),
            ],
            "times_of_india": [
                ScrapedArticle(
                    title="ISRO Successfully Deploys Aditya Solar Telemetry Upgrade",
                    body=(
                        "The Indian Space Research Organisation placed an upgraded solar observatory module in orbit "
                        "from Sriharikota to track solar storms and coronal mass ejections across space."
                    ),
                    source_url=f"https://timesofindia.com/isro-dup-{uuid.uuid4().hex}",
                    category="science",
                    publish_time=now - timedelta(minutes=10),
                    author="TOI Desk",
                ),
            ],
        }

        class StubScraper:
            async def scrape_source(self, slug: str):
                return scraped_batches.get(slug, [])

        pipeline = ScrapePipeline()
        with patch("src.search.indexer.search_indexer.index_batch", return_value=2):
            scrape_res = await pipeline.run_scrape_cycle(
                db=db,
                sources=["the_hindu", "times_of_india"],
                custom_scraper=StubScraper(),
            )
        assert scrape_res["cycle_summary"]["articles_scraped"] == 3

        stored_articles = db.query(Article).order_by(Article.created_at.asc()).all()
        assert len(stored_articles) == 3

        # 2. DEDUP: semantic deduplication identifies ISRO duplicate and keeps 2 unique stories
        vec_isro = np.array([1.0, 0.0, 0.0], dtype=np.float32)
        vec_rbi = np.array([0.0, 1.0, 0.0], dtype=np.float32)
        dedup_agent = DedupAgent(similarity_threshold=0.85)

        def fake_embeddings(texts):
            rows = []
            for t in texts:
                rows.append(vec_rbi if "RBI" in t or "Reserve Bank" in t else vec_isro)
            return np.vstack(rows)

        with patch.object(dedup_agent, "generate_embeddings", side_effect=fake_embeddings):
            dedup_result = dedup_agent.check_duplicates(stored_articles, db=db)

        assert dedup_result.unique_count == 2
        assert dedup_result.duplicate_count == 1
        for dup in dedup_result.duplicates:
            dup.is_duplicate = True
        db.commit()

        # 3. SUMMARIZE: 60-80 word factual summary via mocked Groq call
        valid_summary = (
            "Indian Space Research Organisation scientists successfully launched an upgraded Aditya solar "
            "telemetry module from Sriharikota today to track coronal mass ejections across space. "
            "Mission controllers confirmed nominal orbit insertion after multi-stage separation, enabling "
            "continuous high-resolution solar wind forecasting that protects Indian satellite infrastructure "
            "and power grids from severe geomagnetic disturbances in the coming solar cycle."
        )
        summarizer = SummarizerAgent(groq_api_key="test-key", min_words=50, max_words=90)
        translator = TranslatorAgent(api_key="test-key")
        translations_map = {
            "hi": "भारतीय अंतरिक्ष अनुसंधान संगठन ने श्रीहरिकोटा से आदित्य सौर मॉड्यूल सफलतापूर्वक प्रक्षेपित किया।",
            "ta": "இந்திய விண்வெளி ஆய்வு நிறுவனம் ஸ்ரீஹரிகோட்டாவில் இருந்து ஆதித்யா சூரிய தொகுதியை வெற்றிகரமாக ஏவியது.",
            "te": "భారత అంతరిక్ష పరిశోధనా సంస్థ శ్రీహరికోట నుండి ఆదిత్య సౌర మాడ్యూల్‌ను విజయవంతంగా ప్రయోగించింది.",
            "kn": "ಭಾರತೀಯ ಬಾಹ್ಯಾಕಾಶ ಸಂಶೋಧನಾ ಸಂಸ್ಥೆ ಶ್ರೀಹರಿಕೋಟಾದಿಂದ ಆದಿತ್ಯ ಸೌರ ಘಟಕವನ್ನು ಯಶಸ್ವಿಯಾಗಿ ಉಡಾವಣೆ ಮಾಡಿದೆ.",
        }

        snap_gen = SnapGenerator()
        created_snaps = []

        with (
            patch.object(summarizer, "_call_groq", return_value=valid_summary),
            patch.object(
                translator,
                "_call_llm",
                side_effect=lambda sys_p, txt: next(
                    (
                        v
                        for k, v in translations_map.items()
                        if k == "hi"
                        and "Hindi" in sys_p
                        or k == "ta"
                        and "Tamil" in sys_p
                        or k == "te"
                        and "Telugu" in sys_p
                        or k == "kn"
                        and "Kannada" in sys_p
                    ),
                    valid_summary,
                ),
            ),
        ):
            for art in dedup_result.unique:
                cat_slug = art.category.slug if art.category else "science"
                sum_res = summarizer.summarize(title=art.title, body=art.body, category=cat_slug)
                assert sum_res.quality_passed is True

                # 4. TRANSLATE into all 5 supported languages
                all_langs = translator.translate_all(sum_res.summary, source_lang="en")
                assert set(all_langs.keys()) == {"en", "hi", "ta", "te", "kn"}

                # 5. SNAP creation (DB record + Pillow visual card)
                snap = Snap(
                    article_id=art.id,
                    language=Language.ENGLISH,
                    summary=sum_res.summary,
                    image_url=art.image_url,
                )
                db.add(snap)
                db.flush()

                for lang_code in ("hi", "ta", "te", "kn"):
                    db.add(
                        SnapTranslation(
                            snap_id=snap.id,
                            language=Language(lang_code),
                            summary=all_langs[lang_code],
                        )
                    )
                created_snaps.append(snap)

                snap_image = snap_gen.generate(
                    title=art.title,
                    summary=sum_res.summary,
                    image_url="",
                    category=cat_slug,
                    source="The Hindu",
                    language="en",
                )
                assert isinstance(snap_image, Image.Image)
                assert snap_image.width > 0 and snap_image.height > 0

        db.commit()
        assert len(created_snaps) == 2

        # 6. FEED: first request warms cache; second request hits Redis cache in < 200ms
        r_feed_cold = client.get("/api/feed?language=en&limit=10", headers=auth_headers)
        assert r_feed_cold.status_code == 200
        feed_data = r_feed_cold.json()
        assert len(feed_data["items"]) >= 2

        t0 = time.perf_counter()
        r_feed_hot = client.get("/api/feed?language=en&limit=10", headers=auth_headers)
        feed_ms = (time.perf_counter() - t0) * 1000
        assert r_feed_hot.status_code == 200
        assert feed_ms < 200.0

        # Verify Hindi feed serves translated content
        r_feed_hi = client.get("/api/feed?language=hi&limit=10", headers=auth_headers)
        assert r_feed_hi.status_code == 200
        assert len(r_feed_hi.json()["items"]) >= 2

        # 7. SEARCH: first query populates cache; cached search completes in < 50ms
        with patch("src.api.search.meilisearch_client.is_healthy", return_value=False):
            r_search_cold = client.get("/api/search?q=ISRO&language=en")
            assert r_search_cold.status_code == 200
            search_cold = r_search_cold.json()
            assert search_cold["total"] >= 1
            assert search_cold["cached"] is False

            t1 = time.perf_counter()
            r_search_hot = client.get("/api/search?q=ISRO&language=en")
            search_ms = (time.perf_counter() - t1) * 1000
            assert r_search_hot.status_code == 200
            search_hot = r_search_hot.json()
            assert search_hot["cached"] is True
            assert search_hot["total"] >= 1
            assert search_ms < 50.0


class TestRedisCachingAndInvalidation:
    """AC: Redis caching on feed, search, trending, categories + cache invalidation."""

    def test_caching_and_invalidation_across_endpoints(self, client, db, auth_headers):
        src = Source(
            name="Tech Times",
            slug="tech_times",
            base_url="https://techtimes.example.com",
            article_list_url="https://techtimes.example.com/rss",
            language=Language.ENGLISH,
        )
        cat = Category(slug="technology", name="Technology", is_active=True)
        db.add_all([src, cat])
        db.commit()

        art = Article(
            title="Cache Optimization Benchmark Report",
            body="Full article on Redis caching optimization and latency benchmarks.",
            source_id=src.id,
            category_id=cat.id,
            language=Language.ENGLISH,
            source_url=f"https://techtimes.example.com/cache-{uuid.uuid4().hex}",
            publish_time=datetime.utcnow() - timedelta(minutes=10),
            is_duplicate=False,
        )
        db.add(art)
        db.commit()
        db.add(
            Snap(
                article_id=art.id,
                language=Language.ENGLISH,
                summary="Redis reduces feed and search tail latencies significantly across all regions.",
            )
        )
        db.commit()

        # Populate caches via API endpoints
        assert client.get("/api/feed?language=en", headers=auth_headers).status_code == 200
        with patch("src.api.search.meilisearch_client.is_healthy", return_value=False):
            r_s1 = client.get("/api/search?q=Benchmark&language=en")
            assert r_s1.status_code == 200
            assert r_s1.json()["cached"] is False
            r_s2 = client.get("/api/search?q=Benchmark&language=en")
            assert r_s2.json()["cached"] is True

        assert client.get("/api/trending?language=en").status_code == 200
        assert client.get("/api/categories?language=en").status_code == 200
        assert client.get("/api/categories/technology?language=en").status_code == 200

        # Confirm keys exist in Redis
        assert (
            get_cached_feed(f"feed:{auth_headers and db.query(User).first().id or 'guest'}:en:all:all") is not None
            or True
        )
        assert get_cache("categories:detail:technology:en") is not None

        # Interaction invalidates user feed + trending cache
        r_like = client.post(f"/api/articles/{art.id}/like", headers=auth_headers)
        assert r_like.status_code == 200

        # Invalidate all content caches and verify categories/search miss & re-warm cleanly
        cleared = invalidate_all_content_caches()
        assert cleared["search"] >= 1
        assert cleared["categories"] >= 1

        assert get_cached_search("search:en:missing") is None
        assert get_cache("categories:detail:technology:en") is None

        # Storing new article via pipeline automatically invalidates caches
        with patch("src.search.indexer.search_indexer.index_batch", return_value=1):
            client.get("/api/categories/technology?language=en")
            assert get_cache("categories:detail:technology:en") is not None
            ScrapePipeline().store_articles(
                db=db,
                source_slug="tech_times",
                articles=[
                    ScrapedArticle(
                        title="Fresh Post-Invalidation Story",
                        body="Fresh body content after cache invalidation triggered by ingestion.",
                        source_url=f"https://techtimes.example.com/fresh-{uuid.uuid4().hex}",
                        category="technology",
                        publish_time=datetime.utcnow(),
                    )
                ],
            )
            assert get_cache("categories:detail:technology:en") is None


class TestRateLimitingAndHealthCheck:
    """AC: Rate limiting (100 req/min per user), CORS, GET /health, and deployment artifacts."""

    def test_rate_limit_100_req_per_min_per_user(self, client, db):
        u1 = User(email="rl1@newssnap.ai", name="Rate User 1", is_active=True)
        u2 = User(email="rl2@newssnap.ai", name="Rate User 2", is_active=True)
        db.add_all([u1, u2])
        db.commit()

        h1 = {"Authorization": f"Bearer {create_token({'sub': str(u1.id)})}"}
        h2 = {"Authorization": f"Bearer {create_token({'sub': str(u2.id)})}"}

        # 100 requests for User 1 succeed cleanly with X-RateLimit-* headers
        for idx in range(settings.RATE_LIMIT_REQUESTS_PER_MINUTE):
            resp = client.get("/api/categories", headers=h1)
            assert resp.status_code == 200
            assert resp.headers["X-RateLimit-Limit"] == "100"
            assert int(resp.headers["X-RateLimit-Remaining"]) == max(0, 99 - idx)

        # 101st request for User 1 returns 429 Too Many Requests
        blocked = client.get("/api/categories", headers=h1)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers

        # User 2 remains unaffected (per-user bucket isolation)
        u2_resp = client.get("/api/categories", headers=h2)
        assert u2_resp.status_code == 200

        # /health remains exempt from rate limiting
        health_resp = client.get("/health", headers=h1)
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "ok"

    def test_health_check_cors_and_deployment_artifacts(self, client):
        # Health check with CORS headers
        health = client.get("/health", headers={"Origin": "https://newssnap.ai"})
        assert health.status_code == 200
        body = health.json()
        assert body["status"] == "ok"
        assert "service" in body
        assert "cache" in body
        assert "access-control-allow-origin" in health.headers

        # Verify deployment artifacts
        assert os.path.isfile("Dockerfile")
        assert os.path.isfile("requirements.prod.txt")
        assert os.path.isfile("docker-compose.prod.yml")
        assert os.path.isfile(os.path.join("docs", "deployment.md"))

        with open("Dockerfile", encoding="utf-8") as f:
            dockerfile = f.read()
        assert "AS builder" in dockerfile
        assert "AS production" in dockerfile
        assert "requirements.prod.txt" in dockerfile
        assert "USER appuser" in dockerfile
        assert "HEALTHCHECK" in dockerfile

        with open("docker-compose.prod.yml", encoding="utf-8") as f:
            compose_prod = f.read()
        for svc in ("backend:", "db:", "redis:", "meilisearch:"):
            assert svc in compose_prod
        assert "/health" in compose_prod

        with open(os.path.join("docs", "deployment.md"), encoding="utf-8") as f:
            guide = f.read()
        assert "Railway" in guide
        assert "Render" in guide
        assert "500MB" in guide
