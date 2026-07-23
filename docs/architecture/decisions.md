# Architecture Decision Records (ADRs)

> Key architectural decisions for PaySwap, with context and consequences.

---

## ADR-001: Monorepo from Day One

**Status:** Accepted

### Context
PaySwap will eventually contain a frontend, backend API, SDKs, smart contracts, shared libraries, and infrastructure configs. Two options: a single monorepo, or multiple separate repositories.

### Decision
Adopt a **monorepo** structure from the start. All code lives in one repository with clear directory boundaries (`src/lib/packages/*`, `infrastructure/`, `docs/`, `database/`).

### Consequences
- ✅ Atomic commits across frontend, backend, and packages
- ✅ Single source of truth for shared types
- ✅ Simpler dependency management
- ✅ No versioning overhead between packages
- ⚠️ Repository grows large; needs tooling discipline
- ⚠️ CI/CD must be scoped to avoid rebuilding everything

---

## ADR-002: PostgreSQL as Production Database

**Status:** Accepted

### Context
The sandbox uses SQLite for zero-configuration development. Production needs a database that supports concurrency, transactions, locking, and audit history — all critical for financial infrastructure.

### Decision
Use **PostgreSQL** in production. Keep SQLite only for local sandbox development. The Prisma schema is written to be PostgreSQL-compatible (JSON columns, native enums when switched).

### Consequences
- ✅ ACID transactions, row-level locking, JSON columns
- ✅ Battle-tested for financial workloads
- ✅ Broad managed-service availability (Neon, Supabase, RDS, Cloud SQL)
- ⚠️ Developers must switch `DATABASE_URL` and `provider` when moving from sandbox to production
- ⚠️ Minor SQLite/PostgreSQL behavioral differences (e.g., JSON column typing)

---

## ADR-003: Intent Architecture Early

**Status:** Accepted

### Context
Payment systems can be modeled as simple "transfer money" calls, or as intents with explicit lifecycles. Modern processors (Stripe, Adyen) use intents.

### Decision
Model every financial action as an **Intent** with lifecycle `CREATED → PROCESSING → COMPLETED / FAILED / REVERSED`. The intent table and service are created in Milestone 1, before any payment logic exists.

### Consequences
- ✅ Native support for retries, reversals, disputes
- ✅ Cross-border settlement (one intent, multiple legs)
- ✅ Full auditability of state transitions
- ✅ Event publication on every transition
- ⚠️ Slightly more complex than direct function calls
- ⚠️ Requires intent lifecycle management in UI

---

## ADR-004: Provider Interfaces Before Providers

**Status:** Accepted

### Context
Hard-coding Stripe, Paystack, Stellar, or bank integrations directly into core logic creates tight coupling and makes global expansion painful.

### Decision
Define provider interfaces (`PaymentProvider`, `BlockchainProvider`, `LiquidityProvider`, `CountryAdapter`) **before** any implementation. Core depends only on interfaces. Concrete providers register into a registry at startup.

### Consequences
- ✅ Adding a provider = implementing one interface + registering it
- ✅ No core changes needed for new integrations
- ✅ Testability (mock providers in tests)
- ⚠️ Slight indirection overhead
- ⚠️ Requires registry initialization discipline

---

## ADR-005: Blockchain Abstraction Before Blockchain

**Status:** Accepted

### Context
PaySwap uses blockchain for settlement but must not feel like a "crypto app" to users. Directly exposing chain details leaks complexity into the product.

### Decision
Create a **Blockchain Abstraction Layer**. Users interact with PaySwap's settlement layer; the layer translates to chain-specific operations via `BlockchainProvider` interface. Blockchain is invisible.

### Consequences
- ✅ Users never manage wallets, gas, or chain IDs
- ✅ Chain swaps (Stellar ↔ Ethereum) don't affect product code
- ✅ Clear boundary for compliance
- ⚠️ Abstraction may hide useful chain-specific features (must be exposed carefully when needed)

---

## ADR-006: Country Adapters via Configuration

**Status:** Accepted

### Context
Ghana, Nigeria, Kenya, and future countries each have unique payment methods, regulations, and identifiers. Building country-specific branches in core logic is unsustainable.

### Decision
Every country is enabled through a `CountryAdapter` that implements a common interface. Enabling a new country = implementing one adapter + registering it. No core changes.

### Consequences
- ✅ Linear scaling — each country is isolated
- ✅ Country teams can work independently
- ✅ Compliance per country is explicit
- ⚠️ Common features must be generalized in the interface
- ⚠️ Risk of interface bloat as countries diverge

---

## ADR-007: Stripe-Style API Key System

**Status:** Accepted

### Context
PaySwap targets merchants, developers, SaaS platforms, and marketplaces. These users expect API-key-based authentication with test/live environments (the Stripe convention).

### Decision
Implement **Stripe-style API keys**: `psk_test_...` and `psk_live_...`. Keys are SHA-256 hashed at rest, shown once at creation, scoped to organizations, and support revocation.

### Consequences
- ✅ Familiar to developers coming from Stripe
- ✅ Clear test/live separation
- ✅ Hashed storage protects against DB leaks
- ⚠️ Keys cannot be recovered if lost (must be rotated)
- ⚠️ Requires careful UX around one-time display

---

## ADR-008: Portable Deployment (Works Outside Z.ai)

**Status:** Accepted

### Context
PaySwap is being built inside Z.ai, but the final repository must download cleanly and deploy independently to Vercel + any cloud backend.

### Decision
**No Z.ai-only dependencies.** Everything uses standard open-source packages. The repo includes Dockerfiles, docker-compose, env examples, migration scripts, and deployment docs. The path is: Z.ai → GitHub → Vercel + cloud → production.

### Consequences
- ✅ Repository is self-contained and portable
- ✅ No vendor lock-in
- ✅ Engineers can clone and run locally with `bun install && bun run dev`
- ⚠️ Must avoid any Z.ai-specific SDKs in runtime code
- ⚠️ Documentation must cover both Z.ai-internal and external deployment
