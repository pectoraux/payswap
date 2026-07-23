/**
 * Liquidity Verification Adapter
 *
 * interface LiquidityVerificationProvider with methods:
 *   verifyBalance(), verifyCapacity(), verifyStatus(), verifySettlement()
 *
 * Mock implementations for: Paystack, Flutterwave, Stripe, Manual Verification
 * Architecture allows future real APIs to plug in.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  VerificationType,
  type VerificationResult,
} from "../../packages/shared/m2";
import { auditService } from "../audit/audit-service";

// ============================================================================
// PROVIDER INTERFACE
// ============================================================================

export interface VerificationRequest {
  liquidityProviderId: string;
  currency: string;
  amount?: string;
  reference?: string;
}

export interface LiquidityVerificationProvider {
  readonly name: string;
  verifyBalance(req: VerificationRequest): Promise<VerificationResult>;
  verifyCapacity(req: VerificationRequest): Promise<VerificationResult>;
  verifyStatus(req: VerificationRequest): Promise<VerificationResult>;
  verifySettlement(req: VerificationRequest): Promise<VerificationResult>;
}

// ============================================================================
// MOCK IMPLEMENTATIONS
// ============================================================================

function makeResult(providerName: string, type: VerificationType, balance: string, capacity: string): VerificationResult {
  return {
    providerName,
    verificationType: type,
    status: "VERIFIED",
    verifiedBalance: balance,
    verifiedCapacity: capacity,
    details: { verifiedAt: new Date().toISOString(), mock: true },
  };
}

export class PaystackVerificationProvider implements LiquidityVerificationProvider {
  readonly name = "paystack";

  async verifyBalance(req: VerificationRequest): Promise<VerificationResult> {
    return makeResult(this.name, VerificationType.BALANCE, "5000000", "5000000");
  }
  async verifyCapacity(req: VerificationRequest): Promise<VerificationResult> {
    const cap = Number(req.amount ?? "0") > 4000000 ? "4000000" : "5000000";
    return { ...makeResult(this.name, VerificationType.CAPACITY, "0", cap), verifiedBalance: undefined };
  }
  async verifyStatus(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.STATUS, status: "VERIFIED", details: { operational: true, uptime: 0.999 } };
  }
  async verifySettlement(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.SETTLEMENT, status: "VERIFIED", details: { settlementTime: "T+1", reference: req.reference ?? "mock-ref" } };
  }
}

export class FlutterwaveVerificationProvider implements LiquidityVerificationProvider {
  readonly name = "flutterwave";

  async verifyBalance(req: VerificationRequest): Promise<VerificationResult> {
    return makeResult(this.name, VerificationType.BALANCE, "3000000", "3000000");
  }
  async verifyCapacity(req: VerificationRequest): Promise<VerificationResult> {
    return { ...makeResult(this.name, VerificationType.CAPACITY, "0", "3000000"), verifiedBalance: undefined };
  }
  async verifyStatus(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.STATUS, status: "VERIFIED", details: { operational: true, uptime: 0.995 } };
  }
  async verifySettlement(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.SETTLEMENT, status: "VERIFIED", details: { settlementTime: "T+2", reference: req.reference ?? "mock-ref" } };
  }
}

export class StripeVerificationProvider implements LiquidityVerificationProvider {
  readonly name = "stripe";

  async verifyBalance(req: VerificationRequest): Promise<VerificationResult> {
    return makeResult(this.name, VerificationType.BALANCE, "10000000", "10000000");
  }
  async verifyCapacity(req: VerificationRequest): Promise<VerificationResult> {
    return { ...makeResult(this.name, VerificationType.CAPACITY, "0", "10000000"), verifiedBalance: undefined };
  }
  async verifyStatus(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.STATUS, status: "VERIFIED", details: { operational: true, uptime: 0.9999 } };
  }
  async verifySettlement(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.SETTLEMENT, status: "VERIFIED", details: { settlementTime: "T+2", reference: req.reference ?? "mock-ref" } };
  }
}

export class ManualVerificationProvider implements LiquidityVerificationProvider {
  readonly name = "manual";

  async verifyBalance(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.BALANCE, status: "PENDING", verifiedBalance: undefined, verifiedCapacity: undefined, details: { note: "Awaiting manual confirmation", requestedAt: new Date().toISOString() } };
  }
  async verifyCapacity(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.CAPACITY, status: "PENDING", verifiedBalance: undefined, verifiedCapacity: undefined, details: { note: "Awaiting manual review" } };
  }
  async verifyStatus(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.STATUS, status: "PENDING", details: { note: "Manual status check required" } };
  }
  async verifySettlement(req: VerificationRequest): Promise<VerificationResult> {
    return { providerName: this.name, verificationType: VerificationType.SETTLEMENT, status: "PENDING", details: { note: "Manual settlement confirmation required" } };
  }
}

// ============================================================================
// REGISTRY
// ============================================================================

const verificationProviders = new Map<string, LiquidityVerificationProvider>();

export function registerVerificationProvider(provider: LiquidityVerificationProvider): void {
  verificationProviders.set(provider.name, provider);
}

export function getVerificationProvider(name: string): LiquidityVerificationProvider {
  const p = verificationProviders.get(name);
  if (!p) throw new Error(`Verification provider not registered: ${name}`);
  return p;
}

export function listVerificationProviders(): string[] {
  return Array.from(verificationProviders.keys());
}

// Auto-register all mock providers
registerVerificationProvider(new PaystackVerificationProvider());
registerVerificationProvider(new FlutterwaveVerificationProvider());
registerVerificationProvider(new StripeVerificationProvider());
registerVerificationProvider(new ManualVerificationProvider());

// ============================================================================
// SERVICE — persists verification results
// ============================================================================

export class LiquidityVerificationService {
  async verify(
    liquidityProviderId: string,
    providerName: string,
    type: VerificationType,
    currency: string,
    amount?: string
  ): Promise<VerificationResult> {
    const provider = getVerificationProvider(providerName);
    const req: VerificationRequest = { liquidityProviderId, currency, amount };

    let result: VerificationResult;
    switch (type) {
      case VerificationType.BALANCE:
        result = await provider.verifyBalance(req);
        break;
      case VerificationType.CAPACITY:
        result = await provider.verifyCapacity(req);
        break;
      case VerificationType.STATUS:
        result = await provider.verifyStatus(req);
        break;
      case VerificationType.SETTLEMENT:
        result = await provider.verifySettlement(req);
        break;
    }

    await db.liquidityVerification.create({
      data: {
        liquidityProviderId,
        providerName,
        verificationType: type,
        status: result.status,
        verifiedBalance: result.verifiedBalance ?? null,
        verifiedCapacity: result.verifiedCapacity ?? null,
        details: safeJsonStringify(result.details),
        verifiedAt: result.status === "VERIFIED" ? new Date() : null,
      },
    });

    await auditService.log({
      action: "liquidity.verified",
      resource: "liquidity_verification",
      metadata: { liquidityProviderId, providerName, type, status: result.status },
    });

    return result;
  }

  async list(liquidityProviderId: string) {
    const rows = await db.liquidityVerification.findMany({
      where: { liquidityProviderId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      providerName: r.providerName,
      verificationType: r.verificationType,
      status: r.status,
      verifiedBalance: r.verifiedBalance,
      verifiedCapacity: r.verifiedCapacity,
      details: parseJsonField(r.details, {}),
      verifiedAt: r.verifiedAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

export const liquidityVerificationService = new LiquidityVerificationService();
