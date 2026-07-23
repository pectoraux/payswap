# Payment Rails Architecture

> How PaySwap connects to real-world payment systems.

## Overview

PaySwap uses a **plugin architecture** for payment providers. Every provider (Paystack, Flutterwave, Stripe, etc.) implements the `PaymentRailProvider` interface. The core never hardcodes providers.

## Architecture

```
PaySwap Core
     ↓
Payment Rail Router (selects best provider)
     ↓
Payment Rail Provider Interface
     ↓
┌──────────────┬──────────────┬──────────────┬──────────────┐
│  Paystack    │ Flutterwave  │ Mobile Money │    Bank      │
├──────────────┼──────────────┼──────────────┼──────────────┤
│   Stripe     │   PayPal     │   Wise       │   Visa/MC    │
└──────────────┴──────────────┴──────────────┴──────────────┘
```

## PaymentRailProvider Interface

```typescript
interface PaymentRailProvider {
  createPayment(req): Promise<RailPaymentResult>;
  confirmPayment(providerReference): Promise<RailPaymentResult>;
  refundPayment(providerReference, amount): Promise<RailPaymentResult>;
  createPayout(req): Promise<RailPayoutResult>;
  getBalance(currency): Promise<{ available, currency }>;
  verifyAccount(account, bankCode?): Promise<RailAccountVerification>;
  getTransactionStatus(providerReference): Promise<RailPaymentResult>;
  estimateFees(amount, currency, type): Promise<RailFeeEstimate>;
  estimateSettlementTime(country, method): Promise<number>;
}
```

## Routing Engine

The `PaymentRailRouter` selects the best provider based on:
- Provider availability (country/currency support)
- Cost (fees)
- Speed (settlement time)
- Reliability (success rate, uptime)
- Compliance
- Liquidity
- Merchant/customer preference

### Preferences
- `CHEAPEST` — lowest fees
- `FASTEST` — shortest settlement time
- `MOST_RELIABLE` — highest success rate
- `BALANCED` — weighted combination

### Fallback
If the primary provider fails, the router automatically tries alternatives.

## Supported Providers

| Provider | Type | Countries | Currencies |
|----------|------|-----------|------------|
| Paystack | PSP | GH, NG, KE | GHS, NGN, KES |
| Flutterwave | PSP | GH, NG, KE | GHS, NGN, KES |
| Mobile Money | MOBILE_MONEY | GH, NG, KE | GHS, NGN, KES |
| Bank | BANK | GH, NG, KE, US, GB | GHS, NGN, KES, USD, GBP |
| Stripe | CARD | US, GB | USD, EUR, GBP |
| PayPal | WALLET | US, GB | USD, EUR, GBP |

## API Endpoints

- `GET /payment-rails` — list all providers
- `GET /payment-rails?country=GH&currency=GHS` — filter by country/currency
- `GET /payment-rails/:name` — provider details
