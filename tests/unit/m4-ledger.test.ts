import { describe, test, expect } from "bun:test";
import {
  LedgerAccountType,
  EntryType,
  LedgerTransactionStatus,
} from "../../src/lib/packages/shared/m4";
import { ledgerService } from "../../src/lib/core/ledger/ledger-service";

const TEST_CUR = "TESTLED";

async function setupAccounts() {
  const code1 = `test:asset:${TEST_CUR}:${Date.now()}:1`;
  const code2 = `test:liab:${TEST_CUR}:${Date.now()}:2`;
  const a1 = await ledgerService.createAccount({ code: code1, type: LedgerAccountType.ASSET, currency: TEST_CUR });
  const a2 = await ledgerService.createAccount({ code: code2, type: LedgerAccountType.LIABILITY, currency: TEST_CUR });
  return { a1, a2 };
}

describe("Ledger Service — Double Entry", () => {
  test("createAccount is idempotent by code", async () => {
    const code = `test:idem:${TEST_CUR}:${Date.now()}`;
    const a1 = await ledgerService.createAccount({ code, type: LedgerAccountType.ASSET, currency: TEST_CUR });
    const a2 = await ledgerService.createAccount({ code, type: LedgerAccountType.ASSET, currency: TEST_CUR });
    expect(a1.id).toBe(a2.id);
  });

  test("postTransaction creates debit + credit entries", async () => {
    const { a1, a2 } = await setupAccounts();
    const ref = `test_txn_${Date.now()}`;
    const txn = await ledgerService.postTransaction({
      reference: ref,
      description: "Test transaction",
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "1000",
      currency: TEST_CUR,
    });
    expect(txn.entries).toHaveLength(2);
    expect(txn.entries.find((e) => e.entryType === EntryType.DEBIT)).toBeTruthy();
    expect(txn.entries.find((e) => e.entryType === EntryType.CREDIT)).toBeTruthy();
    expect(txn.status).toBe(LedgerTransactionStatus.POSTED);
  });

  test("postTransaction is idempotent via reference", async () => {
    const { a1, a2 } = await setupAccounts();
    const ref = `test_idem_txn_${Date.now()}`;
    const txn1 = await ledgerService.postTransaction({
      reference: ref,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "500",
      currency: TEST_CUR,
    });
    const txn2 = await ledgerService.postTransaction({
      reference: ref,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "500",
      currency: TEST_CUR,
    });
    expect(txn1.id).toBe(txn2.id);
  });

  test("postTransaction rejects currency mismatch", async () => {
    const { a1 } = await setupAccounts();
    const other = await ledgerService.createAccount({ code: `test:other:USD:${Date.now()}`, type: LedgerAccountType.ASSET, currency: "USD" });
    await expect(ledgerService.postTransaction({
      reference: `test_mismatch_${Date.now()}`,
      debitAccountId: a1.id,
      creditAccountId: other.id,
      amount: "100",
      currency: TEST_CUR,
    })).rejects.toThrow("Currency mismatch");
  });

  test("postTransaction rejects non-positive amount", async () => {
    const { a1, a2 } = await setupAccounts();
    await expect(ledgerService.postTransaction({
      reference: `test_zero_${Date.now()}`,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "0",
      currency: TEST_CUR,
    })).rejects.toThrow("Amount must be positive");
  });

  test("getAccountBalance calculates correctly for asset account (debit increases)", async () => {
    const { a1, a2 } = await setupAccounts();
    await ledgerService.postTransaction({
      reference: `test_balance_1_${Date.now()}`,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "1000",
      currency: TEST_CUR,
    });
    const balance = await ledgerService.getAccountBalance(a1.id);
    expect(balance.balance).toBe(1000); // debit increases asset
  });

  test("getAccountBalance calculates correctly for liability account (credit increases)", async () => {
    const { a1, a2 } = await setupAccounts();
    await ledgerService.postTransaction({
      reference: `test_balance_2_${Date.now()}`,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "1000",
      currency: TEST_CUR,
    });
    const balance = await ledgerService.getAccountBalance(a2.id);
    expect(balance.balance).toBe(1000); // credit increases liability
  });

  test("reverseTransaction creates compensating entries", async () => {
    const { a1, a2 } = await setupAccounts();
    const ref = `test_reverse_${Date.now()}`;
    const txn = await ledgerService.postTransaction({
      reference: ref,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "500",
      currency: TEST_CUR,
    });
    const reversal = await ledgerService.reverseTransaction(txn.id, "Test reversal");
    expect(reversal.reverses).toBe(txn.id);
    expect(reversal.entries).toHaveLength(2);
    // Original should be marked reversed
    const original = await ledgerService.getTransaction(txn.id);
    expect(original!.status).toBe(LedgerTransactionStatus.REVERSED);
  });

  test("reversed transactions are excluded from balance calculation", async () => {
    const { a1, a2 } = await setupAccounts();
    const ref = `test_excl_${Date.now()}`;
    const txn = await ledgerService.postTransaction({
      reference: ref,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "1000",
      currency: TEST_CUR,
    });
    const beforeBalance = await ledgerService.getAccountBalance(a1.id);
    expect(beforeBalance.balance).toBe(1000);

    await ledgerService.reverseTransaction(txn.id, "Reversal test");
    const afterBalance = await ledgerService.getAccountBalance(a1.id);
    expect(afterBalance.balance).toBe(0); // reversed = no balance change
  });

  test("cannot reverse an already-reversed transaction", async () => {
    const { a1, a2 } = await setupAccounts();
    const ref = `test_double_rev_${Date.now()}`;
    const txn = await ledgerService.postTransaction({
      reference: ref,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "100",
      currency: TEST_CUR,
    });
    await ledgerService.reverseTransaction(txn.id, "First reversal");
    await expect(ledgerService.reverseTransaction(txn.id, "Second reversal")).rejects.toThrow("already reversed");
  });

  test("verifyIntegrity confirms ledger is balanced", async () => {
    const { a1, a2 } = await setupAccounts();
    await ledgerService.postTransaction({
      reference: `test_verify_${Date.now()}`,
      debitAccountId: a1.id,
      creditAccountId: a2.id,
      amount: "100",
      currency: TEST_CUR,
    });
    const integrity = await ledgerService.verifyIntegrity();
    expect(integrity.balanced).toBe(true);
    expect(integrity.currencies[TEST_CUR]).toBeTruthy();
    expect(integrity.currencies[TEST_CUR].balanced).toBe(true);
  });
});
