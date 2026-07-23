# Slashing Protocol

> How PaySwap penalizes misbehaving liquidity providers.

## Overview

Slashing is the enforcement mechanism that penalizes providers who fail to meet their obligations. It is triggered by fraud incidents, failed settlements, or governance decisions.

## Slashing Actions

| Action | Severity | Financial Effect | Operational Effect |
|--------|----------|-----------------|-------------------|
| WARNING | Lowest | None | Flagged for monitoring |
| CAPACITY_REDUCTION | Low | None | -5% to -20% max capacity |
| COLLATERAL_FREEZE | Medium | Escrow frozen | No new obligations accepted |
| PARTIAL_SLASH | High | -25% of total collateral | Capacity reduced proportionally |
| FULL_SLASH | Critical | -100% of collateral | Provider removed |
| REMOVAL | Critical | None | Provider deactivated |
| BAN | Maximum | None | Permanent network ban |

## Slash Calculation

```
slashedAmount = totalCollateral × slashPercentage
```

The slashed amount is split:
- 90% from operational collateral (reduces capacity)
- 10% from insurance collateral (reduces user protection)

## Auto-Slash by Fraud Severity

The system can automatically slash based on fraud severity:

```typescript
const SEVERITY_TO_ACTION = {
  LOW:      { action: WARNING,             percentage: 0    },
  MEDIUM:   { action: CAPACITY_REDUCTION,  percentage: 0.05 },
  HIGH:     { action: PARTIAL_SLASH,       percentage: 0.25 },
  CRITICAL: { action: FULL_SLASH,          percentage: 1.0  },
};
```

## Governance-Triggered Slashing

Claims approved through governance voting trigger provider penalties:

| Claim Reason | Default Penalty | Capacity Reduction | Collateral Slash | Reputation Reduction |
|-------------|----------------|--------------------|--------------------|---------------------|
| PROVIDER_FRAUD | COLLATERAL_SLASH | 50% | 50% | -40 points |
| FAILED_PAYMENT | CAPACITY_REDUCTION | 20% | 0% | -20 points |
| DELAY | WARNING | 10% | 0% | -5 points |
| INCORRECT_SETTLEMENT | CAPACITY_REDUCTION | 15% | 0% | -10 points |

## Appeals Process

1. Provider opens appeal with evidence
2. Appeal reviewed by PaySwap operators
3. Decision: APPROVED (slashing reversed) or REJECTED (slashing stands)
4. If approved, slashing is reversed and collateral restored

**Important**: Appeals never block user compensation. Users are paid first.

## API Endpoints

- `POST /slashing` — Execute a slashing action
- `GET /slashing` — List slashing events
- `POST /escrow/:id/slash` — Slash escrow directly
- `POST /appeals` — Open an appeal
- `PATCH /appeals/:id` — Review/approve/reject appeal
