# Twin Tokens On-Chain

> How PaySwap's Twin Tokens exist on blockchain.

## Overview

Twin Tokens (tGHS, tNGN, tKES, tUSD, tEUR) are 1:1 fiat-backed digital assets. They exist both in PaySwap's database (for fast operations) and on-chain (for transparency and settlement).

## Lifecycle

### Mint (Deposit → On-Chain)

```
Customer deposits ₵1000
     ↓
Payment Rail confirms (Paystack/Mobile Money)
     ↓
Deposit Intent created
     ↓
Ledger records deposit
     ↓
Reserve verification
     ↓
Mint tGHS (database)
     ↓
Mint tGHS (on-chain via BlockchainSettlementProvider)
     ↓
Wallet credited
```

### Burn (Withdrawal → On-Chain)

```
User withdraws ₵500
     ↓
Burn tGHS (database)
     ↓
Burn tGHS (on-chain)
     ↓
Settlement request created
     ↓
Reserve releases fiat
     ↓
Payment Rail payout
```

## On-Chain Asset Model

```typescript
model OnChainAsset {
  twinTokenCode: string;     // "tGHS"
  assetName: string;         // "PaySwap tGHS"
  assetSymbol: string;       // "tGHS"
  contractAddress: string;   // on-chain contract
  issuerAddress: string;     // token issuer
  totalSupply: string;       // ever minted
  circulatingSupply: string; // current circulating
  burnedSupply: string;      // total burned
  backedByReserve: boolean;  // reserve-backed
  network: string;           // "stellar"
}
```

## Supply Tracking

- `totalSupply` increases on every mint
- `circulatingSupply` = totalSupply - burnedSupply
- `burnedSupply` increases on every burn
- Supply is tracked both in DB and on-chain

## Backing

All Twin Tokens are backed by the PaySwap Reserve Network:
- `backedByReserve: true` on the OnChainAsset
- `reserveVerificationHash` provides proof
- Reserve verification is periodically checked

## API

```bash
# Mint on-chain
POST /tokens/mint
{ "tokenCode": "tGHS", "amount": "1000", "recipientAddress": "G..." }

# Burn on-chain
POST /tokens/burn
{ "tokenCode": "tGHS", "amount": "500", "sourceAddress": "G..." }

# List on-chain assets
GET /blockchain/assets
```
