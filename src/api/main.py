"""NewsSnap AI - API module."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.api.admin import router as admin_router
from src.api.auth import router as auth_router
from src.api.categories import router as categories_router
from src.api.comments import router as comments_router
from src.api.feed import router as feed_router
from src.api.interactions import router as interactions_router
from src.api.middleware import RateLimitMiddleware
from src.api.notifications import router as notifications_router
from src.api.search import router as search_router
from src.api.sources import router as sources_router
from src.api.stories import router as stories_router
from src.api.trending import router as trending_router
from src.api.users import router as users_router
from src.config.settings import settings
from src.utils.cache import get_redis_client

app = FastAPI(
    title="NewsSnap AI API",
    description="API for the NewsSnap AI application",
    version="0.1.0",
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)

# Include routers
app.include_router(admin_router)
app.include_router(sources_router)
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(stories_router)
app.include_router(feed_router)
app.include_router(search_router)
app.include_router(interactions_router)
app.include_router(comments_router)
app.include_router(categories_router)
app.include_router(trending_router)
app.include_router(notifications_router)


@app.get("/health")
def health_check():
    """Production health check endpoint for load balancers and deployment probes."""
    redis_client = get_redis_client()
    cache_mode = "redis" if redis_client is not None else "in_memory_fallback"
    return {
        "status": "ok",
        "service": "newssnap-api",
        "version": app.version,
        "cache": cache_mode,
    }
