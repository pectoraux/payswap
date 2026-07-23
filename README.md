# PaySwap

> Global payment infrastructure for the world.

PaySwap is a Stripe-like payment platform designed for multi-country expansion, blockchain-ready settlement, and Twin Tokens for emerging markets. This repository contains the **Milestone 1 foundation** — the engineering bedrock that every future milestone extends.

---

## ✨ What's in Milestone 1

Milestone 1 establishes the production-grade foundation. It does **not** implement payments, wallets, or blockchain contracts yet. Instead, it delivers:

- **Intent-Based Architecture** — every future financial action flows through an intent lifecycle (`CREATED → PROCESSING → COMPLETED / FAILED / REVERSED`)
- **Event Bus** — publish/subscribe infrastructure for domain events (future webhooks, ledger updates)
- **Provider Interfaces** — `PaymentProvider`, `BlockchainProvider`, `LiquidityProvider`, `CountryAdapter` (interfaces only; no implementations)
- **Blockchain Abstraction** — `BlockchainNetwork` enum (Stellar, Ethereum) with provider interface; no contracts deployed
- **Country Adapter Foundation** — `CountryCode` enum and adapter interface for Ghana, Nigeria, Kenya, EU, US
- **Twin Token Preparation** — `Asset`, `SettlementAsset`, `AssetType` domain models (tGHS, tNGN, tUSD, tEUR placeholders)
- **Stripe-Style API Keys** — `psk_test_...` / `psk_live_...` with hashed storage and TEST/LIVE environments
- **Global Audit Logging** — every privileged action is recorded immutably
- **OpenAPI / Swagger UI** — interactive docs at `/docs`
- **Rate Limiting & Input Validation** — middleware foundations
- **Security Utilities** — AES-256-GCM encryption, bcrypt hashing, secrets manager abstraction
- **Typed SDK Foundation** — `PaySwap` client class

---

## 🧱 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS 4, shadcn/ui |
| Backend | Next.js API Routes (REST, `/api/v1`), TypeScript |
| Database | Prisma ORM — SQLite (sandbox) / PostgreSQL (production) |
| Auth | Session + API key foundation (NextAuth.js available, full integration in M2) |
| Docs | OpenAPI 3.0 + Swagger UI |
| Containerization | Docker, docker-compose |

---

## 📁 Repository Structure

```
payswap/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── page.tsx              # Landing page + dashboard toggle
│   │   ├── layout.tsx            # Root layout (PaySwap branding)
│   │   ├── docs/route.ts         # Swagger UI at /docs
│   │   └── api/v1/               # API v1 routes
│   │       ├── health/           # GET /api/v1/health
│   │       ├── docs/             # GET /api/v1/docs (OpenAPI JSON)
│   │       ├── intents/          # POST/GET intents
│   │       ├── organizations/    # POST/GET organizations
│   │       ├── api-keys/         # POST/GET API keys
│   │       └── audit-logs/       # GET audit logs
│   ├── components/
│   │   ├── ui/                   # shadcn/ui component library
│   │   └── dashboard/            # Dashboard shell + widgets
│   └── lib/
│       ├── packages/             # @payswap/* packages
│       │   ├── shared/           # Enums, types, utilities
│       │   ├── config/           # Environment configuration
│       │   ├── security/         # Encryption, hashing, API keys
│       │   ├── blockchain/       # Blockchain provider abstraction
│       │   └── sdk/              # PaySwap SDK client
│       ├── core/                 # Domain core
│       │   ├── events/           # EventBus
│       │   ├── providers/        # Provider interfaces + registry
│       │   ├── intents/          # Intent service
│       │   ├── audit/            # Audit service
│       │   ├── auth/             # Auth foundation
│       │   ├── rate-limit.ts     # Rate limiting
│       │   └── api-helpers.ts    # Response envelope, errors, validation
│       ├── api-docs/             # OpenAPI spec
│       ├── api-client/           # Frontend API client
│       └── db.ts                 # Prisma client
├── prisma/
│   ├── schema.prisma             # Database schema
│   └── seed.ts                   # Seed script
├── infrastructure/
│   ├── docker/                   # Dockerfiles
│   └── scripts/                  # Deploy scripts
├── docs/
│   ├── architecture/             # System overview, ADRs
│   ├── api/                      # API reference
│   └── deployment/               # Deployment guide
├── database/
│   ├── migrations/               # Migration notes
│   └── seeds/                    # Seed notes
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## 🚀 Setup

### Prerequisites

- **Node.js** 20+ or **Bun** 1.1+
- **PostgreSQL** 14+ (for production) — sandbox uses SQLite

### Install & Run (Sandbox / SQLite)

```bash
# 1. Clone
git clone <your-repo-url> payswap
cd payswap

