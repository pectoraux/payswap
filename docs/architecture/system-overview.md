# PaySwap — System Architecture

> How PaySwap is structured, and why.

---

## Overview

PaySwap is a **layered payment infrastructure platform**. Each layer has a single responsibility and communicates only with the layer directly below it. This separation ensures that adding new countries, blockchains, or providers never requires restructuring the core.

```
┌─────────────────────────────────────────────────────────┐
│  Frontend (Next.js)                                      │
│  Landing page · Dashboard · API client                   │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  API Layer (/api/v1)                                     │
│  REST · Versioned · Rate-limited · OpenAPI · Validated   │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  Domain Services                                         │
│  Intents · Audit · Auth · Organizations · API Keys       │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  Provider Interfaces                                     │
│  PaymentProvider · BlockchainProvider · LiquidityProvider│
│  CountryAdapter                                          │
└──────────────────────────┬──────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────┐
│  External Networks                                       │
│  Banks · Mobile Money · Stellar · Ethereum · FX desks    │
└─────────────────────────────────────────────────────────┘
```

---

## Layer 1 — Frontend

**Location:** `src/app/`, `src/components/`

- Next.js 16 App Router with TypeScript
- Tailwind CSS 4 + shadcn/ui component library
- Marketing landing page + interactive dashboard (client-side toggle on `/`)
- API client (`src/lib/api-client/`) uses relative paths, stores API key in `localStorage`
- Vercel-deployable

The frontend never talks to external networks directly. All data flows through the API layer.

---

## Layer 2 — API Layer

**Location:** `src/app/api/v1/`

- Base path: `/api/v1`
- RESTful, JSON responses
- **Uniform response envelope:**
  ```json
  { "success": true, "data": {}, "meta": { "requestId": "...", "timestamp": "..." } }
  ```
- **Authentication:** Bearer API key (`psk_test_...` / `psk_live_...`)
- **Rate limiting:** token-bucket per IP/key, configurable via env
- **Input validation:** Zod schemas on every endpoint
- **Error handling:** centralized `withErrorHandler` wrapper with typed errors (`ApiError`, `ValidationError`, `AuthenticationError`, etc.)
- **Documentation:** OpenAPI 3.0 spec at `/api/v1/docs`, Swagger UI at `/docs`

### Endpoints (Milestone 1)

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/api/v1/health` | Service health check | Public |
| GET | `/api/v1/docs` | OpenAPI JSON spec | Public |
| GET | `/api/v1` | API root / endpoint index | Public |
| GET/POST | `/api/v1/intents` | List / create intents | API key |
| GET | `/api/v1/intents/:id` | Fetch single intent | API key |
| GET/POST | `/api/v1/organizations` | List / create organizations | API key |
| GET | `/api/v1/organizations/:id` | Fetch organization | API key |
| GET/POST | `/api/v1/api-keys` | List / create API keys | API key |
| GET | `/api/v1/audit-logs` | List audit logs | API key |

---

## Layer 3 — Domain Services

**Location:** `src/lib/core/`

### Intent-Based Architecture

Every financial action in PaySwap is modeled as an **Intent** — an explicit record with a lifecycle. This is the same pattern used by Stripe (PaymentIntents), Adyen, and modern payment processors.

**Why intents?** Direct "transfer money" calls don't support:
- Retries (a failed transfer can be retried against the same intent)
- Reversals (a completed intent can be reversed)
- Disputes (linked to the original intent)
- Cross-border settlement (one intent, multiple settlement legs)
- Auditability (every state transition is recorded)

**Lifecycle:**
```
CREATED → PROCESSING → COMPLETED
                    ↘ FAILED
                    ↘ REVERSED
