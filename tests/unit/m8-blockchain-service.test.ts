import { describe, test, expect } from "bun:test";
import { blockchainService } from "../../src/lib/core/blockchain/blockchain-service";

const TEST_OWNER = `blockchain_test_${Date.now()}`;

describe("Blockchain Service — Wallet Management", () => {
  test("createWallet creates a managed Stellar wallet", async () => {
    const wallet = await blockchainService.createWallet({
      network: "stellar", ownerId: `${TEST_OWNER}_1`, ownerType: "CUSTOMER", custodyType: "MANAGED",
    });
    expect(wallet.id).toBeTruthy();
    expect(wallet.address).toBeTruthy();
    expect(wallet.network).toBe("stellar");
  });

  test("createWallet creates an Ethereum wallet", async () => {
    const wallet = await blockchainService.createWallet({
      network: "ethereum", ownerId: `${TEST_OWNER}_2`, ownerType: "MERCHANT",
    });
    expect(wallet.network).toBe("ethereum");
  });

  test("createWallet creates a Solana wallet", async () => {
    const wallet = await blockchainService.createWallet({
      network: "solana", ownerId: `${TEST_OWNER}_3`, ownerType: "RESERVE",
    });
    expect(wallet.network).toBe("solana");
  });

  test("getWallet returns wallet with network", async () => {
    const created = await blockchainService.createWallet({ network: "stellar", ownerId: `${TEST_OWNER}_4`, ownerType: "CUSTOMER" });
    const wallet = await blockchainService.getWallet(created.id);
    expect(wallet!.id).toBe(created.id);
    expect(wallet!.network.name).toBe("stellar");
  });

  test("getWalletByAddress returns wallet", async () => {
    const created = await blockchainService.createWallet({ network: "stellar", ownerId: `${TEST_OWNER}_5`, ownerType: "CUSTOMER" });
    const wallet = await blockchainService.getWalletByAddress(created.address);
    expect(wallet!.id).toBe(created.id);
  });

  test("listWallets filters by ownerId", async () => {
    const ownerId = `${TEST_OWNER}_6`;
    await blockchainService.createWallet({ network: "stellar", ownerId, ownerType: "CUSTOMER" });
    const wallets = await blockchainService.listWallets({ ownerId });
    expect(wallets.length).toBeGreaterThan(0);
    expect(wallets.every((w) => w.ownerId === ownerId)).toBe(true);
  });

  test("getBalance returns wallet balance", async () => {
    const wallet = await blockchainService.createWallet({ network: "stellar", ownerId: `${TEST_OWNER}_7`, ownerType: "CUSTOMER" });
    const balance = await blockchainService.getBalance(wallet.id);
    expect(balance.address).toBe(wallet.address);
    expect(balance.balances.length).toBeGreaterThan(0);
  });
});

