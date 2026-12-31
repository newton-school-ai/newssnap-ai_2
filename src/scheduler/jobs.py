"""NewsSnap AI - APScheduler Jobs and Scheduler Management (Issue 8).

Configures and manages periodic news scraping tasks:
- Triggers scrape pipeline every 10 minutes
- Spreads source execution across the interval
- Handles errors gracefully
- Provides start, stop, status, and manual trigger controls
"""

import asyncio
import logging
from typing import Any, Dict, Optional

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from src.scheduler.scrape_pipeline import pipeline_instance

logger = logging.getLogger(__name__)

# Global scheduler references
_async_scheduler: Optional[AsyncIOScheduler] = None
_bg_scheduler: Optional[BackgroundScheduler] = None
SCRAPE_JOB_ID = "periodic_news_scrape_job"
TRENDING_JOB_ID = "periodic_trending_refresh_job"
COLLABORATIVE_RETRAIN_JOB_ID = "periodic_collaborative_retrain_job"
BREAKING_NEWS_JOB_ID = "periodic_breaking_news_alert_job"
DAILY_DIGEST_JOB_ID = "daily_digest_8am_ist_job"
DATA_CLEANUP_JOB_ID = "daily_data_cleanup_3am_ist_job"
WEEKLY_VACUUM_JOB_ID = "weekly_vacuum_analyze_job"
DEFAULT_INTERVAL_MINUTES = 10
DEFAULT_TRENDING_INTERVAL_MINUTES = 5
DEFAULT_RETRAIN_INTERVAL_HOURS = 6
DEFAULT_BREAKING_CHECK_MINUTES = 5
IST_TIMEZONE = "Asia/Kolkata"


def _run_collaborative_retrain_sync():
    """Sync wrapper to retrain collaborative filtering ALS model."""
    try:
        from src.config.database import SessionLocal
        from src.recommendation.collaborative import get_collaborative_recommender

        db = SessionLocal()
        try:
            recommender = get_collaborative_recommender()
            recommender.fit_from_db(db)
            logger.info("Scheduled collaborative model retrain completed successfully.")
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing scheduled collaborative retrain: {e}", exc_info=True)


async def _run_collaborative_retrain_async():
    """Async wrapper to retrain collaborative filtering ALS model."""
    try:
        from src.config.database import SessionLocal
        from src.recommendation.collaborative import get_collaborative_recommender

        db = SessionLocal()
        try:
            recommender = get_collaborative_recommender()
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, recommender.fit_from_db, db)
            logger.info("Scheduled async collaborative model retrain completed successfully.")
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing scheduled collaborative retrain: {e}", exc_info=True)


def _run_daily_cleanup_sync():
    """Sync wrapper to run daily 3 AM IST 2-week retention cleanup."""
    try:
        from src.config.database import SessionLocal
        from src.scheduler.cleanup import run_cleanup_cycle

        db = SessionLocal()
        try:
            run_cleanup_cycle(db, dry_run=False, include_vacuum=False)
            logger.info("Scheduled daily 3 AM IST cleanup completed.")
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing daily cleanup job: {e}", exc_info=True)


async def _run_daily_cleanup_async():
    """Async wrapper to run daily 3 AM IST 2-week retention cleanup."""
    _run_daily_cleanup_sync()


def _run_weekly_vacuum_sync():
    """Sync wrapper to run weekly VACUUM ANALYZE maintenance."""
    try:
        from src.config.database import SessionLocal
        from src.scheduler.cleanup import run_vacuum_analyze

        db = SessionLocal()
        try:
            run_vacuum_analyze(db, dry_run=False)
            logger.info("Scheduled weekly VACUUM ANALYZE completed.")
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing weekly VACUUM ANALYZE job: {e}", exc_info=True)


async def _run_weekly_vacuum_async():
    """Async wrapper to run weekly VACUUM ANALYZE maintenance."""
    _run_weekly_vacuum_sync()


def _run_breaking_news_sync():
    """Sync wrapper to check velocity threshold and dispatch breaking news push alerts."""
    try:
        from src.config.database import SessionLocal
        from src.config.settings import settings
        from src.utils.push_notifications import check_and_trigger_breaking_news

        db = SessionLocal()
        try:
            check_and_trigger_breaking_news(db, languages=settings.SUPPORTED_LANGUAGES)
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing breaking news alert check: {e}", exc_info=True)


async def _run_breaking_news_async():
    """Async wrapper to check velocity threshold and dispatch breaking news push alerts."""
    _run_breaking_news_sync()


