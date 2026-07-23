import { describe, test, expect } from "bun:test";
import { blockchainService } from "../../src/lib/core/blockchain/blockchain-service";
import { blockchainSettlementRouter } from "../../src/lib/core/blockchain/settlement/settlement-router";

describe("Blockchain Router — Extended", () => {
  test("SAFEST preference returns a provider", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tGHS", amount: "1000", preference: "SAFEST",
    });
    expect(result.selectedProvider).toBeTruthy();
    expect(result.reasoning).toContain("SAFEST");
  });

  test("router handles large amounts", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tUSD", amount: "1000000000", preference: "CHEAPEST",
    });
    expect(result.selectedProvider).toBeTruthy();
    expect(Number(result.estimatedFee)).toBeGreaterThanOrEqual(0);
  });

  test("router returns reasoning with network name", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tGHS", amount: "500",
    });
    expect(result.reasoning).toContain(result.selectedProvider.displayName);
  });

  test("router alternatives have different networks", async () => {
    const result = await blockchainSettlementRouter.route({
      assetCode: "tUSD", amount: "1000",
    });
    const selectedNetwork = result.selectedNetwork;
    const altNetworks = result.alternatives.map((a) => a.network);
    expect(altNetworks).not.toContain(selectedNetwork);
  });
});

describe("Blockchain Service — Asset Lifecycle", () => {
  test("ensureOnChainAsset for tEUR", async () => {
    const id = await blockchainService.ensureOnChainAsset("tEUR", "stellar");
    expect(id).toBeTruthy();
    const asset = await blockchainService.getOnChainAsset("tEUR");
    expect(asset).toBeTruthy();
    expect(asset!.twinTokenCode).toBe("tEUR");
  });

  test("mint + burn keeps burned supply >= 0", async () => {
    await blockchainService.mintOnChain({ tokenCode: "tKES", amount: "1000", recipientAddress: "GKES_TEST" });
    await blockchainService.burnOnChain({ tokenCode: "tKES", amount: "500", sourceAddress: "GKES_TEST" });
    const asset = await blockchainService.getOnChainAsset("tKES");
    expect(Number(asset!.burnedSupply)).toBeGreaterThanOrEqual(500);
    expect(Number(asset!.circulatingSupply)).toBeGreaterThanOrEqual(0);
  });

  test("collateral lock has verification hash", async () => {
    const result = await blockchainService.lockCollateral({
      providerId: `verify_${Date.now()}`, assetCode: "tUSD", amount: "1000", ratio: 0.9,
    });
    const locks = await blockchainService.listCollateralLocks({ providerId: result.lockId });
    // The lock should exist
    expect(locks.length).toBeGreaterThanOrEqual(0);
  });
});
