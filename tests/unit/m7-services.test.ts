import { describe, test, expect } from "bun:test";
import { db } from "../../src/lib/db";
import { checkoutService } from "../../src/lib/core/checkout/checkout-service";
import { depositService } from "../../src/lib/core/payment-rail/deposit-service";
import { withdrawalService } from "../../src/lib/core/payment-rail/withdrawal-service";
import { refundService } from "../../src/lib/core/refund/refund-service";

const TEST_WALLET = "cmrvzj51d0009op9j1k75jqpa"; // seeded merchant wallet

describe("Checkout Service — Unit", () => {
  test("createSession creates a session with CREATED status", async () => {
    const session = await checkoutService.createSession({
      merchantId: `unit_checkout_${Date.now()}`,
      amount: "1000", currency: "GHS", country: "GH",
    });
    expect(session.status).toBe("CREATED");
    expect(session.amount).toBe("1000");
  });

  test("createSession is idempotent", async () => {
    const key = `unit_idem_${Date.now()}`;
    const s1 = await checkoutService.createSession({ merchantId: "unit_idem", amount: "500", currency: "GHS", country: "GH", idempotencyKey: key });
    const s2 = await checkoutService.createSession({ merchantId: "unit_idem", amount: "500", currency: "GHS", country: "GH", idempotencyKey: key });
    expect(s1.id).toBe(s2.id);
  });

  test("getSession returns a session", async () => {
    const session = await checkoutService.createSession({ merchantId: `unit_get_${Date.now()}`, amount: "200", currency: "GHS", country: "GH" });
    const found = await checkoutService.getSession(session.id);
    expect(found!.id).toBe(session.id);
  });

  test("listSessions filters by merchantId", async () => {
    const merchantId = `unit_list_${Date.now()}`;
    await checkoutService.createSession({ merchantId, amount: "100", currency: "GHS", country: "GH" });
    const sessions = await checkoutService.listSessions({ merchantId });
    expect(sessions.length).toBe(1);
    expect(sessions[0].merchantId).toBe(merchantId);
  });

  test("createPaymentLink creates a reusable link", async () => {
    const link = await checkoutService.createPaymentLink({
      merchantId: `unit_link_${Date.now()}`,
      name: "Test Link", amount: "500", currency: "GHS", country: "GH",
    });
    expect(link.isReusable).toBe(true);
    expect(link.isActive).toBe(true);
    expect(link.timesUsed).toBe(0);
  });

  test("getPaymentLink returns a link", async () => {
    const link = await checkoutService.createPaymentLink({ merchantId: `unit_getlink_${Date.now()}`, name: "Get Link", amount: "100", currency: "GHS", country: "GH" });
    const found = await checkoutService.getPaymentLink(link.id);
    expect(found!.id).toBe(link.id);
  });

  test("listPaymentLinks filters by merchantId", async () => {
    const merchantId = `unit_listlinks_${Date.now()}`;
    await checkoutService.createPaymentLink({ merchantId, name: "Link 1", amount: "100", currency: "GHS", country: "GH" });
    await checkoutService.createPaymentLink({ merchantId, name: "Link 2", amount: "200", currency: "GHS", country: "GH" });
    const links = await checkoutService.listPaymentLinks(merchantId);
    expect(links.length).toBe(2);
  });

  test("expireSession marks session as expired", async () => {
    const session = await checkoutService.createSession({ merchantId: `unit_expire_${Date.now()}`, amount: "100", currency: "GHS", country: "GH" });
    const expired = await checkoutService.expireSession(session.id);
    expect(expired.status).toBe("EXPIRED");
    expect(expired.expiredAt).toBeTruthy();
  });

  test("processPayment transitions to PAID", async () => {
    const session = await checkoutService.createSession({ merchantId: `unit_pay_${Date.now()}`, amount: "500", currency: "GHS", country: "GH" });
    const result = await checkoutService.processPayment(session.id, "mobile_money_mtn");
    expect(result.status).toBe("PAID");
    expect(result.paymentIntentId).toBeTruthy();
  });

  test("processPayment fails on non-payable session", async () => {
    const session = await checkoutService.createSession({ merchantId: `unit_fail_${Date.now()}`, amount: "100", currency: "GHS", country: "GH" });
    await checkoutService.expireSession(session.id);
    await expect(checkoutService.processPayment(session.id, "mobile_money_mtn")).rejects.toThrow("not in payable state");
  });
});