def _run_daily_digest_sync():
    """Sync wrapper to send the 8 AM IST daily digest."""
    try:
        from src.config.database import SessionLocal
        from src.utils.push_notifications import run_daily_digest_job

        db = SessionLocal()
        try:
            run_daily_digest_job(db)
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing 8 AM IST daily digest job: {e}", exc_info=True)


async def _run_daily_digest_async():
    """Async wrapper to send the 8 AM IST daily digest."""
    _run_daily_digest_sync()


def _run_trending_sync():
    """Sync wrapper to refresh trending caches."""
    try:
        from src.config.database import SessionLocal
        from src.recommendation.trending import refresh_all_trending_caches

        db = SessionLocal()
        try:
            refresh_all_trending_caches(db)
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing scheduled trending cache refresh: {e}", exc_info=True)


async def _run_trending_async():
    """Async wrapper to refresh trending caches."""
    try:
        from src.config.database import SessionLocal
        from src.recommendation.trending import refresh_all_trending_caches

        db = SessionLocal()
        try:
            refresh_all_trending_caches(db)
        finally:
            db.close()
    except Exception as e:
        logger.error(f"Error executing scheduled trending cache refresh: {e}", exc_info=True)


def _run_scrape_sync():
    """Wrapper to run async scrape pipeline inside sync/background scheduler."""
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

    if loop.is_running():
        asyncio.create_task(pipeline_instance.run_scrape_cycle())
    else:
        loop.run_until_complete(pipeline_instance.run_scrape_cycle())


async def _run_scrape_async():
    """Async wrapper to run scrape pipeline in async scheduler."""
    try:
        await pipeline_instance.run_scrape_cycle()
    except Exception as e:
        logger.error(f"Error executing scheduled scrape cycle: {e}", exc_info=True)


def create_scheduler(
    interval_minutes: int = DEFAULT_INTERVAL_MINUTES,
    async_mode: bool = True,
    trending_interval_minutes: int = DEFAULT_TRENDING_INTERVAL_MINUTES,
    retrain_interval_hours: int = DEFAULT_RETRAIN_INTERVAL_HOURS,
) -> AsyncIOScheduler | BackgroundScheduler:
    """Create and configure an APScheduler instance for the scraping, trending, and CF retrain cycles."""
    global _async_scheduler, _bg_scheduler

    trigger = IntervalTrigger(minutes=interval_minutes)
    trending_trigger = IntervalTrigger(minutes=trending_interval_minutes)
    retrain_trigger = IntervalTrigger(hours=retrain_interval_hours)
    breaking_trigger = IntervalTrigger(minutes=DEFAULT_BREAKING_CHECK_MINUTES)
    digest_trigger = CronTrigger(hour=8, minute=0, timezone=IST_TIMEZONE)
    cleanup_trigger = CronTrigger(hour=3, minute=0, timezone=IST_TIMEZONE)
    vacuum_trigger = CronTrigger(day_of_week="sun", hour=4, minute=0, timezone=IST_TIMEZONE)

    if async_mode:
        if _async_scheduler is None:
            _async_scheduler = AsyncIOScheduler()
        # Remove existing job if any
        for job_id in (
            SCRAPE_JOB_ID,
            TRENDING_JOB_ID,
            COLLABORATIVE_RETRAIN_JOB_ID,
            BREAKING_NEWS_JOB_ID,
            DAILY_DIGEST_JOB_ID,
            DATA_CLEANUP_JOB_ID,
            WEEKLY_VACUUM_JOB_ID,
        ):
            if _async_scheduler.get_job(job_id):
                _async_scheduler.remove_job(job_id)

        _async_scheduler.add_job(
            _run_scrape_async,
            trigger=trigger,
            id=SCRAPE_JOB_ID,
            name="News Scrape Pipeline (Every 10 mins)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_trending_async,
            trigger=trending_trigger,
            id=TRENDING_JOB_ID,
            name="Trending & Explore Cache Refresh (Every 5 mins)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_collaborative_retrain_async,
            trigger=retrain_trigger,
            id=COLLABORATIVE_RETRAIN_JOB_ID,
            name="Collaborative Filtering ALS Retrain (Every 6 hours)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_breaking_news_async,
            trigger=breaking_trigger,
            id=BREAKING_NEWS_JOB_ID,
            name="Breaking News Push Alert Check (Every 5 mins)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_daily_digest_async,
            trigger=digest_trigger,
            id=DAILY_DIGEST_JOB_ID,
            name="Daily Morning Digest (08:00 IST)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_daily_cleanup_async,
            trigger=cleanup_trigger,
            id=DATA_CLEANUP_JOB_ID,
            name="Daily Data Cleanup (3 AM IST)",
            replace_existing=True,
        )
        _async_scheduler.add_job(
            _run_weekly_vacuum_async,
            trigger=vacuum_trigger,
            id=WEEKLY_VACUUM_JOB_ID,
            name="Weekly Database VACUUM ANALYZE",
            replace_existing=True,
        )
        return _async_scheduler
    else:
        if _bg_scheduler is None:
            _bg_scheduler = BackgroundScheduler()
        for job_id in (
            SCRAPE_JOB_ID,
            TRENDING_JOB_ID,
            COLLABORATIVE_RETRAIN_JOB_ID,
            BREAKING_NEWS_JOB_ID,
            DAILY_DIGEST_JOB_ID,
            DATA_CLEANUP_JOB_ID,
            WEEKLY_VACUUM_JOB_ID,
        ):
            if _bg_scheduler.get_job(job_id):
                _bg_scheduler.remove_job(job_id)

        _bg_scheduler.add_job(
            _run_scrape_sync,
            trigger=trigger,
            id=SCRAPE_JOB_ID,
            name="News Scrape Pipeline (Every 10 mins)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_trending_sync,
            trigger=trending_trigger,
            id=TRENDING_JOB_ID,
            name="Trending & Explore Cache Refresh (Every 5 mins)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_collaborative_retrain_sync,
            trigger=retrain_trigger,
            id=COLLABORATIVE_RETRAIN_JOB_ID,
            name="Collaborative Filtering ALS Retrain (Every 6 hours)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_breaking_news_sync,
            trigger=breaking_trigger,
            id=BREAKING_NEWS_JOB_ID,
            name="Breaking News Push Alert Check (Every 5 mins)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_daily_digest_sync,
            trigger=digest_trigger,
            id=DAILY_DIGEST_JOB_ID,
            name="Daily Morning Digest (08:00 IST)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_daily_cleanup_sync,
            trigger=cleanup_trigger,
            id=DATA_CLEANUP_JOB_ID,
            name="Daily Data Cleanup (3 AM IST)",
            replace_existing=True,
        )
        _bg_scheduler.add_job(
            _run_weekly_vacuum_sync,
            trigger=vacuum_trigger,
            id=WEEKLY_VACUUM_JOB_ID,
            name="Weekly Database VACUUM ANALYZE",
            replace_existing=True,
        )
        return _bg_scheduler


