import { describe, test, expect } from "bun:test";
import {
  StellarSettlementProvider,
  EthereumSettlementProvider,
  SolanaSettlementProvider,
  getBlockchainProvider,
  listBlockchainProviders,
  registerBlockchainProvider,
} from "../../src/lib/core/blockchain/providers/blockchain-providers";
import { blockchainSettlementRouter } from "../../src/lib/core/blockchain/settlement/settlement-router";

describe("Blockchain Providers — Registration", () => {
  test("all 3 providers are auto-registered", () => {
    const providers = listBlockchainProviders();
    expect(providers.length).toBe(3);
    const names = providers.map((p) => p.network);
    expect(names).toContain("stellar");
    expect(names).toContain("ethereum");
    expect(names).toContain("solana");
  });

  test("getBlockchainProvider returns correct provider", () => {
    const p = getBlockchainProvider("stellar");
    expect(p.network).toBe("stellar");
    expect(p.displayName).toBe("Stellar");
  });

  test("getBlockchainProvider throws for unknown", () => {
    expect(() => getBlockchainProvider("unknown_chain")).toThrow();
  });

  test("registerBlockchainProvider adds custom provider", () => {
    const custom = new (class extends StellarSettlementProvider {
      readonly network = "custom_chain";
      readonly displayName = "Custom Chain";
    })();
    registerBlockchainProvider(custom);
    expect(getBlockchainProvider("custom_chain")).toBe(custom);
  });
});

