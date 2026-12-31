"""NewsSnap AI - Push Notification System Tests (Issue 30).

Acceptance Criteria Covered:
1. FCM sends to iOS and Android (APNs + Android configs)
2. Breaking news auto-triggers on velocity threshold (with deduplication)
3. Daily digest at 8 AM IST with top 3 stories in user's language
4. Users can disable notifications per type (breaking_news, daily_digest)
5. In-app notification history at GET /api/notifications (+ mark read)
6. Tapping notification opens relevant article (payload + frontend deep-link helper)
"""

import os
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from src.api.main import app
from src.config.database import get_db
from src.config.settings import Language, ScrapeType
from src.models.article import Article
from src.models.base import Base
from src.models.category import Category
from src.models.interaction import Interaction, InteractionType
from src.models.notification import Notification
from src.models.source import Source
from src.models.user import User, UserPreference
from src.scheduler.jobs import BREAKING_NEWS_JOB_ID, DAILY_DIGEST_JOB_ID, create_scheduler
from src.utils import cache as cache_utils
from src.utils.auth_utils import create_token
from src.utils.push_notifications import (
    NotificationType,
    build_fcm_message,
    check_and_trigger_breaking_news,
    get_top_digest_stories,
    register_device_token,
    run_daily_digest_job,
    send_daily_digest_for_user,
    send_fcm_notification,
    set_fcm_sender,
    update_notification_preferences,
)

