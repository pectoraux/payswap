# Provider Adapters

> How to add a new payment provider to PaySwap.

## Overview

PaySwap uses a plugin architecture. Adding a new provider requires:
1. Implementing the `PaymentRailProvider` interface
2. Registering the provider

## Interface

```typescript
interface PaymentRailProvider {
  readonly name: string;
  readonly displayName: string;
  readonly providerType: string;
  readonly supportedCountries: string[];
  readonly supportedCurrencies: string[];
  readonly supportedMethods: string[];

  createPayment(req: RailPaymentRequest): Promise<RailPaymentResult>;
  confirmPayment(providerReference: string): Promise<RailPaymentResult>;
  refundPayment(providerReference: string, amount: string): Promise<RailPaymentResult>;
  createPayout(req: RailPayoutRequest): Promise<RailPayoutResult>;
  getBalance(currency: string): Promise<{ available: string; currency: string }>;
  verifyAccount(account: string, bankCode?: string): Promise<RailAccountVerification>;
  getTransactionStatus(providerReference: string): Promise<RailPaymentResult>;
  estimateFees(amount: string, currency: string, type: "PAYMENT" | "PAYOUT"): Promise<RailFeeEstimate>;
  estimateSettlementTime(country: string, method: string): Promise<number>;
}
```

## Example: Adding Wise

```typescript
export class WiseRailProvider implements PaymentRailProvider {
  readonly name = "wise";
  readonly displayName = "Wise";
  readonly providerType = "PSP";
  readonly supportedCountries = ["US", "GB", "EU", "GH", "NG", "KE"];
  readonly supportedCurrencies = ["USD", "EUR", "GBP", "GHS", "NGN", "KES"];
  readonly supportedMethods = ["bank_transfer"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    // Call Wise API
    const response = await wiseApi.payments.create({
      amount: req.amount,
      currency: req.currency,
      reference: req.reference,
    });
    return {
      providerName: this.name,
      providerReference: response.id,
      status: "PROCESSING",
      amount: req.amount,
      currency: req.currency,
      fee: response.fee,
      details: response,
    };
  }

  // ... implement other methods
}

// Register
registerRailProvider(new WiseRailProvider());
```

## Provider Types

| Type | Description | Examples |
|------|-------------|---------|
| PSP | Payment Service Provider | Paystack, Flutterwave, Wise |
| CARD | Card processor | Stripe, Visa/MC |
| BANK | Bank transfer | Direct bank rails |
| MOBILE_MONEY | Mobile money | MTN, Telecel, Airtel, M-PESA |
| WALLET | Digital wallet | PayPal, Skrill |
| CRYPTO | Cryptocurrency | (future) |

## Mock vs Production

Currently all providers are mock implementations. To go production:

1. Replace mock methods with real API calls
2. Add credential management via `PaymentRailConnection`
3. Implement webhook signature verification
4. Add rate limiting per provider
5. Set `isSandbox: false` in the DB record
