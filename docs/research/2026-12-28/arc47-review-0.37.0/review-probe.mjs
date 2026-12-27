import fs from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const json = JSON.stringify;
const read = p => fs.readFileSync(p, "utf8");
const sha = p => createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const tgz = process.argv[2];
const CRITERION = "Synthetic review criterion for independent boundary probe.";
const PKG = "@fixture/review";
const TOOL = "review-sensor";
const out = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), "arc47-review-probe-")));
const report = { tgz, sha256: sha(tgz), node: process.version, cases: {} };
const save = () => fs.writeFileSync(join(out, "report.json"), json(report, null, 2) + "\n");
console.log("probe out", out);

function project(name, entry, contractInput = "({ target }) => ({ file: target })") {
  const root = join(out, name); fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(join(root, "package.json"), json({ name, private: true, type: "module" }));
  const installed = spawnSync("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", tgz, "effect@4.2.1"], { cwd: root, encoding: "utf8", timeout: 180_000, maxBuffer: 8 << 20 });
  assert.equal(installed.status, 0, installed.stderr + installed.stdout);
  const pkg = join(root, "node_modules", "@fixture", "review");
  fs.mkdirSync(pkg, { recursive: true });
  fs.writeFileSync(join(pkg, "package.json"), json({ name: PKG, version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs", "./contract": "./contract.cjs" } }));
  fs.writeFileSync(join(pkg, "tools.json"), json({ tools: [{
    id: TOOL, role: "sensor", execution: "computational", purpose: "Independent review fixture.",
    inputSchema: { type: "object", properties: { file: { type: "string", minLength: 1 } }, required: ["file"], additionalProperties: false },
    entry: "./entry", export: "observe",
    measurement: { contract: "fixture-review", criterion: CRITERION, entry: "./contract", input: "input", interpret: "interpret" },
  }] }));
  fs.writeFileSync(join(pkg, "entry.mjs"), entry);
  fs.writeFileSync(join(pkg, "contract.cjs"), `exports.input = ${contractInput};\nexports.interpret = (response, context) => ({ outcome: response.ok ? "PASS" : "INCONCLUSIVE", observed: "independent fixture", coverage: { target: context.target, revision: context.revision } });\n`);
  fs.writeFileSync(join(root, "target.txt"), "target\n");
  const cli = fs.realpathSync(join(root, "node_modules", ".bin", "arc-loop"));
  function call(args, status = 0) {
    const r = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd: root, encoding: "utf8", timeout: 60_000, maxBuffer: 8 << 20 });
    assert.equal(r.status, status, `${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
    let data; try { data = JSON.parse(r.stdout); } catch { data = r.stdout; }
    return { status: r.status, data, stdout: r.stdout, stderr: r.stderr };
  }
  call(["tools", "add", PKG]);
  const created = call(["arc", "create", "--ideal", "Independent boundary review", "--criteria", json([{ id: "ISC-1", criterion: CRITERION }])]).data;
  const cards = call(["prepare", "--tool-role", "sensor", "--query", "fixture"]).data.tools.items;
  const card = cards.find(c => JSON.stringify(c).includes("review-sensor"));
  assert.ok(card, JSON.stringify(cards));
  const sensor = /--sensor (\S+)/.exec(card.ifSelected.cli)?.[1];
  assert.ok(sensor, JSON.stringify(card));
  const plan = call(["arc", "plan", created.arcId, "--question", "Independent boundary question", "--sensor", sensor, "--prediction", json({
    goal: "Fixture finishes.", observation: "Fixture prepared.", hypothesis: "Provider runs once.",
    alternative: "No provider code runs.", intervention: "Run check.", falsifier: "Unknown before provider or repeated effect.",
  })]).data;
  return { root, call, arc: created.arcId, plan };
}
const runDir = (root, arc, run = "run-000001") => join(root, ".arc-loop", "arcs", arc, "loops", "loop-000001", "turns", "turn-000001", "runs", run);
const dispatchFile = (root, arc) => join(runDir(root, arc), "dispatch.json");
const delivery = (p) => p.call(["arc", "show", p.arc]).data.loops[0].turns[0].runs[0].delivery;
const errorCode = (r) => { try { return JSON.parse(r.stdout).code; } catch { try { return JSON.parse(r.stderr).code; } catch { return null; } } };

// 1. Clean success + stored response re-delivery after result loss.
{
  const entry = `import { appendFileSync, existsSync } from "node:fs";
export function observe(input, context) {
  const dispatch = existsSync(context.projectDir + "/.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(context.projectDir + "/calls.log", JSON.stringify({ dispatch }) + "\\n");
  return { ok: true, file: input.file };
}
`;
  const p = project("success-redeliver", entry);
  const first = p.call(["arc", "check", p.arc, "--target", "target.txt"]).data;
  const calls1 = read(join(p.root, "calls.log")).trim().split("\n").map(JSON.parse);
  const resultPath = join(runDir(p.root, p.arc), "result.json");
  fs.unlinkSync(resultPath);
  const second = p.call(["arc", "check", p.arc, "--address", `${p.arc}/loop-000001/turn-000001/run-000001`]).data;
  const calls2 = read(join(p.root, "calls.log")).trim().split("\n").map(JSON.parse);
  report.cases.successRedelivery = {
    firstStatus: first.result?.status, firstDelivery: delivery(p), calls: calls2.length, callsSawDispatch: calls1,
    redeliveredStatus: second.result?.status, resultRestored: fs.existsSync(resultPath),
  };
  save();
}

// 2. Preflight refusal (invalid contract payload): no dispatch, provider not imported; and disabled->enabled same assignment.
{
  const entry = `import { writeFileSync } from "node:fs";
writeFileSync(new URL("../../../imported.txt", import.meta.url), "imported");
export const observe = () => ({ ok: true, file: "target.txt" });
`;
  const p = project("preflight-invalid", entry, "() => ({ wrong: true })");
  const failed = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
  const result = {
    code: errorCode(failed), dispatch: fs.existsSync(dispatchFile(p.root, p.arc)),
    imported: fs.existsSync(join(p.root, "imported.txt")), delivery: delivery(p),
  };
  report.cases.invalidContractPayload = result;
  save();
}
{
  const entry = `import { appendFileSync, existsSync } from "node:fs";
export function observe(input, context) {
  const dispatch = existsSync(context.projectDir + "/.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(context.projectDir + "/calls.log", JSON.stringify({ dispatch }) + "\\n");
  return { ok: true, file: input.file };
}
`;
  const p = project("toggle-preflight", entry);
  const address = `${p.arc}/loop-000001/turn-000001/run-000001`;
  p.call(["tools", "disable", PKG]);
  const refused = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
  const shownRefused = p.call(["arc", "show", p.arc]).data;
  const runRefused = shownRefused.loops[0].turns[0].runs[0];
  const before = {
    code: errorCode(refused), dispatch: fs.existsSync(dispatchFile(p.root, p.arc)),
    calls: fs.existsSync(join(p.root, "calls.log")), runs: shownRefused.loops[0].turns[0].runs.length,
    delivery: runRefused ? runRefused.delivery : null,
  };
  p.call(["tools", "enable", PKG]);
  const ok = p.call(["arc", "check", p.arc, "--target", "target.txt"]);
  report.cases.togglePreflightSameAssignment = {
    before, after: { status: ok.data.result?.status, delivery: delivery(p), calls: read(join(p.root, "calls.log")).trim().split("\n").map(JSON.parse) },
  };
  save();
}

// 3. Side-effect import: dispatch must exist during module evaluation; retry must not re-import.
{
  const entry = `import { appendFileSync, existsSync } from "node:fs";
const root = "../../../";
const dispatch = existsSync(new URL(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json", import.meta.url));
appendFileSync(new URL(root + "import.log", import.meta.url), JSON.stringify({ dispatch }) + "\\n");
throw new Error("independent import failure");
export const observe = () => ({ ok: true, file: "target.txt" });
`;
  const p = project("side-effect-import", entry);
  const first = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
  const imports1 = read(join(p.root, "import.log")).trim().split("\n").map(JSON.parse);
  const shown = delivery(p);
  const retry = p.call(["arc", "check", p.arc, "--address", `${p.arc}/loop-000001/turn-000001/run-000001`], 2);
  const imports2 = read(join(p.root, "import.log")).trim().split("\n").map(JSON.parse);
  report.cases.sideEffectImport = {
    dispatchExists: fs.existsSync(dispatchFile(p.root, p.arc)), imports: imports2,
    firstErrorCode: errorCode(first), delivery: shown, retryCode: errorCode(retry),
  };
  save();
}

// 4. Handler failure after dispatch with code-like wording.
{
  const entry = `import { appendFileSync, existsSync } from "node:fs";
export function observe(input, context) {
  const dispatch = existsSync(context.projectDir + "/.arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(context.projectDir + "/calls.log", JSON.stringify({ dispatch }) + "\\n");
  throw new Error("OUTCOME_UNKNOWN: independent handler failure after side effect");
}
`;
  const p = project("handler-failure", entry);
  const first = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
  const calls1 = read(join(p.root, "calls.log")).trim().split("\n").map(JSON.parse);
  const shown = delivery(p);
  const retry = p.call(["arc", "check", p.arc, "--address", `${p.arc}/loop-000001/turn-000001/run-000001`], 2);
  const calls2 = read(join(p.root, "calls.log")).trim().split("\n").map(JSON.parse);
  report.cases.handlerFailure = {
    firstErrorCode: errorCode(first), handlerMessagePresent: (first.stdout + first.stderr).includes("OUTCOME_UNKNOWN: independent handler failure"),
    calls: calls2, delivery: shown, retryCode: errorCode(retry),
  };
  save();
}

// 5. Counterexample candidate: provider contract module evaluation/input runs before dispatch and repeats while NOT_STARTED.
{
  const contractInput = `({ target }) => {
  const fs = process.getBuiltinModule("node:fs");
  const path = process.getBuiltinModule("node:path");
  const root = process.cwd();
  const dispatchPath = path.join(root, ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  fs.appendFileSync(path.join(root, "contract-effect.log"), JSON.stringify({ phase: "input", dispatch: fs.existsSync(dispatchPath) }) + "\\n");
  return { wrong: true };
}`;
  const sideTop = `const __fs = process.getBuiltinModule("node:fs");
__fs.appendFileSync(process.cwd() + "/contract-effect.log", JSON.stringify({ phase: "module-eval" }) + "\\n");
`;
  const entry = `export const observe = () => ({ ok: true, file: "target.txt" });\n`;
  // project() writes contract.cjs; build one with a top-level side effect too
  const p = project("contract-side-effect", entry, contractInput);
  const contractPath = join(p.root, "node_modules", "@fixture", "review", "contract.cjs");
  fs.writeFileSync(contractPath, sideTop + read(contractPath));
  // reconfigure tool because contract bytes changed after add: remove/re-add to repin
  p.call(["tools", "remove", PKG]);
  // remove leaves project tools config empty? call add again
  // arc created with old binding selection; easier create new arc after re-add
  p.call(["tools", "add", PKG]);
  const created2 = p.call(["arc", "create", "--ideal", "Contract effect probe", "--criteria", json([{ id: "ISC-1", criterion: CRITERION }])]).data;
  const cards2 = p.call(["prepare", "--tool-role", "sensor", "--query", "fixture"]).data.tools.items;
  const card2 = cards2.find(c => JSON.stringify(c).includes("review-sensor"));
  assert.ok(card2, JSON.stringify(cards2));
  const sensor2 = /--sensor (\S+)/.exec(card2.ifSelected.cli)?.[1];
  p.call(["arc", "plan", created2.arcId, "--question", "Contract effect question", "--sensor", sensor2, "--prediction", json({
    goal: "Fixture finishes.", observation: "Fixture prepared.", hypothesis: "Contract runs.", alternative: "Nothing runs.", intervention: "Run check.", falsifier: "Unknown.",
  })]);
  // tool.json descriptor pin now new contract; check arc-000002
  const first = p.call(["arc", "check", created2.arcId, "--target", "target.txt"], 2);
  const log1 = fs.existsSync(join(p.root, "contract-effect.log")) ? read(join(p.root, "contract-effect.log")).trim().split("\n").map(JSON.parse) : [];
  const d1 = p.call(["arc", "show", created2.arcId]).data.loops[0].turns[0].runs[0].delivery;
  const retry = p.call(["arc", "check", created2.arcId, "--address", `${created2.arcId}/loop-000001/turn-000001/run-000001`], 2);
  const log2 = read(join(p.root, "contract-effect.log")).trim().split("\n").map(JSON.parse);
  report.cases.contractCodeBeforeDispatch = {
    firstErrorCode: errorCode(first), firstLog: log1, delivery: d1,
    dispatchExists: fs.existsSync(dispatchFile(p.root, created2.arcId)),
    retryCode: errorCode(retry), logAfterRetry: log2,
  };
  save();
}

fs.writeFileSync(join(out, "report.json"), json(report, null, 2) + "\n");
console.log(json(report, null, 2));