# In-memory SQLite DB with StaticPool for testing
TEST_DB_URL = "sqlite:///:memory:"
test_engine = create_engine(
    TEST_DB_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(autouse=True)
def setup_db_and_cache():
    cache_utils._in_memory_kv.clear()
    cache_utils._in_memory_zsets.clear()
    cache_utils.set_custom_redis_client(None)
    set_fcm_sender(None)
    Base.metadata.create_all(bind=test_engine)
    yield
    set_fcm_sender(None)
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
def seed_data(db):
    cat = Category(name="Technology", slug="technology", is_active=True)
    src = Source(
        name="Mint",
        slug="mint",
        base_url="https://www.livemint.com",
        article_list_url="https://www.livemint.com/rss/news",
        scrape_type=ScrapeType.RSS,
        language=Language.ENGLISH,
        is_active=True,
    )
    db.add_all([cat, src])
    db.commit()

    user_en = User(
        email="en.reader@example.com",
        name="English Reader",
        is_active=True,
        is_onboarded=True,
    )
    user_hi = User(
        email="hi.reader@example.com",
        name="Hindi Reader",
        is_active=True,
        is_onboarded=True,
    )
    db.add_all([user_en, user_hi])
    db.commit()

    pref_en = UserPreference(
        user_id=user_en.id,
        primary_language=Language.ENGLISH,
        categories=["technology", "national", "business"],
    )
    pref_hi = UserPreference(
        user_id=user_hi.id,
        primary_language=Language.HINDI,
        categories=["technology", "national", "finance"],
    )
    db.add_all([pref_en, pref_hi])
    db.commit()

    now = datetime.utcnow()
    articles_en = []
    for i in range(4):
        art = Article(
            source_id=src.id,
            category_id=cat.id,
            title=f"English Tech Headline {i + 1}",
            body=f"Detailed content for article {i + 1}",
            source_url=f"https://www.livemint.com/tech-{i + 1}",
            language="en",
            publish_time=now - timedelta(minutes=10 + i * 5),
            is_duplicate=False,
        )
        db.add(art)
        articles_en.append(art)

    articles_hi = []
    for i in range(4):
        art = Article(
            source_id=src.id,
            category_id=cat.id,
            title=f"हिंदी समाचार शीर्षक {i + 1}",
            body=f"हिंदी समाचार विवरण {i + 1}",
            source_url=f"https://www.livemint.com/hi-{i + 1}",
            language="hi",
            publish_time=now - timedelta(minutes=15 + i * 5),
            is_duplicate=False,
        )
        db.add(art)
        articles_hi.append(art)

    db.commit()

    # Make articles_en[0] high-velocity breaking news (many recent interactions in <30m)
    for _ in range(10):
        db.add(
            Interaction(
                user_id=user_en.id,
                article_id=articles_en[0].id,
                type=InteractionType.LIKE.value,
                created_at=now - timedelta(minutes=2),
            )
        )
    db.commit()

    return {
        "user_en": user_en,
        "user_hi": user_hi,
        "articles_en": articles_en,
        "articles_hi": articles_hi,
    }


def _auth_header(user: User) -> dict:
    token = create_token({"sub": str(user.id), "email": user.email, "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


def test_fcm_sends_to_ios_and_android(client, seed_data):
    """Verify FCM payload configuration and sending for both iOS and Android devices."""
    user = seed_data["user_en"]
    dispatched = []

    def fake_sender(message):
        dispatched.append(message)
        return f"fcm-msg-{len(dispatched)}"

    set_fcm_sender(fake_sender)

    # Register iOS and Android tokens via API
    res_ios = client.post(
        "/api/notifications/register-token",
        json={"token": "ios-apns-fcm-token-123", "platform": "ios"},
        headers=_auth_header(user),
    )
    assert res_ios.status_code == 200
    assert res_ios.json()["device"]["platform"] == "ios"

    res_android = client.post(
        "/api/notifications/register-token",
        json={"token": "android-fcm-token-456", "platform": "android"},
        headers=_auth_header(user),
    )
    assert res_android.status_code == 200
    assert res_android.json()["total_devices"] == 2

    # Build & send to both platforms
    msg = build_fcm_message(
        token="ios-apns-fcm-token-123",
        title="Breaking Story",
        body="High impact update",
        data={"article_id": "art-1", "screen": "ArticleDetail"},
    )
    assert msg.apns is not None
    assert msg.android is not None
    assert msg.data["article_id"] == "art-1"

    ios_res = send_fcm_notification("ios-apns-fcm-token-123", "Breaking", "Alert", {"article_id": "art-1"}, "ios")
    android_res = send_fcm_notification(
        "android-fcm-token-456", "Breaking", "Alert", {"article_id": "art-1"}, "android"
    )

    assert ios_res["success"] is True
    assert android_res["success"] is True
    assert len(dispatched) == 2


def test_breaking_news_auto_triggers_on_velocity_threshold(db, seed_data):
    """Verify high-velocity breaking articles trigger notifications once without spam duplicates."""
    user_en = seed_data["user_en"]
    sent_messages = []
    set_fcm_sender(lambda msg: sent_messages.append(msg) or "fcm-breaking-1")
    register_device_token(str(user_en.id), "token-en-ios", "ios")

    summary = check_and_trigger_breaking_news(db, threshold=0.2, max_age_minutes=30, languages=["en"])
    assert len(summary["triggered_articles"]) >= 1
    assert summary["notifications_sent"] >= 1
    assert len(sent_messages) >= 1
    assert sent_messages[0].data["type"] == NotificationType.BREAKING_NEWS.value
    assert sent_messages[0].data["screen"] == "ArticleDetail"
    assert sent_messages[0].data["article_id"] == str(seed_data["articles_en"][0].id)

    # Running immediately again should deduplicate and not re-alert the same article
    second_run = check_and_trigger_breaking_news(db, threshold=0.2, max_age_minutes=30, languages=["en"])
    assert len(second_run["triggered_articles"]) == 0
    assert second_run["notifications_sent"] == 0


def test_daily_digest_8am_ist_top_3_stories_in_users_language(db, seed_data):
    """Verify 8 AM IST digest sends top 3 stories matching each user's preferred language."""
    user_hi = seed_data["user_hi"]
    sent_messages = []
    set_fcm_sender(lambda msg: sent_messages.append(msg) or "fcm-digest-1")
    register_device_token(str(user_hi.id), "token-hi-android", "android")

    stories_hi = get_top_digest_stories(db, language="hi", limit=3)
    assert len(stories_hi) == 3
    assert all(s["language"] == "hi" for s in stories_hi)

    result = send_daily_digest_for_user(db, user_hi, top_n=3)
    assert result["sent"] is True
    assert result["stories_count"] == 3
    assert result["language"] == "hi"
    assert len(sent_messages) == 1
    assert "हिंदी समाचार शीर्षक" in sent_messages[0].notification.body
    assert sent_messages[0].data["type"] == NotificationType.DAILY_DIGEST.value

    # Verify full digest job processes all active users
    job_summary = run_daily_digest_job(db)
    assert job_summary["schedule"] == "08:00 IST"
    assert job_summary["users_processed"] == 2
    assert job_summary["sent_count"] == 2

    # Verify APScheduler configures 8 AM IST CronTrigger
    sched = create_scheduler(async_mode=False)
    digest_job = sched.get_job(DAILY_DIGEST_JOB_ID)
    breaking_job = sched.get_job(BREAKING_NEWS_JOB_ID)
    assert digest_job is not None
    assert breaking_job is not None
    assert str(digest_job.trigger.timezone) == "Asia/Kolkata"


def test_users_can_disable_per_notification_type(client, db, seed_data):
    """Verify disabling breaking_news or daily_digest prevents delivery only for that type."""
    user = seed_data["user_en"]
    dispatched = []
    set_fcm_sender(lambda msg: dispatched.append(msg) or "fcm-msg")
    register_device_token(str(user.id), "token-pref-test", "android")

    # Disable breaking_news via API, keep daily_digest enabled
    res = client.put(
        "/api/notifications/preferences",
        json={"breaking_news": False, "daily_digest": True},
        headers=_auth_header(user),
    )
    assert res.status_code == 200
    assert res.json()["breaking_news"] is False
    assert res.json()["daily_digest"] is True

    # GET preferences reflects update
    get_res = client.get("/api/notifications/preferences", headers=_auth_header(user))
    assert get_res.status_code == 200
    assert get_res.json()["breaking_news"] is False

    # Breaking alert should skip user
    breaking_res = check_and_trigger_breaking_news(db, threshold=0.2, max_age_minutes=30, languages=["en"])
    assert breaking_res["notifications_skipped"] >= 1
    assert len(dispatched) == 0

    # Daily digest should still send because daily_digest=True
    digest_res = send_daily_digest_for_user(db, user, top_n=3)
    assert digest_res["sent"] is True
    assert len(dispatched) == 1

    # Now disable daily_digest too
    update_notification_preferences(str(user.id), daily_digest=False)
    digest_res_2 = send_daily_digest_for_user(db, user, top_n=3)
    assert digest_res_2["skipped"] is True
    assert len(dispatched) == 1


def test_in_app_notification_history_and_read_tracking(client, db, seed_data):
    """Verify GET /api/notifications returns history with article_id and supports mark-read."""
    user = seed_data["user_en"]
    send_daily_digest_for_user(db, user, top_n=3)

    res = client.get("/api/notifications", headers=_auth_header(user))
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 1
    assert data["unread_count"] == 1
    notif = data["notifications"][0]
    assert notif["type"] == NotificationType.DAILY_DIGEST.value
    assert notif["is_read"] is False
    assert notif["article_id"] is not None
    assert notif["data"]["screen"] == "ArticleDetail"

    # Mark single notification read
    read_res = client.post(f"/api/notifications/{notif['id']}/read", headers=_auth_header(user))
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True

    after_res = client.get("/api/notifications", headers=_auth_header(user))
    assert after_res.json()["unread_count"] == 0

    # Add another unread notification and test read-all
    db.add(
        Notification(
            user_id=user.id,
            title="Breaking test",
            body="Alert body",
            type=NotificationType.BREAKING_NEWS.value,
            is_read=False,
        )
    )
    db.commit()

    read_all_res = client.post("/api/notifications/read-all", headers=_auth_header(user))
    assert read_all_res.status_code == 200
    assert read_all_res.json()["updated_count"] == 1


def test_frontend_notification_utils_and_tap_deeplink():
    """Verify frontend/utils/notifications.ts handles FCM tokens, GET /api/notifications, and article deep-link."""
    frontend_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")
    notif_util = os.path.join(frontend_dir, "utils", "notifications.ts")
    notif_screen = os.path.join(frontend_dir, "screens", "NotificationsScreen.tsx")
    app_tsx = os.path.join(frontend_dir, "App.tsx")

    assert os.path.exists(notif_util)
    assert os.path.exists(notif_screen)

    with open(notif_util, "r", encoding="utf-8") as f:
        util_code = f.read()

    assert "registerForPushNotifications" in util_code
    assert "/api/notifications/register-token" in util_code
    assert "/api/notifications" in util_code
    assert "getDevicePushTokenAsync" in util_code
    assert "openArticleFromNotificationData" in util_code
    assert "ArticleDetail" in util_code
    assert "addNotificationResponseReceivedListener" in util_code

    with open(app_tsx, "r", encoding="utf-8") as f:
        app_code = f.read()
    assert "NavigationContainer" in app_code
    assert "setupNotificationTapListener" in app_code
