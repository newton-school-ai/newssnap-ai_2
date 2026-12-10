"""NewsSnap AI - Push & In-App Notifications API Router (Issue 30).

Endpoints:
- GET /api/notifications: Paginated in-app notification history for current user
- POST /api/notifications/{notification_id}/read: Mark a notification as read
- POST /api/notifications/read-all: Mark all notifications as read
- GET /api/notifications/preferences: Get per-type notification preferences
- PUT /api/notifications/preferences: Enable/disable breaking_news or daily_digest
- POST /api/notifications/register-token: Register iOS/Android FCM device token
- POST /api/notifications/breaking/trigger: Check high-velocity articles and dispatch alerts
- POST /api/notifications/digest/trigger: Dispatch daily digest (8 AM IST top 3 stories)
"""

from __future__ import annotations

import logging
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from src.api.middleware import get_current_user
from src.config.database import get_db
from src.config.settings import settings
from src.models.notification import Notification
from src.models.user import User
from src.utils.push_notifications import (
    DevicePlatform,
    check_and_trigger_breaking_news,
    get_notification_metadata,
    get_notification_preferences,
    get_user_device_tokens,
    register_device_token,
    run_daily_digest_job,
    unregister_device_token,
    update_notification_preferences,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


# ------------------------------------------------------------------------------
# Request Schemas
# ------------------------------------------------------------------------------


class RegisterDeviceTokenRequest(BaseModel):
    token: str = Field(..., min_length=1, description="FCM registration token")
    platform: DevicePlatform = Field(default=DevicePlatform.ANDROID, description="Device OS: ios, android, or web")


class UnregisterDeviceTokenRequest(BaseModel):
    token: str = Field(..., min_length=1, description="FCM registration token to remove")


class NotificationPreferencesRequest(BaseModel):
    breaking_news: Optional[bool] = Field(default=None, description="Enable breaking news push alerts")
    daily_digest: Optional[bool] = Field(default=None, description="Enable 8 AM IST daily digest alerts")


class TriggerBreakingRequest(BaseModel):
    threshold: Optional[float] = Field(default=None, description="Optional velocity threshold override")
    max_age_minutes: Optional[int] = Field(default=None, description="Optional max article age in minutes")
    languages: Optional[List[str]] = Field(default=None, description="Languages to inspect")


# ------------------------------------------------------------------------------
# In-App Notification History Endpoints
# ------------------------------------------------------------------------------


@router.get("")
@router.get("/", include_in_schema=False)
def list_notifications(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    page: Optional[int] = Query(default=None, ge=1),
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """List in-app notification history for the authenticated user."""
    resolved_offset = (page - 1) * limit if page is not None else offset
    resolved_page = (resolved_offset // limit) + 1

    base_query = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        base_query = base_query.filter(Notification.is_read.is_(False))

    total = base_query.count()
    unread_count = (
        db.query(func.count(Notification.id))
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .scalar()
        or 0
    )

    records = base_query.order_by(Notification.created_at.desc()).offset(resolved_offset).limit(limit).all()

    items: List[Dict[str, Any]] = []
    for rec in records:
        meta = get_notification_metadata(str(rec.id))
        items.append(
            {
                "id": str(rec.id),
                "user_id": str(rec.user_id),
                "title": rec.title,
                "body": rec.body,
                "type": rec.type,
                "is_read": rec.is_read,
                "article_id": meta.get("article_id"),
                "data": meta,
                "created_at": rec.created_at.isoformat() if rec.created_at else None,
            }
        )

    return {
        "notifications": items,
        "items": items,
        "total": total,
        "unread_count": unread_count,
        "limit": limit,
        "offset": resolved_offset,
        "page": resolved_page,
    }


@router.post("/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Mark a single notification as read."""
    try:
        notif_uuid = uuid.UUID(str(notification_id))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid notification ID format",
        )

    notif = (
        db.query(Notification).filter(Notification.id == notif_uuid, Notification.user_id == current_user.id).first()
    )
    if not notif:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )

    notif.is_read = True
    db.commit()
    db.refresh(notif)

    return {
        "id": str(notif.id),
        "is_read": notif.is_read,
        "status": "read",
    }


@router.post("/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Mark all notifications for the current user as read."""
    updated_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read.is_(False))
        .update({"is_read": True}, synchronize_session=False)
    )
    db.commit()

    return {
        "status": "all_read",
        "updated_count": updated_count,
    }


# ------------------------------------------------------------------------------
# Preferences & Device Token Endpoints
# ------------------------------------------------------------------------------


@router.get("/preferences")
def get_my_notification_preferences(
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Retrieve per-type notification preferences for the current user."""
    prefs = get_notification_preferences(str(current_user.id))
    return {
        "user_id": str(current_user.id),
        **prefs,
    }


@router.put("/preferences")
def update_my_notification_preferences(
    payload: NotificationPreferencesRequest,
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Enable or disable notifications per type (breaking_news, daily_digest)."""
    updated = update_notification_preferences(
        user_id=str(current_user.id),
        breaking_news=payload.breaking_news,
        daily_digest=payload.daily_digest,
    )
    return {
        "status": "updated",
        "user_id": str(current_user.id),
        **updated,
    }


@router.post("/register-token")
def register_fcm_token(
    payload: RegisterDeviceTokenRequest,
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Register an iOS or Android FCM device token for push notifications."""
    entry = register_device_token(
        user_id=str(current_user.id),
        token=payload.token,
        platform=payload.platform.value,
    )
    tokens = get_user_device_tokens(str(current_user.id))
    return {
        "status": "registered",
        "user_id": str(current_user.id),
        "device": entry,
        "total_devices": len(tokens),
    }


@router.delete("/register-token")
def unregister_fcm_token(
    payload: UnregisterDeviceTokenRequest,
    current_user: User = Depends(get_current_user),
) -> Dict[str, Any]:
    """Unregister an FCM device token for the current user."""
    removed = unregister_device_token(
        user_id=str(current_user.id),
        token=payload.token,
    )
    return {
        "status": "removed" if removed else "not_found",
        "removed": removed,
    }


# ------------------------------------------------------------------------------
# Breaking News & Daily Digest Triggers
# ------------------------------------------------------------------------------


@router.post("/breaking/trigger")
def trigger_breaking_alerts(
    payload: Optional[TriggerBreakingRequest] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Check high-velocity articles and auto-trigger FCM breaking news alerts."""
    langs = payload.languages if payload and payload.languages else settings.SUPPORTED_LANGUAGES
    summary = check_and_trigger_breaking_news(
        db=db,
        threshold=payload.threshold if payload else None,
        max_age_minutes=payload.max_age_minutes if payload else None,
        languages=langs,
    )
    return {
        "status": "completed",
        **summary,
    }


@router.post("/digest/trigger")
def trigger_daily_digest(
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Trigger the 8 AM IST daily digest notification job."""
    summary = run_daily_digest_job(db)
    return {
        "status": "completed",
        **summary,
    }
