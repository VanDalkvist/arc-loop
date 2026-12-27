// node scripts/acceptance/reuse-boundary.mjs /absolute/path/to/arc-loop.tgz ; Node 26, npm 12, POSIX.
// Installed proof for Arc 47: the shipped skill carries the choice guidance;
// pure preflight refusals leave no dispatch; provider code runs only after
// dispatch and an unknown outcome is never repeated in a fresh process.
import fs from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";

const json = JSON.stringify;
const read = p => fs.readFileSync(p, "utf8");
const parse = p => JSON.parse(read(p));
const sha = p => createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const CRITERION = "Synthetic criterion confirmed by installed boundary fixture.";
const PKG = "@fixture/boundary";
const TOOL = "boundary-sensor";

if (import.meta.main) {
  if (!process.argv[2]) throw Error("node scripts/acceptance/reuse-boundary.mjs /path/to/arc-loop.tgz");
  const tgz = resolve(process.argv[2]);
  const out = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), "arc47-installed-")));
  const report = { tgz, sha256: sha(tgz), node: process.version, npm: spawnSync("npm", ["-v"], { encoding: "utf8" }).stdout.trim(), cases: {} };
  const save = () => fs.writeFileSync(join(out, "report.json"), json(report, null, 2) + "\n");
  save();
  console.log("evidence", out);

  function project(name, entry, contractInput = "({ target }) => ({ file: target })") {
    const root = join(out, name); fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(join(root, "package.json"), json({ name, private: true, type: "module" }));
    const installed = spawnSync("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", tgz, "effect@4.2.1"], { cwd: root, encoding: "utf8", timeout: 180_000, maxBuffer: 8 << 20 });
    fs.writeFileSync(join(root, "install.log"), installed.stdout + installed.stderr);
    assert.equal(installed.status, 0, installed.stderr + installed.stdout);
    const pkg = join(root, "node_modules", "@fixture", "boundary");
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(join(pkg, "package.json"), json({ name: PKG, version: "1.0.0", type: "module",
      exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs", "./contract": "./contract.cjs" } }));
    fs.writeFileSync(join(pkg, "tools.json"), json({ tools: [{
      id: TOOL, role: "sensor", execution: "computational", purpose: "Installed boundary fixture.",
      inputSchema: { type: "object", properties: { file: { type: "string", minLength: 1 } }, required: ["file"], additionalProperties: false },
      entry: "./entry", export: "observe",
      measurement: { contract: "fixture-boundary", criterion: CRITERION, entry: "./contract", input: "input", interpret: "interpret" },
    }] }));
    fs.writeFileSync(join(pkg, "entry.mjs"), entry);
    fs.writeFileSync(join(pkg, "contract.cjs"), `exports.input = ${contractInput};\nexports.interpret = () => ({ outcome: "PASS", observed: "fixture", coverage: { target: "target.txt", revision: "unused" } });\n`);
    fs.writeFileSync(join(root, "target.txt"), "target\n");
    const cli = fs.realpathSync(join(root, "node_modules", ".bin", "arc-loop"));
    function call(args, status = 0) {
      const r = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd: root, encoding: "utf8", timeout: 60_000, maxBuffer: 8 << 20 });
      assert.equal(r.status, status, `${args.join(" ")}\n${r.stdout}\n${r.stderr}`);
      let data; try { data = JSON.parse(r.stdout); } catch { data = r.stdout; }
      return { status: r.status, data, stdout: r.stdout, stderr: r.stderr };
    }
    call(["tools", "add", PKG]);
    const created = call(["arc", "create", "--ideal", "Boundary installed proof", "--criteria", json([{ id: "ISC-1", criterion: CRITERION }])]).data;
    assert.ok(created.arcId);
    const cards = call(["prepare", "--tool-role", "sensor", "--query", "boundary"]).data.tools.items;
    assert.equal(cards.length, 1);
    const sensor = /--sensor (\S+)/.exec(cards[0].ifSelected.cli)?.[1];
    assert.ok(sensor, "prepare must offer the selected measurement address");
    call(["arc", "plan", created.arcId, "--question", "Boundary installed question", "--sensor", sensor, "--prediction", json({
      goal: "Boundary fixture finishes.", observation: "Fixture prepared.", hypothesis: "The fixture runs once.",
      alternative: "No provider code runs.", intervention: "Run installed check.", falsifier: "Unknown before provider code or repeated import.",
    })]);
    return { root, call, arc: created.arcId };
  }
  const runDir = (root, arc, run = "run-000001") => join(root, ".arc-loop", "arcs", arc, "loops", "loop-000001", "turns", "turn-000001", "runs", run);

  // 1. The shipped skill is installed and carries the generic choice guidance.
  {
    const root = join(out, "skill"); fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(join(root, "package.json"), json({ name: "arc47-skill-check", private: true, type: "module" }));
    const installed = spawnSync("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", tgz], { cwd: root, encoding: "utf8", timeout: 120_000 });
    assert.equal(installed.status, 0, installed.stderr);
    const cli = fs.realpathSync(join(root, "node_modules", ".bin", "arc-loop"));
    const added = spawnSync(process.execPath, [cli, "skills", "add", "--no-global", "--json"], { cwd: root, encoding: "utf8", timeout: 60_000 });
    assert.equal(added.status, 0, added.stdout + added.stderr);
    const skill = read(join(root, ".agents", "skills", "arc-loop", "SKILL.md"));
    assert.match(skill, /Use what is already available before adding anything/);
    assert.match(skill, /If they answer it, use them and stop without installing or adding anything/);
    assert.match(skill, /Not installing is a valid outcome; never install to make a check or criterion pass or only to test it/);
    assert.match(skill, /installation, availability or a card is not application/);
    assert.doesNotMatch(skill, /install it with the standard mechanism for that project only within your authority/);
    report.cases.skill = { installed: true, guidance: true, sha256: sha(join(root, ".agents", "skills", "arc-loop", "SKILL.md")) };
    save();
  }

  // 2. Invalid contract input is a pure preflight refusal: no dispatch, NOT_STARTED.
  {
    const entry = `import { writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
writeFileSync(fileURLToPath(new URL("../../../loaded.txt", import.meta.url)), "loaded");
export const observe = () => ({ status: "observed", file: "target.txt" });\n`;
    const p = project("invalid-input", entry, "() => ({ wrong: true })");
    const failed = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
    assert.match(failed.stdout + failed.stderr, /INVALID_TOOL_INPUT/);
    assert.equal(fs.existsSync(join(p.root, "loaded.txt")), false);
    assert.equal(fs.existsSync(join(runDir(p.root, p.arc), "dispatch.json")), false);
    const shown = p.call(["arc", "show", p.arc]).data;
    assert.equal(shown.loops[0].turns[0].runs[0].delivery, "NOT_STARTED");
    report.cases.invalidInput = { refused: true, dispatch: false, delivery: "NOT_STARTED", providerImported: false };
    save();
  }

  // 3. A side-effectful provider module runs only after dispatch; a fresh-process
  // retry of the same assignment returns OUTCOME_UNKNOWN and does not import again.
  {
    const entry = `import { appendFileSync, existsSync } from "node:fs"; import { fileURLToPath } from "node:url";
const root = "../../../";
const dispatch = existsSync(fileURLToPath(new URL(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json", import.meta.url)));
appendFileSync(fileURLToPath(new URL(root + "import.log", import.meta.url)), JSON.stringify({ dispatch }) + "\\n");
throw new Error("import failed after marker");
export const observe = () => ({ status: "observed", file: "target.txt" });\n`;
    const p = project("side-effect-import", entry);
    const first = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
    assert.match(first.stdout + first.stderr, /import failed after marker/);
    assert.equal(fs.existsSync(join(runDir(p.root, p.arc), "dispatch.json")), true);
    assert.deepEqual(read(join(p.root, "import.log")).trim().split("\n").map(line => JSON.parse(line)), [{ dispatch: true }]);
    const shown = p.call(["arc", "show", p.arc]).data;
    assert.equal(shown.loops[0].turns[0].runs[0].delivery, "OUTCOME_UNKNOWN");
    const address = `${p.arc}/loop-000001/turn-000001/run-000001`;
    const retry = p.call(["arc", "check", p.arc, "--address", address], 2);
    assert.match(retry.stdout + retry.stderr, /OUTCOME_UNKNOWN/);
    assert.equal(read(join(p.root, "import.log")).trim().split("\n").length, 1);
    report.cases.sideEffectImport = { dispatchBeforeImport: true, delivery: "OUTCOME_UNKNOWN", retryRefused: true, imports: 1 };
    save();
  }

  // 4. A handler failure after dispatch with code-like wording stays unknown and unrepeated.
  {
    const entry = `import { appendFileSync, existsSync } from "node:fs";
export function observe(input, context) {
  const root = context.projectDir + "/";
  const seen = existsSync(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(root + "calls.log", JSON.stringify({ dispatch: seen }) + "\\n");
  throw new Error("MISSING_PROVIDER_EXPORT: handler failed after side effect");
}\n`;
    const p = project("handler-failure", entry);
    const first = p.call(["arc", "check", p.arc, "--target", "target.txt"], 2);
    assert.match(first.stdout + first.stderr, /MISSING_PROVIDER_EXPORT/);
    assert.equal(read(join(p.root, "calls.log")).trim().split("\n").length, 1);
    const shown = p.call(["arc", "show", p.arc]).data;
    assert.equal(shown.loops[0].turns[0].runs[0].delivery, "OUTCOME_UNKNOWN");
    const address = `${p.arc}/loop-000001/turn-000001/run-000001`;
    const retry = p.call(["arc", "check", p.arc, "--address", address], 2);
    assert.match(retry.stdout + retry.stderr, /OUTCOME_UNKNOWN/);
    assert.equal(read(join(p.root, "calls.log")).trim().split("\n").length, 1);
    report.cases.handlerFailure = { dispatch: true, delivery: "OUTCOME_UNKNOWN", retryRefused: true, calls: 1 };
    save();
  }

  console.log("report", join(out, "report.json"));
  console.log(json(report, null, 2));
}
