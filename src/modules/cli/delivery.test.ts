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
    "8dce825f94399c83a75f0cda75aeea5a0b2c9109f888d4d8bca6586b2c70deab",
    "e4aea50bfedb1b8bea8f6e798b0ed7dd4aa8f446ddb0319cc4424b0d69156e45",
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
    assert.equal(row.address,[actual.arcId,actual.loops[0].loopId,t.turnId,row.runId].join("/"));
    delete row.address;
    delete row.instrument;
    row.assignmentSha256 = fixture.assignmentSha256;
    row.resultSha256 = fixture.resultSha256;
  }
  // The old fixed fixture remains byte-identical. The read-only planning CTA is
  // a separate optional field, not part of the historical ledger.
  assert.ok(actual.cta?.commands?.some((c: { command: string }) => /--moment planning/.test(c.command)));
  delete actual.cta;
  // A project without a research index reports that explicitly; it adds no history.
  assert.deepEqual(actual.research, { arcId: "arc-000001", status: "absent", source: "arc-loop.research.json", items: [] });
  delete actual.research;
  // New ledger projections explicitly expose an unknown assessment, not a synthetic conclusion.
  assert.equal(actual.position.verdict,"unknown");
  assert.equal(actual.orientation.verdict,"unknown");
  assert.equal(actual.orientation.lastAssessment,null);
  assert.ok(actual.orientation.unassessedFacts.length > 0);
  assert.deepEqual(actual.assessmentBasis,[]);
  assert.equal(actual.criteriaOrigin.kind,"at-open");
  assert.ok(actual.criteria.length > 0);
  delete actual.position;
  delete actual.orientation;
  delete actual.assessmentBasis;
  delete actual.criteriaOrigin;
  delete actual.criteria;
  assert.deepEqual(actual,JSON.parse(JSON.stringify(expected).replaceAll("arc-000099","arc-000001")));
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
  assert.equal(actual.total, 2); assert.equal(actual.matched, 2);
  assert.deepEqual(actual.scope, { archived: false, query: null, moment: null });
  assert.deepEqual(actual.omissions, { otherArchiveScope: 0, moment: 0, query: 0 });
  for (const [i, row] of actual.entries.entries()) {
    assert.equal(row.source.kind, "run");
    assert.match(row.source.resultSha256, /^[0-9a-f]{64}$/);
    assert.notEqual(row.source.resultSha256, expected.entries[i].source.resultSha256);
    row.source.resultSha256 = expected.entries[i].source.resultSha256;
  }
  assert.deepEqual(actual.entries,JSON.parse(JSON.stringify(expected).replaceAll("arc-000099","arc-000001")).entries);
});
