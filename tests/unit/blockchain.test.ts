import { describe, test, expect } from "bun:test";
import {
  BlockchainNetwork,
  ALL_BLOCKCHAIN_NETWORKS,
} from "../../src/lib/packages/shared";
import {
  registerBlockchainProvider,
  getBlockchainProvider,
  listRegisteredNetworks,
  StellarProvider,
  EthereumProvider,
} from "../../src/lib/packages/blockchain";

describe("Blockchain Abstraction", () => {
  test("BlockchainNetwork enum has Stellar and Ethereum", () => {
    expect(BlockchainNetwork.STELLAR).toBe("STELLAR");
    expect(BlockchainNetwork.ETHEREUM).toBe("ETHEREUM");
    expect(ALL_BLOCKCHAIN_NETWORKS).toHaveLength(2);
  });

  test("StellarProvider has correct network", () => {
    const provider = new StellarProvider();
    expect(provider.network).toBe(BlockchainNetwork.STELLAR);
  });

  test("EthereumProvider has correct network", () => {
    const provider = new EthereumProvider();
    expect(provider.network).toBe(BlockchainNetwork.ETHEREUM);
  });

  test("StellarProvider stubs throw not-implemented", async () => {
    const provider = new StellarProvider();
    await expect(provider.createSettlement()).rejects.toThrow("not implemented");
    await expect(provider.confirmTransaction()).rejects.toThrow("not implemented");
    await expect(provider.getStatus()).rejects.toThrow("not implemented");
  });

  test("EthereumProvider stubs throw not-implemented", async () => {
    const provider = new EthereumProvider();
    await expect(provider.createSettlement()).rejects.toThrow("not implemented");
  });

  test("registry stores and retrieves providers", () => {
    const provider = new StellarProvider();
    registerBlockchainProvider(provider);
    expect(getBlockchainProvider(BlockchainNetwork.STELLAR)).toBe(provider);
    expect(listRegisteredNetworks()).toContain(BlockchainNetwork.STELLAR);
  });

  test("registry throws for unregistered network", () => {
    expect(() => getBlockchainProvider(BlockchainNetwork.ETHEREUM)).toThrow();
  });
});
