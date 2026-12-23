import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  chmodSync,
  unlinkSync,
  readFileSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createInquiry } from "../modules/inquiry/index.ts";
import { openStore } from "../modules/artifact-store/index.ts";
import { identifyInstrument } from "../modules/instrument/index.ts";
import { bytes, digest, parse } from "../modules/records/index.ts";
const sample = new URL("../examples/delivery/", import.meta.url);
const cli = fileURLToPath(new URL("../composition/arc.ts", import.meta.url));
const read = (p: string) =>
  JSON.parse(readFileSync(new URL(p, sample), "utf8"));
function fresh(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "arc-fact-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const identity = identifyInstrument();
  const q = createInquiry(openStore(root), () => identity),
    p = read("turn-000001/proposal.json");
  const k = {
    arcId: p.arcId,
    loopId: p.loopId,
    turnId: p.turnId,
    runId: "run-000001",
  };
  q.open(k.arcId, "Recipient opens a result.");
  q.openLoop(k, "Can delivery be confirmed?");
  q.propose(p);
  const a = q.start(k, "fixture", "rev1");
  const o = { ...a.observations, checks: read("turn-000001/checks.json") };
  const dir = join(
    root,
    ".arc-loop",
    "arcs",
    k.arcId,
    "loops",
    k.loopId,
    "turns",
    k.turnId,
    "runs",
    k.runId,
  );
  return { q, root, p, k, a, o, dir };
}
test("missing, duplicate, foreign, blank and unresolved observations stay distinct", (t) => {
  const { q, p, k, a, o, dir } = fresh(t);
  const rejects = (value: unknown, re: RegExp) =>
    assert.throws(() => q.record(value), re);
  rejects({ ...o, checks: o.checks.slice(1) }, /MISSING:check-0001/);
  rejects({ ...o, checks: [...o.checks, o.checks[0]] }, /DUPLICATE:check-0001/);
  rejects(
    { ...o, checks: [...o.checks, { ...o.checks[0], id: "check-9999" }] },
    /UNEXPECTED:check-9999/,
  );
  rejects(
    { ...o, checks: [{ ...o.checks[0], evidence: " " }, o.checks[1]] },
    /INVALID_OBSERVATIONS/,
  );
  rejects({ ...o, status: "SATISFIED" }, /INVALID_OBSERVATIONS/);
  rejects({ ...o, assignmentSha256: "0".repeat(64) }, /ASSIGNMENT_MISMATCH/);
  assert.throws(
    () =>
      q.propose({
        ...p,
        turnId: "turn-000099",
        checks: [p.checks[0], p.checks[0]],
      }),
    /DUPLICATE_CHECK/,
  );
  const mix = {
    ...a.observations,
    checks: [
      { ...o.checks[0], outcome: "FAIL" },
      { ...o.checks[1], outcome: "BLOCKED" },
    ],
  };
  const r = q.record(mix);
  assert.equal(r.status, "FAILED");
  assert.deepEqual(r.failedIds, ["check-0001"]);
  assert.deepEqual(r.unresolvedIds, ["check-0002"]);
  assert.deepEqual(q.record({ ...mix, checks: [...mix.checks].reverse() }), r);
  assert.deepEqual(q.verify(k), r);
  const attempt = q.start({ ...k, runId: "run-000002" }, "fixture", "rev1"); // new observation, same frozen turn
  rejects({ ...mix, runId: "run-000002" }, /ASSIGNMENT_MISMATCH/);
  const undecided = q.record({
    ...attempt.observations,
    checks: [
      { ...o.checks[0], outcome: "INCONCLUSIVE" },
      { ...o.checks[1], outcome: "NOT_RUN" },
    ],
  });
  assert.equal(undecided.status, "INCOMPLETE");
  assert.equal(statSync(join(dir, "assignment.json")).mode & 0o222, 0);
});
test("input, plan-digest, canonical persisted bytes, and reference identity are checked", (t) => {
  const { q, root, p, k, o, dir } = fresh(t);
  assert.throws(
    () => parse(Buffer.from('{"name":"first","name":"second"}')),
    /DUPLICATE_KEY/,
  );
  const repeated = JSON.stringify(p).replace(
    '"goal":',
    '"goal":"discarded","goal":',
  );
  const invalid = spawnSync(process.execPath, [cli, "turn", "--json"], {
    encoding: "utf8",
    input: repeated,
    cwd: root,
  });
  assert.equal(invalid.status, 2);
  assert.equal(JSON.parse(invalid.stdout).code, "DUPLICATE_KEY");
  assert.throws(
    () => q.propose({ ...p, schemaVersion: 1 }),
    /INVALID_PROPOSAL/,
  );
  const result = q.record(o),
    file = join(dir, "result.json");
  // Simulate accidental damage in this disposable owner's fixture, not a threat model.
  chmodSync(file, 0o600);
  writeFileSync(file, JSON.stringify(result));
  assert.throws(() => q.verify(k), /NON_CANONICAL/);
  writeFileSync(file, bytes({ ...result, status: "SATISFIED" }));
  assert.throws(() => q.verify(k), /RESULT_MISMATCH/);
  assert.throws(() => q.ledger(k), /RESULT_MISMATCH/);
  writeFileSync(file, bytes(result));
  const planPath = join(dir, "..", "..", "plan.json"),
    original = JSON.parse(readFileSync(planPath, "utf8"));
  chmodSync(planPath, 0o600);
  writeFileSync(
    planPath,
    bytes({ ...original, goal: "Changed after the fact." }),
  );
  assert.throws(() => q.verify(k), /ASSIGNMENT_MISMATCH/);
});
test("resume interrupted finish with identical evidence and no second evaluation", (t) => {
  const { q, k, o, dir } = fresh(t);
  const r = q.record(o),
    file = join(dir, "result.json"),
    obs = join(dir, "observations.json"),
    before = statSync(obs).ino;
  unlinkSync(file);
  assert.throws(() => q.verify(k));
  assert.equal(q.ledger(k).loops[0].turns[0].runs[0].state, "AWAITING_RESULT");
  assert.deepEqual(q.record(o), r);
  assert.equal(statSync(obs).ino, before);
  assert.equal(digest(q.verify(k)), digest(r));
  unlinkSync(obs);
  assert.throws(() => q.record(o), /MISSING_OBSERVATIONS/);
  assert.throws(() => q.ledger(k), /MISSING_OBSERVATIONS/);
});
test("two processes cannot overwrite the same new identity", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "arc-race-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const launch = (ideal: string) =>
    new Promise<{ status: number | null; out: string }>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [cli, "open", "arc-000007", ideal, "--json"],
        { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
      );
      let out = "";
      child.stdout.on("data", (data) => {
        out += data;
      });
      child.on("error", reject);
      child.on("close", (status) => resolve({ status, out }));
    });
  const a = await Promise.all([launch("A"), launch("B")]);
  assert.deepEqual(a.map((x) => x.status).sort(), [0, 2]);
  assert.equal(JSON.parse(a.find((x) => x.status === 2)!.out).code, "CONFLICT");
  const winner = JSON.parse(a.find((x) => x.status === 0)!.out).idealState;
  assert(
    (await Promise.all([launch(winner), launch(winner)])).every(
      (x) => x.status === 0,
    ),
  );
  const saved = JSON.parse(
    readFileSync(join(root, ".arc-loop/arcs/arc-000007/arc.json"), "utf8"),
  );
  assert.equal(saved.idealState, winner);
});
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

