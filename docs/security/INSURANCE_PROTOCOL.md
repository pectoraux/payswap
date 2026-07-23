# Settlement Protection Network — Insurance Protocol

> How PaySwap's mutual risk pool protects users when provider collateral is insufficient.

## Overview

PaySwap maintains protocol-wide insurance pools per currency. These pools are the **second line of defense** — provider collateral is always consumed first.

## Important Regulatory Note

This is NOT called "insurance" internally. It is modeled as a **Settlement Protection Network** because:
- Insurance products may trigger licensing requirements depending on jurisdiction
- The mechanics are collateral-backed guarantees + mutual risk pool
- The legal wrapper can evolve later

## Insurance Pool Sources

| Source | Description |
|--------|-------------|
| PROTOCOL_FEES | A percentage of every transaction fee |
| MERCHANT_CONTRIBUTION | Merchants contribute to unlock protection |
| COMMUNITY_REWARD | Community providers earn rewards that partially go to pool |
| GOVERNANCE | Optional governance funding |

## Pool Lifecycle

```
Contributions → Pool Balance → Reserved (pending claims) → Paid (compensated)
                    ↓
              Available Balance
              (for new claims)
```

### Pool Status

| Status | Condition |
|--------|-----------|
| ACTIVE | Available balance > minimum threshold |
| PAUSED | Below minimum threshold (admin action) |
| DEPLETED | Available balance = 0 |

## Compensation Flow

```
1. Fraud detected / claim approved
2. Try provider collateral (insurance portion)
   ↓
   sufficient? → Pay user from collateral
   ↓ insufficient
3. Try insurance pool
   ↓
   sufficient? → Pay user from pool
   ↓ insufficient
4. Emergency reserve (future)
```

## Key Rules

1. **Provider collateral is always consumed first** — insurance is the backstop, not the primary source
2. **Insurance is only for external liquidity providers** — PaySwap-owned reserves do not need insurance
3. **Pool depletion triggers alerts** — if available balance drops below minimum threshold
4. **Contributions are tracked** — every contribution has a source and audit trail

## API Endpoints

- `GET /insurance` — List all insurance pools
- `GET /insurance?stats=true` — Aggregate stats
- `POST /insurance` — Contribute to a pool
- `GET /insurance/:id/contributions` — List contributions

## Dashboard

The Insurance Network Dashboard shows:
- Total insured liquidity
- Active pools per currency
- Available vs reserved balance
- Loss ratio (paid claims / total contributions)
- Provider risk distribution
