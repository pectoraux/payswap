# Checkout API

> Stripe-like merchant checkout for PaySwap.

## Overview

PaySwap Checkout provides a Stripe-equivalent merchant acceptance layer:
- Hosted checkout sessions
- Reusable payment links
- Embedded checkout widget (future)
- Redirect flow
- Webhook notifications (future)

## Checkout Session Lifecycle

```
CREATED → OPENED → PAYMENT_PENDING → PAID
                                    ↘ FAILED
                           EXPIRED
                           REFUNDED
```

## Create Checkout Session

```bash
POST /checkout/sessions
{
  "merchantId": "merchant_123",
  "amount": "1000",
  "currency": "GHS",
  "country": "GH",
  "description": "Premium subscription",
  "customerEmail": "customer@example.com",
  "allowedMethods": ["mobile_money_mtn", "card"],
  "successUrl": "https://example.com/success",
  "cancelUrl": "https://example.com/cancel",
  "idempotencyKey": "unique_key_123"
}
```

## Process Payment

```bash
POST /checkout/sessions/:id/pay
{
  "paymentMethod": "mobile_money_mtn",
  "providerName": "paystack"  // optional
}
```

The payment flow:
1. Routes to the best provider via Payment Rail Router
2. Provider processes payment (mock: auto-confirms)
3. Creates a PaymentIntent
4. Marks session as PAID

## Payment Links

Reusable checkout links that can be shared with customers:

```bash
POST /payment-links
{
  "merchantId": "merchant_123",
  "name": "Product A",
  "amount": "500",
  "currency": "GHS",
  "country": "GH",
  "description": "One-time product purchase"
}
```

## Refunds

```bash
POST /refunds
{
  "checkoutSessionId": "session_123",
  "amount": "1000",
  "currency": "GHS",
  "reason": "Customer request"
}

POST /refunds/:id/process
```

## Integration Example

```javascript
const payswap = new PaySwap({ apiKey: "psk_test_..." });

// Create checkout session
const session = await payswap.checkout.createSession({
  merchantId: "merchant_123",
  amount: "1000",
  currency: "GHS",
  country: "GH",
});

// Redirect customer to session
// Customer pays via mobile money

// Session auto-transitions to PAID
const updated = await payswap.checkout.getSession(session.id);
console.log(updated.status); // "PAID"
```
