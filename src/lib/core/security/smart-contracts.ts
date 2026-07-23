/**
 * Smart Contract Abstractions — M6
 *
 * Interfaces for: CollateralEscrowContract, SlashingContract, InsuranceContract, CompensationContract
 * Initially mock implementations. Real blockchain comes later.
 *
 * Chain-agnostic: collateral can live on Stellar, Ethereum, Base, Solana, etc.
 */

import { type CollateralEscrowInfo } from "../../packages/shared/m6";
import { auditService } from "../audit/audit-service";

// ============================================================================
// COLLATERAL ESCROW CONTRACT
// ============================================================================

export interface CollateralEscrowContract {
  readonly network: string;
  deposit(input: { providerId: string; amount: string; currency: string; split: { operational: string; insurance: string } }): Promise<{ escrowAddress: string; txHash: string }>;
  withdraw(input: { escrowAddress: string; amount: string }): Promise<{ txHash: string; remaining: string }>;
  freeze(escrowAddress: string): Promise<{ frozen: boolean; txHash: string }>;
  slash(input: { escrowAddress: string; percentage: number }): Promise<{ slashedAmount: string; txHash: string }>;
  getBalance(escrowAddress: string): Promise<{ operational: string; insurance: string; total: string }>;
}

// ============================================================================
// SLASHING CONTRACT
// ============================================================================

export interface SlashingContract {
  readonly network: string;
  executeSlash(input: { providerId: string; escrowAddress: string; percentage: number; reason: string }): Promise<{ slashedAmount: string; txHash: string }>;
  reverseSlash(slashTxHash: string): Promise<{ reversed: boolean; txHash: string }>;
}

// ============================================================================
// INSURANCE CONTRACT
// ============================================================================

export interface InsuranceContract {
  readonly network: string;
  contribute(input: { amount: string; currency: string; source: string }): Promise<{ txHash: string; newBalance: string }>;
  withdraw(input: { amount: string; currency: string; claimId: string }): Promise<{ txHash: string; remaining: string }>;
  getBalance(currency: string): Promise<{ available: string; reserved: string; total: string }>;
}

// ============================================================================
// COMPENSATION CONTRACT
// ============================================================================

export interface CompensationContract {
  readonly network: string;
  payout(input: { claimId: string; recipient: string; amount: string; currency: string }): Promise<{ txHash: string; paid: boolean }>;
  verifyPayout(txHash: string): Promise<{ verified: boolean; amount: string }>;
}

// ============================================================================
// MOCK IMPLEMENTATIONS
// ============================================================================

export class MockEscrowContract implements CollateralEscrowContract {
  readonly network = "mock";

  async deposit(input: { providerId: string; amount: string; currency: string; split: { operational: string; insurance: string } }) {
    const addr = `escrow_${input.providerId.slice(-8)}_${Date.now().toString(36)}`;
    const txHash = `mock_escrow_dep_${Date.now().toString(36)}`;
    await auditService.log({ action: "escrow.deposited_mock", resource: "escrow", metadata: { providerId: input.providerId, amount: input.amount, address: addr } });
    return { escrowAddress: addr, txHash };
  }

  async withdraw(input: { escrowAddress: string; amount: string }) {
    return { txHash: `mock_escrow_wd_${Date.now().toString(36)}`, remaining: "0" };
  }

  async freeze(escrowAddress: string) {
    await auditService.log({ action: "escrow.frozen_mock", resource: "escrow", metadata: { address: escrowAddress } });
    return { frozen: true, txHash: `mock_escrow_freeze_${Date.now().toString(36)}` };
  }

  async slash(input: { escrowAddress: string; percentage: number }) {
    const slashed = String(Math.floor(10000 * input.percentage)); // mock
    return { slashedAmount: slashed, txHash: `mock_escrow_slash_${Date.now().toString(36)}` };
  }

  async getBalance(escrowAddress: string) {
    return { operational: "9000", insurance: "1000", total: "10000" };
  }
}

export class MockSlashingContract implements SlashingContract {
  readonly network = "mock";

  async executeSlash(input: { providerId: string; escrowAddress: string; percentage: number; reason: string }) {
    const slashed = String(Math.floor(10000 * input.percentage));
    const txHash = `mock_slash_${Date.now().toString(36)}`;
    await auditService.log({ action: "slashing.executed_mock", resource: "slashing", metadata: { providerId: input.providerId, percentage: input.percentage, slashed, reason: input.reason } });
    return { slashedAmount: slashed, txHash };
  }

  async reverseSlash(slashTxHash: string) {
    return { reversed: true, txHash: `mock_slash_rev_${Date.now().toString(36)}` };
  }
}

export class MockInsuranceContract implements InsuranceContract {
  readonly network = "mock";

  async contribute(input: { amount: string; currency: string; source: string }) {
    return { txHash: `mock_ins_con_${Date.now().toString(36)}`, newBalance: input.amount };
  }

  async withdraw(input: { amount: string; currency: string; claimId: string }) {
    return { txHash: `mock_ins_wd_${Date.now().toString(36)}`, remaining: "0" };
  }

  async getBalance(currency: string) {
    return { available: "500000", reserved: "50000", total: "550000" };
  }
}

export class MockCompensationContract implements CompensationContract {
  readonly network = "mock";

  async payout(input: { claimId: string; recipient: string; amount: string; currency: string }) {
    const txHash = `mock_comp_${Date.now().toString(36)}`;
    await auditService.log({ action: "compensation.paid_mock", resource: "compensation", metadata: { claimId: input.claimId, recipient: input.recipient, amount: input.amount } });
    return { txHash, paid: true };
  }

  async verifyPayout(txHash: string) {
    return { verified: true, amount: "1000" };
  }
}

// ============================================================================
// REGISTRY
// ============================================================================

const escrowContracts = new Map<string, CollateralEscrowContract>();
const slashingContracts = new Map<string, SlashingContract>();
const insuranceContracts = new Map<string, InsuranceContract>();
const compensationContracts = new Map<string, CompensationContract>();

export function registerEscrowContract(c: CollateralEscrowContract) { escrowContracts.set(c.network, c); }
export function getEscrowContract(network: string) {
  const c = escrowContracts.get(network);
  if (!c) throw new Error(`Escrow contract not registered: ${network}`);
  return c;
}

export function registerSlashingContract(c: SlashingContract) { slashingContracts.set(c.network, c); }
export function getSlashingContract(network: string) {
  const c = slashingContracts.get(network);
  if (!c) throw new Error(`Slashing contract not registered: ${network}`);
  return c;
}

export function registerInsuranceContract(c: InsuranceContract) { insuranceContracts.set(c.network, c); }
export function getInsuranceContract(network: string) {
  const c = insuranceContracts.get(network);
  if (!c) throw new Error(`Insurance contract not registered: ${network}`);
  return c;
}

export function registerCompensationContract(c: CompensationContract) { compensationContracts.set(c.network, c); }
export function getCompensationContract(network: string) {
  const c = compensationContracts.get(network);
  if (!c) throw new Error(`Compensation contract not registered: ${network}`);
  return c;
}

// Auto-register mocks
registerEscrowContract(new MockEscrowContract());
registerSlashingContract(new MockSlashingContract());
registerInsuranceContract(new MockInsuranceContract());
registerCompensationContract(new MockCompensationContract());