describe("Blockchain Service — Token Mint/Burn", () => {
  test("mintOnChain creates issuance + transaction", async () => {
    const result = await blockchainService.mintOnChain({
      tokenCode: "tGHS", amount: "1000", recipientAddress: "GTEST_MINT_001",
    });
    expect(result.txHash).toBeTruthy();
    expect(result.status).toBe("CONFIRMED");
    expect(result.blockHeight).toBeGreaterThan(0);
  });

  test("mintOnChain updates supply", async () => {
    const before = await blockchainService.getOnChainAsset("tGHS");
    await blockchainService.mintOnChain({ tokenCode: "tGHS", amount: "500", recipientAddress: "GTEST_SUPPLY" });
    const after = await blockchainService.getOnChainAsset("tGHS");
    expect(Number(after!.circulatingSupply)).toBeGreaterThan(Number(before!.circulatingSupply));
  });

  test("mintOnChain on Ethereum network", async () => {
    const result = await blockchainService.mintOnChain({
      tokenCode: "tUSD", amount: "1000", recipientAddress: "0xTEST", network: "ethereum",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("burnOnChain creates burn + transaction", async () => {
    const result = await blockchainService.burnOnChain({
      tokenCode: "tGHS", amount: "500", sourceAddress: "GTEST_BURN_001",
    });
    expect(result.txHash).toBeTruthy();
    expect(result.status).toBe("CONFIRMED");
  });

  test("burnOnChain updates supply (decreases circulating, increases burned)", async () => {
    const before = await blockchainService.getOnChainAsset("tGHS");
    await blockchainService.burnOnChain({ tokenCode: "tGHS", amount: "100", sourceAddress: "GTEST_BURN_SUPPLY" });
    const after = await blockchainService.getOnChainAsset("tGHS");
    expect(Number(after!.circulatingSupply)).toBeLessThan(Number(before!.circulatingSupply));
    expect(Number(after!.burnedSupply)).toBeGreaterThan(Number(before!.burnedSupply));
  });

  test("ensureOnChainAsset creates asset if not exists", async () => {
    const assetId = await blockchainService.ensureOnChainAsset("tKES", "stellar");
    expect(assetId).toBeTruthy();
    // Second call returns same ID (idempotent)
    const assetId2 = await blockchainService.ensureOnChainAsset("tKES", "stellar");
    expect(assetId2).toBe(assetId);
  });
});

describe("Blockchain Service — Collateral Lock", () => {
  test("lockCollateral creates lock with capacity", async () => {
    const result = await blockchainService.lockCollateral({
      providerId: `lock_test_${Date.now()}`, assetCode: "tUSD", amount: "10000", ratio: 0.9,
    });
    expect(result.lockId).toBeTruthy();
    expect(result.lockTxHash).toBeTruthy();
    expect(result.contractAddress).toBeTruthy();
    expect(result.maxCapacity).toBe("9000");
  });

  test("lockCollateral with different ratio", async () => {
    const result = await blockchainService.lockCollateral({
      providerId: `lock_ratio_${Date.now()}`, assetCode: "tGHS", amount: "5000", ratio: 0.7,
    });
    expect(result.maxCapacity).toBe("3500"); // 5000 * 0.7
  });

  test("lockCollateral on Ethereum", async () => {
    const result = await blockchainService.lockCollateral({
      providerId: `lock_eth_${Date.now()}`, assetCode: "tUSD", amount: "20000", ratio: 0.8, network: "ethereum",
    });
    expect(result.lockTxHash).toBeTruthy();
    expect(result.maxCapacity).toBe("16000");
  });

  test("listCollateralLocks returns locks", async () => {
    const locks = await blockchainService.listCollateralLocks();
    expect(locks.length).toBeGreaterThan(0);
  });
});

describe("Blockchain Service — Settlement", () => {
  test("createSettlement creates + confirms", async () => {
    const result = await blockchainService.createSettlement({
      from: "GABC", to: "GXYZ", assetCode: "tGHS", amount: "200",
    });
    expect(result.settlementId).toBeTruthy();
    expect(result.txHash).toBeTruthy();
    expect(result.status).toBe("CONFIRMED");
  });

  test("createSettlement on Ethereum", async () => {
    const result = await blockchainService.createSettlement({
      from: "0xABC", to: "0xXYZ", assetCode: "tUSD", amount: "500", network: "ethereum",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("createSettlement on Solana", async () => {
    const result = await blockchainService.createSettlement({
      from: "SoABC", to: "SoXYZ", assetCode: "tUSD", amount: "1000", network: "solana",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("createSettlement with paymentIntentId", async () => {
    const result = await blockchainService.createSettlement({
      from: "GABC", to: "GXYZ", assetCode: "tGHS", amount: "100", paymentIntentId: "pi_test_123",
    });
    expect(result.settlementId).toBeTruthy();
  });
});

describe("Blockchain Service — Queries", () => {
  test("getTransaction returns transaction by hash", async () => {
    const mint = await blockchainService.mintOnChain({ tokenCode: "tGHS", amount: "100", recipientAddress: "GTEST_Q" });
    const txn = await blockchainService.getTransaction(mint.txHash);
    expect(txn).toBeTruthy();
    expect(txn!.txHash).toBe(mint.txHash);
    expect(txn!.type).toBe("MINT");
  });

  test("listTransactions returns transactions", async () => {
    const txns = await blockchainService.listTransactions();
    expect(txns.length).toBeGreaterThan(0);
  });

  test("listTransactions filters by type MINT", async () => {
    const txns = await blockchainService.listTransactions({ type: "MINT" });
    expect(txns.every((t) => t.type === "MINT")).toBe(true);
  });

  test("getOnChainAsset returns asset with issuances", async () => {
    const asset = await blockchainService.getOnChainAsset("tGHS");
    expect(asset).toBeTruthy();
    expect(asset!.twinTokenCode).toBe("tGHS");
    expect(asset!.issuances).toBeDefined();
  });

  test("listOnChainAssets returns all assets", async () => {
    const assets = await blockchainService.listOnChainAssets();
    expect(assets.length).toBeGreaterThan(0);
  });

  test("listNetworks returns active networks", async () => {
    const networks = await blockchainService.listNetworks();
    expect(networks.length).toBeGreaterThanOrEqual(3);
    const names = networks.map((n) => n.name);
    expect(names).toContain("stellar");
    expect(names).toContain("ethereum");
    expect(names).toContain("solana");
  });

  test("getStats returns overview", async () => {
    const stats = await blockchainService.getStats();
    expect(stats.networks).toBeGreaterThanOrEqual(3);
    expect(stats.wallets).toBeGreaterThan(0);
    expect(stats.transactions).toBeGreaterThan(0);
    expect(stats.assets).toBeGreaterThan(0);
    expect(stats).toHaveProperty("collateralLocks");
    expect(stats).toHaveProperty("settlements");
    expect(stats).toHaveProperty("totalMinted");
  });
});
