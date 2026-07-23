import { describe, test, expect } from "bun:test";
import { blockchainService } from "../../src/lib/core/blockchain/blockchain-service";
import { StellarSettlementProvider, EthereumSettlementProvider, SolanaSettlementProvider } from "../../src/lib/core/blockchain/providers/blockchain-providers";

describe("Blockchain Service — Extended", () => {
  test("ensureNetwork is idempotent", async () => {
    const id1 = await blockchainService.ensureNetwork("stellar");
    const id2 = await blockchainService.ensureNetwork("stellar");
    expect(id1).toBe(id2);
  });

  test("createWallet with EXTERNAL custody", async () => {
    const wallet = await blockchainService.createWallet({
      network: "stellar", ownerId: `ext_${Date.now()}`, ownerType: "CUSTOMER", custodyType: "EXTERNAL",
    });
    expect(wallet.network).toBe("stellar");
  });

  test("getWallet returns null for non-existent", async () => {
    const wallet = await blockchainService.getWallet("nonexistent_id");
    expect(wallet).toBeNull();
  });

  test("listWallets with network filter", async () => {
    const wallets = await blockchainService.listWallets({ network: "stellar" });
    expect(wallets.every((w) => w.network.name === "stellar")).toBe(true);
  });

  test("mintOnChain with depositIntentId", async () => {
    const result = await blockchainService.mintOnChain({
      tokenCode: "tGHS", amount: "100", recipientAddress: "GDEP_TEST", depositIntentId: "dep_123",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("burnOnChain with withdrawalIntentId", async () => {
    const result = await blockchainService.burnOnChain({
      tokenCode: "tGHS", amount: "50", sourceAddress: "GWD_TEST", withdrawalIntentId: "wd_123",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("createSettlement with paymentIntentId", async () => {
    const result = await blockchainService.createSettlement({
      from: "GPI_SRC", to: "GPI_DST", assetCode: "tGHS", amount: "300", paymentIntentId: "pi_123",
    });
    expect(result.status).toBe("CONFIRMED");
  });

  test("listTransactions filters by status CONFIRMED", async () => {
    const txns = await blockchainService.listTransactions({ status: "CONFIRMED" });
    expect(txns.every((t) => t.status === "CONFIRMED")).toBe(true);
  });

  test("listCollateralLocks filters by status LOCKED", async () => {
    const locks = await blockchainService.listCollateralLocks({ status: "LOCKED" });
    expect(locks.every((l) => l.status === "LOCKED")).toBe(true);
  });

  test("getOnChainAsset returns null for non-existent", async () => {
    const asset = await blockchainService.getOnChainAsset("tNONEXIST");
    expect(asset).toBeNull();
  });

  test("multiple mints accumulate supply", async () => {
    const before = await blockchainService.getOnChainAsset("tGHS");
    await blockchainService.mintOnChain({ tokenCode: "tGHS", amount: "100", recipientAddress: "GACCUM_1" });
    await blockchainService.mintOnChain({ tokenCode: "tGHS", amount: "200", recipientAddress: "GACCUM_2" });
    const after = await blockchainService.getOnChainAsset("tGHS");
    expect(Number(after!.circulatingSupply)).toBeGreaterThanOrEqual(Number(before!.circulatingSupply) + 300);
  });

  test("multiple burns accumulate burned supply", async () => {
    const before = await blockchainService.getOnChainAsset("tGHS");
    await blockchainService.burnOnChain({ tokenCode: "tGHS", amount: "50", sourceAddress: "GBURN_1" });
    await blockchainService.burnOnChain({ tokenCode: "tGHS", amount: "30", sourceAddress: "GBURN_2" });
    const after = await blockchainService.getOnChainAsset("tGHS");
    expect(Number(after!.burnedSupply)).toBeGreaterThanOrEqual(Number(before!.burnedSupply) + 80);
  });
});

describe("Provider Fee Comparison", () => {
  test("Solana is cheapest for large amounts", async () => {
    const sol = new SolanaSettlementProvider();
    const stellar = new StellarSettlementProvider();
    const eth = new EthereumSettlementProvider();
    const solFee = await sol.estimateFee("tUSD", "1000000");
    const stellarFee = await stellar.estimateFee("tUSD", "1000000");
    const ethFee = await eth.estimateFee("tUSD", "1000000");
    expect(Number(solFee.fee)).toBeLessThan(Number(stellarFee.fee));
    expect(Number(solFee.fee)).toBeLessThan(Number(ethFee.fee));
  });

  test("Ethereum is most expensive", async () => {
    const sol = new SolanaSettlementProvider();
    const stellar = new StellarSettlementProvider();
    const eth = new EthereumSettlementProvider();
    const solFee = await sol.estimateFee("tGHS", "10000");
    const stellarFee = await stellar.estimateFee("tGHS", "10000");
    const ethFee = await eth.estimateFee("tGHS", "10000");
    expect(Number(ethFee.fee)).toBeGreaterThan(Number(solFee.fee));
    expect(Number(ethFee.fee)).toBeGreaterThan(Number(stellarFee.fee));
  });

  test("Stellar settlement time is 1 min", async () => {
    const stellar = new StellarSettlementProvider();
    const fee = await stellar.estimateFee("tGHS", "1000");
    expect(fee.estimatedTimeMins).toBe(1);
  });

  test("Ethereum settlement time is 3 mins", async () => {
    const eth = new EthereumSettlementProvider();
    const fee = await eth.estimateFee("tUSD", "1000");
    expect(fee.estimatedTimeMins).toBe(3);
  });

  test("Solana settlement time is 1 min", async () => {
    const sol = new SolanaSettlementProvider();
    const fee = await sol.estimateFee("tUSD", "1000");
    expect(fee.estimatedTimeMins).toBe(1);
  });
});

describe("Provider Collateral Operations", () => {
  test("Stellar lockCollateral with 90% ratio", async () => {
    const provider = new StellarSettlementProvider();
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tUSD", amount: "10000", ratio: 0.9 });
    expect(result.maxCapacity).toBe("9000");
  });

  test("Ethereum lockCollateral with 80% ratio", async () => {
    const provider = new EthereumSettlementProvider();
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tUSD", amount: "10000", ratio: 0.8 });
    expect(result.maxCapacity).toBe("8000");
  });

  test("Solana lockCollateral with 50% ratio", async () => {
    const provider = new SolanaSettlementProvider();
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tUSD", amount: "10000", ratio: 0.5 });
    expect(result.maxCapacity).toBe("5000");
  });

  test("lockCollateral returns contract address", async () => {
    const provider = new StellarSettlementProvider();
    const result = await provider.lockCollateral({ providerId: "test", assetCode: "tGHS", amount: "5000", ratio: 0.9 });
    expect(result.contractAddress).toBeTruthy();
  });

  test("releaseCollateral returns tx hash", async () => {
    const provider = new StellarSettlementProvider();
    const result = await provider.releaseCollateral({ lockTxHash: "test_lock_hash" });
    expect(result.released).toBe(true);
    expect(result.txHash).toBeTruthy();
  });
});

describe("Provider Transfer Operations", () => {
  test("Stellar transferAsset", async () => {
    const provider = new StellarSettlementProvider();
    const result = await provider.transferAsset({ from: "GFROM", to: "GTO", assetCode: "tGHS", amount: "500" });
    expect(result.status).toBe("CONFIRMED");
    expect(result.from).toBe("GFROM");
    expect(result.to).toBe("GTO");
  });

  test("Ethereum transferAsset", async () => {
    const provider = new EthereumSettlementProvider();
    const result = await provider.transferAsset({ from: "0xFROM", to: "0xTO", assetCode: "tUSD", amount: "1000" });
    expect(result.status).toBe("CONFIRMED");
  });

  test("Solana transferAsset", async () => {
    const provider = new SolanaSettlementProvider();
    const result = await provider.transferAsset({ from: "SoFROM", to: "SoTO", assetCode: "tUSD", amount: "200" });
    expect(result.status).toBe("CONFIRMED");
  });
});

describe("Provider Balance Operations", () => {
  test("Stellar getBalance returns XLM", async () => {
    const provider = new StellarSettlementProvider();
    const balance = await provider.getBalance("GBAL");
    expect(balance.balances.some((b) => b.assetCode === "XLM")).toBe(true);
  });

  test("Ethereum getBalance returns ETH", async () => {
    const provider = new EthereumSettlementProvider();
    const balance = await provider.getBalance("0xBAL");
    expect(balance.balances.some((b) => b.assetCode === "ETH")).toBe(true);
  });

  test("Solana getBalance returns SOL", async () => {
    const provider = new SolanaSettlementProvider();
    const balance = await provider.getBalance("SoBAL");
    expect(balance.balances.some((b) => b.assetCode === "SOL")).toBe(true);
  });
});

describe("Provider Transaction Status", () => {
  test("Stellar getTransactionStatus returns confirmed", async () => {
    const provider = new StellarSettlementProvider();
    const result = await provider.getTransactionStatus("test_hash");
    expect(result.status).toBe("CONFIRMED");
  });

  test("Ethereum getTransactionStatus returns confirmed", async () => {
    const provider = new EthereumSettlementProvider();
    const result = await provider.getTransactionStatus("test_hash");
    expect(result.status).toBe("CONFIRMED");
  });

  test("Solana getTransactionStatus returns confirmed", async () => {
    const provider = new SolanaSettlementProvider();
    const result = await provider.getTransactionStatus("test_hash");
    expect(result.status).toBe("CONFIRMED");
  });
});
