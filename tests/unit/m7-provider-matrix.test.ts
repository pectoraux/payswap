import { describe, test, expect } from "bun:test";
import {
  PaystackRailProvider,
  FlutterwaveRailProvider,
  MobileMoneyRailProvider,
  BankRailProvider,
  StripeRailProvider,
  PayPalRailProvider,
} from "../../src/lib/core/payment-rail/rail-providers";

describe("Rail Provider Fee Comparison", () => {
  test("flutterwave is cheaper than paystack for payments", async () => {
    const psk = new PaystackRailProvider();
    const flw = new FlutterwaveRailProvider();
    const pskFee = await psk.estimateFees("10000", "GHS", "PAYMENT");
    const flwFee = await flw.estimateFees("10000", "GHS", "PAYMENT");
    expect(Number(flwFee.fee)).toBeLessThan(Number(pskFee.fee));
  });

  test("mobile money is cheapest for payouts", async () => {
    const momo = new MobileMoneyRailProvider();
    const bank = new BankRailProvider();
    const momoFee = await momo.estimateFees("5000", "GHS", "PAYOUT");
    const bankFee = bank.estimateFees("5000", "GHS", "PAYOUT");
    expect(Number(momoFee.fee)).toBeLessThanOrEqual(Number((await bankFee).fee));
  });

  test("stripe fee = 2.9% + 30", async () => {
    const stripe = new StripeRailProvider();
    const fee = await stripe.estimateFees("1000", "USD", "PAYMENT");
    expect(Number(fee.fee)).toBe(59); // 29 + 30
  });

  test("paypal fee = 3.4% + 30", async () => {
    const pp = new PayPalRailProvider();
    const fee = await pp.estimateFees("1000", "USD", "PAYMENT");
    expect(Number(fee.fee)).toBe(64); // 34 + 30
  });

  test("bank has fixed fee regardless of amount", async () => {
    const bank = new BankRailProvider();
    const fee1 = await bank.estimateFees("100", "GHS", "PAYMENT");
    const fee2 = await bank.estimateFees("100000", "GHS", "PAYMENT");
    expect(fee1.fee).toBe(fee2.fee); // both 100
  });

  test("mobile money settlement is instant (2 mins)", async () => {
    const momo = new MobileMoneyRailProvider();
    const time = await momo.estimateSettlementTime("GH", "mobile_money_mtn");
    expect(time).toBe(2);
  });

  test("bank settlement is slow (60 mins)", async () => {
    const bank = new BankRailProvider();
    const time = await bank.estimateSettlementTime("GH", "bank_transfer");
    expect(time).toBe(60);
  });

  test("stripe settlement is 24 hours", async () => {
    const stripe = new StripeRailProvider();
    const time = await stripe.estimateSettlementTime("US", "card_visa");
    expect(time).toBe(1440);
  });
});

describe("Rail Provider Capability Matrix", () => {
  test("paystack supports mobile money method", () => {
    const p = new PaystackRailProvider();
    expect(p.supportedMethods).toContain("mobile_money");
  });

  test("flutterwave supports USSD", () => {
    const p = new FlutterwaveRailProvider();
    expect(p.supportedMethods).toContain("ussd");
  });

  test("mobile money supports MTN, Telecel, Airtel", () => {
    const p = new MobileMoneyRailProvider();
    expect(p.supportedMethods).toContain("mobile_money_mtn");
    expect(p.supportedMethods).toContain("mobile_money_telecel");
    expect(p.supportedMethods).toContain("mobile_money_airtel");
  });

  test("bank supports bank_transfer only", () => {
    const p = new BankRailProvider();
    expect(p.supportedMethods).toEqual(["bank_transfer"]);
  });

  test("stripe supports Visa, Mastercard, Amex", () => {
    const p = new StripeRailProvider();
    expect(p.supportedMethods).toContain("card_visa");
    expect(p.supportedMethods).toContain("card_mastercard");
    expect(p.supportedMethods).toContain("card_amex");
  });

  test("paypal supports paypal method only", () => {
    const p = new PayPalRailProvider();
    expect(p.supportedMethods).toEqual(["paypal"]);
  });

  test("all African providers support GHS", () => {
    [new PaystackRailProvider(), new FlutterwaveRailProvider(), new MobileMoneyRailProvider(), new BankRailProvider()].forEach((p) => {
      expect(p.supportedCurrencies).toContain("GHS");
    });
  });

  test("all African providers support NGN", () => {
    [new PaystackRailProvider(), new FlutterwaveRailProvider(), new MobileMoneyRailProvider(), new BankRailProvider()].forEach((p) => {
      expect(p.supportedCurrencies).toContain("NGN");
    });
  });

  test("all African providers support KES", () => {
    [new PaystackRailProvider(), new FlutterwaveRailProvider(), new MobileMoneyRailProvider(), new BankRailProvider()].forEach((p) => {
      expect(p.supportedCurrencies).toContain("KES");
    });
  });

  test("global providers do not support GHS", () => {
    [new StripeRailProvider(), new PayPalRailProvider()].forEach((p) => {
      expect(p.supportedCurrencies).not.toContain("GHS");
    });
  });
});