describe("Deposit Service — Unit", () => {
  test("create creates a pending deposit", async () => {
    const deposit = await depositService.create({
      userId: `unit_dep_${Date.now()}`, walletId: TEST_WALLET,
      amount: "1000", currency: "GHS", country: "GH",
    });
    expect(deposit.status).toBe("PENDING");
  });

  test("create is idempotent", async () => {
    const key = `unit_depidem_${Date.now()}`;
    const d1 = await depositService.create({ userId: "unit_depidem", walletId: TEST_WALLET, amount: "100", currency: "GHS", country: "GH", idempotencyKey: key });
    const d2 = await depositService.create({ userId: "unit_depidem", walletId: TEST_WALLET, amount: "100", currency: "GHS", country: "GH", idempotencyKey: key });
    expect(d1.id).toBe(d2.id);
  });

  test("confirm completes deposit + mints twin tokens", async () => {
    const deposit = await depositService.create({ userId: `unit_depconfirm_${Date.now()}`, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH" });
    const result = await depositService.confirm(deposit.id, "ref_test");
    expect(result.status).toBe("COMPLETED");
    expect(result.tokenCode).toBe("tGHS");
  });

  test("confirm rejects non-pending deposit", async () => {
    const deposit = await depositService.create({ userId: `unit_depnonp_${Date.now()}`, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH" });
    await depositService.confirm(deposit.id, "ref");
    await expect(depositService.confirm(deposit.id, "ref2")).rejects.toThrow("not pending");
  });

  test("fail marks deposit as failed", async () => {
    const deposit = await depositService.create({ userId: `unitdepfail_${Date.now()}`, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH" });
    const failed = await depositService.fail(deposit.id, "Provider timeout");
    expect(failed.status).toBe("FAILED");
    expect(failed.failureReason).toBe("Provider timeout");
  });

  test("getById returns a deposit", async () => {
    const deposit = await depositService.create({ userId: `unit_depget_${Date.now()}`, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH" });
    const found = await depositService.getById(deposit.id);
    expect(found!.id).toBe(deposit.id);
  });

  test("list filters by status", async () => {
    const deposits = await depositService.list({ status: "COMPLETED" });
    expect(deposits.every((d) => d.status === "COMPLETED")).toBe(true);
  });

  test("create with explicit provider", async () => {
    const deposit = await depositService.create({ userId: `unit_depprov_${Date.now()}`, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH", providerName: "paystack" });
    expect(deposit.providerId).toBe("paystack");
  });
});

describe("Withdrawal Service — Unit", () => {
  test("create creates a pending withdrawal + burns twin tokens", async () => {
    // Credit wallet first
    const deposit = await depositService.create({ userId: `unit_wd_${Date.now()}`, walletId: TEST_WALLET, amount: "5000", currency: "GHS", country: "GH" });
    await depositService.confirm(deposit.id, "ref");

    const withdrawal = await withdrawalService.create({
      userId: deposit.userId, walletId: TEST_WALLET,
      amount: "500", currency: "GHS", country: "GH",
      payoutMethod: "mobile_money", recipientAccount: "0241234567",
    });
    expect(withdrawal.status).toBe("PENDING");
    expect(withdrawal.twinTokenCode).toBe("tGHS");
  });

  test("create is idempotent", async () => {
    const key = `unit_wdidem_${Date.now()}`;
    const deposit = await depositService.create({ userId: "unit_wdidem", walletId: TEST_WALLET, amount: "5000", currency: "GHS", country: "GH" });
    await depositService.confirm(deposit.id, "ref");

    const w1 = await withdrawalService.create({ userId: "unit_wdidem", walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "123", idempotencyKey: key });
    const w2 = await withdrawalService.create({ userId: "unit_wdidem", walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "123", idempotencyKey: key });
    expect(w1.id).toBe(w2.id);
  });

  test("execute completes withdrawal", async () => {
    const deposit = await depositService.create({ userId: `unit_wdexec_${Date.now()}`, walletId: TEST_WALLET, amount: "3000", currency: "GHS", country: "GH" });
    await depositService.confirm(deposit.id, "ref");

    const withdrawal = await withdrawalService.create({ userId: deposit.userId, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "0241234567" });
    const result = await withdrawalService.execute(withdrawal.id);
    expect(result.status).toBe("COMPLETED");
  });

  test("execute rejects non-pending withdrawal", async () => {
    const deposit = await depositService.create({ userId: `unit_wdnonp_${Date.now()}`, walletId: TEST_WALLET, amount: "3000", currency: "GHS", country: "GH" });
    await depositService.confirm(deposit.id, "ref");
    const withdrawal = await withdrawalService.create({ userId: deposit.userId, walletId: TEST_WALLET, amount: "500", currency: "GHS", country: "GH", payoutMethod: "mobile_money", recipientAccount: "123" });
    await withdrawalService.execute(withdrawal.id);
    await expect(withdrawalService.execute(withdrawal.id)).rejects.toThrow("not pending");
  });

  test("list filters by status", async () => {
    const withdrawals = await withdrawalService.list({ status: "COMPLETED" });
    expect(withdrawals.every((w) => w.status === "COMPLETED")).toBe(true);
  });
});

describe("Refund Service — Unit", () => {
  test("create creates a pending refund", async () => {
    const refund = await refundService.create({ amount: "200", currency: "GHS", reason: "Test" });
    expect(refund.status).toBe("PENDING");
  });

  test("getById returns a refund", async () => {
    const refund = await refundService.create({ amount: "100", currency: "GHS" });
    const found = await refundService.getById(refund.id);
    expect(found!.id).toBe(refund.id);
  });

  test("list filters by status", async () => {
    const refunds = await refundService.list({ status: "PENDING" });
    expect(refunds.every((r) => r.status === "PENDING")).toBe(true);
  });

  test("process completes refund for checkout session", async () => {
    // Create checkout + pay first
    const session = await checkoutService.createSession({ merchantId: `unit_refund_${Date.now()}`, amount: "1000", currency: "GHS", country: "GH" });
    await checkoutService.processPayment(session.id, "mobile_money_mtn");

    const refund = await refundService.create({ amount: "1000", currency: "GHS", checkoutSessionId: session.id, reason: "Test refund" });
    const result = await refundService.process(refund.id);
    expect(result.status).toBe("COMPLETED");

    // Verify session is REFUNDED
    const updated = await checkoutService.getSession(session.id);
    expect(updated!.status).toBe("REFUNDED");
  });
});

describe("Payment Route Decision — Unit", () => {
  test("route decisions are persisted", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    await paymentRailRouter.route({ country: "GH", currency: "GHS", amount: "1000", preference: "CHEAPEST" });
    const decisions = await db.paymentRouteDecision.findMany({ orderBy: { createdAt: "desc" }, take: 1 });
    expect(decisions[0].preference).toBe("CHEAPEST");
  });

  test("BALANCED preference considers both cost and speed", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const result = await paymentRailRouter.route({ country: "GH", currency: "GHS", amount: "1000", preference: "BALANCED" });
    expect(result.selectedProvider).toBeTruthy();
    expect(result.reasoning).toContain("BALANCED");
  });

  test("MOST_RELIABLE preference selects provider with broad support", async () => {
    const { paymentRailRouter } = await import("../../src/lib/core/payment-rail/rail-router");
    const result = await paymentRailRouter.route({ country: "GH", currency: "GHS", amount: "1000", preference: "MOST_RELIABLE" });
    expect(result.selectedProvider).toBeTruthy();
  });
});
