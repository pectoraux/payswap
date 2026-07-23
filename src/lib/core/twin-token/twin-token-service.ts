/**
 * TwinTokenService — internal Twin Token asset engine
 *
 * 1 Twin Token = 1 fiat representation.
 *   tGHS ↔ GHS, tNGN ↔ NGN, tKES ↔ KES, tUSD ↔ USD, tEUR ↔ EUR
 *
 * Operations:
 *   deposit(fiat) → mint(twinToken) → credit wallet
 *   burn(twinToken) → withdrawal request → local payout
 *
 * Supply tracking: totalSupply (ever minted), circulatingSupply (minted - burned)
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { AssetType, type TwinTokenInfo } from "../../packages/shared/m4";
import { walletService } from "../wallet/wallet-service";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const TWIN_TOKEN_EVENTS = {
  TOKEN_MINTED: "twin_token.minted",
  TOKEN_BURNED: "twin_token.burned",
} as const;

// Twin token definitions
const TWIN_TOKEN_DEFS = [
  { code: "tGHS", name: "Twin Ghanaian Cedi", symbol: "tGHS", fiatBacking: "GHS", decimals: 2 },
  { code: "tNGN", name: "Twin Nigerian Naira", symbol: "tNGN", fiatBacking: "NGN", decimals: 2 },
  { code: "tKES", name: "Twin Kenyan Shilling", symbol: "tKES", fiatBacking: "KES", decimals: 2 },
  { code: "tUSD", name: "Twin US Dollar", symbol: "tUSD", fiatBacking: "USD", decimals: 2 },
  { code: "tEUR", name: "Twin Euro", symbol: "tEUR", fiatBacking: "EUR", decimals: 2 },
];

function toInfo(row: {
  id: string; code: string; name: string; symbol: string; fiatBacking: string;
  decimals: number; totalSupply: string; circulatingSupply: string; isActive: boolean;
}): TwinTokenInfo {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    symbol: row.symbol,
    fiatBacking: row.fiatBacking,
    decimals: row.decimals,
    totalSupply: row.totalSupply,
    circulatingSupply: row.circulatingSupply,
    isActive: row.isActive,
  };
}

export class TwinTokenService {
  /**
   * Initialize all twin tokens (idempotent).
   */
  async initialize(): Promise<number> {
    let created = 0;
    for (const def of TWIN_TOKEN_DEFS) {
      const existing = await db.twinToken.findUnique({ where: { code: def.code } });
      if (!existing) {
        await db.twinToken.create({ data: def });
        created++;
      }
    }
    return created;
  }

  async getByCode(code: string): Promise<TwinTokenInfo | null> {
    const token = await db.twinToken.findUnique({ where: { code } });
    return token ? toInfo(token) : null;
  }

  async getByFiat(fiatCode: string): Promise<TwinTokenInfo | null> {
    const token = await db.twinToken.findFirst({ where: { fiatBacking: fiatCode } });
    return token ? toInfo(token) : null;
  }

  async list(): Promise<TwinTokenInfo[]> {
    const tokens = await db.twinToken.findMany();
    return tokens.map(toInfo);
  }

  /**
   * Mint twin tokens (e.g. on deposit).
   * Credits the recipient wallet + updates supply.
   */
  async mint(input: {
    tokenCode: string;
    amount: string;
    walletId: string;
    reference: string;
    reason?: string;
  }): Promise<{ mintId: string; newSupply: string }> {
    const token = await db.twinToken.findUnique({ where: { code: input.tokenCode } });
    if (!token) throw new Error(`Twin token not found: ${input.tokenCode}`);
    if (!token.isActive) throw new Error(`Twin token ${input.tokenCode} is not active`);

    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    // Credit the wallet with twin tokens
    await walletService.credit({
      walletId: input.walletId,
      currency: token.code,
      amount: input.amount,
      description: `Minted ${input.amount} ${token.code}`,
      reference: input.reference,
    });

    // Ensure the balance is marked as TWIN_TOKEN
    const balance = await db.walletBalance.findUnique({
      where: { walletId_currency: { walletId: input.walletId, currency: token.code } },
    });
    if (balance && balance.assetType === "FIAT") {
      await db.walletBalance.update({ where: { id: balance.id }, data: { assetType: AssetType.TWIN_TOKEN } });
    }

    // Record issuance
    const issuance = await db.assetIssuance.create({
      data: {
        twinTokenId: token.id,
        amount: input.amount,
        walletId: input.walletId,
        reference: input.reference,
        reason: input.reason ?? "DEPOSIT",
      },
    });

    // Update supply
    const updated = await db.twinToken.update({
      where: { id: token.id },
      data: {
        totalSupply: String(Number(token.totalSupply) + amount),
        circulatingSupply: String(Number(token.circulatingSupply) + amount),
      },
    });

    const bus = getEventBus();
    await bus.publish(TWIN_TOKEN_EVENTS.TOKEN_MINTED, { tokenCode: token.code, amount: input.amount, walletId: input.walletId }, { issuanceId: issuance.id });
    await auditService.log({ action: "twin_token.minted", resource: "asset_issuance", metadata: { tokenCode: token.code, amount: input.amount, walletId: input.walletId } });

    return { mintId: issuance.id, newSupply: updated.circulatingSupply };
  }

  /**
   * Burn twin tokens (e.g. on withdrawal/payout).
   * Debits the source wallet + updates supply.
   */
  async burn(input: {
    tokenCode: string;
    amount: string;
    walletId: string;
    reference: string;
    reason?: string;
  }): Promise<{ burnId: string; newSupply: string }> {
    const token = await db.twinToken.findUnique({ where: { code: input.tokenCode } });
    if (!token) throw new Error(`Twin token not found: ${input.tokenCode}`);

    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    // Debit the wallet
    await walletService.debit({
      walletId: input.walletId,
      currency: token.code,
      amount: input.amount,
      description: `Burned ${input.amount} ${token.code}`,
      reference: input.reference,
    });

    // Record burn
    const burn = await db.assetBurn.create({
      data: {
        twinTokenId: token.id,
        amount: input.amount,
        walletId: input.walletId,
        reference: input.reference,
        reason: input.reason ?? "WITHDRAWAL",
      },
    });

    // Update supply
    const updated = await db.twinToken.update({
      where: { id: token.id },
      data: {
        circulatingSupply: String(Math.max(0, Number(token.circulatingSupply) - amount)),
      },
    });

    const bus = getEventBus();
    await bus.publish(TWIN_TOKEN_EVENTS.TOKEN_BURNED, { tokenCode: token.code, amount: input.amount, walletId: input.walletId }, { burnId: burn.id });
    await auditService.log({ action: "twin_token.burned", resource: "asset_burn", metadata: { tokenCode: token.code, amount: input.amount, walletId: input.walletId } });

    return { burnId: burn.id, newSupply: updated.circulatingSupply };
  }

  /**
   * Deposit fiat → mint equivalent twin tokens.
   */
  async deposit(input: { walletId: string; fiatCurrency: string; amount: string; reference: string }): Promise<{ tokenCode: string; newSupply: string }> {
    const token = await this.getByFiat(input.fiatCurrency);
    if (!token) throw new Error(`No twin token for fiat: ${input.fiatCurrency}`);

    const result = await this.mint({
      tokenCode: token.code,
      amount: input.amount,
      walletId: input.walletId,
      reference: input.reference,
      reason: "DEPOSIT",
    });

    return { tokenCode: token.code, newSupply: result.newSupply };
  }

  /**
   * Withdrawal → burn twin tokens + trigger payout.
   */
  async withdraw(input: { walletId: string; fiatCurrency: string; amount: string; reference: string }): Promise<{ tokenCode: string; newSupply: string }> {
    const token = await this.getByFiat(input.fiatCurrency);
    if (!token) throw new Error(`No twin token for fiat: ${input.fiatCurrency}`);

    const result = await this.burn({
      tokenCode: token.code,
      amount: input.amount,
      walletId: input.walletId,
      reference: input.reference,
      reason: "WITHDRAWAL",
    });

    return { tokenCode: token.code, newSupply: result.newSupply };
  }

  async getSupplyStats() {
    const tokens = await this.list();
    return tokens.map((t) => ({
      code: t.code,
      fiatBacking: t.fiatBacking,
      totalSupply: t.totalSupply,
      circulatingSupply: t.circulatingSupply,
      burned: String(Number(t.totalSupply) - Number(t.circulatingSupply)),
    }));
  }
}

export const twinTokenService = new TwinTokenService();
export { TWIN_TOKEN_EVENTS };