def start_scheduler(
    interval_minutes: int = DEFAULT_INTERVAL_MINUTES,
    async_mode: bool = False,
) -> BackgroundScheduler | AsyncIOScheduler:
    """
    Start the scrape scheduler.
    By default runs BackgroundScheduler for simple CLI / script execution,
    or AsyncIOScheduler when integrated with FastAPI event loop.
    """
    scheduler = create_scheduler(interval_minutes=interval_minutes, async_mode=async_mode)
    if not scheduler.running:
        scheduler.start()
        logger.info(f"Scrape scheduler started. Triggering pipeline every {interval_minutes} minutes.")
    return scheduler


def stop_scheduler() -> None:
    """Stop any active schedulers."""
    global _async_scheduler, _bg_scheduler

    if _async_scheduler and _async_scheduler.running:
        _async_scheduler.shutdown(wait=False)
        logger.info("Async scrape scheduler stopped.")
        _async_scheduler = None

    if _bg_scheduler and _bg_scheduler.running:
        _bg_scheduler.shutdown(wait=False)
        logger.info("Background scrape scheduler stopped.")
        _bg_scheduler = None


def get_scheduler() -> Optional[AsyncIOScheduler | BackgroundScheduler]:
    """Get currently active scheduler."""
    if _async_scheduler and _async_scheduler.running:
        return _async_scheduler
    if _bg_scheduler and _bg_scheduler.running:
        return _bg_scheduler
    return _async_scheduler or _bg_scheduler


def is_scheduler_running() -> bool:
    """Check if any scheduler is currently running."""
    sched = get_scheduler()
    return sched is not None and sched.running


async def trigger_scrape_now() -> Dict[str, Any]:
    """Manually trigger a scrape cycle immediately."""
    logger.info("Manual scrape cycle triggered.")
    return await pipeline_instance.run_scrape_cycle()
