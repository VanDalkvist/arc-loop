import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const sample = new URL("./fixtures/delivery/", import.meta.url);
const read = (p: string) =>
  JSON.parse(readFileSync(new URL(p, sample), "utf8"));

test("checked-in example recomputes the original two-turn ledger", () => {
  const r = spawnSync("sh", [fileURLToPath(new URL("replay.sh", sample))], {
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const actual = JSON.parse(r.stdout);
  // A fresh run binds the current instrument, so its derived receipt hashes vary.
  const expected = read("expected-ledger.json") as typeof actual;
  for (const [i, t] of actual.loops[0].turns.entries()) {
    const row = t.runs[0], fixture = expected.loops[0].turns[i].runs[0];
    assert.match(row.instrument.sourceSha256, /^[0-9a-f]{64}$/);
    assert.notEqual(row.assignmentSha256, fixture.assignmentSha256);
    assert.notEqual(row.resultSha256, fixture.resultSha256);
    delete row.instrument;
    row.assignmentSha256 = fixture.assignmentSha256;
    row.resultSha256 = fixture.resultSha256;
  }
  assert.deepEqual(actual, expected);
});

test("checked-in source-linked interpretations remain reproducible", () => {
  const r = spawnSync(
    "sh",
    [fileURLToPath(new URL("replay.sh", sample)), "memory"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const actual = JSON.parse(r.stdout);
  const expected = read("expected-memory.json") as typeof actual;
  for (const [i, row] of actual.entries.entries()) {
    assert.equal(row.source.kind, "run");
    assert.match(row.source.resultSha256, /^[0-9a-f]{64}$/);
    assert.notEqual(row.source.resultSha256, expected.entries[i].source.resultSha256);
    row.source.resultSha256 = expected.entries[i].source.resultSha256;
  }
  assert.deepEqual(actual, expected);
});
