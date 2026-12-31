"""NewsSnap AI - Push Notification Service & FCM Dispatcher (Issue 30).

Provides:
- Firebase Cloud Messaging (FCM) integration for iOS (APNs) and Android
- Device token registration & management per user
- Per-notification-type user preferences (breaking_news, daily_digest)
- Automated breaking news alerts on high-velocity articles (with deduplication)
- Daily 8 AM IST digest builder selecting top 3 stories in each user's language
"""

from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Callable, Dict, List, Optional

import firebase_admin
from firebase_admin import credentials, messaging
from sqlalchemy.orm import Session

from src.config.settings import settings
from src.models.article import Article
from src.models.notification import Notification
from src.models.user import User
from src.recommendation.trending import detect_breaking_news, get_trending_articles
from src.utils.cache import get_cache, set_cache

logger = logging.getLogger(__name__)


class NotificationType(str, Enum):
    """Supported push and in-app notification categories."""

    BREAKING_NEWS = "breaking_news"
    DAILY_DIGEST = "daily_digest"
    GENERAL = "general"


class DevicePlatform(str, Enum):
    """Supported mobile device platforms for FCM delivery."""

    IOS = "ios"
    ANDROID = "android"
    WEB = "web"


# Optional override hook for testing FCM dispatch without network calls
_custom_fcm_sender: Optional[Callable[[messaging.Message], str]] = None
_fcm_initialized: bool = False


def set_fcm_sender(sender: Optional[Callable[[messaging.Message], str]]) -> None:
    """Override the FCM send function (useful for unit tests)."""
    global _custom_fcm_sender
    _custom_fcm_sender = sender


def initialize_fcm() -> bool:
    """Initialize Firebase Admin SDK if credentials exist and app is not yet initialized.

    Returns:
        True if live Firebase app is initialized, False if running in simulated/offline mode.
    """
    global _fcm_initialized

    if firebase_admin._apps:
        _fcm_initialized = True
        return True

    cred_path = settings.FIREBASE_CREDENTIALS_PATH
    if cred_path and os.path.exists(cred_path):
        try:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred)
            _fcm_initialized = True
            logger.info("Firebase Admin SDK initialized from %s", cred_path)
            return True
        except Exception as exc:
            logger.warning("Failed to initialize Firebase Admin SDK: %s", exc)

    _fcm_initialized = False
    return False


# ------------------------------------------------------------------------------
# Device Token Management
# ------------------------------------------------------------------------------


def _tokens_cache_key(user_id: str) -> str:
    return f"notif:tokens:{user_id}"


def register_device_token(
    user_id: str,
    token: str,
    platform: str = DevicePlatform.ANDROID.value,
) -> Dict[str, Any]:
    """Register or update an FCM device token for iOS or Android."""
    clean_token = (token or "").strip()
    if not clean_token:
        raise ValueError("Device token cannot be empty")

    norm_platform = (platform or "android").lower().strip()
    if norm_platform not in {p.value for p in DevicePlatform}:
        raise ValueError(f"Unsupported platform '{platform}'. Must be ios, android, or web.")

    key = _tokens_cache_key(str(user_id))
    existing: List[Dict[str, Any]] = get_cache(key) or []

    now_iso = datetime.now(timezone.utc).isoformat()
    updated = [entry for entry in existing if entry.get("token") != clean_token]
    new_entry = {
        "token": clean_token,
        "platform": norm_platform,
        "updated_at": now_iso,
    }
    updated.append(new_entry)

    set_cache(key, updated, ttl_seconds=86400 * 90)
    return new_entry


def unregister_device_token(user_id: str, token: str) -> bool:
    """Remove an FCM device token for a user."""
    key = _tokens_cache_key(str(user_id))
    existing: List[Dict[str, Any]] = get_cache(key) or []
    filtered = [entry for entry in existing if entry.get("token") != token]
    if len(filtered) == len(existing):
        return False
    set_cache(key, filtered, ttl_seconds=86400 * 90)
    return True


def get_user_device_tokens(user_id: str) -> List[Dict[str, Any]]:
    """List all registered FCM tokens for a user."""
    return get_cache(_tokens_cache_key(str(user_id))) or []


# ------------------------------------------------------------------------------
# Per-Type Notification Preferences
# ------------------------------------------------------------------------------


def _prefs_cache_key(user_id: str) -> str:
    return f"notif:prefs:{user_id}"


