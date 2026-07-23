# PaySwap API Reference

> Base URL: `/api/v1`

The PaySwap API is a RESTful, JSON-based API with a uniform response envelope, Bearer token authentication, and OpenAPI documentation.

---

## Interactive Docs

- **Swagger UI:** [`/docs`](/docs)
- **OpenAPI JSON:** [`/api/v1/docs`](/api/v1/docs)
- **Health check:** [`/api/v1/health`](/api/v1/health)

---

## Authentication

All authenticated endpoints require a Bearer API key in the `Authorization` header:

```
Authorization: Bearer psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621
```

### API Key Formats

| Environment | Prefix | Example |
|-------------|--------|---------|
| Test | `psk_test_` | `psk_test_751f5abee9...` |
| Live | `psk_live_` | `psk_live_1e241a9500...` |

- Keys are **SHA-256 hashed** before storage. The full key is shown **only once** at creation.
- Keys are scoped to an **organization**.
- Keys can be revoked (sets `revokedAt`).

### Obtaining a Key

```bash
curl -X POST https://your-domain/api/v1/api-keys \
  -H "Authorization: Bearer <existing-key>" \
  -H "Content-Type: application/json" \
  -d '{"environment": "TEST"}'
```

---

## Response Envelope

All responses follow this shape:

### Success

```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "requestId": "req_abc123...",
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

### Error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": { ... }
  },
  "meta": {
    "requestId": "req_abc123...",
    "timestamp": "2024-01-15T10:30:00.000Z"
  }
}
```

---

## Error Codes

| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `VALIDATION_ERROR` | 422 | Request body failed validation |
| `AUTHENTICATION_ERROR` | 401 | Missing or invalid API key |
| `AUTHORIZATION_ERROR` | 403 | Authenticated but lacks permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

---

## Endpoints

### System

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/health` | — | Service health (database, event bus, version) |
| GET | `/api/v1/docs` | — | OpenAPI 3.0 JSON spec |
| GET | `/api/v1` | — | API root — lists all endpoints |

### Intents

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/intents` | ✅ | Create a new intent |
| GET | `/api/v1/intents` | ✅ | List intents (scoped to org) |
| GET | `/api/v1/intents/:id` | ✅ | Fetch a single intent |

**Create Intent:**

```bash
curl -X POST https://your-domain/api/v1/intents \
  -H "Authorization: Bearer psk_test_..." \
  -H "Content-Type: application/json" \
  -d '{"type": "PAYMENT", "metadata": {"amount": 10000, "currency": "GHS"}}'
```

**Intent statuses:** `CREATED` → `PROCESSING` → `COMPLETED` / `FAILED` / `REVERSED`

**Intent types:** `PAYMENT`, `PAYOUT`, `SETTLEMENT`, `CONVERSION`

### Organizations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/organizations` | ✅ | Create organization |
| GET | `/api/v1/organizations` | ✅ | List organizations |
| GET | `/api/v1/organizations/:id` | ✅ | Fetch organization |

**Types:** `MERCHANT`, `PLATFORM`, `LIQUIDITY_PROVIDER`

### API Keys

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/api-keys` | ✅ | Create API key (returns full key once) |
| GET | `/api/v1/api-keys` | ✅ | List API keys (masked) |

### Audit Logs

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/audit-logs` | ✅ | List audit logs (scoped to org) |

---

## Rate Limiting

- Default: **100 requests per 60 seconds** per identifier (IP or API key)
- Configurable via `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX` env vars
- Exceeding returns `429` with `RATE_LIMIT_EXCEEDED` error code

---

## SDK Usage

```typescript
import { PaySwap } from "@payswap/sdk";

const payswap = new PaySwap({
  apiKey: "psk_test_...",
  baseUrl: "https://your-domain/api/v1",
});

// Create an intent
const intent = await payswap.intents.create({
  type: "PAYMENT",
  metadata: { amount: 10000, currency: "GHS" },
});

// List intents
const intents = await payswap.intents.list();

// Health check
const health = await payswap.health.check();
```

---

## Pagination

List endpoints accept a `limit` query parameter (default 50, max 100). Full cursor-based pagination arrives in Milestone 2.
