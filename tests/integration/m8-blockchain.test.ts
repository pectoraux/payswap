import { describe, test, expect } from "bun:test";

const BASE = "http://localhost:3000/api/v1";
const KEY = "psk_test_751f5abee9c040e0c7438eb8ad5fbea1d7ee5d83e7f35621";
const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

describe("M8: Blockchain API", () => {
  test("GET /blockchain?stats=true returns overview", async () => {
    const res = await fetch(`${BASE}/blockchain?stats=true`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.networks).toBeGreaterThanOrEqual(3);
    expect(body.data).toHaveProperty("wallets");
    expect(body.data).toHaveProperty("transactions");
    expect(body.data).toHaveProperty("assets");
  });

  test("GET /blockchain returns networks + providers", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.networks.length).toBeGreaterThanOrEqual(3);
    expect(body.data.providers.length).toBeGreaterThanOrEqual(3);
  });

  test("requires authentication", async () => {
    const res = await fetch(`${BASE}/blockchain`);
    expect(res.status).toBe(401);
  });
});

describe("M8: Blockchain Wallets API", () => {
  test("POST /blockchain/wallets creates a Stellar wallet", async () => {
    const res = await fetch(`${BASE}/blockchain/wallets`, {
      method: "POST", headers,
      body: JSON.stringify({ network: "stellar", ownerId: `api_wallet_${Date.now()}`, ownerType: "CUSTOMER" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.address).toBeTruthy();
    expect(body.data.network).toBe("stellar");
  });

  test("POST /blockchain/wallets creates an Ethereum wallet", async () => {
    const res = await fetch(`${BASE}/blockchain/wallets`, {
      method: "POST", headers,
      body: JSON.stringify({ network: "ethereum", ownerId: `api_eth_${Date.now()}`, ownerType: "MERCHANT" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.network).toBe("ethereum");
  });

  test("GET /blockchain/wallets lists wallets", async () => {
    const res = await fetch(`${BASE}/blockchain/wallets`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /blockchain/wallets filters by ownerId", async () => {
    const ownerId = `filter_${Date.now()}`;
    await fetch(`${BASE}/blockchain/wallets`, { method: "POST", headers, body: JSON.stringify({ network: "stellar", ownerId, ownerType: "CUSTOMER" }) });
    const res = await fetch(`${BASE}/blockchain/wallets?ownerId=${ownerId}`, { headers });
    const body = await res.json();
    expect(body.data.every((w: { ownerId: string }) => w.ownerId === ownerId)).toBe(true);
  });

  test("GET /blockchain/wallets/:id returns wallet + balance", async () => {
    const create = await (await fetch(`${BASE}/blockchain/wallets`, {
      method: "POST", headers,
      body: JSON.stringify({ network: "stellar", ownerId: `balance_${Date.now()}`, ownerType: "CUSTOMER" }),
    })).json();
    const res = await fetch(`${BASE}/blockchain/wallets/${create.data.id}`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.wallet.id).toBe(create.data.id);
    expect(body.data.balance.balances.length).toBeGreaterThan(0);
  });
});

describe("M8: Token Mint/Burn API", () => {
  test("POST /tokens/mint mints tGHS on Stellar", async () => {
    const res = await fetch(`${BASE}/tokens/mint`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tGHS", amount: "1000", recipientAddress: "GAPI_TEST_MINT" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.txHash).toBeTruthy();
    expect(body.data.status).toBe("CONFIRMED");
  });

  test("POST /tokens/mint mints tUSD on Ethereum", async () => {
    const res = await fetch(`${BASE}/tokens/mint`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tUSD", amount: "500", recipientAddress: "0xTEST", network: "ethereum" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CONFIRMED");
  });

  test("POST /tokens/burn burns tGHS", async () => {
    const res = await fetch(`${BASE}/tokens/burn`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tGHS", amount: "500", sourceAddress: "GAPI_TEST_BURN" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.txHash).toBeTruthy();
    expect(body.data.status).toBe("CONFIRMED");
  });

  test("POST /tokens/burn burns tUSD on Solana", async () => {
    const res = await fetch(`${BASE}/tokens/burn`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tUSD", amount: "200", sourceAddress: "SoTEST", network: "solana" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("CONFIRMED");
  });
});

describe("M8: Blockchain Collateral API", () => {
  test("POST /blockchain/collateral locks collateral", async () => {
    const res = await fetch(`${BASE}/blockchain/collateral`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `api_lock_${Date.now()}`, assetCode: "tUSD", amount: "10000", ratio: 0.9 }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.lockTxHash).toBeTruthy();
    expect(body.data.maxCapacity).toBe("9000");
  });

  test("POST /blockchain/collateral with custom ratio", async () => {
    const res = await fetch(`${BASE}/blockchain/collateral`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `api_ratio_${Date.now()}`, assetCode: "tGHS", amount: "5000", ratio: 0.7 }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.maxCapacity).toBe("3500");
  });

  test("POST /blockchain/collateral on Ethereum", async () => {
    const res = await fetch(`${BASE}/blockchain/collateral`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `api_eth_lock_${Date.now()}`, assetCode: "tUSD", amount: "20000", ratio: 0.8, network: "ethereum" }),
    });
    expect(res.status).toBe(201);
  });
});

describe("M8: Blockchain Settlements API", () => {
  test("POST /blockchain/settlements creates settlement on Stellar", async () => {
    const res = await fetch(`${BASE}/blockchain/settlements`, {
      method: "POST", headers,
      body: JSON.stringify({ from: "GABC", to: "GXYZ", assetCode: "tGHS", amount: "200" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.txHash).toBeTruthy();
    expect(body.data.status).toBe("CONFIRMED");
  });

  test("POST /blockchain/settlements on Solana", async () => {
    const res = await fetch(`${BASE}/blockchain/settlements`, {
      method: "POST", headers,
      body: JSON.stringify({ from: "SoABC", to: "SoXYZ", assetCode: "tUSD", amount: "1000", network: "solana" }),
    });
    expect(res.status).toBe(201);
  });
});

describe("M8: Blockchain Transactions + Assets API", () => {
  test("GET /blockchain/transactions lists transactions", async () => {
    const res = await fetch(`${BASE}/blockchain/transactions`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
  });

  test("GET /blockchain/transactions?type=MINT filters by type", async () => {
    const res = await fetch(`${BASE}/blockchain/transactions?type=MINT`, { headers });
    const body = await res.json();
    expect(body.data.every((t: { type: string }) => t.type === "MINT")).toBe(true);
  });

  test("GET /blockchain/transactions/:id returns transaction", async () => {
    const list = await (await fetch(`${BASE}/blockchain/transactions`, { headers })).json();
    if (list.data.length > 0) {
      const txHash = list.data[0].txHash;
      const res = await fetch(`${BASE}/blockchain/transactions/${txHash}`, { headers });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.txHash).toBe(txHash);
    }
  });

  test("GET /blockchain/assets lists on-chain assets", async () => {
    const res = await fetch(`${BASE}/blockchain/assets`, { headers });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.length).toBeGreaterThan(0);
    const codes = body.data.map((a: { twinTokenCode: string }) => a.twinTokenCode);
    expect(codes).toContain("tGHS");
    expect(codes).toContain("tNGN");
    expect(codes).toContain("tUSD");
  });
});

describe("M8: Full Lifecycle Integration", () => {
  test("mint → settlement → burn lifecycle", async () => {
    // 1. Mint
    const mint = await (await fetch(`${BASE}/tokens/mint`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tGHS", amount: "2000", recipientAddress: "GLIFECYCLE_TEST" }),
    })).json();
    expect(mint.data.status).toBe("CONFIRMED");

    // 2. Settlement (transfer)
    const settlement = await (await fetch(`${BASE}/blockchain/settlements`, {
      method: "POST", headers,
      body: JSON.stringify({ from: "GLIFECYCLE_TEST", to: "GLIFECYCLE_DEST", assetCode: "tGHS", amount: "1000" }),
    })).json();
    expect(settlement.data.status).toBe("CONFIRMED");

    // 3. Burn
    const burn = await (await fetch(`${BASE}/tokens/burn`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tGHS", amount: "500", sourceAddress: "GLIFECYCLE_TEST" }),
    })).json();
    expect(burn.data.status).toBe("CONFIRMED");
  });

  test("multi-chain lifecycle: Stellar mint + Solana settlement", async () => {
    // Mint on Stellar
    const mint = await (await fetch(`${BASE}/tokens/mint`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tUSD", amount: "5000", recipientAddress: "GMULTI_STELLAR", network: "stellar" }),
    })).json();
    expect(mint.data.status).toBe("CONFIRMED");

    // Settlement on Solana
    const settlement = await (await fetch(`${BASE}/blockchain/settlements`, {
      method: "POST", headers,
      body: JSON.stringify({ from: "GMULTI_STELLAR", to: "SoMULTI_SOL", assetCode: "tUSD", amount: "2000", network: "solana" }),
    })).json();
    expect(settlement.data.status).toBe("CONFIRMED");
  });

  test("collateral lock → settlement → burn lifecycle", async () => {
    // 1. Lock collateral
    const lock = await (await fetch(`${BASE}/blockchain/collateral`, {
      method: "POST", headers,
      body: JSON.stringify({ providerId: `lifecycle_lock_${Date.now()}`, assetCode: "tUSD", amount: "50000", ratio: 0.9 }),
    })).json();
    expect(lock.data.maxCapacity).toBe("45000");

    // 2. Create settlement
    const settlement = await (await fetch(`${BASE}/blockchain/settlements`, {
      method: "POST", headers,
      body: JSON.stringify({ from: lock.data.contractAddress, to: "GSETTLE_DEST", assetCode: "tUSD", amount: "1000" }),
    })).json();
    expect(settlement.data.status).toBe("CONFIRMED");

    // 3. Burn tokens
    const burn = await (await fetch(`${BASE}/tokens/burn`, {
      method: "POST", headers,
      body: JSON.stringify({ tokenCode: "tUSD", amount: "500", sourceAddress: lock.data.contractAddress }),
    })).json();
    expect(burn.data.status).toBe("CONFIRMED");
  });
});

describe("M8: Blockchain Network Verification", () => {
  test("Stellar network is testnet", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    const body = await res.json();
    const stellar = body.data.providers.find((p: { name: string }) => p.name === "stellar");
    expect(stellar.isTestnet).toBe(true);
    expect(stellar.networkType).toBe("STELLAR");
  });

  test("Ethereum network is testnet", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    const body = await res.json();
    const eth = body.data.providers.find((p: { name: string }) => p.name === "ethereum");
    expect(eth.isTestnet).toBe(true);
    expect(eth.networkType).toBe("ETHEREUM");
  });

  test("Solana network is testnet", async () => {
    const res = await fetch(`${BASE}/blockchain`, { headers });
    const body = await res.json();
    const sol = body.data.providers.find((p: { name: string }) => p.name === "solana");
    expect(sol.isTestnet).toBe(true);
    expect(sol.networkType).toBe("SOLANA");
  });

  test("on-chain assets are backed by reserve", async () => {
    const res = await fetch(`${BASE}/blockchain/assets`, { headers });
    const body = await res.json();
    body.data.forEach((asset: { backedByReserve: boolean }) => {
      expect(asset.backedByReserve).toBe(true);
    });
  });

  test("on-chain assets have supply info", async () => {
    const res = await fetch(`${BASE}/blockchain/assets`, { headers });
    const body = await res.json();
    // At least some assets should have supply
    const withSupply = body.data.filter((a: { totalSupply: string }) => Number(a.totalSupply) > 0);
    expect(withSupply.length).toBeGreaterThan(0);
    withSupply.forEach((asset: { totalSupply: string; circulatingSupply: string; burnedSupply: string }) => {
      expect(Number(asset.totalSupply)).toBeGreaterThan(0);
      expect(Number(asset.circulatingSupply)).toBeGreaterThan(0);
      expect(Number(asset.burnedSupply)).toBeGreaterThanOrEqual(0);
    });
  });
});
