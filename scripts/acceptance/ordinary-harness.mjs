// Node 26, npm 12. Installed acceptance for Arc 48 ordinary-arc harness evolution.
// Usage: node scripts/acceptance/ordinary-harness.mjs /absolute/path/arc-loop-0.40.0.tgz
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tgz = resolve(process.argv[2] ?? "");
assert.ok(process.argv[2] && existsSync(tgz), "pass the packed arc-loop archive");
const hash = value => createHash("sha256").update(value).digest("hex");
const root = mkdtempSync(join(tmpdir(), "installed48-"));
const projectA = join(root, "project-a"), projectB = join(root, "project-b"), home = join(root, "home");
for (const p of [projectA, projectB, home, join(home, ".codex"), join(home, ".claude"), join(root, "tmp")]) mkdirSync(p, { recursive: true });
const env = {
  PATH: process.env.PATH, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"), TMPDIR: join(root, "tmp"),
  XDG_CONFIG_HOME: join(home, ".config"), XDG_CACHE_HOME: join(home, ".cache"),
  XDG_DATA_HOME: join(home, ".local/share"), NO_COLOR: "1",
};
function install(cwd) {
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "accept-48-" + hash(cwd).slice(0, 8), private: true }));
  const result = spawnSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline", tgz], {
    cwd, env: { ...env, npm_config_cache: process.env.npm_config_cache ?? join(process.env.HOME, ".npm") },
    encoding: "utf8", timeout: 120000, maxBuffer: 32 * 1024 * 1024,
  });
  assert.equal(result.status, 0, result.stderr);
  return join(cwd, "node_modules/.bin/arc-loop");
}
function call(cwd, args, status = 0, full = false) {
  const result = spawnSync(join(cwd, "node_modules/.bin/arc-loop"), [...args, ...(full ? ["--full-output"] : []), "--json"], {
    cwd, env, encoding: "utf8", timeout: 60000, maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(result.status, status, `${args.join(" ")}: ${result.stdout} ${result.stderr}`);
  return JSON.parse(result.stdout);
}
function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}: ${result.stdout} ${result.stderr}`);
  return result.stdout;
}
const momentsOf = cta => (cta?.commands ?? []).flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
const momentIds = (cwd, moment) => call(cwd, ["prepare", "--moment", moment]).momentTools.items.map(item => item.id).sort();
const filesHash = dir => {
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir, { recursive: true }).map(String).sort()
    .filter(name => existsSync(join(dir, name)) && statSync(join(dir, name)).isFile())
    .map(name => [name, hash(readFileSync(join(dir, name)))]));
};
function writeLocalPackage(project, name, version, rule, extra = "") {
  const pkg = join(project, "tools", name);
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), JSON.stringify({
    name, version, private: true, type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs" },
  }, null, 2));
  writeFileSync(join(pkg, "tools.json"), JSON.stringify({ tools: [{
    id: "comparison-sheet",
    role: "guide",
    execution: "computational",
    moments: ["planning", "tool-choice"],
    purpose: "Build the product-specific comparison sheet material from the selected rule.",
    inputSchema: { type: "object", additionalProperties: false, required: ["sections"],
      properties: { sections: { type: "array", items: { type: "string" }, minItems: 1 } } },
    entry: "./entry",
    export: "comparisonSheet",
  }] }, null, 2));
  writeFileSync(join(pkg, "entry.mjs"), `import { appendFileSync } from "node:fs";
import { join } from "node:path";
export function comparisonSheet(input, context) {
  appendFileSync(join(context.projectDir, "comparison-calls.log"), ${JSON.stringify(rule)} + "\\n");
  return { rule: ${JSON.stringify(rule)}, material: ${JSON.stringify(rule + ": ")} + input.sections.join(" | ")${extra} };
}
`);
  return pkg;
}
const archive = readFileSync(tgz);
const archiveSha256 = hash(archive);
const checks = {};

const exeA = install(projectA);
install(projectB);
const installedVersion = JSON.parse(readFileSync(join(projectA, "node_modules/arc-loop/package.json"), "utf8")).version;
assert.notEqual(installedVersion, "0.39.2", "candidate must be newer than 0.39.2");
assert.equal(spawnSync(exeA, ["--version"], { cwd: projectA, env, encoding: "utf8" }).stdout.trim(), installedVersion);
assert.ok(readFileSync(join(projectA, "node_modules/arc-loop/src/skills/arc-loop/SKILL.md"), "utf8")
  .includes("Let repeated work become a project tool, even without an error."));
const coreBefore = filesHash(join(projectA, "node_modules/arc-loop"));
const coreBeforeB = filesHash(join(projectB, "node_modules/arc-loop"));
assert.deepEqual(coreBefore, coreBeforeB, "same installed core bytes in two projects");

// 1) Opt-in harness package gains repeated-work-guide while old actions keep their moments.
assert.equal(call(projectA, ["prepare", "--all-tools"]).tools.items.some(x => x.id === "repeated-work-guide"), false);
call(projectA, ["tools", "add", "@arc-loop/harness-improvement"]);
const activeHarness = call(projectA, ["tools", "list"]).filter(x => x.state === "active" && ["harness-change-guide", "harness-repetition-sensor", "repeated-work-guide"].includes(x.id));
assert.equal(activeHarness.length, 3);
assert.deepEqual(momentIds(projectA, "planning"), ["harness-change-guide", "harness-repetition-sensor", "repeated-work-guide"]);
assert.deepEqual(momentIds(projectA, "tool-choice"), ["repeated-work-guide"]);
assert.deepEqual(momentIds(projectA, "assessment"), ["harness-change-guide", "harness-repetition-sensor", "repeated-work-guide"]);
assert.deepEqual(momentIds(projectA, "deviation"), ["harness-change-guide", "harness-repetition-sensor"]);
assert.equal(momentIds(projectA, "handover").length, 0);
const card = call(projectA, ["prepare", "--moment", "planning"]).momentTools.items.find(x => x.id === "repeated-work-guide");
assert.equal(card.input.mcp.status, "registered");
assert.match(card.input.cli, /tools call repeated-work-guide --schema/);

// 2) Guide inputs: create, ready analog, one-off and missing boundary facts.
const stateBeforeGuide = { tools: readFileSync(join(projectA, "arc-loop.tools.json"), "utf8"), arc: filesHash(join(projectA, ".arc-loop")) };
const baseRepeat = {
  operation: "Pair every active section with both variants and editorial decisions by hand.",
  subject: "editorial comparison sheet for the editor",
  evidence: "fixture:variants-issue-03.json + editorial-decisions.json",
  repetition: "repeated",
  cost: { occurrences: 4, manualSteps: 11 },
  existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none", checked: "npm run lint-content and arc-loop tools list checked" },
  productBoundary: { acceptedDecision: "Show both variants side by side per active section with decision links.", exclusion: "Exclude retired launch-promo; no feedback is unknown, not approval." },
  proposed: { action: "create-local", owner: "editorial owner", place: "tools/compare-sheet", authority: "project owner grants local tools", reconsiderWhen: "sections or decisions stop changing" },
};
const create = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify(baseRepeat)]).result;
assert.equal(create.options.find(x => x.action === "create-local").fit, "consistent");
assert.equal(create.requiredJustification.complete, true);
assert.equal(create.cost.manualSteps, 11);
assert.match(create.requiredJustification.localToolBoundary, /need not become a shared package/);
assert.match(create.boundary, /does not decide/);
const ready = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({ ...baseRepeat,
  existingMeans: { productCommand: "available", projectTools: "none", readyAnalog: "exists", readyAnalogName: "npm run compare-sheet" },
  proposed: { ...baseRepeat.proposed, action: "create-local" } })]).result;
assert.equal(ready.options.find(x => x.action === "use-ready").fit, "consistent");
assert.equal(ready.options.find(x => x.action === "create-local").fit, "not-indicated");
assert.match(ready.requiredJustification.review.join(" "), /product command or ready analog exists|ready analog exists: use it/i);
const oneOff = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({ ...baseRepeat,
  repetition: "one-off", existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none" },
  proposed: { ...baseRepeat.proposed, action: "create-local" } })]).result;
assert.equal(oneOff.options.find(x => x.action === "leave-alone").fit, "consistent");
assert.equal(oneOff.options.find(x => x.action === "create-local").fit, "not-indicated");
assert.match(oneOff.requiredJustification.review.join(" "), /one-off task does not justify/);
const commandReady = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({ ...baseRepeat,
  existingMeans: { productCommand: "available", projectTools: "none", readyAnalog: "none" },
  proposed: { ...baseRepeat.proposed, action: "create-local" } })]).result;
assert.equal(commandReady.options.find(x => x.action === "use-ready").fit, "consistent");
assert.equal(commandReady.options.find(x => x.action === "create-local").fit, "not-indicated");
assert.match(commandReady.requiredJustification.review.join(" "), /product command or ready analog exists/);
const noCost = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({ ...baseRepeat,
  cost: {}, existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none" },
  proposed: { ...baseRepeat.proposed, action: "create-local" } })]).result;
assert.equal(noCost.options.find(x => x.action === "create-local").fit, "undetermined");
assert.equal(noCost.requiredJustification.complete, false);
assert.match(noCost.requiredJustification.review.join(" "), /Measure the repeated cost/);
const incomplete = call(projectA, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({ ...baseRepeat,
  existingMeans: { productCommand: "absent", projectTools: "not-checked", readyAnalog: "none" },
  productBoundary: { acceptedDecision: "Show both variants side by side." },
  proposed: { ...baseRepeat.proposed, action: "create-local" } })]).result;
assert.equal(incomplete.options.find(x => x.action === "create-local").fit, "undetermined");
assert.match(incomplete.requiredJustification.review.join(" "), /Check the product's standard command/);
assert.match(incomplete.requiredJustification.review.join(" "), /accepted product decision and this product's exclusion/);
assert.equal(incomplete.productBoundary.complete, false);
assert.equal(readFileSync(join(projectA, "arc-loop.tools.json"), "utf8"), stateBeforeGuide.tools, "guide writes no configuration");
assert.deepEqual(filesHash(join(projectA, ".arc-loop")), stateBeforeGuide.arc, "guide writes no records");

// 3) Two projects on one core use different local rules through the existing explicit tool contract.
const historyBefore = call(projectA, ["arc", "create", "--ideal", "Editor compares two variants from the sheet.",
  "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Editor reads both variants side by side." }])]);
assert.equal(historyBefore.arcId, "arc-000001");
const stateA = filesHash(join(projectA, ".arc-loop"));
const pkgA = writeLocalPackage(projectA, "comparison-tools", "1.0.0", "rule-A: exclude launch-promo, keep missing rows");
const pkgB = writeLocalPackage(projectB, "comparison-tools", "1.0.0", "rule-B: plain checklist with different exclusion");
run(projectA, "npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--save-dev", pkgA]);
run(projectB, "npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--save-dev", pkgB]);
call(projectA, ["tools", "add", "comparison-tools"]);
call(projectB, ["tools", "add", "comparison-tools"]);
const rawA = call(projectA, ["tools", "call", "comparison-sheet", "--payload", JSON.stringify({ sections: ["intro", "care"] })]);
const rawB = call(projectB, ["tools", "call", "comparison-sheet", "--payload", JSON.stringify({ sections: ["intro", "care"] })]);
const callA = rawA.result, callB = rawB.result;
assert.match(callA.material, /^rule-A: exclude launch-promo, keep missing rows: intro \| care$/);
assert.match(callB.material, /^rule-B: plain checklist with different exclusion: intro \| care$/);
assert.notEqual(callA.material, callB.material);
assert.equal(rawA.tool.package, "comparison-tools");
assert.equal(rawA.tool.role, "guide");
assert.equal(rawA.tool.execution, "computational");
assert.ok(!readFileSync(join(projectA, "arc-loop.tools.json"), "utf8").includes("rule-B"));
assert.ok(!readFileSync(join(projectB, "arc-loop.tools.json"), "utf8").includes("rule-A"));
assert.deepEqual(filesHash(join(projectA, "node_modules/arc-loop")), coreBefore, "project A core bytes unchanged");
assert.deepEqual(filesHash(join(projectB, "node_modules/arc-loop")), coreBeforeB, "project B core bytes unchanged");

// Replace by archiving the old revision, then installing and attaching the new rule.
const logBeforeReplace = readFileSync(join(projectA, "comparison-calls.log"), "utf8");
call(projectA, ["tools", "archive", "comparison-tools", "--tool", "comparison-sheet", "--reason", "Editorial rule changed to rule-A2"]);
call(projectA, ["tools", "call", "comparison-sheet", "--payload", JSON.stringify({ sections: ["intro"] })], 2);
assert.equal(readFileSync(join(projectA, "comparison-calls.log"), "utf8"), logBeforeReplace, "archived action does not run");
const archivedRow = call(projectA, ["tools", "list"]).find(x => x.state === "archived");
assert.equal(archivedRow.reason, "Editorial rule changed to rule-A2");
assert.ok(archivedRow.revision);
assert.deepEqual(filesHash(join(projectA, ".arc-loop")), stateA, "old Arc Loop facts survive archive");
assert.equal(call(projectA, ["arc", "show", "arc-000001"]).arcId, "arc-000001");
rmSync(join(projectA, "node_modules/comparison-tools"), { recursive: true, force: true });
const pkgA2 = writeLocalPackage(projectA, "comparison-tools", "2.0.0", "rule-A2: narrowed to active sections only");
run(projectA, "npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--save-dev", pkgA2]);
call(projectA, ["tools", "add", "comparison-tools"]);
const rawA2 = call(projectA, ["tools", "call", "comparison-sheet", "--payload", JSON.stringify({ sections: ["intro"] })]);
const callA2 = rawA2.result;
assert.match(callA2.material, /^rule-A2: narrowed to active sections only: intro$/);
assert.notEqual(rawA2.tool.revision, archivedRow.revision);

// Live MCP session: disabling/archiving removes authority at call time and prevents the handler from running.
const logBeforeDisable = readFileSync(join(projectA, "comparison-calls.log"), "utf8");
const child = spawn(exeA, ["--mcp"], { cwd: projectA, env, stdio: ["pipe", "pipe", "pipe"] });
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
let seq = 0;
async function rpc(method, params) {
  const id = ++seq;
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  for (;;) {
    const row = await lines.next();
    assert.equal(row.done, false);
    const reply = JSON.parse(row.value);
    if (reply.id === id) return reply;
  }
}
await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "accept-48", version: "1" } });
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const listed = (await rpc("tools/list", {})).result.tools.map(x => x.name);
assert.ok(listed.includes("tools_call_comparison-sheet"));
call(projectA, ["tools", "disable", "comparison-tools", "--tool", "comparison-sheet"]);
const stale = await rpc("tools/call", { name: "tools_call_comparison-sheet", arguments: { payload: { sections: ["intro"] } } });
assert.ok(stale.error || stale.result.isError);
assert.match(JSON.stringify(stale), /TOOL_NOT_ACTIVE/);
assert.equal(readFileSync(join(projectA, "comparison-calls.log"), "utf8"), logBeforeDisable, "disabled action does not run");
child.stdin.end();
// Project B remains enabled and independent after A is disabled.
const callB2 = call(projectB, ["tools", "call", "comparison-sheet", "--payload", JSON.stringify({ sections: ["intro"] })]).result;
assert.match(callB2.material, /^rule-B:/);
assert.equal(call(projectA, ["tools", "call", "comparison-sheet", "--payload", "{}"], 2).code, "COMMAND_NOT_FOUND");

// Existing core bytes are still the same installed distribution; no SDK role extension was needed.
assert.deepEqual(filesHash(join(projectA, "node_modules/arc-loop")), coreBefore);
assert.deepEqual(filesHash(join(projectB, "node_modules/arc-loop")), coreBeforeB);
checks["repeated-work-guide"] = "opt-in package exposes repeated-work-guide at planning/tool-choice/assessment; create/create-ready/one-off/incomplete inputs produce consistent/not-indicated/undetermined with explicit review; calls write no config or records";
checks["ISC-4"] = "two projects on one core use different local rules via existing project-tool contract; archive preserves reason and old records, disabled/archived action returns TOOL_NOT_ACTIVE and its handler does not run; core bytes unchanged and no SDK role extension used";

const report = {
  arc: "arc-000048", version: installedVersion, archive: tgz, archiveSha256,
  node: process.version, checks,
  projects: { a: projectA, b: projectB }, root,
  coreFiles: Object.keys(coreBefore).length,
};
writeFileSync(join(root, "report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ report: join(root, "report.json"), version: report.version, archiveSha256, checks }, null, 2));
