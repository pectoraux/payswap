import { describe, test, expect } from "bun:test";
import { walletService } from "../../src/lib/core/wallet/wallet-service";
import { twinTokenService } from "../../src/lib/core/twin-token/twin-token-service";
import { WalletOwnerType, AssetType } from "../../src/lib/packages/shared/m4";

const TEST_OWNER = `test_owner_${Date.now()}`;
const TEST_CUR = "TGHS"; // use a unique test token

describe("Wallet Service", () => {
  test("create wallet", async () => {
    const wallet = await walletService.create({ ownerId: TEST_OWNER, ownerType: WalletOwnerType.CUSTOMER });
    expect(wallet.id).toBeTruthy();
    expect(wallet.ownerType).toBe(WalletOwnerType.CUSTOMER);
    expect(wallet.balances).toEqual([]);
  });

  test("getOrCreateBalance creates balance on first access", async () => {
    const wallet = await walletService.create({ ownerId: `bal_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    const balance = await walletService.getOrCreateBalance(wallet.id, "GHS", AssetType.FIAT);
    expect(balance.walletId).toBe(wallet.id);
    expect(balance.currency).toBe("GHS");
    expect(balance.available).toBe("0");
    expect(balance.assetType).toBe(AssetType.FIAT);
  });

  test("getOrCreateBalance is idempotent", async () => {
    const wallet = await walletService.create({ ownerId: `idem_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    const b1 = await walletService.getOrCreateBalance(wallet.id, "USD");
    const b2 = await walletService.getOrCreateBalance(wallet.id, "USD");
    expect(b1.id).toBe(b2.id);
  });

  test("credit increases available balance", async () => {
    const wallet = await walletService.create({ ownerId: `cred_${Date.now()}`, ownerType: WalletOwnerType.MERCHANT });
    const ref = `test_credit_${Date.now()}`;
    const balance = await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "1000", reference: ref });
    expect(balance.available).toBe("1000");
  });

  test("debit decreases available balance", async () => {
    const wallet = await walletService.create({ ownerId: `deb_${Date.now()}`, ownerType: WalletOwnerType.MERCHANT });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "1000", reference: `cred_${Date.now()}` });
    const balance = await walletService.debit({ walletId: wallet.id, currency: "GHS", amount: "300", reference: `deb_${Date.now()}` });
    expect(balance.available).toBe("700");
  });

  test("debit rejects insufficient balance", async () => {
    const wallet = await walletService.create({ ownerId: `ins_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "100", reference: `ins_cred_${Date.now()}` });
    await expect(walletService.debit({ walletId: wallet.id, currency: "GHS", amount: "500", reference: `ins_deb_${Date.now()}` })).rejects.toThrow("Insufficient");
  });

  test("lock moves available to locked", async () => {
    const wallet = await walletService.create({ ownerId: `lock_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "1000", reference: `lock_cred_${Date.now()}` });
    const locked = await walletService.lock(wallet.id, "GHS", "400");
    expect(locked.available).toBe("600");
    expect(locked.locked).toBe("400");
  });

  test("unlock moves locked back to available", async () => {
    const wallet = await walletService.create({ ownerId: `unl_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "1000", reference: `unl_cred_${Date.now()}` });
    await walletService.lock(wallet.id, "GHS", "400");
    const unlocked = await walletService.unlock(wallet.id, "GHS", "400");
    expect(unlocked.available).toBe("1000");
    expect(unlocked.locked).toBe("0");
  });

  test("credit with sourceWalletId does internal transfer", async () => {
    const sender = await walletService.create({ ownerId: `snd_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    const recipient = await walletService.create({ ownerId: `rcp_${Date.now()}`, ownerType: WalletOwnerType.MERCHANT });
    await walletService.credit({ walletId: sender.id, currency: "GHS", amount: "1000", reference: `xfer_cred_${Date.now()}` });
    const recipientBalance = await walletService.credit({
      walletId: recipient.id, currency: "GHS", amount: "300", reference: `xfer_${Date.now()}`, sourceWalletId: sender.id,
    });
    expect(recipientBalance.available).toBe("300");
    const senderBalance = await walletService.getBalances(sender.id);
    const ghs = senderBalance.find((b) => b.currency === "GHS");
    expect(ghs!.available).toBe("700");
  });

  test("getTransactions returns wallet history", async () => {
    const wallet = await walletService.create({ ownerId: `txn_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "100", reference: `hist_1_${Date.now()}` });
    await walletService.credit({ walletId: wallet.id, currency: "GHS", amount: "200", reference: `hist_2_${Date.now()}` });
    const txns = await walletService.getTransactions(wallet.id);
    expect(txns.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Twin Token Service", () => {
  test("initialize creates all 5 twin tokens", async () => {
    await twinTokenService.initialize();
    const tokens = await twinTokenService.list();
    const codes = tokens.map((t) => t.code);
    expect(codes).toContain("tGHS");
    expect(codes).toContain("tNGN");
    expect(codes).toContain("tKES");
    expect(codes).toContain("tUSD");
    expect(codes).toContain("tEUR");
  });

  test("getByFiat returns correct token", async () => {
    const token = await twinTokenService.getByFiat("GHS");
    expect(token!.code).toBe("tGHS");
    expect(token!.fiatBacking).toBe("GHS");
  });

  test("mint increases circulating supply", async () => {
    const wallet = await walletService.create({ ownerId: `mint_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    const before = await twinTokenService.getByCode("tGHS");
    const result = await twinTokenService.mint({
      tokenCode: "tGHS", amount: "500", walletId: wallet.id, reference: `mint_${Date.now()}`,
    });
    const after = await twinTokenService.getByCode("tGHS");
    expect(Number(after!.circulatingSupply)).toBeGreaterThan(Number(before!.circulatingSupply));
    expect(result.newSupply).toBeTruthy();
  });

  test("burn decreases circulating supply", async () => {
    const wallet = await walletService.create({ ownerId: `burn_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await twinTokenService.mint({ tokenCode: "tGHS", amount: "1000", walletId: wallet.id, reference: `burn_mint_${Date.now()}` });
    const before = await twinTokenService.getByCode("tGHS");
    await twinTokenService.burn({ tokenCode: "tGHS", amount: "300", walletId: wallet.id, reference: `burn_${Date.now()}` });
    const after = await twinTokenService.getByCode("tGHS");
    expect(Number(after!.circulatingSupply)).toBeLessThan(Number(before!.circulatingSupply));
  });

  test("deposit mints equivalent twin tokens", async () => {
    const wallet = await walletService.create({ ownerId: `dep_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    const result = await twinTokenService.deposit({
      walletId: wallet.id, fiatCurrency: "NGN", amount: "5000", reference: `dep_${Date.now()}`,
    });
    expect(result.tokenCode).toBe("tNGN");
    const balances = await walletService.getBalances(wallet.id);
    const ngn = balances.find((b) => b.currency === "tNGN");
    expect(ngn!.available).toBe("5000");
  });

  test("withdraw burns twin tokens", async () => {
    const wallet = await walletService.create({ ownerId: `wd_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await twinTokenService.deposit({ walletId: wallet.id, fiatCurrency: "USD", amount: "200", reference: `wd_dep_${Date.now()}` });
    await twinTokenService.withdraw({ walletId: wallet.id, fiatCurrency: "USD", amount: "50", reference: `wd_${Date.now()}` });
    const balances = await walletService.getBalances(wallet.id);
    const usd = balances.find((b) => b.currency === "tUSD");
    expect(usd!.available).toBe("150");
  });

  test("mint rejects unknown token", async () => {
    const wallet = await walletService.create({ ownerId: `unk_${Date.now()}`, ownerType: WalletOwnerType.CUSTOMER });
    await expect(twinTokenService.mint({
      tokenCode: "tXYZ", amount: "100", walletId: wallet.id, reference: `unk_${Date.now()}`,
    })).rejects.toThrow("Twin token not found");
  });

  test("getSupplyStats returns all tokens with supply info", async () => {
    const stats = await twinTokenService.getSupplyStats();
    expect(stats.length).toBe(5);
    stats.forEach((s) => {
      expect(s).toHaveProperty("code");
      expect(s).toHaveProperty("totalSupply");
      expect(s).toHaveProperty("circulatingSupply");
      expect(s).toHaveProperty("burned");
    });
  });
});