describe("Rail Provider Payout Tests", () => {
  test("paystack payout returns processing", async () => {
    const p = new PaystackRailProvider();
    const result = await p.createPayout({ amount: "1000", currency: "GHS", country: "GH", payoutMethod: "bank_transfer", recipientAccount: "123", reference: "test" });
    expect(result.status).toBe("PROCESSING");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("flutterwave payout returns processing", async () => {
    const p = new FlutterwaveRailProvider();
    const result = await p.createPayout({ amount: "500", currency: "NGN", country: "NG", payoutMethod: "bank_transfer", recipientAccount: "123", reference: "test" });
    expect(result.status).toBe("PROCESSING");
  });

  test("mobile money payout returns success immediately", async () => {
    const p = new MobileMoneyRailProvider();
    const result = await p.createPayout({ amount: "300", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567", reference: "test" });
    expect(result.status).toBe("SUCCESS");
  });

  test("bank payout returns processing", async () => {
    const p = new BankRailProvider();
    const result = await p.createPayout({ amount: "5000", currency: "GHS", country: "GH", payoutMethod: "bank_transfer", recipientAccount: "123", reference: "test" });
    expect(result.status).toBe("PROCESSING");
  });

  test("stripe payout returns processing", async () => {
    const p = new StripeRailProvider();
    const result = await p.createPayout({ amount: "100", currency: "USD", country: "US", payoutMethod: "bank_transfer", recipientAccount: "acct_123", reference: "test" });
    expect(result.status).toBe("PROCESSING");
  });

  test("paypal payout returns processing", async () => {
    const p = new PayPalRailProvider();
    const result = await p.createPayout({ amount: "50", currency: "USD", country: "US", payoutMethod: "paypal", recipientAccount: "user@example.com", reference: "test" });
    expect(result.status).toBe("PROCESSING");
  });
});

describe("Rail Provider Verification Tests", () => {
  test("paystack verifyAccount returns account name", async () => {
    const p = new PaystackRailProvider();
    const result = await p.verifyAccount("1234567890");
    expect(result.verified).toBe(true);
    expect(result.accountName).toBeTruthy();
  });

  test("bank verifyAccount returns bank name", async () => {
    const p = new BankRailProvider();
    const result = await p.verifyAccount("1234567890", "GCB");
    expect(result.verified).toBe(true);
    expect(result.bankName).toBeTruthy();
  });

  test("mobile money verifyAccount returns verified", async () => {
    const p = new MobileMoneyRailProvider();
    const result = await p.verifyAccount("0241234567");
    expect(result.verified).toBe(true);
  });

  test("stripe verifyAccount returns verified", async () => {
    const p = new StripeRailProvider();
    const result = await p.verifyAccount("acct_123");
    expect(result.verified).toBe(true);
  });
});

describe("Rail Provider Balance Tests", () => {
  test("paystack getBalance returns available", async () => {
    const p = new PaystackRailProvider();
    const result = await p.getBalance("GHS");
    expect(Number(result.available)).toBeGreaterThan(0);
    expect(result.currency).toBe("GHS");
  });

  test("bank getBalance returns large balance", async () => {
    const p = new BankRailProvider();
    const result = await p.getBalance("USD");
    expect(Number(result.available)).toBeGreaterThan(1000000);
  });

  test("stripe getBalance returns available", async () => {
    const p = new StripeRailProvider();
    const result = await p.getBalance("USD");
    expect(Number(result.available)).toBeGreaterThan(0);
  });
});
