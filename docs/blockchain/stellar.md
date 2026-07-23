# Stellar Integration

> PaySwap's primary blockchain settlement network.

## Why Stellar?

- Low fees (~0.01 XLM per transaction)
- Fast settlement (~5 seconds)
- Built-in asset issuance (Stellar Assets)
- Soroban smart contracts (for complex logic)
- Strong focus on cross-border payments
- Mature ecosystem for fiat on/off ramps

## Network Configuration

```typescript
{
  name: "stellar",
  displayName: "Stellar",
  networkType: "STELLAR",
  isTestnet: true,  // using testnet
  nativeCurrency: "XLM",
  avgFee: "0.01",
  avgLatencyMs: 5000,
}
```

## Current Implementation

All Stellar operations are currently mock implementations. The architecture is production-ready — replacing mocks with real Stellar SDK calls is straightforward.

### Wallet Creation

```typescript
// Mock: generates random G... address
// Production: use stellar-sdk to generate keypair
const keypair = StellarSdk.Keypair.random();
return { address: keypair.publicKey(), publicKey: keypair.publicKey() };
```

### Mint (Issue Asset)

```typescript
// Mock: returns fake txHash
// Production: use Stellar SDK to issue asset
const operation = StellarSdk.Operation.payment({
  destination: recipient,
  asset: new StellarSdk.Asset("tGHS", issuer),
  amount: amount,
});
```

### Settlement

```typescript
// Mock: returns fake txHash
// Production: submit transaction to Stellar network
const tx = new StellarSdk.TransactionBuilder(account, { fee, networkPassphrase })
  .addOperation(paymentOp)
  .setTimeout(30)
  .build();
tx.sign(sourceKeypair);
await server.submitTransaction(tx);
```

## Soroban Smart Contracts

Contract types prepared for Soroban deployment:

1. **TwinToken Contract** — mint, burn, transfer, supply
2. **ReserveCollateral Contract** — lock, unlock, slash, verify
3. **InsurancePool Contract** — contribute, payout, penalty
4. **SettlementIntent Contract** — lifecycle management

## Going to Production

1. Replace `StellarSettlementProvider` mock methods with real `stellar-sdk` calls
2. Deploy Soroban smart contracts
3. Configure real issuer accounts
4. Set up horizon server connection
5. Implement webhook listeners for transaction confirmation
6. Add multi-signature support for issuer keys