def get_notification_preferences(user_id: str) -> Dict[str, bool]:
    """Retrieve per-type notification preferences (defaults to enabled)."""
    cached = get_cache(_prefs_cache_key(str(user_id)))
    if isinstance(cached, dict):
        return {
            NotificationType.BREAKING_NEWS.value: bool(cached.get(NotificationType.BREAKING_NEWS.value, True)),
            NotificationType.DAILY_DIGEST.value: bool(cached.get(NotificationType.DAILY_DIGEST.value, True)),
        }
    return {
        NotificationType.BREAKING_NEWS.value: True,
        NotificationType.DAILY_DIGEST.value: True,
    }


def update_notification_preferences(
    user_id: str,
    breaking_news: Optional[bool] = None,
    daily_digest: Optional[bool] = None,
) -> Dict[str, bool]:
    """Update notification preferences for a user per notification type."""
    current = get_notification_preferences(user_id)
    if breaking_news is not None:
        current[NotificationType.BREAKING_NEWS.value] = bool(breaking_news)
    if daily_digest is not None:
        current[NotificationType.DAILY_DIGEST.value] = bool(daily_digest)

    set_cache(_prefs_cache_key(str(user_id)), current, ttl_seconds=86400 * 365)
    return current


def is_notification_enabled(user_id: str, notification_type: str) -> bool:
    """Check whether a given notification type is enabled for a user."""
    prefs = get_notification_preferences(user_id)
    if notification_type == NotificationType.BREAKING_NEWS.value:
        return prefs.get(NotificationType.BREAKING_NEWS.value, True)
    if notification_type == NotificationType.DAILY_DIGEST.value:
        return prefs.get(NotificationType.DAILY_DIGEST.value, True)
    return True


# ------------------------------------------------------------------------------
# Notification Metadata Cache (Deep-Link Article Payload)
# ------------------------------------------------------------------------------


def _notif_meta_key(notification_id: str) -> str:
    return f"notif:meta:{notification_id}"


def save_notification_metadata(notification_id: str, data: Dict[str, Any]) -> None:
    """Store extra deep-link metadata (article_id, category, screen) for in-app notifications."""
    if data:
        set_cache(_notif_meta_key(str(notification_id)), data, ttl_seconds=86400 * 30)


def get_notification_metadata(notification_id: str) -> Dict[str, Any]:
    """Fetch deep-link metadata for an in-app notification."""
    return get_cache(_notif_meta_key(str(notification_id))) or {}


# ------------------------------------------------------------------------------
# FCM Message Construction & Sending (iOS + Android)
# ------------------------------------------------------------------------------


def build_fcm_message(
    token: str,
    title: str,
    body: str,
    data: Optional[Dict[str, Any]] = None,
    platform: Optional[str] = None,
) -> messaging.Message:
    """Build an FCM Message configured for both iOS (APNs) and Android delivery."""
    str_data: Dict[str, str] = {}
    if data:
        for key, val in data.items():
            if val is not None:
                str_data[key] = json.dumps(val) if isinstance(val, (list, dict)) else str(val)

    android_config = messaging.AndroidConfig(
        priority="high",
        notification=messaging.AndroidNotification(
            title=title,
            body=body,
            channel_id="newssnap_alerts",
            sound="default",
            click_action="OPEN_ARTICLE",
        ),
    )

    apns_config = messaging.APNSConfig(
        headers={"apns-priority": "10"},
        payload=messaging.APNSPayload(
            aps=messaging.Aps(
                alert=messaging.ApsAlert(title=title, body=body),
                sound="default",
                badge=1,
                content_available=True,
            )
        ),
    )

    return messaging.Message(
        notification=messaging.Notification(title=title, body=body),
        data=str_data,
        token=token,
        android=android_config,
        apns=apns_config,
    )


def send_fcm_notification(
    token: str,
    title: str,
    body: str,
    data: Optional[Dict[str, Any]] = None,
    platform: Optional[str] = None,
) -> Dict[str, Any]:
    """Send a push notification via FCM to a specific iOS or Android device token."""
    message = build_fcm_message(token=token, title=title, body=body, data=data, platform=platform)

    if _custom_fcm_sender is not None:
        message_id = _custom_fcm_sender(message)
        return {
            "success": True,
            "message_id": message_id,
            "simulated": False,
            "platform": platform or "unknown",
        }

    is_live = initialize_fcm()
    if is_live:
        try:
            message_id = messaging.send(message)
            return {
                "success": True,
                "message_id": message_id,
                "simulated": False,
                "platform": platform or "unknown",
            }
        except Exception as exc:
            logger.error("FCM send failed for token %s: %s", token[:8], exc)
            return {
                "success": False,
                "error": str(exc),
                "simulated": False,
                "platform": platform or "unknown",
            }

    # Graceful local simulation when Firebase service account JSON is absent
    sim_id = f"sim-fcm-{uuid.uuid4().hex[:12]}"
    logger.info("Simulated FCM push (%s) to %s: %s", platform or "all", token[:10], title)
    return {
        "success": True,
        "message_id": sim_id,
        "simulated": True,
        "platform": platform or "unknown",
    }


