# PaySwap — Deployment Guide

> How to deploy PaySwap to production.

---

## Prerequisites

- **Node.js** 20+ or **Bun** 1.1+
- **PostgreSQL** 14+ (managed: Neon, Supabase, AWS RDS, GCP Cloud SQL)
- **Docker** & **Docker Compose** (for containerized deployment)
- A Vercel account (for frontend)

---

## Option A — Local Development (SQLite, sandbox)

Fastest way to run PaySwap. Uses SQLite — no external database needed.

```bash
git clone <repo> payswap && cd payswap
bun install
cp .env.example .env
bun run db:push
bun run db:seed
bun run dev
```

Open `http://localhost:3000`.

---

## Option B — Docker Compose (full stack)

Runs PostgreSQL + PaySwap API in containers. Closest to production.

```bash
# 1. Configure environment
cp .env.example .env
# Edit .env: set AUTH_SECRET, ENCRYPTION_KEY, switch DATABASE_URL to postgres

# 2. Start the stack
./infrastructure/scripts/deploy.sh local

# 3. Apply migrations
./infrastructure/scripts/deploy.sh migrate

# 4. Seed
./infrastructure/scripts/deploy.sh seed
```

Services:
- **postgres** — PostgreSQL 16 on port 5432
- **api** — PaySwap on port 3000
- **web** — alias on port 3001 (profile `full`)

Stop: `./infrastructure/scripts/deploy.sh down`
Logs: `./infrastructure/scripts/deploy.sh logs`

---

## Option C — Vercel (frontend + API)

PaySwap's Next.js app deploys to Vercel natively. Both the dashboard and the `/api/v1/*` routes deploy as serverless functions.

### Steps

1. **Push to GitHub** (or GitLab/Bitbucket).

2. **Import to Vercel** → [vercel.com/new](https://vercel.com/new)

3. **Build settings:**
   - Framework: Next.js (auto-detected)
   - Build command: `bun run build`
   - Install command: `bun install`

4. **Environment variables** (Settings → Environment Variables):

   | Name | Value |
   |------|-------|
   | `DATABASE_URL` | `postgresql://user:pass@host:5432/db?schema=public` |
   | `AUTH_SECRET` | `openssl rand -hex 32` |
   | `ENCRYPTION_KEY` | `openssl rand -hex 32` |
   | `NEXTAUTH_URL` | `https://your-app.vercel.app` |
   | `API_URL` | `https://your-app.vercel.app/api/v1` |
   | `FRONTEND_URL` | `https://your-app.vercel.app` |
   | `NODE_ENV` | `production` |

5. **Database:** Provision managed PostgreSQL (Vercel Postgres, Neon, or Supabase). Update `prisma/schema.prisma` → `provider = "postgresql"`.

6. **Deploy.** Verify at:
   - `https://your-app.vercel.app/api/v1/health`
   - `https://your-app.vercel.app/docs`

7. **Post-deploy:** Run `bun run db:seed` against production DB to create the admin user and initial API keys.

See also: [infrastructure/scripts/vercel-deploy.md](../../infrastructure/scripts/vercel-deploy.md)

---

## PostgreSQL Setup

### Switching from SQLite to PostgreSQL

1. **Update `prisma/schema.prisma`:**
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```

2. **Set `DATABASE_URL`** to your postgres connection string:
   ```
   DATABASE_URL="postgresql://payswap:payswap@localhost:5432/payswap?schema=public"
   ```

3. **Apply migrations:**
   ```bash
   bun run db:migrate    # creates migration + applies
   # or, for existing migrations in production:
   npx prisma migrate deploy
   ```

4. **Seed:**
   ```bash
   bun run db:seed
   ```

### Managed PostgreSQL Providers

| Provider | Notes |
|----------|-------|
| [Neon](https://neon.tech) | Serverless Postgres, generous free tier |
| [Supabase](https://supabase.com) | Postgres + auth + storage |
| [Vercel Postgres](https://vercel.com/storage/postgres) | Native Vercel integration |
| AWS RDS | Enterprise-grade, multi-AZ |
| GCP Cloud SQL | Enterprise-grade |

---

## Environment Variables Checklist

Before going to production, ensure **all** of these are set:

- [ ] `DATABASE_URL` — postgres connection string (NOT SQLite)
- [ ] `AUTH_SECRET` — 32-byte hex (`openssl rand -hex 32`)
- [ ] `ENCRYPTION_KEY` — 32-byte hex (`openssl rand -hex 32`)
- [ ] `NEXTAUTH_URL` — your production URL
- [ ] `API_URL` — `https://your-domain/api/v1`
- [ ] `FRONTEND_URL` — your production URL
- [ ] `NODE_ENV` — `production`
- [ ] `RATE_LIMIT_WINDOW_MS` — e.g. `60000`
- [ ] `RATE_LIMIT_MAX` — e.g. `100`

---

## Production Checklist

- [ ] **HTTPS** enforced (Vercel does this automatically; use a load balancer + cert for self-hosted)
- [ ] **Secrets rotated** — `AUTH_SECRET` and `ENCRYPTION_KEY` are NOT the dev defaults
- [ ] **Database backups** configured
- [ ] **Rate limiting** enabled and tuned
- [ ] **Health check** endpoint monitored (`/api/v1/health`)
- [ ] **Logs** shipped to a log aggregator
- [ ] **API keys** created via the dashboard (not the seed defaults)
- [ ] **Seed admin password** changed after first login (Milestone 2)
- [ ] **CORS** configured if frontend and API are on different domains
- [ ] **Caddy/Nginx** reverse proxy configured (if self-hosted)

---

## Backend Cloud Deployment (Docker)

The Dockerfile (`infrastructure/docker/api.Dockerfile`) builds a standalone Next.js image that runs on any container host:

- **AWS ECS / Fargate**
- **GCP Cloud Run**
- **Azure Container Apps**
- **DigitalOcean App Platform**
- **Kubernetes**

### Example: Google Cloud Run

```bash
# Build & push
gcloud builds submit --tag gcr.io/your-project/payswap-api

# Deploy
gcloud run deploy payswap-api \
  --image gcr.io/your-project/payswap-api \
  --region us-central1 \
  --set-env-vars "NODE_ENV=production" \
  --set-secrets "DATABASE_URL=payswap-db:latest,AUTH_SECRET=payswap-auth:latest,ENCRYPTION_KEY=payswap-enc:latest"
```
