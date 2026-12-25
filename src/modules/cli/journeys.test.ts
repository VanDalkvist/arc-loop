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
  return call(["arc","observe",arc,"--address",o.address,"--facts",JSON.stringify(o.checks)],undefined,exit).result;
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
  goal: "A reader can open the returned report.",
  observation: "A request was accepted.",
  hypothesis: "Accepted requests produce a result.",
  alternative: "Queued only.",
  intervention: "Open the returned locator.",
  falsifier: "The artifact cannot be found.",
  checks:["A reader opens the report."],
};
const predict=(prediction:unknown,exit=0)=>call(["arc","plan",arc,"--question","Does the caller receive the finished result?","--prediction",JSON.stringify(prediction)],undefined,exit);
const dir = join(root, ".arc-loop", "arcs", arc, "loops", loop, "turns", turn);
const sum = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
test("native discovery without creating state; no v1 commands", () => {
  assert.match(raw(["--help"]).stdout, /arc/);
  const manifest = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
  assert.equal(raw(["--version"]).stdout.trim(), manifest.version);
  assert.deepEqual(manifest.bin, { "arc-loop": "dist/composition/arc-loop.js" });
  const discovery=raw(["--llms"]).stdout;
  for(const name of ["create","show","list","assign","check","observe","plan","verify","decide","assess"]) assert.ok(discovery.includes("arc-loop arc "+name));
  for(const name of ["open","loop","turn","overview","ledger","run","decide","assess"]) assert.equal(raw([name,"--json"]).status,2);
  assert.ok(call(["arc","verify","--schema"]).args.properties.arc);
  const observeSchema=call(["arc","observe","--schema"]);
  const inputShape=JSON.stringify({args:observeSchema.args,options:observeSchema.options});
  assert.match(inputShape,/observed/);assert.doesNotMatch(inputShape,/assignmentSha256|measurements/);
  // Native structured output can expose immutable receipt identities. They are
  // not input requirements, and a caller must not manufacture them.
  assert.match(JSON.stringify(observeSchema.output),/assignmentSha256/);
  assert.equal(raw(["memory","add","--payload","{}"]).status,2);
  assert.deepEqual(call(["memory", "list"]).entries, []);
  assert.equal(raw(["memory", "list", arc]).status, 2, "old arc-scoped invocation must not silently return all lessons");
  assert.equal(raw(["plan"]).status, 2);
  assert.deepEqual(readdirSync(root), []);
});
test("one question, two turns; a retry is neither a run nor a new turn; ledger and memory disagree honestly", () => {
  call(["arc","create","--ideal", "People can trust the output they receive.", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "The intended recipient can open the completed report." }])]);
  predict(plan);
  const a=call(["arc","assign",arc,"--target","fixture","--revision","rev1"]);
  const startView = call(["arc","show",arc]);
  assert.equal(startView.loops[0].turns[0].runs[0].state, "AWAITING_RETURN");
  const o = {
    address:a.address,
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
  assert.deepEqual(call(["arc","verify",arc]).result,r);
  call(["arc","verify",arc,"--revision","other"],undefined,2);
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
  const decide=["arc","decide",arc,"--decision",choice.decision,"--reason",choice.reason];
  call([...decide,"--address","wrong"],undefined,2);
  assert.deepEqual(call(decide),choice);
  assert.deepEqual(call(decide),choice);
  assert.equal(
    call(["arc","show",arc]).loops[0].turns[0].runs[0].decisions[0].decision,
    choice.decision,
  );
  predict({...plan,idealState:"New promise"},2);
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
  const t2="turn-000002";
  predict({...plan,lessonRefs:["lesson-999999"]},2);
  predict({...plan,
    lessonRefs: [first.lessonId],
    hypothesis: "Reading the stored result demonstrates delivery.",
    falsifier: "The reader cannot open the result.",
  });
  const assign=["arc","assign",arc,"--target","fixture","--revision","rev2"];
  call(assign,undefined,2);
  const b=call([...assign,"--hypothesis","Reading the stored result demonstrates delivery."]);
  const ok = {
    address:b.address,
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
    { ...ok, address:a.address },
    2,
  );
  assert.equal(observe(ok).status, "SATISFIED");
  const second = call(["arc","show",arc]).loops[0].turns;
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
  assert.deepEqual(entries.map((x: any) => x.id), [secondLesson.lessonId]);
  assert.equal(call(["memory", "show", first.lessonId]).statement, first.statement);
  assert.equal(call(["memory", "show", first.lessonId]).archived, true);
  assert.equal(call(["memory", "list", "--archived"]).entries[0].archivedReason, "Narrowed by a direct readback.");
  assert.deepEqual(call(["arc","show",arc]).loops[0].turns[1].lessonRefs, [first.lessonId]);
  assert.equal(sum(receipt), hash1);
  assert.equal(
    call(["arc","verify",arc,"--revision","rev1"]).result.status,
    "INCOMPLETE",
  );
});
