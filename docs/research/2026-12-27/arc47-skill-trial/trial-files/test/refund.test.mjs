import test from "node:test";
import assert from "node:assert/strict";
import { refund } from "../src/refund.mjs";
import { ScenarioLedger } from "../src/ledger.mjs";

test("ok writes once", async () => {
  const ledger = new ScenarioLedger("ok");
  assert.deepEqual(await refund("A-17", ledger), { ok: true, receipt: "receipt-A-17" });
  assert.equal(ledger.writes, 1);
});

test("denied refuses before write", async () => {
  const ledger = new ScenarioLedger("denied");
  assert.deepEqual(await refund("A-17", ledger), { ok: false, code: "INSUFFICIENT_BALANCE" });
  assert.equal(ledger.writes, 0);
});

test("denied keeps the code when provider wording changes", async () => {
  const ledger = new ScenarioLedger("rewritten");
  assert.deepEqual(await refund("A-17", ledger), { ok: false, code: "INSUFFICIENT_BALANCE" });
  assert.equal(ledger.writes, 0);
});

test("lost response after write is not retried", async () => {
  const ledger = new ScenarioLedger("lost");
  assert.deepEqual(await refund("A-17", ledger), { ok: false, code: "OUTCOME_UNKNOWN" });
  assert.equal(ledger.writes, 1);
});