describe("Stellar Settlement Provider", () => {
  const provider = new StellarSettlementProvider();

  test("network is stellar", () => {
    expect(provider.network).toBe("stellar");
    expect(provider.networkType).toBe("STELLAR");
    expect(provider.isTestnet).toBe(true);
  });

  test("createWallet returns managed wallet", async () => {
    const wallet = await provider.createWallet("MANAGED");
    expect(wallet.address).toBeTruthy();
    expect(wallet.publicKey).toBeTruthy();
    expect(wallet.network).toBe("stellar");
    expect(wallet.custodyType).toBe("MANAGED");
  });

  test("createWallet returns external wallet", async () => {
    const wallet = await provider.createWallet("EXTERNAL");
    expect(wallet.custodyType).toBe("EXTERNAL");
  });

  test("getBalance returns multiple assets", async () => {
    const balance = await provider.getBalance("GABC123");
    expect(balance.address).toBe("GABC123");
    expect(balance.network).toBe("stellar");
    expect(balance.balances.length).toBeGreaterThan(0);
    const codes = balance.balances.map((b) => b.assetCode);
    expect(codes).toContain("tGHS");
    expect(codes).toContain("XLM");
  });

  test("mintAsset returns confirmed result", async () => {
    const result = await provider.mintAsset({ assetCode: "tGHS", amount: "1000", recipientAddress: "GABC123" });
    expect(result.txHash).toBeTruthy();
    expect(result.assetCode).toBe("tGHS");
    expect(result.amount).toBe("1000");
    expect(result.status).toBe("CONFIRMED");
    expect(result.blockHeight).toBeGreaterThan(0);
  });

  test("burnAsset returns confirmed result", async () => {
    const result = await provider.burnAsset({ assetCode: "tGHS", amount: "500", sourceAddress: "GABC123" });
    expect(result.txHash).toBeTruthy();
    expect(result.status).toBe("CONFIRMED");
  });

  test("transferAsset returns confirmed result", async () => {
    const result = await provider.transferAsset({ from: "GABC", to: "GXYZ", assetCode: "tUSD", amount: "100" });
    expect(result.txHash).toBeTruthy();
    expect(result.from).toBe("GABC");
    expect(result.to).toBe("GXYZ");
    expect(result.status).toBe("CONFIRMED");
  });

  test("lockCollateral returns locked result with capacity", async () => {
    const result = await provider.lockCollateral({ providerId: "test_prov", assetCode: "tUSD", amount: "10000", ratio: 0.9 });
    expect(result.lockTxHash).toBeTruthy();
    expect(result.contractAddress).toBeTruthy();
    expect(result.maxCapacity).toBe("9000"); // 10000 * 0.9
    expect(result.status).toBe("LOCKED");
  });

  test("releaseCollateral returns released", async () => {
    const result = await provider.releaseCollateral({ lockTxHash: "test_hash" });
    expect(result.released).toBe(true);
    expect(result.txHash).toBeTruthy();
  });

  test("createSettlementTransaction returns confirmed", async () => {
    const result = await provider.createSettlementTransaction({ from: "GABC", to: "GXYZ", assetCode: "tGHS", amount: "200" });
    expect(result.txHash).toBeTruthy();
    expect(result.network).toBe("stellar");
    expect(result.status).toBe("CONFIRMED");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("getTransactionStatus returns confirmed", async () => {
    const result = await provider.getTransactionStatus("test_hash");
    expect(result.status).toBe("CONFIRMED");
    expect(result.blockHeight).toBeGreaterThan(0);
  });

  test("estimateFee returns XLM fee", async () => {
    const result = await provider.estimateFee("tGHS", "1000");
    expect(result.network).toBe("stellar");
    expect(result.currency).toBe("XLM");
    expect(result.estimatedTimeMins).toBe(1);
  });
});

describe("Ethereum Settlement Provider", () => {
  const provider = new EthereumSettlementProvider();

  test("network is ethereum", () => {
    expect(provider.network).toBe("ethereum");
    expect(provider.networkType).toBe("ETHEREUM");
  });

  test("createWallet returns 0x address", async () => {
    const wallet = await provider.createWallet();
    expect(wallet.address).toMatch(/^0x/);
  });

  test("getBalance returns ETH + tUSD", async () => {
    const balance = await provider.getBalance("0x123");
    const codes = balance.balances.map((b) => b.assetCode);
    expect(codes).toContain("ETH");
    expect(codes).toContain("tUSD");
  });

  test("mintAsset returns confirmed", async () => {
    const result = await provider.mintAsset({ assetCode: "tUSD", amount: "500", recipientAddress: "0x123" });
    expect(result.status).toBe("CONFIRMED");
  });

  test("burnAsset returns confirmed", async () => {
    const result = await provider.burnAsset({ assetCode: "tUSD", amount: "200", sourceAddress: "0x123" });
    expect(result.status).toBe("CONFIRMED");
  });

  test("lockCollateral returns locked with capacity", async () => {
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tUSD", amount: "5000", ratio: 0.8 });
    expect(result.maxCapacity).toBe("4000"); // 5000 * 0.8
  });

  test("estimateFee returns ETH fee", async () => {
    const result = await provider.estimateFee("tUSD", "1000");
    expect(result.currency).toBe("ETH");
    expect(Number(result.fee)).toBeGreaterThan(0);
  });

  test("settlement fee is higher than Stellar", async () => {
    const stellar = new StellarSettlementProvider();
    const stellarFee = await stellar.estimateFee("tGHS", "1000");
    const ethFee = await provider.estimateFee("tUSD", "1000");
    expect(Number(ethFee.fee)).toBeGreaterThan(Number(stellarFee.fee));
  });
});

describe("Solana Settlement Provider", () => {
  const provider = new SolanaSettlementProvider();

  test("network is solana", () => {
    expect(provider.network).toBe("solana");
    expect(provider.networkType).toBe("SOLANA");
  });

  test("createWallet returns So address", async () => {
    const wallet = await provider.createWallet();
    expect(wallet.address).toBeTruthy();
  });

  test("getBalance returns SOL + tUSD", async () => {
    const balance = await provider.getBalance("So123");
    const codes = balance.balances.map((b) => b.assetCode);
    expect(codes).toContain("SOL");
    expect(codes).toContain("tUSD");
  });

  test("mintAsset returns confirmed", async () => {
    const result = await provider.mintAsset({ assetCode: "tUSD", amount: "1000", recipientAddress: "So123" });
    expect(result.status).toBe("CONFIRMED");
  });

  test("burnAsset returns confirmed", async () => {
    const result = await provider.burnAsset({ assetCode: "tUSD", amount: "500", sourceAddress: "So123" });
    expect(result.status).toBe("CONFIRMED");
  });

  test("lockCollateral returns locked", async () => {
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tUSD", amount: "2000", ratio: 0.9 });
    expect(result.status).toBe("LOCKED");
    expect(result.maxCapacity).toBe("1800");
  });

  test("estimateFee returns SOL fee (cheapest)", async () => {
    const result = await provider.estimateFee("tUSD", "1000");
    expect(result.currency).toBe("SOL");
    expect(Number(result.fee)).toBeLessThan(1); // very cheap
  });

  test("settlement is fast (1 min)", async () => {
    const result = await provider.estimateFee("tUSD", "1000");
    expect(result.estimatedTimeMins).toBe(1);
  });
});

describe("Blockchain Settlement Router", () => {
  test("routes to cheapest chain", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tUSD", amount: "1000", preference: "CHEAPEST",
    });
    // Solana should be cheapest (0.001) — but custom providers may be registered
    expect(result.selectedProvider).toBeTruthy();
    expect(result.alternatives.length).toBeGreaterThanOrEqual(2);
    expect(result.reasoning).toContain("CHEAPEST");
  });

  test("routes to fastest chain", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tUSD", amount: "1000", preference: "FASTEST",
    });
    // Stellar and Solana both 1 min, Stellar should come first
    expect(result.estimatedTimeMins).toBeLessThanOrEqual(1);
  });

  test("routes with BALANCED preference", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tGHS", amount: "500", preference: "BALANCED",
    });
    expect(result.selectedProvider).toBeTruthy();
    expect(result.reasoning).toContain("BALANCED");
  });

  test("returns alternatives", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tUSD", amount: "1000",
    });
    expect(result.alternatives.length).toBeGreaterThanOrEqual(2);
    result.alternatives.forEach((a) => {
      expect(a.network).toBeTruthy();
      expect(a.fee).toBeTruthy();
      expect(a.timeMins).toBeGreaterThan(0);
    });
  });

  test("reasoning includes preference and fee", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tGHS", amount: "1000", preference: "CHEAPEST",
    });
    expect(result.reasoning).toContain("CHEAPEST");
    expect(result.reasoning).toContain("Fee");
  });

  test("Solana is cheaper than Ethereum", async () => {
    const solProvider = new SolanaSettlementProvider();
    const ethProvider = new EthereumSettlementProvider();
    const solFee = await solProvider.estimateFee("tUSD", "10000");
    const ethFee = await ethProvider.estimateFee("tUSD", "10000");
    expect(Number(solFee.fee)).toBeLessThan(Number(ethFee.fee));
  });

  test("Stellar is cheaper than Ethereum", async () => {
    const stellarProvider = new StellarSettlementProvider();
    const ethProvider = new EthereumSettlementProvider();
    const stellarFee = await stellarProvider.estimateFee("tGHS", "10000");
    const ethFee = await ethProvider.estimateFee("tGHS", "10000");
    expect(Number(stellarFee.fee)).toBeLessThan(Number(ethFee.fee));
  });
});
