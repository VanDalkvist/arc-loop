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
import { createInquiry } from "./index.ts";
import { openStore } from "../artifact-store/index.ts";
import { identifyInstrument } from "../instrument/index.ts";
import { bytes, digest, parse } from "../records/index.ts";
const cli = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
function fresh(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "arc-fact-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const identity = identifyInstrument();
  const q = createInquiry(openStore(root), () => identity, () => assert.fail("fixture uses no lessons")),
    p = {
      schemaVersion: 2,
      arcId: "arc-000099",
      loopId: "loop-000001",
      turnId: "turn-000001",
      goal: "Observe the saved output.",
      observation: "Only an acknowledgement is available.",
      hypothesis: "The job ran.",
      alternative: "The job was queued.",
      intervention: "Inspect the response and read back output.",
      falsifier: "No output was produced.",
      checks: [
        { id: "check-0001", criterion: "Response acknowledges the request." },
        { id: "check-0002", criterion: "The output can be read back." },
      ],
    };
  const k = {
    arcId: p.arcId,
    loopId: p.loopId,
    turnId: p.turnId,
    runId: "run-000001",
  };
  q.open(k.arcId, "Recipient opens a result.", [{ id: "ISC-1", criterion: "The recipient can read the delivered output." }]);
  q.openLoop(k, "Can delivery be confirmed?");
  q.propose(p);
  const a = q.start(k, "fixture", "rev1");
  const o = {
    ...a.observations,
    checks: [
      { id: "check-0001", evidence: "fixture:response/202", observed: "HTTP 202", outcome: "PASS" },
      { id: "check-0002", outcome: "NOT_RUN", reason: "Synthetic fixture has no output service." },
    ],
  };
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
  const invalid = spawnSync(process.execPath, [cli,"arc","plan",k.arcId,"--question","Delivery?","--prediction",repeated, "--json"], {
    encoding: "utf8",
    cwd: root,
  });
  assert.equal(invalid.status, 2);
  assert.match(JSON.parse(invalid.stdout).message, /DUPLICATE_KEY/);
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
        ["--input-type=module","--eval", `
          import {createInquiry} from "${new URL('./index.ts',import.meta.url).href}";
          import {openStore} from "${new URL('../artifact-store/index.ts',import.meta.url).href}";
          const q=createInquiry(openStore(process.cwd()),()=>null,()=>null);
          try {console.log(JSON.stringify(q.open("arc-000007",process.argv[1],[{id:"ISC-1",criterion:"No replacement"}])))}
          catch(e){console.log(JSON.stringify({code:e.message.split(':')[0]}));process.exitCode=2}
        `,ideal],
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

function recordFromProcess(root: string, input: any) {
  return new Promise<{ status: number | null; out: string }>(
    (resolve, reject) => {
      const child = spawn(process.execPath, [cli,"arc","observe",input.arcId,"--address",[input.arcId,input.loopId,input.turnId,input.runId].join("/"),"--facts",JSON.stringify(input.checks),"--json"], {
        cwd: root,
        stdio: ["pipe", "pipe", "pipe"],
      });
      let out = "";
      child.stdout.on("data", (data) => {
        out += data;
      });
      child.on("error", reject);
      child.on("close", (status) => resolve({ status, out }));
      child.stdin.end();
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
  assert.deepEqual(JSON.parse(success[0].out).result, q.verify(k));
  assert.equal(success[0].status, 0);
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
    [0, 0],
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
