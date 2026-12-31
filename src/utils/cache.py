"""NewsSnap AI - Redis and in-memory fallback cache utility.

Provides robust caching with Redis support and automatic seamless
in-memory fallback for local development and test environments, as well
as dedicated feed caching and trending sorted-set utilities.
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import logging
import threading
import time
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple, Union

import redis

from src.config.settings import settings

logger = logging.getLogger(__name__)


class JSONEncoder(json.JSONEncoder):
    """Custom JSON encoder supporting datetime and UUID objects."""

    def default(self, obj: Any) -> Any:
        if isinstance(obj, datetime):
            return obj.isoformat()
        if isinstance(obj, uuid.UUID):
            return str(obj)
        return super().default(obj)


# In-memory stores for fallback and tests
_in_memory_kv: Dict[str, Tuple[Any, float]] = {}
_in_memory_zsets: Dict[str, Dict[str, float]] = {}
_in_memory_rate_limits: Dict[str, Tuple[int, float]] = {}
_rate_limit_lock = threading.Lock()
_custom_redis_client: Optional[Any] = None
_redis_client_instance: Optional[redis.Redis] = None
_redis_checked: bool = False


def set_custom_redis_client(client: Optional[Any]) -> None:
    """Set a custom or mock Redis client (useful for unit testing)."""
    global _custom_redis_client, _redis_client_instance
    _custom_redis_client = client
    _redis_client_instance = client


def set_redis_client(client: Optional[Any]) -> None:
    """Explicitly set or override the Redis client (useful for unit tests)."""
    global _custom_redis_client, _redis_client_instance
    _custom_redis_client = client
    _redis_client_instance = client


def get_redis_client() -> Optional[redis.Redis]:
    """Retrieve or initialize the Redis client instance.

    Returns:
        A Redis client instance if available, or None if connection fails.
    """
    global _redis_client_instance, _redis_checked

    if _custom_redis_client is not None:
        return _custom_redis_client

    if _redis_client_instance is not None:
        return _redis_client_instance

    try:
        client = redis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_timeout=1.5,
            socket_connect_timeout=1.5,
        )
        client.ping()
        _redis_client_instance = client
        return _redis_client_instance
    except Exception as exc:
        if not _redis_checked:
            logger.info("Redis not available (%s); using in-memory cache fallback.", exc)
            _redis_checked = True
        return None


# ---------------------------------------------------------------------------
# General Key-Value Cache APIs
# ---------------------------------------------------------------------------


def get_cache(key: str) -> Optional[Any]:
    """Retrieve and deserialize a value from cache by key.

    Checks Redis first; falls back to in-memory store.
    """
    client = get_redis_client()
    if client is not None:
        try:
            val = client.get(key)
            if val is not None:
                return json.loads(val)
            return None
        except Exception as exc:
            logger.debug("Redis get error for %s: %s; checking in-memory fallback", key, exc)

    # In-memory fallback
    item = _in_memory_kv.get(key)
    if item is not None:
        val, expiry = item
        if time.time() <= expiry:
            return json.loads(json.dumps(val, cls=JSONEncoder))
        else:
            _in_memory_kv.pop(key, None)

    return None


def set_cache(key: str, value: Any, ttl_seconds: int = 300) -> bool:
    """Serialize and store a value in cache with a TTL (seconds).

    Saves to Redis if available, and also updates in-memory cache.
    """
    payload = json.dumps(value, cls=JSONEncoder)
    expiry = time.time() + ttl_seconds

    # Always update in-memory
    _in_memory_kv[key] = (json.loads(payload), expiry)

    client = get_redis_client()
    if client is not None:
        try:
            client.setex(key, ttl_seconds, payload)
            return True
        except Exception as exc:
            logger.debug("Redis set error for %s: %s", key, exc)

    return True


def delete_cache(key: str) -> bool:
    """Delete a key from Redis and in-memory cache."""
    _in_memory_kv.pop(key, None)
    client = get_redis_client()
    if client is not None:
        try:
            client.delete(key)
            return True
        except Exception as exc:
            logger.debug("Redis delete error for %s: %s", key, exc)
    return True


def clear_cache(pattern: str = "*") -> bool:
    """Clear keys matching pattern from Redis and in-memory cache."""
    global _in_memory_kv, _in_memory_zsets, _in_memory_rate_limits
    if pattern == "*":
        _in_memory_kv.clear()
        _in_memory_zsets.clear()
        _in_memory_rate_limits.clear()
    else:
        for k in list(_in_memory_kv.keys()):
            if fnmatch.fnmatchcase(k, pattern):
                _in_memory_kv.pop(k, None)
        for k in list(_in_memory_zsets.keys()):
            if fnmatch.fnmatchcase(k, pattern):
                _in_memory_zsets.pop(k, None)

    client = get_redis_client()
    if client is not None:
        try:
            keys = (
                list(client.scan_iter(match=pattern, count=100))
                if hasattr(client, "scan_iter")
                else client.keys(pattern)
            )
            if keys:
                client.delete(*keys)
            return True
        except Exception as exc:
            logger.debug("Redis clear error: %s", exc)
    return True


def invalidate_pattern(pattern: str) -> int:
    """Delete all cache keys matching a glob pattern in Redis and in-memory fallback."""
    deleted_count = 0
    for k in list(_in_memory_kv.keys()):
        if fnmatch.fnmatchcase(k, pattern):
            _in_memory_kv.pop(k, None)
            deleted_count += 1
    for k in list(_in_memory_zsets.keys()):
        if fnmatch.fnmatchcase(k, pattern):
            _in_memory_zsets.pop(k, None)
            deleted_count += 1

    client = get_redis_client()
    if client is not None:
        try:
            if hasattr(client, "scan_iter"):
                keys = list(client.scan_iter(match=pattern, count=100))
            elif hasattr(client, "keys"):
                keys = client.keys(pattern)
            else:
                keys = []
            if keys:
                redis_deleted = client.delete(*keys)
                deleted_count = max(deleted_count, int(redis_deleted or 0))
        except Exception as exc:
            logger.debug("Redis pattern invalidation failed for %s: %s", pattern, exc)

    return deleted_count


# ---------------------------------------------------------------------------
# Feed Cache APIs (Issue 17)
# ---------------------------------------------------------------------------


def build_feed_cache_key(
    user_id: Optional[str],
    language: str,
    categories: Optional[List[str]] = None,
    time_range: Optional[str] = None,
) -> str:
    """Construct a standardized Redis key for feed caching.

    Args:
        user_id: The UUID string of the user, or None for guest.
        language: The language code (e.g. 'en', 'hi').
        categories: Optional list of category slugs.
        time_range: Optional time range string (e.g. '24h').

    Returns:
        A cache key string such as 'feed:usr-123:en:business,sports:24h'.
    """
    user_part = user_id if user_id else "guest"
    cat_part = ",".join(sorted(categories)) if categories else "all"
    tr_part = time_range.strip().lower() if time_range else "all"
    return f"feed:{user_part}:{language}:{cat_part}:{tr_part}"


def get_cached_feed(cache_key: str) -> Optional[List[dict]]:
    """Retrieve pre-computed feed items from Redis or in-memory fallback.

    Args:
        cache_key: The cache key string.

    Returns:
        A list of feed item dictionaries if found, otherwise None.
    """
    client = get_redis_client()
    if client is not None:
        try:
            data = client.get(cache_key)
            if data:
                return json.loads(data)
            return None
        except Exception as e:
            logger.debug(f"Redis get failed for key {cache_key}: {e}")

    # Fallback to get_cache
    cached = get_cache(cache_key)
    if isinstance(cached, list):
        return cached

    return None


def set_cached_feed(cache_key: str, items: List[dict], ttl: int = 300) -> bool:
    """Store pre-computed feed items into Redis with an expiration time.

    Args:
        cache_key: The cache key string.
        items: List of feed item dictionaries (typically up to 50 items).
        ttl: Time-to-live in seconds (default: 300s / 5 minutes).

    Returns:
        True if caching succeeded, False otherwise.
    """
    client = get_redis_client()
    if client is not None:
        try:
            serialized = json.dumps(items, cls=JSONEncoder)
            client.setex(cache_key, ttl, serialized)
            set_cache(cache_key, items, ttl_seconds=ttl)
            return True
        except Exception as e:
            logger.debug(f"Redis set failed for key {cache_key}: {e}")

    return set_cache(cache_key, items, ttl_seconds=ttl)


def invalidate_feed_cache(user_id: Optional[str] = None) -> int:
    """Invalidate cached feeds.

    If user_id is provided, invalidates feeds for that specific user.
    If user_id is None, invalidates all pre-computed feeds across all users.

    Args:
        user_id: Optional user UUID string.

    Returns:
        Number of keys deleted.
    """
    pattern = f"feed:{user_id}:*" if user_id else "feed:*"
    deleted_count = 0

    # Invalidate in-memory keys
    matching_in_mem = [
        k
        for k in list(_in_memory_kv.keys())
        if (k.startswith(f"feed:{user_id}:") if user_id else k.startswith("feed:"))
    ]
    for k in matching_in_mem:
        _in_memory_kv.pop(k, None)
    deleted_count += len(matching_in_mem)

    client = get_redis_client()
    if client is not None:
        try:
            keys = list(client.scan_iter(match=pattern, count=100))
            if keys:
                redis_deleted = client.delete(*keys)
                deleted_count = max(deleted_count, redis_deleted)
        except Exception as e:
            logger.debug(f"Redis cache invalidation failed for pattern {pattern}: {e}")

    return deleted_count


# ---------------------------------------------------------------------------
# Sorted Set APIs (Issue 20 Trending Velocity)
# ---------------------------------------------------------------------------


def zadd(key: str, mapping: Dict[str, float]) -> bool:
    """Add member-score pairs to a sorted set in Redis or in-memory fallback."""
    if key not in _in_memory_zsets:
        _in_memory_zsets[key] = {}
    _in_memory_zsets[key].update(mapping)

    client = get_redis_client()
    if client is not None:
        try:
            client.zadd(key, mapping)
            return True
        except Exception as exc:
            logger.debug("Redis zadd error: %s", exc)
    return True


def zrevrange(
    key: str,
    start: int = 0,
    stop: int = -1,
    withscores: bool = False,
) -> List[Union[str, Tuple[str, float]]]:
    """Retrieve members in a sorted set in descending score order."""
    client = get_redis_client()
    if client is not None:
        try:
            return client.zrevrange(key, start, stop, withscores=withscores)
        except Exception as exc:
            logger.debug("Redis zrevrange error: %s", exc)

    # In-memory fallback
    zset = _in_memory_zsets.get(key, {})
    sorted_items = sorted(zset.items(), key=lambda x: x[1], reverse=True)
    end = None if stop == -1 else stop + 1
    sliced = sorted_items[start:end]
    if withscores:
        return sliced
    return [item[0] for item in sliced]


def zscore(key: str, member: str) -> Optional[float]:
    """Get the score of a member in a sorted set."""
    client = get_redis_client()
    if client is not None:
        try:
            return client.zscore(key, member)
        except Exception as exc:
            logger.debug("Redis zscore error: %s", exc)

    return _in_memory_zsets.get(key, {}).get(member)


# ---------------------------------------------------------------------------
# Search, Trending, Categories & Master Invalidation APIs (Issue 33)
# ---------------------------------------------------------------------------


def build_search_cache_key(
    query: str,
    language: str,
    category: Optional[str] = None,
    source: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
) -> str:
    """Construct a deterministic Redis cache key for a search query."""
    raw = json.dumps(
        {
            "q": query.strip().lower(),
            "lang": language.strip().lower(),
            "cat": (category or "").strip().lower(),
            "src": (source or "").strip().lower(),
            "start": (start_date or "").strip(),
            "end": (end_date or "").strip(),
            "limit": limit,
            "offset": offset,
        },
        sort_keys=True,
    )
    digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]
    return f"search:{language.strip().lower()}:{digest}"


def get_cached_search(cache_key: str) -> Optional[Dict[str, Any]]:
    """Retrieve cached search response dictionary."""
    cached = get_cache(cache_key)
    if isinstance(cached, dict):
        return cached
    return None


def set_cached_search(cache_key: str, payload: Dict[str, Any], ttl: int = 120) -> bool:
    """Store search response payload in cache with TTL."""
    return set_cache(cache_key, payload, ttl_seconds=ttl)


def invalidate_search_cache() -> int:
    """Invalidate all cached search results."""
    return invalidate_pattern("search:*")


def invalidate_trending_cache() -> int:
    """Invalidate trending, breaking news, explore, and category-top caches."""
    total = 0
    for pattern in ("trending:*", "breaking:*", "explore:*", "category_top:*"):
        total += invalidate_pattern(pattern)
    return total


def invalidate_categories_cache() -> int:
    """Invalidate cached category list and detail entries."""
    return invalidate_pattern("categories:*") + invalidate_pattern("category_top:*")


def invalidate_all_content_caches(user_id: Optional[str] = None) -> Dict[str, int]:
    """Unified cache invalidation across feed, search, trending, and categories."""
    return {
        "feed": invalidate_feed_cache(user_id=user_id),
        "search": invalidate_search_cache(),
        "trending": invalidate_trending_cache(),
        "categories": invalidate_categories_cache(),
    }


# ---------------------------------------------------------------------------
# Rate Limiting Counter (100 req/min per user, Issue 33)
# ---------------------------------------------------------------------------


def increment_rate_limit(identifier: str, window_seconds: int = 60) -> Tuple[int, int]:
    """Increment request counter for an identifier within a fixed time window.

    Uses Redis INCR + EXPIRE when available and falls back to thread-safe memory.

    Returns:
        Tuple of (current_request_count, reset_epoch_seconds).
    """
    now = time.time()
    key = f"ratelimit:{identifier}"

    client = get_redis_client()
    if client is not None and hasattr(client, "incr") and hasattr(client, "expire"):
        try:
            count = int(client.incr(key))
            if count == 1:
                client.expire(key, window_seconds)
            ttl = client.ttl(key) if hasattr(client, "ttl") else window_seconds
            reset_at = int(now + (ttl if isinstance(ttl, int) and ttl > 0 else window_seconds))
            return count, reset_at
        except Exception as exc:
            logger.debug("Redis rate-limit error for %s: %s; using memory fallback", key, exc)

    with _rate_limit_lock:
        entry = _in_memory_rate_limits.get(key)
        if entry is None or now >= entry[1]:
            reset_ts = now + window_seconds
            _in_memory_rate_limits[key] = (1, reset_ts)
            return 1, int(reset_ts)

        count, reset_ts = entry
        count += 1
        _in_memory_rate_limits[key] = (count, reset_ts)
        return count, int(reset_ts)


def reset_rate_limits() -> None:
    """Clear all in-memory and Redis rate-limit counters (useful in tests)."""
    with _rate_limit_lock:
        _in_memory_rate_limits.clear()
    invalidate_pattern("ratelimit:*")
