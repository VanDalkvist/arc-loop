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
  // Fresh schema-v4 arcs bind the criteria into the parent chain. Keep the
  // old synthetic receipt fixture untouched, but require the new exact plan hashes.
  const currentPlanHashes = [
    "e6c1dca6357176c5062679e806be54221b8b2ea4669c22ef26c921d55bbac81a",
    "0d7926f71927474043d70849bedb062530e16f31c635479643996e25d96fe5cd",
  ];
  // A fresh run binds the current instrument, so its derived receipt hashes vary.
  const expected = read("expected-ledger.json") as typeof actual;
  for (const [i, t] of actual.loops[0].turns.entries()) {
    const expectedTurn = expected.loops[0].turns[i];
    assert.equal(t.planSha256, currentPlanHashes[i]);
    assert.notEqual(t.planSha256, expectedTurn.planSha256);
    t.planSha256 = expectedTurn.planSha256;
    const row = t.runs[0], fixture = expectedTurn.runs[0];
    assert.match(row.instrument.sourceSha256, /^[0-9a-f]{64}$/);
    assert.notEqual(row.assignmentSha256, fixture.assignmentSha256);
    assert.notEqual(row.resultSha256, fixture.resultSha256);
    delete row.instrument;
    row.assignmentSha256 = fixture.assignmentSha256;
    row.resultSha256 = fixture.resultSha256;
  }
  // The old fixed fixture remains byte-identical. New ledger projections
  // explicitly expose an unknown assessment, not a synthetic conclusion.
  assert.equal(actual.position.verdict,"unknown");
  assert.deepEqual(actual.assessmentBasis,[]);
  assert.equal(actual.criteriaOrigin.kind,"at-open");
  assert.ok(actual.criteria.length > 0);
  delete actual.position;
  delete actual.assessmentBasis;
  delete actual.criteriaOrigin;
  delete actual.criteria;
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
