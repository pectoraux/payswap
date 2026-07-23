/**
 * ReserveCollateralProvider — abstraction for collateral locking
 *
 * Prepares architecture for: Stellar Soroban, Ethereum, other chains.
 * Do NOT implement blockchain yet — MockCollateralProvider only.
 *
 * Methods: lockCollateral, releaseCollateral, getLockedCollateral,
 *          calculateAvailableCapacity, verifyOwnership
 */

import { type CollateralLockResult } from "../../packages/shared/m5";
import { auditService } from "../audit/audit-service";

// ============================================================================
// PROVIDER INTERFACE
// ============================================================================

export interface ReserveCollateralProvider {
  readonly network: string; // "mock", "stellar", "ethereum"

  lockCollateral(input: {
    providerId: string;
    amount: string;
    currency: string;
    tokenCode?: string; // tGHS, tNGN, etc.
  }): Promise<CollateralLockResult>;

  releaseCollateral(input: {
    providerId: string;
    amount: string;
    currency: string;
  }): Promise<{ released: boolean; remainingLocked: string }>;

  getLockedCollateral(providerId: string): Promise<{ amount: string; currency: string }>;

  calculateAvailableCapacity(input: {
    lockedCollateral: string;
    collateralRatio: number;
  }): string;

  verifyOwnership(input: {
    providerId: string;
    walletAddress: string;
    tokenCode: string;
  }): Promise<{ verified: boolean; balance: string }>;
}

// ============================================================================
// MOCK IMPLEMENTATION
// ============================================================================

const mockLockedStore = new Map<string, { amount: string; currency: string }>();

export class MockCollateralProvider implements ReserveCollateralProvider {
  readonly network = "mock";

  async lockCollateral(input: {
    providerId: string;
    amount: string;
    currency: string;
    tokenCode?: string;
  }): Promise<CollateralLockResult> {
    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    // Store the locked collateral
    const existing = mockLockedStore.get(input.providerId);
    const newAmount = existing ? String(Number(existing.amount) + amount) : input.amount;
    mockLockedStore.set(input.providerId, { amount: newAmount, currency: input.currency });

    // Default ratio 90% for mock
    const ratio = 0.9;
    const capacity = Math.floor(amount * ratio);

    await auditService.log({
      action: "collateral.locked_mock",
      resource: "collateral",
      metadata: { providerId: input.providerId, amount: input.amount, currency: input.currency, ratio, capacity: String(capacity) },
    });

    return {
      providerId: input.providerId,
      lockedAmount: input.amount,
      collateralRatio: ratio,
      maxCapacity: String(capacity),
      transactionHash: `mock_tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    };
  }

  async releaseCollateral(input: {
    providerId: string;
    amount: string;
    currency: string;
  }): Promise<{ released: boolean; remainingLocked: string }> {
    const existing = mockLockedStore.get(input.providerId);
    if (!existing) return { released: false, remainingLocked: "0" };

    const releaseAmount = Number(input.amount);
    const currentAmount = Number(existing.amount);
    const remaining = Math.max(0, currentAmount - releaseAmount);

    if (remaining === 0) {
      mockLockedStore.delete(input.providerId);
    } else {
      mockLockedStore.set(input.providerId, { amount: String(remaining), currency: input.currency });
    }

    await auditService.log({
      action: "collateral.released_mock",
      resource: "collateral",
      metadata: { providerId: input.providerId, released: input.amount, remaining: String(remaining) },
    });

    return { released: true, remainingLocked: String(remaining) };
  }

  async getLockedCollateral(providerId: string): Promise<{ amount: string; currency: string }> {
    return mockLockedStore.get(providerId) ?? { amount: "0", currency: "USD" };
  }

  calculateAvailableCapacity(input: {
    lockedCollateral: string;
    collateralRatio: number;
  }): string {
    return String(Math.floor(Number(input.lockedCollateral) * input.collateralRatio));
  }

  async verifyOwnership(input: {
    providerId: string;
    walletAddress: string;
    tokenCode: string;
  }): Promise<{ verified: boolean; balance: string }> {
    // Mock: always verify with a balance
    return {
      verified: true,
      balance: "1000000", // mock 1M base units
    };
  }
}

// ============================================================================
// REGISTRY (for future Stellar/Ethereum providers)
// ============================================================================

const collateralProviders = new Map<string, ReserveCollateralProvider>();

export function registerCollateralProvider(provider: ReserveCollateralProvider): void {
  collateralProviders.set(provider.network, provider);
}

export function getCollateralProvider(network: string): ReserveCollateralProvider {
  const p = collateralProviders.get(network);
  if (!p) throw new Error(`Collateral provider not registered: ${network}`);
  return p;
}

export function listCollateralNetworks(): string[] {
  return Array.from(collateralProviders.keys());
}

// Auto-register mock
registerCollateralProvider(new MockCollateralProvider());
