# NewsSnap AI — Production Deployment Guide

This guide covers building, configuring, and deploying the NewsSnap AI backend API and infrastructure stack to **Railway**, **Render**, or any Docker host using `docker-compose.prod.yml`.

---

## 1. Architecture Overview

| Service | Purpose | Required in Production |
| :--- | :--- | :--- |
| **FastAPI Backend** (`Dockerfile` target `production`) | REST API, rate limiting (100 req/min/user), feed/search/trending endpoints, scheduler | Yes |
| **PostgreSQL 16** | Primary relational database (`articles`, `snaps`, `snap_translations`, `users`, `interactions`) | Yes |
| **Redis 7** | Feed caching (`300s`), search caching (`120s`), trending ZSETs (`300s`), category cache, rate-limit counters | Yes |
| **Meilisearch v1.10** | Typo-tolerant multilingual search across all 5 languages (`en`, `hi`, `ta`, `te`, `kn`) | Yes (falls back to SQL if unreachable) |

---

## 2. Production Docker Build (`< 500MB`)

`Dockerfile` uses a **two-stage slim build** (`builder` + `production` on `python:3.11-slim-bookworm`) and `requirements.prod.txt` so compilers (`gcc`, `g++`, `libpq-dev`), test frameworks, and offline heavy ML model weights are stripped from the final image.

```bash
# Build production image
docker build --target production -t newssnap-ai-api:prod .

# Verify built image size (< 500MB)
docker images newssnap-ai-api:prod --format "{{.Repository}}:{{.Tag}} -> {{.Size}}"
```

Start the full production stack locally or on a VPS:

```bash
export POSTGRES_PASSWORD="<strong-db-password>"
export JWT_SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
export GROQ_API_KEY="<your-groq-api-key>"
export MEILISEARCH_API_KEY="<strong-meili-master-key>"

docker compose -f docker-compose.prod.yml up -d --build
```

Run database migrations after startup:

```bash
docker compose -f docker-compose.prod.yml exec backend alembic upgrade head
```

Verify liveness via the health probe:

```bash
curl -fsS http://localhost:8000/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "newssnap-api",
  "version": "0.1.0",
  "cache": "redis"
}
```

---

## 3. Required Environment Variables

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `ENVIRONMENT` | Runtime mode | `production` |
| `DOCKER_CONTAINER` | Disables local `localhost` host rewrite | `1` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host:5432/newssnap` |
| `REDIS_URL` | Redis connection URL | `redis://default:pass@host:6379/0` |
| `MEILISEARCH_URL` | Meilisearch endpoint URL | `http://meilisearch:7700` |
| `MEILISEARCH_API_KEY` | Meilisearch master/admin key | `<secret>` |
| `JWT_SECRET_KEY` | HMAC secret for signing JWTs | 64-char hex string |
| `GROQ_API_KEY` | Groq API key for LLM summarization & translation | `gsk_...` |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 client ID | `<client-id>` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 client secret | `<client-secret>` |
| `GOOGLE_REDIRECT_URI` | OAuth callback URL | `https://api.yourdomain.com/auth/google/callback` |
| `ALLOWED_ORIGINS` | JSON array of allowed CORS origins | `["https://newssnap.ai"]` |
| `RATE_LIMIT_ENABLED` | Enables 100 req/min rate limiter middleware | `true` |
| `RATE_LIMIT_REQUESTS_PER_MINUTE` | Max requests/min per user/IP | `100` |

---

## 4. Deploy to Railway

1. **Create a new Railway project** and connect the GitHub repository.
2. **Provision managed plugins** inside the project:
   - **PostgreSQL** (auto-provides `DATABASE_URL`)
   - **Redis** (auto-provides `REDIS_URL`)
3. **Add Meilisearch service**:
   - Deploy Docker image `getmeili/meilisearch:v1.10`.
   - Set `MEILI_MASTER_KEY` and `MEILI_ENV=production`.
4. **Configure the Backend API service**:
   - **Builder**: Dockerfile (`target: production` or Railway Docker build).
   - **Pre-deploy / Release Command**: `alembic upgrade head`
   - **Start Command**: `uvicorn src.api.main:app --host 0.0.0.0 --port $PORT --workers 2`
   - **Healthcheck Path**: `/health`
   - **Variables**: Reference `${{Postgres.DATABASE_URL}}`, `${{Redis.REDIS_URL}}`, `MEILISEARCH_URL=http://meilisearch.railway.internal:7700`, `JWT_SECRET_KEY`, `GROQ_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DOCKER_CONTAINER=1`.
5. **Deploy Admin Dashboard** (`frontend/admin/`):
   - Optional static site / Vite service pointing `VITE_API_BASE_URL` to your Railway API URL.

---

## 5. Deploy to Render

1. **Create PostgreSQL & Redis** services in Render Dashboard:
   - New **PostgreSQL** (copy Internal Database URL).
   - New **Key Value / Redis** (copy Internal Redis URL, eviction policy `allkeys-lru`).
2. **Deploy Meilisearch Private Service** (Docker image `getmeili/meilisearch:v1.10`) with persistent disk mounted at `/meili_data`.
3. **Create Backend Web Service**:
   - **Runtime**: Docker (uses `Dockerfile`, target `production` or `dockerCommand`).
   - **Health Check Path**: `/health`
   - **Pre-Deploy Command**: `alembic upgrade head`
   - **Docker Command**: `uvicorn src.api.main:app --host 0.0.0.0 --port 10000 --workers 2`
   - **Environment Variables**: Set `PORT=10000`, `DATABASE_URL`, `REDIS_URL`, `MEILISEARCH_URL`, `MEILISEARCH_API_KEY`, `JWT_SECRET_KEY`, `GROQ_API_KEY`, `DOCKER_CONTAINER=1`, `ALLOWED_ORIGINS`.

---

## 6. Caching & Rate-Limiting Strategy

| Endpoint / Key Pattern | TTL | Invalidation Trigger |
| :--- | :--- | :--- |
| `feed:<user>:<lang>:<cats>:<range>` | `300s` | New article storage, snap generation, user like/bookmark/share |
| `search:<lang>:<query_hash>` | `120s` | New article storage, cleanup cycle |
| `trending:*`, `breaking:*`, `explore:*`, `category_top:*` | `300s` | New article storage, user interactions, scheduled refresh |
| `categories:list:*`, `categories:detail:*` | `300s` | New article storage |
| `ratelimit:<user_id_or_ip>` | `60s` | Fixed 60s window (`100` requests/min; exempt: `/health`, `/docs`) |

Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` headers, returning HTTP `429 Too Many Requests` when exceeded.
