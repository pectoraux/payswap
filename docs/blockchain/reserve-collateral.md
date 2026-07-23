# Reserve Collateral on Blockchain

> How community providers lock collateral on-chain.

## Overview

Community providers lock Twin Token collateral in smart contracts to activate settlement capacity. The on-chain lock provides cryptographic proof of collateral.

## Flow

```
Community Provider
     ↓
Buys Twin Tokens (tUSD)
     ↓
Locks collateral on-chain
     ↓
Smart contract verifies lock
     ↓
Provider becomes ACTIVE
     ↓
Can facilitate transactions
```

## Collateral Lock Model

```typescript
model CollateralLock {
  providerId: string;
  assetCode: string;         // "tUSD"
  amount: string;            // "10000"
  contractAddress: string;   // on-chain escrow
  lockTxHash: string;        // blockchain tx
  collateralRatio: number;   // 0.9 (90%)
  maxCapacity: string;       // "9000" (amount × ratio)
  status: string;            // LOCKED | UNLOCKED | SLASHED
  verificationHash: string;  // proof of lock
}
```

## Capacity Calculation

```
capacity = lockedCollateral × collateralRatio
```

Example:
- Collateral: 10,000 tUSD
- Ratio: 90%
- Capacity: 9,000 tUSD

## Smart Contract Functions

```
lockCollateral()      — Lock tokens in escrow
unlockCollateral()    — Release after obligations settle
calculateCapacity()   — Returns available capacity
slashCollateral()     — Penalize for fraud/default
verifyBacking()       — Verify reserve backing
```

## Integration with M5/M6

- M5: Community provider activation uses on-chain collateral
- M6: Slashing can execute on-chain via `slashCollateral()`
- M3: Virtual reserve network reflects on-chain locks

## API

```bash
# Lock collateral on-chain
POST /blockchain/collateral
{ "providerId": "...", "assetCode": "tUSD", "amount": "10000", "ratio": 0.9 }
```