```

**Implementation:** `src/lib/core/intents/intent-service.ts`
- `create()` — creates intent in `CREATED` status, publishes `intent.created` event
- `transition()` — moves intent to a new status, publishes corresponding event
- `list()` / `getById()` — query with organization scoping

### Event Architecture

**Location:** `src/lib/core/events/event-bus.ts`

The `EventBus` interface decouples domain logic from side effects (webhooks, notifications, ledger updates).

```typescript
interface EventBus {
  publish<T>(type: string, payload: T, metadata?): Promise<void>;
  subscribe<T>(type: string, handler: EventHandler<T>): () => void;
}
```

- **Milestone 1 implementation:** `InMemoryEventBus` (in-process pub/sub)
- **Future:** Redis Pub/Sub, Kafka, or NATS for distributed deployments
- Subscribers are isolated — one handler's error doesn't fail the publish

**Standard event types** (`PaySwapEvents`):
- `intent.created`, `intent.processing`, `intent.completed`, `intent.failed`, `intent.reversed`
- `api_key.created`, `api_key.revoked`
- `organization.created`
- `audit_log.created`

### Audit Service

**Location:** `src/lib/core/audit/audit-service.ts`

Every privileged action writes an immutable `AuditLog` record. Used for compliance, forensic analysis, and operational dashboards. Fields: `actorId`, `organizationId`, `action`, `resource`, `metadata` (JSON), `createdAt`.

### Authentication Foundation

**Location:** `src/lib/core/auth/auth.ts`

Two mechanisms:
1. **API Key auth** — Bearer token, SHA-256 hashed in DB, scoped to organization
2. **Session auth** — cookie-based, foundation for NextAuth.js in Milestone 2

**Roles** (`UserRole`): `ADMIN`, `MERCHANT`, `CUSTOMER`, `DEVELOPER`, `LIQUIDITY_PROVIDER`

---

## Layer 4 — Provider Interfaces

**Location:** `src/lib/core/providers/index.ts`, `src/lib/packages/blockchain/`

**Core principle:** *interfaces first, implementations later.* PaySwap Core never hard-codes Stripe, Paystack, Stellar, or any bank. It depends only on interfaces. Concrete providers register themselves into a registry at startup.

### PaymentProvider

```typescript
interface PaymentProvider {
  readonly name: string;
  readonly supportedCountries: CountryCode[];
  createPaymentIntent(req: PaymentIntentRequest): Promise<PaymentIntentResult>;
  confirmPaymentIntent(id: string): Promise<PaymentIntentResult>;
  getPaymentStatus(id: string): Promise<PaymentIntentResult>;
  processWebhook(payload, signature?): Promise<{ event; data }>;
}
```

Future implementations: `StripeProvider`, `PaystackProvider`, `FlutterwaveProvider`, `MpesaProvider`.

### BlockchainProvider

**Location:** `src/lib/packages/blockchain/`

```typescript
interface BlockchainProvider {
  readonly network: BlockchainNetwork;
  createSettlement(req: SettlementRequest): Promise<SettlementResult>;
  confirmTransaction(txHash: string): Promise<TransactionStatus>;
  getStatus(txHash: string): Promise<TransactionStatus>;
}
```

Stub classes `StellarProvider` and `EthereumProvider` exist but throw "not implemented" — they're placeholders for Milestone 4.

### LiquidityProvider

```typescript
interface LiquidityProvider {
  readonly name: string;
  getQuote(req: LiquidityQuoteRequest): Promise<LiquidityQuote>;
  executeQuote(quoteId: string): Promise<{ status; reference }>;
}
```

For FX, treasury, and market-maker integrations.

### CountryAdapter

```typescript
interface CountryAdapter {
  readonly country: CountryCode;
  readonly currency: string;
  readonly supportedPaymentMethods: string[];
  validateIdentifier(identifier, type): boolean;
  getDefaultSettlementAsset(): Asset;
  getComplianceRequirements(): { kycLevel; dailyLimit };
}
```

A country is enabled through configuration + adapter registration. `GhanaAdapter`, `NigeriaAdapter`, `KenyaAdapter` will plug into the same core. **No country logic is implemented in Milestone 1** — only the interface.

---

## Blockchain Abstraction Layer

**Location:** `src/lib/packages/blockchain/`

Blockchain must remain **invisible to users**. The abstraction:

```
Application
    ↓
