/**
 * PaymentRailProvider — plugin interface for real-world payment providers
 *
 * Providers: Paystack, Flutterwave, Mobile Money, Bank, Stripe, PayPal, Wise
 * Methods: createPayment, confirmPayment, refundPayment, createPayout, getBalance,
 *          verifyAccount, getTransactionStatus, estimateFees, estimateSettlementTime
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";

// ============================================================================
// INTERFACES
// ============================================================================

export interface RailPaymentRequest {
  amount: string;
  currency: string;
  country: string;
  paymentMethod: string;
  customerReference?: string;
  customerEmail?: string;
  description?: string;
  reference: string;
  metadata?: Record<string, unknown>;
}

export interface RailPaymentResult {
  providerName: string;
  providerReference: string;
  status: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED";
  amount: string;
  currency: string;
  fee: string;
  authorizationUrl?: string;
  details: Record<string, unknown>;
}

export interface RailPayoutRequest {
  amount: string;
  currency: string;
  country: string;
  payoutMethod: string;
  recipientAccount: string;
  recipientName?: string;
  reference: string;
  metadata?: Record<string, unknown>;
}

export interface RailPayoutResult {
  providerName: string;
  providerReference: string;
  status: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED";
  amount: string;
  currency: string;
  fee: string;
  details: Record<string, unknown>;
}

export interface RailFeeEstimate {
  fee: string;
  currency: string;
  total: string;
}

export interface RailAccountVerification {
  verified: boolean;
  accountName?: string;
  bankName?: string;
}

export interface PaymentRailProvider {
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
  estimateSettlementTime(country: string, method: string): Promise<number>; // minutes
}

// ============================================================================
// MOCK ADAPTERS
// ============================================================================

function mockRef(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class PaystackRailProvider implements PaymentRailProvider {
  readonly name = "paystack";
  readonly displayName = "Paystack";
  readonly providerType = "PSP";
  readonly supportedCountries = ["GH", "NG", "KE"];
  readonly supportedCurrencies = ["GHS", "NGN", "KES"];
  readonly supportedMethods = ["card", "mobile_money", "bank_transfer", "ussd"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return {
      providerName: this.name,
      providerReference: mockRef("psk_pay"),
      status: "PROCESSING",
      amount: req.amount,
      currency: req.currency,
      fee: String(Math.ceil(Number(req.amount) * 0.0195)),
      authorizationUrl: `https://checkout.paystack.com/${mockRef("session")}`,
      details: { method: req.paymentMethod, country: req.country },
    };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "NGN", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("psk_refund"), status: "SUCCESS", amount, currency: "NGN", fee: "0", details: { originalRef: ref } };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("psk_payout"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.01)), details: { recipient: req.recipientAccount, method: req.payoutMethod } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "5000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "Verified Account", bankName: "Mock Bank" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "NGN", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string, type: "PAYMENT" | "PAYOUT"): Promise<RailFeeEstimate> {
    const pct = type === "PAYMENT" ? 0.0195 : 0.01;
    const fee = String(Math.ceil(Number(amount) * pct));
    return { fee, currency, total: String(Number(amount) + Number(fee)) };
  }
  async estimateSettlementTime(country: string): Promise<number> {
    return country === "NG" ? 5 : 15;
  }
}

export class FlutterwaveRailProvider implements PaymentRailProvider {
  readonly name = "flutterwave";
  readonly displayName = "Flutterwave";
  readonly providerType = "PSP";
  readonly supportedCountries = ["GH", "NG", "KE"];
  readonly supportedCurrencies = ["GHS", "NGN", "KES"];
  readonly supportedMethods = ["card", "mobile_money", "bank_transfer", "ussd"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("flw_pay"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.014)), authorizationUrl: `https://checkout.flutterwave.com/${mockRef("session")}`, details: { method: req.paymentMethod } };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("flw_refund"), status: "SUCCESS", amount, currency: "GHS", fee: "0", details: { originalRef: ref } };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("flw_payout"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.009)), details: { recipient: req.recipientAccount } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "3000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "FLW Account", bankName: "Mock Bank" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string, type: "PAYMENT" | "PAYOUT"): Promise<RailFeeEstimate> {
    const pct = type === "PAYMENT" ? 0.014 : 0.009;
    const fee = String(Math.ceil(Number(amount) * pct));
    return { fee, currency, total: String(Number(amount) + Number(fee)) };
  }
  async estimateSettlementTime(): Promise<number> { return 10; }
}

export class MobileMoneyRailProvider implements PaymentRailProvider {
  readonly name = "mobile_money";
  readonly displayName = "Mobile Money";
  readonly providerType = "MOBILE_MONEY";
  readonly supportedCountries = ["GH", "NG", "KE"];
  readonly supportedCurrencies = ["GHS", "NGN", "KES"];
  readonly supportedMethods = ["mobile_money_mtn", "mobile_money_telecel", "mobile_money_airtel", "momo"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("momo_pay"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.01)), authorizationUrl: `https://momo.checkout/${mockRef("session")}`, details: { method: req.paymentMethod, phone: req.customerReference } };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("momo_refund"), status: "SUCCESS", amount, currency: "GHS", fee: "0", details: {} };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("momo_payout"), status: "SUCCESS", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.008)), details: { recipient: req.recipientAccount } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "2000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "MoMo User" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string): Promise<RailFeeEstimate> {
    const fee = String(Math.ceil(Number(amount) * 0.01));
    return { fee, currency, total: String(Number(amount) + Number(fee)) };
  }
  async estimateSettlementTime(): Promise<number> { return 2; }
}

export class BankRailProvider implements PaymentRailProvider {
  readonly name = "bank";
  readonly displayName = "Bank Transfer";
  readonly providerType = "BANK";
  readonly supportedCountries = ["GH", "NG", "KE", "US", "GB"];
  readonly supportedCurrencies = ["GHS", "NGN", "KES", "USD", "GBP"];
  readonly supportedMethods = ["bank_transfer"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("bank_pay"), status: "PENDING", amount: req.amount, currency: req.currency, fee: "100", details: { method: "bank_transfer", account: "1234567890" } };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("bank_refund"), status: "SUCCESS", amount, currency: "GHS", fee: "50", details: {} };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("bank_payout"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: "150", details: { recipient: req.recipientAccount } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "10000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "Bank Account Holder", bankName: "Mock Bank" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "GHS", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string): Promise<RailFeeEstimate> {
    return { fee: "100", currency, total: String(Number(amount) + 100) };
  }
  async estimateSettlementTime(): Promise<number> { return 60; }
}

export class StripeRailProvider implements PaymentRailProvider {
  readonly name = "stripe";
  readonly displayName = "Stripe";
  readonly providerType = "CARD";
  readonly supportedCountries = ["US", "GB", "EU"];
  readonly supportedCurrencies = ["USD", "EUR", "GBP"];
  readonly supportedMethods = ["card_visa", "card_mastercard", "card_amex"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("stripe_pay"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.029 + 30)), authorizationUrl: `https://checkout.stripe.com/${mockRef("session")}`, details: { method: req.paymentMethod } };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "USD", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("stripe_refund"), status: "SUCCESS", amount, currency: "USD", fee: "0", details: {} };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("stripe_payout"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: "0", details: { recipient: req.recipientAccount } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "10000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "Stripe Account" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "USD", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string): Promise<RailFeeEstimate> {
    const fee = String(Math.ceil(Number(amount) * 0.029 + 30));
    return { fee, currency, total: String(Number(amount) + Number(fee)) };
  }
  async estimateSettlementTime(): Promise<number> { return 1440; }
}

export class PayPalRailProvider implements PaymentRailProvider {
  readonly name = "paypal";
  readonly displayName = "PayPal";
  readonly providerType = "WALLET";
  readonly supportedCountries = ["US", "GB", "EU"];
  readonly supportedCurrencies = ["USD", "EUR", "GBP"];
  readonly supportedMethods = ["paypal"];

  async createPayment(req: RailPaymentRequest): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("pp_pay"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.034 + 30)), authorizationUrl: `https://paypal.com/checkout/${mockRef("session")}`, details: {} };
  }
  async confirmPayment(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "USD", fee: "0", details: { confirmed: true } };
  }
  async refundPayment(ref: string, amount: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: mockRef("pp_refund"), status: "SUCCESS", amount, currency: "USD", fee: "0", details: {} };
  }
  async createPayout(req: RailPayoutRequest): Promise<RailPayoutResult> {
    return { providerName: this.name, providerReference: mockRef("pp_payout"), status: "PROCESSING", amount: req.amount, currency: req.currency, fee: String(Math.ceil(Number(req.amount) * 0.02)), details: { recipient: req.recipientAccount } };
  }
  async getBalance(currency: string): Promise<{ available: string; currency: string }> {
    return { available: "5000000", currency };
  }
  async verifyAccount(account: string): Promise<RailAccountVerification> {
    return { verified: true, accountName: "PayPal User" };
  }
  async getTransactionStatus(ref: string): Promise<RailPaymentResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCESS", amount: "0", currency: "USD", fee: "0", details: {} };
  }
  async estimateFees(amount: string, currency: string): Promise<RailFeeEstimate> {
    const fee = String(Math.ceil(Number(amount) * 0.034 + 30));
    return { fee, currency, total: String(Number(amount) + Number(fee)) };
  }
  async estimateSettlementTime(): Promise<number> { return 720; }
}

// ============================================================================
// REGISTRY
// ============================================================================

const railProviders = new Map<string, PaymentRailProvider>();

export function registerRailProvider(provider: PaymentRailProvider): void {
  railProviders.set(provider.name, provider);
}

export function getRailProvider(name: string): PaymentRailProvider {
  const p = railProviders.get(name);
  if (!p) throw new Error(`Rail provider not registered: ${name}`);
  return p;
}

export function listRailProviders(): PaymentRailProvider[] {
  return Array.from(railProviders.values());
}

export function findProvidersForCountry(country: string, currency: string): PaymentRailProvider[] {
  return listRailProviders().filter((p) => p.supportedCountries.includes(country) && p.supportedCurrencies.includes(currency));
}

// Auto-register all mocks
registerRailProvider(new PaystackRailProvider());
registerRailProvider(new FlutterwaveRailProvider());
registerRailProvider(new MobileMoneyRailProvider());
registerRailProvider(new BankRailProvider());
registerRailProvider(new StripeRailProvider());
registerRailProvider(new PayPalRailProvider());
