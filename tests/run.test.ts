import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../composition/arc.ts", import.meta.url));
const plan = JSON.parse(
  readFileSync(
    new URL("../docs/loops/loop-000001/plan.json", import.meta.url),
    "utf8",
  ),
);
const root = mkdtempSync(join(tmpdir(), "arc-"));
test.after(() => rmSync(root, { recursive: true, force: true }));
function call(args: string[], input?: unknown, code = 0) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    input: JSON.stringify(input),
    encoding: "utf8",
  });
  assert.equal(r.status, code, r.stderr + r.stdout);
  assert.equal(code === 2 ? r.stdout : r.stderr, "");
  return JSON.parse(code === 2 ? r.stderr : r.stdout);
}
test("closed run contract, real CLI", () => {
  call(["--help"]);
  call(["--version"]);
  call(["unknown"], undefined, 2);
  assert.deepEqual(readdirSync(root), []);
  call(["plan"], { ...plan, extra: true }, 2);
  call(["plan"], { ...plan, checks: [plan.checks[0], plan.checks[0]] }, 2);
  call(["plan"], plan);
  call(["plan"], { ...plan, goal: "changed" }, 2);
  const start = ["start", plan.loopId, "run-000001", "fixture", "rev1"];
  const a = call(start);
  assert.deepEqual(call(start), a);
  call([...start.slice(0, -1), "rev2"], undefined, 2);
  const finish = ["finish", plan.loopId, start[2]],
    verify = ["verify", ...finish.slice(1)];
  const dir = join(root, ".arc-loop/loops", plan.loopId, "runs", start[2]);
  const checks = plan.checks.map(({ id }: { id: string }) => ({
    id,
    outcome: "PASS",
    observed: "fixture",
    evidence: "fixture:1",
  }));
  const o = { ...a.observations, checks };
  for (const bad of [
    { ...o, status: "SATISFIED" },
    { ...o, checks: checks.slice(1) },
    { ...o, checks: [...checks, checks[0]] },
    { ...o, assignmentSha256: "0".repeat(64) },
    { ...o, checks: checks.map((x: any) => ({ ...x, evidence: " " })) },
    { ...o, checks: checks.map((x: any) => ({ ...x, outcome: "OK" })) },
  ])
    call(finish, bad, 2);
  assert(!existsSync(join(dir, "observations.json")));
  const partial = {
    ...o,
    checks: [
      { id: checks[0].id, outcome: "NOT_RUN", reason: "unavailable" },
      ...checks.slice(1),
    ],
  };
  const result = call(finish, partial, 1);
  assert.equal(result.status, "INCOMPLETE");
  assert.deepEqual(result.unresolvedIds, ["check-0001"]);
  assert.deepEqual(
    call(finish, { ...partial, checks: [...partial.checks].reverse() }, 1),
    result,
  );
  call(finish, o, 2);
  assert.deepEqual(call(verify, undefined, 1), result);
  rmSync(join(dir, "result.json"));
  call(verify, undefined, 2);
  assert.deepEqual(call(finish, partial, 1), result);
  writeFileSync(
    join(dir, "result.json"),
    JSON.stringify({ ...result, status: "SATISFIED" }),
  );
  call(verify, undefined, 2);
  const b = call(["start", plan.loopId, "run-000002", "fixture", "rev1"]);
  call(["finish", plan.loopId, "run-000002"], o, 2);
  assert.equal(
    call(["finish", plan.loopId, "run-000002"], { ...b.observations, checks })
      .status,
    "SATISFIED",
  );
});

test("duplicate JSON keys are rejected even when the last value is valid", () => {
  const duplicate = JSON.stringify(plan).replace(
    '"goal":',
    '"goal":"hidden","goal":',
  );
  const r = spawnSync(process.execPath, [cli, "plan"], {
    cwd: root,
    input: duplicate,
    encoding: "utf8",
  });
  assert.equal(r.status, 2);
  assert.equal(JSON.parse(r.stderr).error, "DUPLICATE_KEY");
});

test("failure retains unresolved checks; assignment and plan are bound", () => {
  const id = "loop-000002",
    run = "run-000003";
  const p = JSON.parse(
    readFileSync(
      new URL("../docs/loops/loop-000002/plan.json", import.meta.url),
      "utf8",
    ),
  );
  call(["plan"], p);
  const a = call(["start", id, run, "example", "rev2"]);
  const o = {
    ...a.observations,
    checks: [
      {
        id: "check-0001",
        outcome: "FAIL",
        observed: "actual mismatch",
        evidence: "fixture:1",
      },
      { id: "check-0002", outcome: "BLOCKED", reason: "unavailable" },
      {
        id: "check-0003",
        outcome: "INCONCLUSIVE",
        observed: "sample too small",
        evidence: "fixture:2",
      },
    ],
  };
  const result = call(["finish", id, run], o, 1);
  assert.equal(result.status, "FAILED");
  assert.deepEqual(result.failedIds, ["check-0001"]);
  assert.deepEqual(result.unresolvedIds, ["check-0002", "check-0003"]);
  const file = join(root, ".arc-loop/loops", id, "plan.json");
  const old = readFileSync(file, "utf8");
  writeFileSync(file, old.replace(p.goal, "Changed goal"));
  call(["verify", id, run], undefined, 2);
});

test("synthetic example replays byte-for-byte, including both digests", () => {
  const loop = "loop-000099",
    run = "run-000001";
  const example = new URL("../examples/loops/loop-000099/", import.meta.url);
  const source = (file: string) => readFileSync(new URL(file, example), "utf8");
  call(["plan"], JSON.parse(source("plan.json")));
  call(["start", loop, run, "synthetic-delivery", "fixture-v1"]);
  call(
    ["finish", loop, run],
    JSON.parse(source(`runs/${run}/observations.json`)),
    1,
  );
  call(["verify", loop, run], undefined, 1);
  for (const name of [
    "plan.json",
    ...["assignment", "observations", "result"].map(
      (k) => `runs/${run}/${k}.json`,
    ),
  ])
    assert.equal(
      readFileSync(join(root, ".arc-loop/loops", loop, name), "utf8"),
      source(name),
    );
});