# 2. Install dependencies
bun install   # or: npm install

# 3. Configure environment
cp .env.example .env
# Edit .env — set AUTH_SECRET and ENCRYPTION_KEY (see below)

# 4. Push database schema
bun run db:push

# 5. Seed (creates admin user, demo org, TEST + LIVE API keys)
bun run db:seed

# 6. Start dev server
bun run dev
```

Open `http://localhost:3000` — you'll see the PaySwap landing page.
Open `http://localhost:3000/docs` — interactive API documentation.

### Generate Secrets

```bash
# AUTH_SECRET (session signing)
openssl rand -hex 32

# ENCRYPTION_KEY (AES-256)
openssl rand -hex 32
```

---

## 🛠 Development Commands

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server (port 3000) |
| `bun run build` | Production build |
| `bun run start` | Start production server |
| `bun run lint` | Run ESLint |
| `bun run db:push` | Push schema to database (sandbox) |
| `bun run db:migrate` | Create & apply migration |
| `bun run db:generate` | Regenerate Prisma client |
| `bun run db:reset` | Reset database (destructive) |
| `bun run db:seed` | Run seed script |
| `bun run migrate` | Alias for db:migrate |
| `bun run seed` | Alias for db:seed |

---

## 🏗 Architecture Summary

```
Frontend (Next.js)
       ↓
API Layer (/api/v1 — REST, versioned, rate-limited, OpenAPI)
       ↓
Domain Services (Intents, Audit, Auth, Organizations)
       ↓
Provider Interfaces (Payment, Blockchain, Liquidity, Country)
       ↓
External Networks (Banks, Mobile Money, Stellar, Ethereum)
```

See [docs/architecture/system-overview.md](docs/architecture/system-overview.md) for the full architecture document.

---

## 🔐 Environment Variables

| Name | Description | Example | Required |
|------|-------------|---------|----------|
| `DATABASE_URL` | Database connection string | `file:./db/custom.db` (SQLite) or `postgresql://...` | ✅ |
| `AUTH_SECRET` | Session/JWT signing secret | 32-byte hex | ✅ |
| `NEXTAUTH_URL` | Base URL for auth callbacks | `http://localhost:3000` | ✅ |
| `API_URL` | API base URL | `http://localhost:3000/api/v1` | ✅ |
| `FRONTEND_URL` | Frontend base URL | `http://localhost:3000` | ✅ |
| `ENCRYPTION_KEY` | AES-256 encryption key (32-byte hex) | `a1b2c3...` | ✅ |
| `NODE_ENV` | Environment | `development` / `production` | ✅ |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | `60000` | Optional |
| `RATE_LIMIT_MAX` | Max requests per window | `100` | Optional |

See [`.env.example`](.env.example).

---

## 🚢 Deployment

### Frontend → Vercel
See [infrastructure/scripts/vercel-deploy.md](infrastructure/scripts/vercel-deploy.md).

### Backend → Docker (any cloud)
```bash
./infrastructure/scripts/deploy.sh local      # start stack
./infrastructure/scripts/deploy.sh migrate    # apply migrations
./infrastructure/scripts/deploy.sh seed       # seed database
```

### PostgreSQL Setup
1. Provision a managed PostgreSQL instance (Neon, Supabase, RDS, Cloud SQL).
2. Update `prisma/schema.prisma` → `provider = "postgresql"`.
3. Set `DATABASE_URL` to your postgres connection string.
4. Run `bun run db:migrate`.

See [docs/deployment/deployment-guide.md](docs/deployment/deployment-guide.md).

---

## 🗺 Roadmap

### ✅ Milestone 1 — Foundation (this release)
Architecture, repository setup, core infrastructure, deployment foundation.

### 🔜 Milestone 2 — Identity, Organizations, API Keys, Merchant Accounts
Full authentication (NextAuth.js), organization management UI, API key controls, merchant onboarding flows. PaySwap becomes usable by developers.

### Future Milestones
- **Milestone 3** — Wallets & Balances
- **Milestone 4** — Blockchain Settlement (Stellar integration)
- **Milestone 5** — Twin Token minting (tGHS, tNGN, tUSD)
- **Milestone 6** — Cross-border payments & FX
- **Milestone 7** — Liquidity providers
- **Milestone 8** — Country adapters (Ghana, Nigeria, Kenya)
- **Milestone 9** — AI agents for reconciliation & compliance
- **Milestone 10** — Compliance systems (KYC, AML, sanctions)

---

## 📜 License

Proprietary. © 2024 PaySwap. All rights reserved.

---

**Built for engineers, by engineers.** This codebase is designed to be developed for years without restructuring.
