# Deposit & Withdrawal Flow

> How fiat enters and exits the PaySwap network.

## Deposit Flow (Fiat → Twin Token)

```
Customer pays ₵1000
     ↓
Payment Rail Provider (Paystack/Mobile Money)
     ↓
Provider confirms payment
     ↓
Deposit Intent created (PENDING → CONFIRMED)
     ↓
Ledger records deposit
     ↓
Mint tGHS (1:1 with GHS)
     ↓
Credit wallet
     ↓
COMPLETED
```

### API

```bash
# Create deposit
POST /deposits
{
  "userId": "user_123",
  "walletId": "wallet_456",
  "amount": "1000",
  "currency": "GHS",
  "country": "GH",
  "paymentMethod": "mobile_money_mtn"
}

# Confirm deposit (after provider confirms)
POST /deposits/:id/confirm
{
  "providerReference": "ref_from_provider"
}
```

## Withdrawal Flow (Twin Token → Fiat)

```
User requests ₵500 withdrawal
     ↓
Burn 500 tGHS
     ↓
Settlement Engine selects route
     ↓
Payment Rail Router selects provider
     ↓
Provider executes payout (Mobile Money / Bank)
     ↓
Ledger reconciliation
     ↓
COMPLETED
```

### API

```bash
# Create withdrawal
POST /withdrawals
{
  "userId": "user_123",
  "walletId": "wallet_456",
  "amount": "500",
  "currency": "GHS",
  "country": "GH",
  "payoutMethod": "mobile_money",
  "recipientAccount": "0241234567"
}

# Execute withdrawal
POST /withdrawals/:id/execute
```

## Idempotency

Both deposits and withdrawals support `idempotencyKey` — same key returns the same record.

## Twin Token Minting/Burning

| Action | Token Operation |
|--------|----------------|
| Deposit GHS | Mint tGHS |
| Deposit NGN | Mint tNGN |
| Deposit USD | Mint tUSD |
| Withdraw GHS | Burn tGHS |
| Withdraw NGN | Burn tNGN |

Each Twin Token is 1:1 backed by the fiat deposit. Supply is tracked in the `TwinToken` model.
