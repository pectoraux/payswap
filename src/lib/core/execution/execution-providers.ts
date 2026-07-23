/**
 * PaymentExecutionProvider — interface for external payment execution
 *
 * Flow: Payment Intent → Reserve Network → Liquidity Reservation →
 *       Twin Token movement → Settlement route → Provider execution → Ledger update
 *
 * Adapters (mocks): Stripe, Paystack, Flutterwave, MobileMoney, Bank
 */

import { type PaymentExecutionRequest, type PaymentExecutionResult, type PayoutExecutionRequest, type PayoutExecutionResult } from "../../packages/shared/m4";

// ============================================================================
// PROVIDER INTERFACE
// ============================================================================

export interface PaymentExecutionProvider {
  readonly name: string;
  createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult>;
  capturePayment(providerReference: string): Promise<PaymentExecutionResult>;
  refundPayment(providerReference: string): Promise<PaymentExecutionResult>;
  sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult>;
  checkStatus(providerReference: string): Promise<PaymentExecutionResult>;
}

// ============================================================================
// MOCK IMPLEMENTATIONS
// ============================================================================

function mockRef(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export class StripeMockProvider implements PaymentExecutionProvider {
  readonly name = "stripe";

  async createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult> {
    return {
      providerName: this.name,
      providerReference: mockRef("pi_stripe"),
      status: "PROCESSING",
      amount: req.amount,
      currency: req.currency,
      details: { destination: req.destination, mock: true },
    };
  }
  async capturePayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: { captured: true } };
  }
  async refundPayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: { refunded: true } };
  }
  async sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("po_stripe"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { recipient: req.recipient, mock: true } };
  }
  async checkStatus(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: {} };
  }
}

export class PaystackMockProvider implements PaymentExecutionProvider {
  readonly name = "paystack";

  async createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("ps_paystack"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { destination: req.destination, mock: true } };
  }
  async capturePayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "NGN", details: { captured: true } };
  }
  async refundPayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "NGN", details: { refunded: true } };
  }
  async sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("po_paystack"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { recipient: req.recipient, mock: true } };
  }
  async checkStatus(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "NGN", details: {} };
  }
}

export class FlutterwaveMockProvider implements PaymentExecutionProvider {
  readonly name = "flutterwave";

  async createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("ps_flutter"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { destination: req.destination, mock: true } };
  }
  async capturePayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: { captured: true } };
  }
  async refundPayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: { refunded: true } };
  }
  async sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("po_flutter"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { recipient: req.recipient, mock: true } };
  }
  async checkStatus(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: {} };
  }
}

export class MobileMoneyMockProvider implements PaymentExecutionProvider {
  readonly name = "mobile_money";

  async createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("ps_momo"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { destination: req.destination, mock: true } };
  }
  async capturePayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: { captured: true } };
  }
  async refundPayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: { refunded: true } };
  }
  async sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("po_momo"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { recipient: req.recipient, mock: true } };
  }
  async checkStatus(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "GHS", details: {} };
  }
}

export class BankMockProvider implements PaymentExecutionProvider {
  readonly name = "bank";

  async createPayment(req: PaymentExecutionRequest): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("ps_bank"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { destination: req.destination, mock: true } };
  }
  async capturePayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: { captured: true } };
  }
  async refundPayment(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: { refunded: true } };
  }
  async sendPayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult> {
    return { providerName: this.name, providerReference: mockRef("po_bank"), status: "PROCESSING", amount: req.amount, currency: req.currency, details: { recipient: req.recipient, mock: true } };
  }
  async checkStatus(ref: string): Promise<PaymentExecutionResult> {
    return { providerName: this.name, providerReference: ref, status: "SUCCEEDED", amount: "0", currency: "USD", details: {} };
  }
}

// ============================================================================
// REGISTRY
// ============================================================================

const executionProviders = new Map<string, PaymentExecutionProvider>();

export function registerExecutionProvider(provider: PaymentExecutionProvider): void {
  executionProviders.set(provider.name, provider);
}

export function getExecutionProvider(name: string): PaymentExecutionProvider {
  const p = executionProviders.get(name);
  if (!p) throw new Error(`Execution provider not registered: ${name}`);
  return p;
}

export function listExecutionProviders(): string[] {
  return Array.from(executionProviders.keys());
}

// Auto-register all mocks
registerExecutionProvider(new StripeMockProvider());
registerExecutionProvider(new PaystackMockProvider());
registerExecutionProvider(new FlutterwaveMockProvider());
registerExecutionProvider(new MobileMoneyMockProvider());
registerExecutionProvider(new BankMockProvider());
