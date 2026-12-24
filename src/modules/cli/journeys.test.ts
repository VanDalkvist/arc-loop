import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "arc-journey-"));
test.after(() => rmSync(root, { recursive: true, force: true }));
function raw(args: string[], input?: string, cwd = root) {
  return spawnSync(process.execPath, [cli, ...args, ...(input === undefined ? [] : ["--payload", input])], {
    cwd,
    encoding: "utf8",
  });
}
function observe(o: any, exit = 0) {
  return call(["run","observe",o.arcId,o.loopId,o.turnId,o.runId,"--expect",o.assignmentSha256], {measurements:[],manual:o.checks}, exit);
}
function call(args: string[], data?: unknown, exit = 0) {
  const r = raw(
    [...args, "--json"],
    data === undefined ? undefined : JSON.stringify(data),
  );
  assert.equal(r.status, exit, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}
const arc = "arc-000001",
  loop = "loop-000001",
  turn = "turn-000001",
  run = "run-000001";
const ids = { arcId: arc, loopId: loop, turnId: turn };
const plan = {
  schemaVersion: 2,
  ...ids,
  goal: "A reader can open the returned report.",
  observation: "A request was accepted.",
  hypothesis: "Accepted requests produce a result.",
  alternative: "Queued only.",
  intervention: "Open the returned locator.",
  falsifier: "The artifact cannot be found.",
  checks: [{ id: "check-0001", criterion: "A reader opens the report." }],
};
const identity = [arc, loop, turn, run];
const dir = join(root, ".arc-loop", "arcs", arc, "loops", loop, "turns", turn);
const sum = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
test("native discovery without creating state; no v1 commands", () => {
  assert.match(raw(["--help"]).stdout, /ledger/);
  const manifest = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
  assert.equal(raw(["--version"]).stdout.trim(), manifest.version);
  assert.deepEqual(manifest.bin, { "arc-loop": "dist/composition/arc-loop.js" });
  assert.match(raw(["--llms"]).stdout, /run verify/);
  assert.ok(call(["run", "verify", "--schema"]).args.properties.turn);
  for (const command of [["turn"], ["decide"], ["memory", "add"]]) {
    const schema = call([...command, "--schema"]).options.properties.payload;
    const objectSchema = schema.type === "object" ? schema : schema.anyOf.find((branch: any) => branch.type === "object");
    assert.ok(objectSchema.properties.schemaVersion);
    assert.ok(objectSchema.required.includes(command[0] === "memory" ? "source" : "arcId"));
    assert.equal(raw([...command, "--payload", "{}"]).status, 2);
  }
  const observeSchema = call(["run","observe","--schema"]);
  assert.ok(JSON.stringify(observeSchema).includes('"observed"'));
  assert.ok(JSON.stringify(observeSchema).includes('"measurement"') || JSON.stringify(observeSchema).includes('"measurements"'));
  assert.equal(raw(["run","record"]).status,2);
  assert.equal(raw(["run","deliver"]).status,2);
  assert.deepEqual(call(["memory", "list"]).entries, []);
  assert.equal(raw(["memory", "list", arc]).status, 2, "old arc-scoped invocation must not silently return all lessons");
  assert.equal(raw(["plan"]).status, 2);
  assert.deepEqual(readdirSync(root), []);
});
test("one question, two turns; a retry is neither a run nor a new turn; ledger and memory disagree honestly", () => {
  call(["open", arc, "People can trust the output they receive.", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "The intended recipient can open the completed report." }])]);
  call(["loop", arc, loop, "Does the caller receive the finished result?"]);
  call(["turn"], plan);
  const a = call(["run", "start", ...identity, "fixture", "rev1"]);
  const startView = call(["ledger", arc]);
  assert.equal(startView.loops[0].turns[0].runs[0].state, "AWAITING_RETURN");
  const o = {
    ...a.observations,
    checks: [
      {
        id: "check-0001",
        outcome: "NOT_RUN",
        reason: "No saved result was inspected.",
      },
    ],
  };
  const r = observe(o);
  assert.equal(r.status, "INCOMPLETE");
  assert.deepEqual(observe(o), r);
  assert.deepEqual(
    call(
      [
        "run",
        "verify",
        ...identity,
        "--expect",
        a.observations.assignmentSha256,
      ],
    ),
    r,
  );
  assert.equal(
    call(
      ["run", "verify", ...identity, "--expect", "0".repeat(64)],
      undefined,
      2,
    ).code,
    "ANCHOR_MISMATCH",
  );
  const receipt = join(dir, "runs", run, "result.json"),
    hash1 = sum(receipt);
  const before = statSync(receipt);
  const choice = {
    schemaVersion: 2,
    ...ids,
    runId: run,
    decisionId: "decision-000001",
    resultSha256: hash1,
    decision: "Try a direct readback in another turn.",
    reason: "Receipt of the request alone leaves delivery unresolved.",
  };
  call(["decide"], { ...choice, resultSha256: "0".repeat(64) }, 2);
  call(["decide"], choice);
  call(["decide"], { ...choice, decision: "Pretend it passed." }, 2);
  assert.equal(
    call(["ledger", arc]).loops[0].turns[0].runs[0].decisions[0].decision,
    choice.decision,
  );
  call(["turn"], { ...plan, hypothesis: "A new explanation." }, 2);
  call(["run", "start", ...identity, "fixture", "rev2"], undefined, 2);
  observe(
    {
      ...o,
      checks: [
        {
          id: "check-0001",
          outcome: "PASS",
          observed: "Present",
          evidence: "fixture:result",
        },
      ],
    },
    2,
  );
  assert.equal(sum(receipt), hash1);
  assert.equal(before.ino, statSync(receipt).ino);
  assert.equal(before.mode & 0o222, 0);
  assert.equal(call(["memory", "list"]).entries.length, 0);
  const first = {
    schemaVersion: 3, lessonId: "lesson-000001",
    source: { kind: "run", ...ids, runId: run, resultSha256: hash1 },
    statement: "An acceptance receipt alone did not establish delivery in this fixture.",
    appliesWhen: "Only the acceptance response is available.",
    reconsiderWhen: "An actual readback is available.",
  };
  call(["memory", "add"], { ...first, source: { ...first.source, resultSha256: "0".repeat(64) } }, 2);
  call(["memory", "add"], first);
  call(["memory", "add"], first);
  call(["memory", "add"], { ...first, statement: "Changed in place." }, 2);
  const t2 = "turn-000002",
    id2 = [arc, loop, t2, run];
  call(["turn"], { ...plan, turnId: t2, lessonRefs: ["lesson-999999"] }, 2);
  call(["turn"], {
    ...plan,
    turnId: t2,
    lessonRefs: [first.lessonId],
    hypothesis: "Reading the stored result demonstrates delivery.",
    falsifier: "The reader cannot open the result.",
  });
  const b = call(["run", "start", ...id2, "fixture", "rev2"]);
  const ok = {
    ...b.observations,
    checks: [
      {
        id: "check-0001",
        outcome: "PASS",
        observed: "Reader opened the fixture.",
        evidence: "fixture:report",
      },
    ],
  };
  observe(
    { ...ok, assignmentSha256: a.observations.assignmentSha256 },
    2,
  );
  assert.equal(observe(ok).status, "SATISFIED");
  const second = call(["ledger", arc]).loops[0].turns;
  assert.deepEqual(
    second.map((t: any) => [t.turnId, t.runs[0].status]),
    [
      [turn, "INCOMPLETE"],
      [t2, "SATISFIED"],
    ],
  );
  const source2 = second[1].runs[0].resultSha256;
  const secondLesson = {
    ...first,
    lessonId: "lesson-000002",
    source: { ...first.source, turnId: t2, resultSha256: source2 },
    statement: "A successful readback distinguished delivery in this fixture.",
  };
  call(["memory", "add"], secondLesson);
  assert.deepEqual(second[1].lessonRefs, [first.lessonId]);
  call(["memory", "archive", first.lessonId, "--reason", "Narrowed by a direct readback."]);
  const entries = call(["memory", "list"]).entries;
  assert.deepEqual(entries.map((x: any) => x.lessonId), [secondLesson.lessonId]);
  assert.equal(call(["memory", "list", "--archived"]).entries[0].archivedReason, "Narrowed by a direct readback.");
  assert.deepEqual(call(["ledger", arc]).loops[0].turns[1].lessonRefs, [first.lessonId]);
  assert.equal(sum(receipt), hash1);
  assert.equal(
    call(["run", "verify", ...identity]).status,
    "INCOMPLETE",
  );
});
