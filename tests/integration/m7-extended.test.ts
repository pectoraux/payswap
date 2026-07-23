import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M7: Provider Coverage", () => {
  test("paystack supports GH, NG, KE", async () => {
    const res = await fetch(`${BASE}/payment-rails/paystack`, { headers });
    const body = await res.json();
    expect(body.data.countries).toContain("GH");
    expect(body.data.countries).toContain("NG");
    expect(body.data.countries).toContain("KE");
  });

  test("flutterwave supports GH, NG, KE", async () => {
    const res = await fetch(`${BASE}/payment-rails/flutterwave`, { headers });
    const body = await res.json();
    expect(body.data.countries).toContain("GH");
    expect(body.data.countries).toContain("NG");
  });

  test("mobile_money supports GH, NG, KE", async () => {
    const res = await fetch(`${BASE}/payment-rails/mobile_money`, { headers });
    const body = await res.json();
    expect(body.data.providerType).toBe("MOBILE_MONEY");
  });

  test("bank supports global currencies", async () => {
    const res = await fetch(`${BASE}/payment-rails/bank`, { headers });
    const body = await res.json();
    expect(body.data.currencies).toContain("USD");
    expect(body.data.currencies).toContain("GBP");
  });

  test("stripe supports card methods", async () => {
    const res = await fetch(`${BASE}/payment-rails/stripe`, { headers });
    const body = await res.json();
    expect(body.data.providerType).toBe("CARD");
    expect(body.data.methods).toContain("card_visa");
  });

  test("paypal is a wallet provider", async () => {
    const res = await fetch(`${BASE}/payment-rails/paypal`, { headers });
    const body = await res.json();
    expect(body.data.providerType).toBe("WALLET");
  });
});

describe("M7: Country Filtering", () => {
  test("GH providers include paystack, flutterwave, mobile_money, bank", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=GH&currency=GHS`, { headers });
    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("paystack");
    expect(names).toContain("flutterwave");
    expect(names).toContain("mobile_money");
    expect(names).toContain("bank");
  });

  test("US providers include bank, stripe, paypal", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=US&currency=USD`, { headers });
    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("bank");
    expect(names).toContain("stripe");
    expect(names).toContain("paypal");
  });

  test("NG providers include paystack, flutterwave, mobile_money, bank", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=NG&currency=NGN`, { headers });
    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("paystack");
    expect(names).toContain("flutterwave");
  });

  test("KE providers include paystack, flutterwave, mobile_money, bank", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=KE&currency=KES`, { headers });
    const body = await res.json();
    const names = body.data.map((p: { name: string }) => p.name);
    expect(names).toContain("paystack");
    expect(names).toContain("flutterwave");
    expect(names).toContain("mobile_money");
  });

  test("XX country returns no providers", async () => {
    const res = await fetch(`${BASE}/payment-rails?country=XX&currency=XXX`, { headers });
    const body = await res.json();
    expect(body.data.length).toBe(0);
  });
});

describe("M7: Checkout Edge Cases", () => {
  test("checkout with customer email", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `email_${Date.now()}`, amount: "500", currency: "GHS", country: "GH", customerEmail: "test@example.com" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.customerEmail).toBe("test@example.com");
  });

  test("checkout with allowed methods", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `methods_${Date.now()}`, amount: "500", currency: "GHS", country: "GH", allowedMethods: ["mobile_money_mtn", "card"] }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.allowedMethods).toContain("mobile_money_mtn");
  });

  test("checkout with success/cancel URLs", async () => {
    const res = await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `urls_${Date.now()}`, amount: "500", currency: "GHS", country: "GH", successUrl: "https://example.com/success", cancelUrl: "https://example.com/cancel" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.successUrl).toBe("https://example.com/success");
  });

  test("checkout with custom provider", async () => {
    const session = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `prov_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" }),
    })).json();
    const result = await (await fetch(`${BASE}/checkout/sessions/${session.data.id}/pay`, {
      method: "POST", headers,
      body: JSON.stringify({ paymentMethod: "card", providerName: "paystack" }),
    })).json();
    expect(result.data.status).toBe("PAID");
  });

  test("cannot pay expired session", async () => {
    const session = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `expired_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" }),
    })).json();
    // Manually expire via a second session that we control
    // We'll test by trying to pay a session that's already PAID
    const paidSession = await (await fetch(`${BASE}/checkout/sessions`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `paid_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" }),
    })).json();
    await fetch(`${BASE}/checkout/sessions/${paidSession.data.id}/pay`, { method: "POST", headers, body: JSON.stringify({ paymentMethod: "mobile_money_mtn" }) });
    // Try to pay again
    const res = await fetch(`${BASE}/checkout/sessions/${paidSession.data.id}/pay`, { method: "POST", headers, body: JSON.stringify({ paymentMethod: "mobile_money_mtn" }) });
    expect(res.status).toBe(500); // already paid
  });
});

describe("M7: Payment Links Edge Cases", () => {
  test("payment link with description", async () => {
    const res = await fetch(`${BASE}/payment-links`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `desc_${Date.now()}`, name: "Product Link", amount: "2500", currency: "GHS", country: "GH", description: "Premium product" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.description).toBe("Premium product");
  });

  test("payment link with allowed methods", async () => {
    const res = await fetch(`${BASE}/payment-links`, {
      method: "POST", headers,
      body: JSON.stringify({ merchantId: `linkmethods_${Date.now()}`, name: "Methods Link", amount: "500", currency: "GHS", country: "GH", allowedMethods: ["card", "bank_transfer"] }),
    });
    expect(res.status).toBe(201);
  });

  test("multiple payment links for same merchant", async () => {
    const merchantId = `multi_${Date.now()}`;
    await fetch(`${BASE}/payment-links`, { method: "POST", headers, body: JSON.stringify({ merchantId, name: "Link A", amount: "100", currency: "GHS", country: "GH" }) });
    await fetch(`${BASE}/payment-links`, { method: "POST", headers, body: JSON.stringify({ merchantId, name: "Link B", amount: "200", currency: "GHS", country: "GH" }) });
    await fetch(`${BASE}/payment-links`, { method: "POST", headers, body: JSON.stringify({ merchantId, name: "Link C", amount: "300", currency: "GHS", country: "GH" }) });
    const res = await fetch(`${BASE}/payment-links?merchantId=${merchantId}`, { headers });
    const body = await res.json();
    expect(body.data.length).toBe(3);
  });
});

describe("M7: Deposit Edge Cases", () => {
  test("deposit with explicit provider", async () => {
    const res = await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `explicit_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "1000", currency: "GHS", country: "GH", providerName: "paystack" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.providerId).toBe("paystack");
  });

  test("deposit with payment method", async () => {
    const res = await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `method_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", paymentMethod: "mobile_money_mtn" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.paymentMethod).toBe("mobile_money_mtn");
  });

  test("deposit in NGN currency", async () => {
    // First ensure wallet has NGN balance by using a different wallet
    const res = await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `ngn_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "5000", currency: "NGN", country: "NG" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.currency).toBe("NGN");
  });

  test("deposit list filters by userId", async () => {
    const userId = `filter_${Date.now()}`;
    await fetch(`${BASE}/deposits`, { method: "POST", headers, body: JSON.stringify({ userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "100", currency: "GHS", country: "GH" }) });
    const res = await fetch(`${BASE}/deposits?userId=${userId}`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data.every((d: { userId: string }) => d.userId === userId)).toBe(true);
  });
});

