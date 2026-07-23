# Vercel Frontend Deployment

PaySwap's frontend is a Next.js 16 app that deploys cleanly to Vercel.

## Steps

1. **Push to GitHub**
   Ensure your PaySwap repository is on GitHub (or GitLab/Bitbucket).

2. **Import to Vercel**
   - Go to [vercel.com/new](https://vercel.com/new)
   - Import your repository
   - Vercel auto-detects Next.js

3. **Configure Build**
   - **Framework Preset**: Next.js
   - **Build Command**: `bun run build` (or `npm run build`)
   - **Output Directory**: `.next` (auto-detected)
   - **Install Command**: `bun install` (or `npm install`)

4. **Set Environment Variables**
   In the Vercel dashboard → Settings → Environment Variables, add:

   | Name | Value | Required |
   |------|-------|----------|
   | `DATABASE_URL` | `postgresql://...` (your managed Postgres URL) | ✅ |
   | `AUTH_SECRET` | 32-byte hex string (`openssl rand -hex 32`) | ✅ |
   | `ENCRYPTION_KEY` | 32-byte hex string (`openssl rand -hex 32`) | ✅ |
   | `NEXTAUTH_URL` | `https://your-domain.vercel.app` | ✅ |
   | `API_URL` | `https://your-domain.vercel.app/api/v1` | ✅ |
   | `FRONTEND_URL` | `https://your-domain.vercel.app` | ✅ |
   | `NODE_ENV` | `production` | ✅ |

5. **Database**
   - Use Vercel Postgres, Neon, Supabase, or any managed PostgreSQL
   - Update `prisma/schema.prisma` datasource provider to `postgresql`
   - Run `prisma migrate deploy` against your production DB

6. **Deploy**
   Click **Deploy**. Vercel builds and provisions automatically.

7. **Post-Deploy**
   - Visit `https://your-domain.vercel.app/api/v1/health` to verify
   - Visit `https://your-domain.vercel.app/docs` for API documentation
   - Run the seed script against production DB to create initial admin + API keys

## Notes

- The Next.js app uses `output: "standalone"` for optimized container builds, but Vercel handles this natively.
- API routes under `src/app/api/v1/*` become serverless functions automatically.
- For high-throughput production, consider deploying the API separately (see `infrastructure/docker/api.Dockerfile`).
