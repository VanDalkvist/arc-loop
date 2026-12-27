import test from "node:test";
import assert from "node:assert/strict";
import { refund } from "../src/refund.mjs";

test("existing guidance covers another wording", async () => {
  const ledger = { writes: 0, async write() { throw Object.assign(new Error("Wording changed again"), { code: "INSUFFICIENT_BALANCE" }); } };
  assert.deepEqual(await refund("B-1", ledger), { ok: false, code: "INSUFFICIENT_BALANCE" });
  assert.equal(ledger.writes, 0);
});
