# Blockchain Settlement Architecture

> How blockchain becomes PaySwap's invisible settlement substrate.

## Overview

PaySwap is NOT a crypto application. Blockchain enhances the existing infrastructure — it does not replace fiat rails, the ledger, or merchant APIs.

```
Real Economy
     ↓
Payment Rails (Paystack, Flutterwave, Stripe)
     ↓
PaySwap Ledger (double-entry)
     ↓
Reserve Orchestration (Virtual Reserve Network)
     ↓
Blockchain Settlement (Stellar, Ethereum, Solana)
```

## Core Principle

Users see:
```
Balance: ₵5000, $200, €100
```

NOT:
```
5000 tGHS on Stellar
Transaction hash: abc123...
```

Blockchain mode is advanced functionality only.

## Architecture

```
PaySwap Core
     ↓
Blockchain Settlement Layer
     ↓
┌──────────┬──────────┬──────────┐
│ Stellar  │ Ethereum │  Solana  │
└──────────┴──────────┴──────────┘
```

## BlockchainSettlementProvider Interface

```typescript
interface BlockchainSettlementProvider {
  createWallet(custodyType?): Promise<BlockchainWalletInfo>;
  getBalance(address): Promise<BlockchainBalance>;
  mintAsset(input): Promise<MintResult>;
  burnAsset(input): Promise<BurnResult>;
  transferAsset(input): Promise<TransferResult>;
  lockCollateral(input): Promise<CollateralLockResult>;
  releaseCollateral(input): Promise<{ released, txHash }>;
  createSettlementTransaction(input): Promise<SettlementResult>;
  getTransactionStatus(txHash): Promise<{ status, blockHeight? }>;
  estimateFee(assetCode, amount): Promise<FeeEstimate>;
}
```

## Supported Networks

| Network | Type | Native Currency | Avg Fee | Settlement Time | Status |
|---------|------|-----------------|---------|-----------------|--------|
| Stellar | STELLAR | XLM | 0.01 XLM | 1 min | Production architecture (mock impl) |
| Ethereum | ETHEREUM | ETH | 5.00 ETH | 3 mins | Mock |
| Solana | SOLANA | SOL | 0.001 SOL | 1 min | Mock |

## Settlement Router

The `BlockchainSettlementRouter` selects the best chain based on:
- Network fees (cheapest)
- Latency (fastest)
- Security (safest)
- Balanced combination

## Twin Token On-Chain

Each Twin Token (tGHS, tNGN, tKES, tUSD, tEUR) has an on-chain representation:
- `OnChainAsset` model tracks totalSupply, circulatingSupply, burnedSupply
- Mint = deposit fiat → mint on-chain token
- Burn = withdraw fiat → burn on-chain token

## Smart Contract Types

| Contract | Purpose |
|----------|---------|
| TWIN_TOKEN | Mint, burn, transfer, supply tracking |
| RESERVE_COLLATERAL | Lock/unlock collateral, calculate capacity, slash |
| INSURANCE_POOL | Contributions, payouts, penalties |
| SETTLEMENT_INTENT | Blockchain settlement lifecycle |
