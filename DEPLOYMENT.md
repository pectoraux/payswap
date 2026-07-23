# Deploying PaySwap to Vercel with Neon PostgreSQL

This guide walks you through deploying PaySwap to Vercel using a Neon PostgreSQL database.

---

## Prerequisites

1. A [Vercel](https://vercel.com) account
2. A [Neon](https://neon.tech) account with a PostgreSQL database
3. Your Neon connection string (looks like `postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require`)
4. The PaySwap source code (from `payswap-source.zip`)

---

## Step 1: Set Up Neon Database

1. Log in to [Neon](https://console.neon.tech)
2. Create a new project (or use an existing one)
3. Copy **two** connection strings from the dashboard:
   - **Connection string** (pooled, for app queries) → this goes in `DATABASE_URL`
   - **Direct connection** (unpooled, for migrations) → this goes in `DIRECT_URL`

Both look like:
```
postgresql://user:password@ep-cool-name-123456.us-east-2.aws.neon.tech/dbname?sslmode=require
```

The pooled one uses port `5432` with `?sslmode=require`, the direct one may have a different host or `-direct` in the hostname. Neon shows both clearly in the dashboard.

---

## Step 2: Switch Prisma to PostgreSQL

The project ships with **two** Prisma schemas:

| File | Provider | Use |
|------|----------|-----|
| `prisma/schema.prisma` | SQLite | Local development / sandbox |
| `prisma/schema.prod.prisma` | PostgreSQL | Vercel / Neon production |

### For Vercel deployment, make the production schema the active one:

**Option A (recommended):** Rename files so `schema.prod.prisma` becomes the default:

```bash
mv prisma/schema.prisma prisma/schema.dev.prisma
mv prisma/schema.prod.prisma prisma/schema.prisma
```

**Option B:** Use the `prisma.schema` config in `package.json` to point to the production schema. Add this to `package.json`:

```json
{
  "prisma": {
    "schema": "prisma/schema.prod.prisma"
  }
}
```

---

## Step 3: Update `package.json` Build Script

Vercel runs `next build` automatically. You need a postbuild script to push the Prisma schema to Neon. The project includes `scripts/vercel-postbuild.sh`.

Update your `package.json` scripts section to include:

```json
{
  "scripts": {
    "dev": "next dev -p 3000",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "db:push": "prisma db push --accept-data-loss",
    "db:generate": "prisma generate",
    "postinstall": "prisma generate",
    "vercel-build": "next build && bash scripts/vercel-postbuild.sh"
  }
}
```

Key changes:
- Removed the standalone output from `build` (Vercel handles this)
- Added `postinstall: prisma generate` — ensures Prisma Client is generated
- Added `vercel-build` — Vercel runs this instead of `build` if it exists

---

## Step 4: Update `next.config.ts` for Vercel

Vercel doesn't need `output: "standalone"` (that's for self-hosted Docker). Update:

```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Remove output: "standalone" for Vercel
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
```

---

## Step 5: Set Environment Variables in Vercel

In your Vercel project settings → **Environment Variables**, add:

| Name | Value | Environments |
|------|-------|-------------|
| `DATABASE_URL` | `postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require` (pooled) | Production, Preview |
| `DIRECT_URL` | `postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require` (direct) | Production, Preview |
| `AUTH_SECRET` | Generate with `openssl rand -hex 32` | Production, Preview |
| `NEXTAUTH_URL` | `https://your-app.vercel.app` | Production |
| `ENCRYPTION_KEY` | Generate with `openssl rand -hex 32` | Production, Preview |
| `DEMO_IDENTITY_PROVIDER_ENABLED` | `false` | Production (disable demo logins!) |

---

## Step 6: Deploy to Vercel

### Option A: Deploy via Vercel Dashboard (easiest)

1. Unzip `payswap-source.zip` locally
2. Make the schema change from Step 2 (use `schema.prod.prisma`)
3. Make the `package.json` and `next.config.ts` changes from Steps 3-4
4. Push to a GitHub repository
5. In Vercel dashboard: **New Project** → Import your GitHub repo
6. Vercel auto-detects Next.js — accept defaults
7. Add environment variables (Step 5)
8. Click **Deploy**

### Option B: Deploy via Vercel CLI

```bash
# Install Vercel CLI
npm i -g vercel

# In your project directory
cd payswap

# Link to Vercel
vercel

# Add environment variables
vercel env add DATABASE_URL
vercel env add DIRECT_URL
vercel env add AUTH_SECRET
vercel env add ENCRYPTION_KEY

# Deploy to production
vercel --prod
```

---

## Step 7: Initialize the Database

The `vercel-build` script automatically runs `prisma db push` during build, which creates all tables in Neon.

After the first deployment, seed the database by running locally:

```bash
# Set your Neon DATABASE_URL in .env first
DATABASE_URL="postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require" \
DIRECT_URL="postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require" \
npx prisma db push --accept-data-loss

# Then seed
DATABASE_URL="postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require" \
bun run prisma/seed.ts
```

Or use the Vercel CLI to run the seed:

```bash
vercel env pull .env
npx prisma db push --accept-data-loss
bun run prisma/seed.ts
```

---

## Step 8: Verify

1. Visit your Vercel URL (`https://your-app.vercel.app`)
2. The health check at `/api/v1/health` should return `{"status":"ok"}`
3. Sign in with a demo account (if demo provider is enabled) or create a new account
4. The dashboard should load with data from your Neon database

---

## Troubleshooting

### "Prisma Client not found"
Ensure `postinstall: prisma generate` is in `package.json`. Vercel runs this after `npm install`.

### "Database connection failed"
- Verify `DATABASE_URL` and `DIRECT_URL` are set in Vercel
- Ensure `?sslmode=require` is at the end of the connection string
- Check Neon's IP allowlist (Neon allows all IPs by default)

### "Schema push failed during build"
- Check that `DIRECT_URL` is the **direct** (unpooled) connection, not the pooled one
- Neon requires the direct URL for schema migrations

### "Build succeeds but app returns 500"
- Check Vercel function logs (Dashboard → your project → Logs)
- Common cause: missing environment variable
- Ensure `AUTH_SECRET` and `ENCRYPTION_KEY` are set

### "Demo login doesn't work in production"
- `DEMO_IDENTITY_PROVIDER_ENABLED` should be `false` in production
- Create a real account via sign-up instead

---

## Environment Variable Summary

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | Neon pooled connection string |
| `DIRECT_URL` | ✅ | Neon direct connection string (for migrations) |
| `AUTH_SECRET` | ✅ | Session encryption secret (32 hex chars) |
| `ENCRYPTION_KEY` | ✅ | Data encryption key (32 hex chars) |
| `NEXTAUTH_URL` | ✅ | Your Vercel app URL |
| `NODE_ENV` | Auto | Set by Vercel automatically |
| `DEMO_IDENTITY_PROVIDER_ENABLED` | Optional | Set to `false` in production |

---

## File Changes Summary

| File | Change |
|------|--------|
| `prisma/schema.prisma` | Replace with `schema.prod.prisma` (PostgreSQL datasource) |
| `package.json` | Add `postinstall`, `vercel-build` scripts; remove standalone from build |
| `next.config.ts` | Remove `output: "standalone"` |
| `scripts/vercel-postbuild.sh` | Already included — runs prisma generate + db push |
| `.env` | Set locally for testing with Neon before deploying |

That's it! Your PaySwap platform will be live on Vercel with a managed Neon PostgreSQL database.
