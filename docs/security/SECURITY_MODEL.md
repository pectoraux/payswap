# PaySwap Settlement Protection Network — Security Model

> How PaySwap protects users from provider defaults, fraud, and insolvency.

## Overview

PaySwap operates as a **Settlement Protection Network** (not an insurance company, for regulatory flexibility). The mechanics are:

- Collateral-backed guarantees
- Mutual risk pool
- Governance-based claims
- Automated compensation

## Core Principle

**Collateral is not just capacity — it is also an insurance guarantee.**

When a provider facilitates payments, their collateral protects users first. If the provider defaults, the collateral is slashed to compensate affected users.

## Protection Architecture

```
Provider Collateral (Escrow)
        ↓
  Operational Collateral (90%)     Insurance Collateral (10%)
        ↓                                ↓
  Transaction Capacity              User Compensation
```

### Compensation Priority

1. **Provider collateral** (insurance portion of escrow) — consumed first
2. **Insurance pool** (protocol-wide mutual risk pool) — consumed second
3. **Emergency reserve** (future) — last resort

## Settlement Guarantees

Every payment receives a guarantee with lifecycle:

```
PENDING → GUARANTEED → SETTLED (success)
                  ↘ CLAIMABLE → COMPENSATED (default)
```

- **GUARANTEED**: Collateral is earmarked (reserved) for this payment
- **SETTLED**: Payment succeeded, reservation released
- **CLAIMABLE**: Provider defaulted, user can claim compensation
- **COMPENSATED**: User has been paid from collateral/insurance

## Fraud Detection

### Fraud Types

| Type | Description | Default Severity |
|------|-------------|-----------------|
| PROVIDER_DISAPPEARED | Provider went offline with outstanding obligations | CRITICAL |
| SETTLEMENT_TIMEOUT | Provider failed to settle within TTL | HIGH |
| DOUBLE_SPEND | Attempted double spending | CRITICAL |
| FAKE_LIQUIDITY | Falsified liquidity verification | HIGH |
| FORGED_VERIFICATION | Forged balance/capacity verification | HIGH |
| REPEATED_FAILURES | Pattern of settlement failures | MEDIUM |
| MANUAL_ACTION | Administrator-triggered investigation | varies |
| AI_DETECTED | AI fraud detection identified anomaly | varies |

### Evidence Packages

Every compensation event generates an immutable evidence package:
- Incident ID
- Affected transactions
- Evidence hash (SHA-256)
- Audit log references
- Ledger references
- Compensation proof
- Blockchain transaction placeholder

## Slashing Protocol

### Actions (escalating severity)

| Action | Effect | Default Trigger |
|--------|--------|----------------|
| WARNING | No financial penalty | Minor first offense |
| CAPACITY_REDUCTION | -5% to -20% capacity | Repeated failures |
| COLLATERAL_FREEZE | Escrow frozen, no new obligations | Under investigation |
| PARTIAL_SLASH | 25% of collateral slashed | Confirmed fraud |
| FULL_SLASH | 100% of collateral slashed | Critical fraud |
| REMOVAL | Provider removed from network | Irreversible damage |
| BAN | Permanent network ban | Systemic abuse |

### Auto-Slash by Severity

| Fraud Severity | Auto-Action | Slash % |
|---------------|-------------|---------|
| LOW | WARNING | 0% |
| MEDIUM | CAPACITY_REDUCTION | 5% |
| HIGH | PARTIAL_SLASH | 25% |
| CRITICAL | FULL_SLASH | 100% |

## Governance Voting

Claims are decided by community governance:

### Voter Types
- COMMUNITY_PROVIDER
- PAYSWAP_OPERATOR
- MERCHANT
- LIQUIDITY_PROVIDER

### Voting Rules
- **Reputation-weighted**: Higher reputation = higher vote weight (0.5x to 2.0x)
- **Conflict of interest**: Providers involved in a claim CANNOT vote
- **Historical accuracy**: Voters with accurate historical votes get bonus weight
- **Quorum**: Minimum vote threshold before decision

## Provider Appeals

Providers can dispute slashing:

```
OPEN → UNDER_REVIEW → APPROVED (slashing reversed) / REJECTED (slashing stands)
```

**Important**: Appeals never block urgent user compensation. Users are paid first; appeals are resolved after.

## User Fraud Protection

Users who abuse the claims system face escalating restrictions:

| Risk Score | Risk Level | Claim Restriction | Verification |
|-----------|-----------|-------------------|-------------|
| 0-29 | LOW | NONE | BASIC |
| 30-59 | MEDIUM | LIMITED | ENHANCED |
| 60-79 | HIGH | RESTRICTED | ENHANCED |
| 80+ | BANNED | BLOCKED | FULL |

Rejected claims increase the user's risk score by 20 points per rejection.

## Smart Contract Abstraction

All collateral operations go through chain-agnostic interfaces:

- `CollateralEscrowContract` — deposit, withdraw, freeze, slash
- `SlashingContract` — execute slash, reverse slash
- `InsuranceContract` — contribute, withdraw, get balance
- `CompensationContract` — payout, verify payout

Currently implemented as `MockCollateralProvider`. Future: Stellar Soroban, Ethereum, Base, Solana.

## Ledger Integration

Every compensation generates immutable double-entry ledger entries:

```
Debit: Insurance Pool Account
Credit: Claimant Wallet Account
```

This ensures financial traceability and auditability.