PaySwap Settlement Layer (Intent + SettlementAsset)
    ↓
Blockchain Adapter (BlockchainProvider interface)
    ↓
Network (Stellar / Ethereum / ...)
```

- `BlockchainNetwork` enum: `STELLAR`, `ETHEREUM` (extensible)
- Provider registry: `registerBlockchainProvider()`, `getBlockchainProvider()`
- No contracts deployed, no keys managed, no transactions signed in Milestone 1

---

## Twin Token Preparation

**Location:** `src/lib/packages/shared/` (Asset, AssetType, SettlementAsset types)

Twin Tokens are synthetic on-chain settlement assets (tGHS, tNGN, tUSD, tEUR) that mirror fiat value. **No tokens are minted in Milestone 1.** Only the domain models exist:

```typescript
enum AssetType { FIAT, STABLECOIN, TWIN_TOKEN, NATIVE }

interface Asset {
  code: string;        // "GHS", "tGHS", "USDC"
  type: AssetType;
  network?: BlockchainNetwork;
  decimals: number;
}
```

Minting, burning, andpeg logic arrives in Milestone 5.

---

## Country Adapter Foundation

**Location:** `src/lib/packages/shared/` (CountryCode), `src/lib/core/providers/` (CountryAdapter interface)

- `CountryCode` enum: `GH`, `NG`, `KE`, `US`, `GB`, `EU`
- Adapter interface defined (see above)
- Registry: `registerCountryAdapter()`, `getCountryAdapter()`
- **Design goal:** enabling a new country = implementing one adapter + registering it. No core changes.

---

## Security Foundation

**Location:** `src/lib/packages/security/`, `src/lib/core/auth/`, `src/lib/core/rate-limit.ts`

| Concern | Implementation |
|---------|---------------|
| Encryption | AES-256-GCM (`encrypt`/`decrypt`) |
| Password hashing | bcrypt (12 rounds) |
| API key generation | Stripe-style `psk_test_...` / `psk_live_...`, SHA-256 hashed |
| Session tokens | `sess_<random>` CSPRNG |
| Secrets manager | `SecretsManager` interface (in-memory now; KMS/Vault later) |
| Rate limiting | Token-bucket per IP/key, configurable |
| Input validation | Zod schemas on all endpoints |
| Roles | `UserRole` enum, `hasRole()` helper |

---

## Cross-Cutting Concerns

- **Logging:** console-based now; structured logger (pino/winston) in production hardening
- **Audit:** every privileged mutation writes an `AuditLog`
- **Error handling:** centralized `withErrorHandler` wrapper; typed `ApiError` hierarchy
- **Configuration:** single `getConfig()` entry point with validation (`src/lib/packages/config/`)
- **Database access:** single Prisma client (`src/lib/db.ts`)

---

## Package Map

| Package | Path | Purpose |
|---------|------|---------|
| `@payswap/shared` | `src/lib/packages/shared/` | Enums, types, utilities |
| `@payswap/config` | `src/lib/packages/config/` | Environment config |
| `@payswap/security` | `src/lib/packages/security/` | Encryption, hashing, API keys |
| `@payswap/blockchain` | `src/lib/packages/blockchain/` | Blockchain abstraction |
| `@payswap/sdk` | `src/lib/packages/sdk/` | Typed client SDK |

---

## Extension Points (Future Milestones)

| To add... | Implement... | No changes needed in... |
|-----------|-------------|----------------------|
| A payment provider | `PaymentProvider` interface | Core, API |
| A blockchain | `BlockchainProvider` interface | Core, API |
| A new country | `CountryAdapter` interface | Core, API |
| A new intent type | Add to `IntentType` enum | Intent service logic |
| A webhook | Subscribe to `EventBus` | Domain services |
| A liquidity provider | `LiquidityProvider` interface | Core, API |

This is what allows global expansion without restructuring.