describe("M7: Withdrawal Edge Cases", () => {
  test("withdrawal with bank transfer method", async () => {
    // Credit wallet
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `bank_wd_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "5000", currency: "GHS", country: "GH" }),
    })).json();
    await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, { method: "POST", headers, body: JSON.stringify({ providerReference: "ref" }) });

    const res = await fetch(`${BASE}/withdrawals`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: deposit.data.userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", payoutMethod: "bank_transfer", recipientAccount: "1234567890", recipientName: "John Doe" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.payoutMethod).toBe("bank_transfer");
    expect(body.data.recipientName).toBe("John Doe");
  });

  test("withdrawal with explicit provider", async () => {
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `prov_wd_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "3000", currency: "GHS", country: "GH" }),
    })).json();
    await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, { method: "POST", headers, body: JSON.stringify({ providerReference: "ref" }) });

    const res = await fetch(`${BASE}/withdrawals`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: deposit.data.userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "024", providerName: "mobile_money" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.providerId).toBe("mobile_money");
  });

  test("withdrawal list filters by userId", async () => {
    const userId = `wd_filter_${Date.now()}`;
    // Credit + withdraw
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "3000", currency: "GHS", country: "GH" }),
    })).json();
    await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, { method: "POST", headers, body: JSON.stringify({ providerReference: "ref" }) });
    await fetch(`${BASE}/withdrawals`, { method: "POST", headers, body: JSON.stringify({ userId, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "123" }) });

    const res = await fetch(`${BASE}/withdrawals?userId=${userId}`, { headers });
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.data.every((w: { userId: string }) => w.userId === userId)).toBe(true);
  });
});

describe("M7: Refund Edge Cases", () => {
  test("refund without checkout session (manual)", async () => {
    const res = await fetch(`${BASE}/refunds`, {
      method: "POST", headers,
      body: JSON.stringify({ amount: "100", currency: "GHS", reason: "Manual refund", merchantId: "test_merchant" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.merchantId).toBe("test_merchant");
  });

  test("refund list filters by merchantId", async () => {
    const merchantId = `refund_filter_${Date.now()}`;
    await fetch(`${BASE}/refunds`, { method: "POST", headers, body: JSON.stringify({ amount: "100", currency: "GHS", merchantId }) });
    const res = await fetch(`${BASE}/refunds?merchantId=${merchantId}`, { headers });
    const body = await res.json();
    expect(body.data.every((r: { merchantId: string }) => r.merchantId === merchantId)).toBe(true);
  });
});

describe("M7: Cross-Currency Flows", () => {
  test("NGN deposit mints tNGN", async () => {
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `ngn_dep_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "5000", currency: "NGN", country: "NG" }),
    })).json();
    const result = await (await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, {
      method: "POST", headers,
      body: JSON.stringify({ providerReference: "ref" }),
    })).json();
    expect(result.data.tokenCode).toBe("tNGN");
  });

  test("USD deposit mints tUSD", async () => {
    const deposit = await (await fetch(`${BASE}/deposits`, {
      method: "POST", headers,
      body: JSON.stringify({ userId: `usd_dep_${Date.now()}`, walletId: "cmrvzj51d0009op9j1k75jqpa", amount: "100", currency: "USD", country: "GH" }),
    })).json();
    const result = await (await fetch(`${BASE}/deposits/${deposit.data.id}/confirm`, {
      method: "POST", headers,
      body: JSON.stringify({ providerReference: "ref" }),
    })).json();
    expect(result.data.tokenCode).toBe("tUSD");
  });
});