def create_in_app_notification(
    db: Session,
    user_id: uuid.UUID,
    title: str,
    body: str,
    notification_type: str,
    data: Optional[Dict[str, Any]] = None,
) -> Notification:
    """Persist an in-app notification row and cache its deep-link article payload."""
    notif = Notification(
        user_id=user_id,
        title=title,
        body=body,
        type=notification_type,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    if data:
        save_notification_metadata(str(notif.id), data)

    return notif


def send_notification_to_user(
    db: Session,
    user: User,
    title: str,
    body: str,
    notification_type: str,
    data: Optional[Dict[str, Any]] = None,
    save_in_app: bool = True,
) -> Dict[str, Any]:
    """Send push + in-app notification to a user if that notification type is enabled."""
    user_id_str = str(user.id)

    if not is_notification_enabled(user_id_str, notification_type):
        return {
            "sent": False,
            "skipped": True,
            "reason": f"{notification_type}_disabled",
            "user_id": user_id_str,
        }

    payload_data: Dict[str, Any] = dict(data or {})
    payload_data.setdefault("type", notification_type)
    payload_data.setdefault("screen", "ArticleDetail" if payload_data.get("article_id") else "Notifications")

    notif_record: Optional[Notification] = None
    if save_in_app:
        notif_record = create_in_app_notification(
            db=db,
            user_id=user.id,
            title=title,
            body=body,
            notification_type=notification_type,
            data=payload_data,
        )
        payload_data["notification_id"] = str(notif_record.id)

    tokens = get_user_device_tokens(user_id_str)
    deliveries = []
    for entry in tokens:
        res = send_fcm_notification(
            token=entry["token"],
            title=title,
            body=body,
            data=payload_data,
            platform=entry.get("platform"),
        )
        deliveries.append(res)

    return {
        "sent": True,
        "skipped": False,
        "user_id": user_id_str,
        "notification_id": str(notif_record.id) if notif_record else None,
        "device_deliveries": deliveries,
    }


# ------------------------------------------------------------------------------
# Breaking News Auto-Trigger (Velocity Threshold)
# ------------------------------------------------------------------------------


def _breaking_sent_key(article_id: str) -> str:
    return f"notif:breaking:sent:{article_id}"


def has_breaking_alert_been_sent(article_id: str) -> bool:
    """Check whether a breaking alert was already dispatched for an article."""
    return bool(get_cache(_breaking_sent_key(str(article_id))))


def mark_breaking_alert_sent(article_id: str) -> None:
    """Record that a breaking alert has been dispatched for an article (24h dedup)."""
    set_cache(
        _breaking_sent_key(str(article_id)),
        {"sent_at": datetime.now(timezone.utc).isoformat()},
        ttl_seconds=settings.BREAKING_ALERT_CACHE_TTL_SECONDS,
    )


def check_and_trigger_breaking_news(
    db: Session,
    threshold: Optional[float] = None,
    max_age_minutes: Optional[int] = None,
    languages: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Detect high-velocity breaking articles and auto-dispatch push alerts to eligible users."""
    thresh = threshold if threshold is not None else settings.BREAKING_NEWS_VELOCITY_THRESHOLD
    age_mins = max_age_minutes if max_age_minutes is not None else settings.BREAKING_NEWS_MAX_AGE_MINUTES
    target_langs = languages or ["en"]

    active_users = db.query(User).filter(User.is_active.is_(True)).all()
    triggered_articles: List[Dict[str, Any]] = []
    notifications_sent = 0
    notifications_skipped = 0

    for lang in target_langs:
        breaking_articles = detect_breaking_news(
            db,
            language=lang,
            threshold=thresh,
            max_age_minutes=age_mins,
            limit=5,
        )

        for article in breaking_articles:
            article_id = str(article.get("article_id") or article.get("id") or "")
            if not article_id or has_breaking_alert_been_sent(article_id):
                continue

            mark_breaking_alert_sent(article_id)
            title = f"Breaking: {article.get('title', 'Top developing story')}"
            body = article.get("summary") or article.get("title") or "Tap to read the full story"
            deep_link_data = {
                "article_id": article_id,
                "title": article.get("title", ""),
                "category": article.get("category", "national"),
                "summary": article.get("summary", ""),
                "type": NotificationType.BREAKING_NEWS.value,
                "screen": "ArticleDetail",
            }

            sent_for_article = 0
            for user in active_users:
                user_lang = (
                    user.preferences.primary_language.value
                    if user.preferences and user.preferences.primary_language
                    else "en"
                )
                if user_lang != lang and lang != "en":
                    continue

                result = send_notification_to_user(
                    db=db,
                    user=user,
                    title=title,
                    body=body[:240],
                    notification_type=NotificationType.BREAKING_NEWS.value,
                    data=deep_link_data,
                )
                if result.get("sent"):
                    notifications_sent += 1
                    sent_for_article += 1
                else:
                    notifications_skipped += 1

            triggered_articles.append(
                {
                    "article_id": article_id,
                    "title": article.get("title"),
                    "velocity_score": article.get("velocity_score"),
                    "language": lang,
                    "recipients": sent_for_article,
                }
            )

    return {
        "threshold": thresh,
        "triggered_articles": triggered_articles,
        "notifications_sent": notifications_sent,
        "notifications_skipped": notifications_skipped,
    }


# ------------------------------------------------------------------------------
# Daily Digest (8 AM IST — Top 3 Stories in User's Language)
# ------------------------------------------------------------------------------


def get_top_digest_stories(
    db: Session,
    language: str = "en",
    limit: int = 3,
) -> List[Dict[str, Any]]:
    """Retrieve the top N stories for a user's preferred language from the last 24h."""
    trending = get_trending_articles(
        db,
        language=language,
        limit=limit,
        window_hours=24.0,
    )
    if trending:
        return trending[:limit]

    # Fallback: most recent non-duplicate articles in that language
    rows = (
        db.query(Article)
        .filter(Article.is_duplicate.is_(False), Article.language == language)
        .order_by(Article.publish_time.desc())
        .limit(limit)
        .all()
    )
    if not rows and language != "en":
        rows = (
            db.query(Article)
            .filter(Article.is_duplicate.is_(False))
            .order_by(Article.publish_time.desc())
            .limit(limit)
            .all()
        )

    fallback_stories: List[Dict[str, Any]] = []
    for art in rows:
        cat_slug = art.category.slug if art.category else "national"
        src_name = art.source.name if art.source else "NewsSnap"
        summary = (
            art.snaps[0].summary if (hasattr(art, "snaps") and art.snaps) else (art.body[:160] if art.body else "")
        )
        fallback_stories.append(
            {
                "article_id": str(art.id),
                "title": art.title,
                "summary": summary,
                "category": cat_slug,
                "source": src_name,
                "language": art.language or language,
            }
        )
    return fallback_stories


def send_daily_digest_for_user(
    db: Session,
    user: User,
    top_n: int = 3,
) -> Dict[str, Any]:
    """Generate and deliver the 8 AM IST daily digest (top 3 stories in user's language)."""
    user_id_str = str(user.id)
    if not is_notification_enabled(user_id_str, NotificationType.DAILY_DIGEST.value):
        return {
            "sent": False,
            "skipped": True,
            "reason": "daily_digest_disabled",
            "user_id": user_id_str,
        }

    user_lang = (
        user.preferences.primary_language.value if user.preferences and user.preferences.primary_language else "en"
    )
    stories = get_top_digest_stories(db, language=user_lang, limit=top_n)
    if not stories:
        return {
            "sent": False,
            "skipped": True,
            "reason": "no_stories_available",
            "user_id": user_id_str,
        }

    lead_story = stories[0]
    headlines = [f"{idx + 1}. {s['title']}" for idx, s in enumerate(stories[:top_n])]
    title = "Your Daily Morning Briefing"
    body = " | ".join(headlines)

    digest_data = {
        "article_id": str(lead_story["article_id"]),
        "title": lead_story.get("title", ""),
        "category": lead_story.get("category", "national"),
        "summary": lead_story.get("summary", ""),
        "story_ids": [str(s["article_id"]) for s in stories[:top_n]],
        "language": user_lang,
        "type": NotificationType.DAILY_DIGEST.value,
        "screen": "ArticleDetail",
    }

    result = send_notification_to_user(
        db=db,
        user=user,
        title=title,
        body=body,
        notification_type=NotificationType.DAILY_DIGEST.value,
        data=digest_data,
    )
    result["stories_count"] = len(stories[:top_n])
    result["language"] = user_lang
    return result


def run_daily_digest_job(db: Session) -> Dict[str, Any]:
    """Run the 8 AM IST daily digest across all active users."""
    users = db.query(User).filter(User.is_active.is_(True)).all()
    sent_count = 0
    skipped_count = 0

    for user in users:
        res = send_daily_digest_for_user(db, user, top_n=settings.DAILY_DIGEST_TOP_STORIES)
        if res.get("sent"):
            sent_count += 1
        else:
            skipped_count += 1

    return {
        "schedule": "08:00 IST",
        "users_processed": len(users),
        "sent_count": sent_count,
        "skipped_count": skipped_count,
    }