function recordFromProcess(root: string, input: unknown) {
  return new Promise<{ status: number | null; out: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, [cli, "run", "record", "--json"], {
        cwd: root,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let out = "";
      child.stdout.on("data", (data) => {
        out += data;
      });
      child.on("error", reject);
      child.on("close", (status) => resolve({ status, out }));
      child.stdin.end(JSON.stringify(input));
    },
  );
}
test("conflicting concurrent returns cannot mix observations with a different result", async (t) => {
  const { root, q, k, o } = fresh(t);
  const variants = [
    o,
    {
      ...o,
      checks: o.checks.map((c: any) => ({
        id: c.id,
        outcome: "PASS",
        observed: "Fixture recipient opened the report.",
        evidence: "fixture:report",
      })),
    },
  ];
  const ends = await Promise.all(
    variants.map((input) => recordFromProcess(root, input)),
  );
  const conflict = ends.filter((x) => x.status === 2),
    success = ends.filter((x) => x.status !== 2);
  assert.equal(conflict.length, 1);
  assert.equal(JSON.parse(conflict[0].out).code, "CONFLICT");
  assert.equal(success.length, 1);
  assert.deepEqual(JSON.parse(success[0].out), q.verify(k));
  assert.equal(success[0].status, q.verify(k).status === "SATISFIED" ? 0 : 1);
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
    assert.equal(row.sourceState, "VERIFIED");
    assert.match(row.resultSha256, /^[0-9a-f]{64}$/);
    assert.notEqual(row.resultSha256, expected.entries[i].resultSha256);
    delete row.sourceState;
    row.resultSha256 = expected.entries[i].resultSha256;
  }
  assert.deepEqual(actual, expected);
});

test("parallel independent loops in one arc may reuse turn and run IDs without sharing history", async (t) => {
  const { root, q, k, p, o } = fresh(t);
  const k2 = { ...k, loopId: "loop-000002" };
  q.openLoop(k2, "Can the recipient still read the report later?");
  q.propose({
    ...p,
    loopId: k2.loopId,
    goal: "The second reader can return later.",
  });
  const a2 = q.start(k2, "second-fixture", "rev2");
  const o2 = {
    ...a2.observations,
    checks: o.checks.map((c: any) => ({
      id: c.id,
      outcome: "PASS",
      observed: "The second reader returned.",
      evidence: "fixture:second-reader",
    })),
  };
  assert.throws(
    () => q.record({ ...o, loopId: k2.loopId }),
    /ASSIGNMENT_MISMATCH/,
  );
  const completed = await Promise.all([
    recordFromProcess(root, o),
    recordFromProcess(root, o2),
  ]);
  assert.deepEqual(
    completed.map((c) => c.status),
    [1, 0],
  );
  const view = q.ledger(k);
  assert.deepEqual(
    view.loops.map((l) => [
      l.loopId,
      l.turns[0].turnId,
      l.turns[0].runs[0].runId,
    ]),
    [
      [k.loopId, k.turnId, k.runId],
      [k2.loopId, k.turnId, k.runId],
    ],
  );
  assert.equal(q.verify(k).status, "INCOMPLETE");
  assert.equal(q.verify(k2).status, "SATISFIED");
  assert.notEqual(q.verify(k).assignmentSha256, q.verify(k2).assignmentSha256);
});
