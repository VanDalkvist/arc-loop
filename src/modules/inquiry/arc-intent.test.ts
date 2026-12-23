import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "./index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { bytes, digest } from "../records/index.ts";

const id = "arc-000001";
const ideal = "The next editor can tell what the recipient is meant to receive.";
const criteria = [
  { id: "ISC-1", criterion: "The editor can identify the intended recipient." },
  { id: "ISC-2", criterion: "The editor can identify what proof is still missing." },
];
function workspace(t: { after: (f: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), "arc-intent-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const store = openStore(root);
  const inquiry = createInquiry(store, () => ({ sourceSha256: "b".repeat(64) }), () => undefined);
  const outcomes = createArcOutcomes(store, inquiry);
  return { root, inquiry, outcomes, arcs: join(root, ".arc-loop", "arcs") };
}
test("a single immutable intent owns the complete promise; the loop pins the published bytes", t => {
  const { root, inquiry: q, outcomes, arcs } = workspace(t);
  for (const bad of [[], undefined, [{id: "ISC-1", criterion: " "}], [criteria[0], {id: "ISC-1", criterion: "A different statement."}]]) {
    assert.throws(() => q.open(id, ideal, bad));
    assert.deepEqual(outcomes.overview(), { arcs: [] });
    assert.equal(existsSync(join(root, ".arc-loop")), false);
  }
  const created = q.open(id, ideal, criteria), p = join(arcs, id, "arc.json");
  assert.deepEqual(created, { schemaVersion: 4, arcId: id, idealState: ideal, criteria });
  assert.deepEqual(readdirSync(join(arcs, id)), ["arc.json"]);
  const before = readFileSync(p), inode = statSync(p).ino;
  assert.equal(bytes(created), before.toString());
  assert.deepEqual(q.open(id, ideal, criteria), created);
  for (const [otherGoal, otherCriteria] of [
    ["Other outcome", criteria], [ideal, criteria.slice(0, 1)], [ideal, [criteria[1], criteria[0]]],
  ] as const) assert.throws(() => q.open(id, otherGoal, otherCriteria), /CONFLICT/);
  assert.deepEqual(readFileSync(p), before);
  assert.equal(statSync(p).ino, inode);
  const loop = q.openLoop({ arcId: id, loopId: "loop-000001" }, "Which observation distinguishes the two outcomes?");
  assert.equal(loop.arcSha256, digest(created));
  q.open("arc-000002", "A separately valuable outcome.", [criteria[0]]);
  assert.equal(outcomes.overview().arcs.length, 2);
  assert.deepEqual(readFileSync(p), before);
  // A deliberately damaged disposable copy cannot graft a historical source on a new promise.
  writeFileSync(join(arcs, id, "arcCriteria.json"), bytes({schemaVersion: 3, arcId: id, criteria: { kind: "declared", items: criteria }}));
  assert.throws(() => outcomes.overview(id), /MIXED_ARC_INTENT/);
});
test("an interrupted empty reservation is not a half-published arc; nonempty damaged history is not hidden", t => {
  const { inquiry: q, outcomes, arcs } = workspace(t);
  q.open(id, ideal, criteria);
  const pending = join(arcs, "arc-000002");
  mkdirSync(pending);
  assert.deepEqual(outcomes.overview().arcs.map(a => a.arcId), [id]);
  assert.throws(() => outcomes.overview("arc-000002"));
  writeFileSync(join(pending, "unexpected.txt"), "Existing unexplained material");
  assert.throws(() => outcomes.overview(), /UNEXPECTED_ENTRY|MISSING_ARC/);
  assert.deepEqual(outcomes.overview(id).arcs[0]?.criteria, criteria);
});
