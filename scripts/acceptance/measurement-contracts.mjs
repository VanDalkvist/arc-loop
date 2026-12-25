// node scripts/acceptance/measurement-contracts.mjs /abs/arc-loop.tgz /abs/arc-loop-arch-boundary.tgz
// Node 26, npm 12, POSIX. Installs only disposable copies in a temporary consumer.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

const hostTgz = resolve(process.argv[2] ?? ""), boundaryTgz = resolve(process.argv[3] ?? "");
if (!process.argv[2] || !process.argv[3]) throw Error("usage: measurement-contracts.mjs <arc-loop.tgz> <arch-boundary.tgz>");
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const out = mkdtempSync(join(tmpdir(), "arc39-")), cwd = join(out, "consumer");
mkdirSync(cwd);
process.chdir(cwd);
console.log("evidence", out);
const report = { hostTgz, hostSha256: sha(hostTgz), boundaryTgz, boundarySha256: sha(boundaryTgz),
  node: process.version, npm: spawnSync("npm", ["-v"], { encoding: "utf8" }).stdout.trim(), cases: {} };
const flush = () => writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
flush();
const env = { ...process.env, NO_COLOR: "1", npm_config_cache: process.env.npm_config_cache ?? join(process.env.HOME, ".npm") };
function exec(command, args, options = {}) {
  const r = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 180_000, maxBuffer: 32 * 1024 * 1024, ...options });
  if (r.status !== 0) throw Error(`${command} ${args.join(" ")} failed (${r.status}): ${r.stderr || r.stdout}`);
  return r.stdout;
}
const npm = (...args) => exec("npm", ["--ignore-scripts", "--no-audit", "--no-fund", ...args]);
const packStage = (stage, packDir) => {
  mkdirSync(packDir, { recursive: true });
  exec("npm", ["pack", "--silent", "--pack-destination", packDir], { cwd: stage });
  return join(packDir, readdirSync(packDir).find(name => name.endsWith(".tgz")));
};
const cliPath = join(cwd, "node_modules/.bin/arc-loop");
const cli = (...args) => {
  const text = exec(cliPath, [...args, "--json"], { timeout: 90_000 });
  try { return JSON.parse(text); } catch { throw Error("non-JSON " + args.join(" ") + ": " + text.slice(0, 500)); }
};
const text = (...args) => exec(cliPath, args, { timeout: 90_000 });
const write = (path, content) => { mkdirSync(join(cwd, path, ".."), { recursive: true }); writeFileSync(join(cwd, path), content); };
const json = (path, value) => write(path, JSON.stringify(value, null, 2) + "\n");

const criterionEffect = "Effect diagnostics report no errors for the assigned file.";
const criterionBoundary = "AP-020 boundary sensor reports no finding for the assigned file.";
const goodEffect = `import { Effect } from "effect";\n\nexport const program = Effect.gen(function* () {\n  const n = yield* Effect.succeed(1);\n  yield* Effect.log("counted");\n  return n;\n});\n`;
const badEffect = goodEffect.replace("yield* Effect.log", "Effect.log");
const boundaryBad = `const accepts = v => v === '0.1.0' || v === '0.1.1';
export function observe(reply) {
  if (reply.tool.package !== '@arc-loop/effect-quality' || !accepts(reply.tool.version)) return reject();
  const data = reply.response, counts = data.summary;
  return result(counts.errors === 0 ? 'PASS' : 'FAIL');
}
`;
json("tsconfig.json", { compilerOptions: { strict: true, noEmit: true, skipLibCheck: true,
  target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext",
  plugins: [{ name: "@effect/language-service" }] }, include: ["*.ts"] });
const usePlugin = (on) => json("tsconfig.json", { compilerOptions: { strict: true, noEmit: true, skipLibCheck: true,
  target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext",
  ...(on ? { plugins: [{ name: "@effect/language-service" }] } : {}) }, include: ["*.ts"] });
write("clean.ts", goodEffect);
write("floating.ts", badEffect);
write("unchecked.ts", badEffect);
write("boundary-clean.ts", "export const value = 1;\n");
write("boundary-bad.ts", boundaryBad);

json("package.json", { name: "accept-39", private: true, type: "module" });
npm("install", hostTgz, "effect@4.2.1", "typescript@5.9.3", "@effect/language-service@0.87.5", boundaryTgz);
const hostVersion = JSON.parse(readFileSync(join(cwd, "node_modules/arc-loop/package.json"), "utf8")).version;
const bundledQuality = join(cwd, "node_modules/arc-loop/node_modules/@arc-loop/effect-quality");
const originalQuality = Object.fromEntries(["package.json", "tools.json", "contract.cjs", "entry.mjs"]
  .map(name => [name, readFileSync(join(bundledQuality, name))]));
const providerVersion = JSON.parse(originalQuality["package.json"].toString("utf8")).version;
report.host = { version: hostVersion, files: readdirSync(join(cwd, "node_modules/arc-loop")).sort() };
console.log("installed host", hostVersion, "provider", providerVersion);

function experiment(key, fn) {
  try { report.cases[key] = { pass: true, ...fn() }; console.log("PASS", key); }
  catch (error) { report.cases[key] = { pass: false, error: error.stack }; console.error("FAIL", key, error.message); process.exitCode = 1; }
  flush();
}

// 1. Both providers are discovered through the same project composition; the catalog only exposes metadata.
let toolsInitial;
experiment("1-two-contracts-attached", () => {
  cli("tools", "add", "@arc-loop/effect-quality");
  cli("tools", "add", "@arc-loop/arch-boundary", "--tool", "effect-boundary");
  toolsInitial = cli("tools", "list").filter(row => row.measurement);
  const byPackage = Object.fromEntries(toolsInitial.map(row => [row.package, row]));
  assert.equal(byPackage["@arc-loop/effect-quality"].measurement.contract, "effect-file-no-errors");
  assert.equal(byPackage["@arc-loop/effect-quality"].measurement.criterion, criterionEffect);
  assert.equal(byPackage["@arc-loop/arch-boundary"].measurement.contract, "ap-020-file-boundary");
  assert.equal(byPackage["@arc-loop/arch-boundary"].measurement.criterion, criterionBoundary);
  assert.notEqual(byPackage["@arc-loop/effect-quality"].measurement.fingerprint,
    byPackage["@arc-loop/arch-boundary"].measurement.fingerprint);
  assert.match(text("tools", "call", "--help"), new RegExp(criterionEffect.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(text("tools", "call", "--help"), new RegExp(criterionBoundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  return { contracts: toolsInitial.map(row => [row.package, row.id, row.measurement]) };
});

function planArc(ideal, criterion, target) {
  const { arcId } = cli("arc", "create", "--ideal", ideal, "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Receipt measured." }]));
  cli("arc", "plan", arcId, "--question", `Can ${target} be measured for this criterion?`, "--prediction", JSON.stringify({
    goal: criterion, observation: "Assigned file exists.", hypothesis: "The active contract confirms coverage.",
    alternative: "The report is an unconfirmed self-assessment.", intervention: "arc check on the assigned file.",
    falsifier: "Inconclusive, foreign or incomplete result.", checks: [criterion],
  }));
  return arcId;
}
const arcCheck = (arcId, target, extra = []) => cli("arc", "check", arcId, "--target", target, ...extra);

let effectArc, effectFingerprint, effectOldVersion;
experiment("2-effect-through-common-path", () => {
  effectArc = planArc("The assigned Effect file is measured.", criterionEffect, "clean.ts");
  const clean = arcCheck(effectArc, "clean.ts");
  assert.equal(clean.result.status, "SATISFIED");
  assert.equal(clean.observations.checks[0].outcome, "PASS");
  assert.equal(clean.observations.checks[0].measurement.mapping, "effect-file-no-errors");
  assert.equal(clean.state, "VERIFIED");
  effectFingerprint = clean.observations.checks[0].measurement.contractSha256;
  effectOldVersion = clean.observations.checks[0].measurement.tool.version;
  assert.equal(effectOldVersion, providerVersion);
  assert.equal(cli("arc", "verify", effectArc).state, "VERIFIED");
  cli("arc", "assess", effectArc, "--judgement", JSON.stringify({ summary: "Effect file measured clean.", verdict: "reached", evidence: [{ criterionId: "ISC-1" }] }));
  const brokenArc = planArc("The assigned broken Effect file is measured.", criterionEffect, "floating.ts");
  const broken = arcCheck(brokenArc, "floating.ts");
  assert.equal(broken.result.status, "FAILED");
  assert.equal(broken.observations.checks[0].outcome, "FAIL");
  assert.match(broken.observations.checks[0].observed, /1 errors/);
  return { clean: clean.result.status, broken: broken.result.status, fingerprint: effectFingerprint };
});

experiment("3-boundary-second-contract-through-same-path", () => {
  const clean = planArc("The assigned boundary file is measured.", criterionBoundary, "boundary-clean.ts");
  const cleanRun = arcCheck(clean, "boundary-clean.ts");
  assert.equal(cleanRun.result.status, "SATISFIED");
  assert.equal(cleanRun.observations.checks[0].outcome, "PASS");
  assert.equal(cleanRun.observations.checks[0].measurement.mapping, "ap-020-file-boundary");
  assert.notEqual(cleanRun.observations.checks[0].measurement.contractSha256, effectFingerprint);
  assert.equal(cleanRun.observations.checks[0].measurement.tool.package, "@arc-loop/arch-boundary");
  assert.equal(cleanRun.state, "VERIFIED");
  cli("arc", "decide", clean, "--decision", "boundary clean", "--reason", "No AP-020 finding for the pinned file.");
  cli("arc", "assess", clean, "--judgement", JSON.stringify({ summary: "Boundary file measured clean.", verdict: "reached", evidence: [{ criterionId: "ISC-1" }] }));
  const bad = planArc("The assigned bad boundary file is measured.", criterionBoundary, "boundary-bad.ts");
  const badRun = arcCheck(bad, "boundary-bad.ts");
  assert.equal(badRun.result.status, "FAILED");
  assert.equal(badRun.observations.checks[0].outcome, "FAIL");
  return { cleanArc: clean, badArc: bad, cleanStatus: cleanRun.result.status, badStatus: badRun.result.status,
    contract: cleanRun.observations.checks[0].measurement.mapping,
    fingerprint: cleanRun.observations.checks[0].measurement.contractSha256 };
});

experiment("4-incomplete-coverage-is-not-pass", () => {
  usePlugin(false);
  try {
    const arc = planArc("The unconfigured file is measured.", criterionEffect, "unchecked.ts");
    const run = arcCheck(arc, "unchecked.ts");
    assert.equal(run.result.status, "INCOMPLETE");
    assert.equal(run.observations.checks[0].outcome, "INCONCLUSIVE");
    assert.match(run.observations.checks[0].observed, /No confirmed observation/);
    return { status: run.result.status, observed: run.observations.checks[0].observed };
  } finally { usePlugin(true); }
});

experiment("5-core-has-no-provider-branch-and-ap020-clears", () => {
  const hostRoot = join(cwd, "node_modules/arc-loop");
  const skill = readFileSync(join(hostRoot, "src/skills/arc-loop/SKILL.md"), "utf8");
  const core = [
    ...readdirSync(join(hostRoot, "dist/modules"), { recursive: true }).filter(x => x.endsWith(".js")).map(x => join(hostRoot, "dist/modules", x)),
    join(hostRoot, "dist/composition/arc-loop.js"),
  ];
  const forbidden = ["@arc-loop/effect-quality", "effect-file-diagnostics", criterionEffect, "effect-file-no-errors"];
  for (const token of forbidden) {
    assert.equal(skill.includes(token), false, "skill contains " + token);
    for (const file of core) assert.equal(readFileSync(file, "utf8").includes(token), false, `${file} contains ${token}`);
  }
  const inspect = (file, source, role = "application") =>
    cli("tools", "call", "effect-boundary", "--payload", JSON.stringify({ file, source, role })).result;
  const newSource = readFileSync(join(hostRoot, "dist/modules/evidence-delivery/index.js"), "utf8");
  const newReport = inspect("dist/modules/evidence-delivery/index.js", newSource);
  assert.equal(newReport.status, "pattern-not-found");
  const oldSource = exec("git", ["show", "269c9bb:src/modules/evidence-delivery/index.ts"], { cwd: repoRoot });
  const oldReport = inspect("src/modules/evidence-delivery/index.ts", oldSource);
  assert.equal(oldReport.status, "review");
  assert.equal(oldReport.findings.length, 1);
  return { newStatus: newReport.status, oldStatus: oldReport.status,
    oldFindings: oldReport.findings.length, scannedCoreFiles: core.length };
});

let packagingCase;
experiment("6-compatible-packaging-change-without-core-release", () => {
  const stage = join(out, "quality-0.2.1"), packDir = join(out, "pack-0.2.1");
  cpSync(bundledQuality, stage, { recursive: true }); mkdirSync(packDir);
  const pkg = JSON.parse(readFileSync(join(stage, "package.json"), "utf8"));
  const [major, minor, patch] = providerVersion.split(".").map(Number);
  const compatibleVersion = `${major}.${minor}.${patch + 1}`;
  pkg.version = compatibleVersion;
  pkg.description = pkg.description + " (compatible packaging repack)";
  writeFileSync(join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  writeFileSync(join(stage, "README.md"), readFileSync(join(stage, "README.md"), "utf8") + "\nPackaging-only change.\n");
  const tgz = packStage(stage, packDir);
  npm("install", "--no-save", tgz);
  const rootCopy = join(cwd, "node_modules/@arc-loop/effect-quality");
  assert.equal(JSON.parse(readFileSync(join(rootCopy, "package.json"), "utf8")).version, compatibleVersion);
  assert.deepEqual(readFileSync(join(rootCopy, "tools.json")), originalQuality["tools.json"]);
  assert.deepEqual(readFileSync(join(rootCopy, "contract.cjs")), originalQuality["contract.cjs"]);
  const pinnedBefore = cli("tools", "list").find(row => row.package === "@arc-loop/effect-quality");
  assert.equal(pinnedBefore.version, providerVersion);
  cli("tools", "remove", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  const [readded] = cli("tools", "add", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  assert.equal(readded.version, compatibleVersion);
  assert.equal(readded.measurement.fingerprint, effectFingerprint);
  assert.notEqual(readded.revision, toolsInitial.find(row => row.package === "@arc-loop/effect-quality").revision);
  const oldReceipt = cli("arc", "verify", effectArc);
  assert.equal(oldReceipt.state, "VERIFIED");
  assert.equal(oldReceipt.observations.checks[0].measurement.tool.version, effectOldVersion);
  const arc = planArc("The repacked provider still measures.", criterionEffect, "clean.ts");
  const run = arcCheck(arc, "clean.ts");
  assert.equal(run.result.status, "SATISFIED");
  assert.equal(run.observations.checks[0].measurement.tool.version, compatibleVersion);
  assert.equal(run.observations.checks[0].measurement.contractSha256, effectFingerprint);
  assert.equal(sha(hostTgz), report.hostSha256);
  packagingCase = { compatibleVersion, tgz, newArc: arc };
  return { compatibleVersion, oldReceiptState: oldReceipt.state, newToolVersion: compatibleVersion,
    unchangedCoreSha256: report.hostSha256 };
});

experiment("7-changed-contract-is-not-silently-compatible", () => {
  const stage = join(out, "quality-changed"), packDir = join(out, "pack-changed");
  cpSync(join(cwd, "node_modules/@arc-loop/effect-quality"), stage, { recursive: true }); mkdirSync(packDir);
  const pkg = JSON.parse(readFileSync(join(stage, "package.json"), "utf8"));
  const [major, minor, patch] = pkg.version.split(".").map(Number);
  const version = `${major}.${minor}.${patch + 1}`;
  pkg.version = version;
  writeFileSync(join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  const changed = readFileSync(join(stage, "contract.cjs"), "utf8")
    .replace("Effect checked 1/1 assigned files;", "Effect checked 1/1 assigned files [contract changed];");
  assert.notEqual(changed, originalQuality["contract.cjs"].toString("utf8"));
  writeFileSync(join(stage, "contract.cjs"), changed);
  const tgz = packStage(stage, packDir);
  npm("install", "--no-save", tgz);
  cli("tools", "remove", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  const [readded] = cli("tools", "add", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  assert.notEqual(readded.measurement.fingerprint, effectFingerprint);
  const old = cli("arc", "verify", effectArc);
  assert.equal(old.state, "CONTRACT_UNAVAILABLE");
  assert.deepEqual(old.contractUnavailable, ["check-0001"]);
  assert.equal(old.observations.checks[0].observed, "Effect checked 1/1 assigned files; 0 errors.");
  const arc = planArc("The changed contract measures only new facts.", criterionEffect, "clean.ts");
  const run = arcCheck(arc, "clean.ts");
  assert.equal(run.result.status, "SATISFIED");
  assert.notEqual(run.observations.checks[0].measurement.contractSha256, effectFingerprint);
  assert.match(run.observations.checks[0].observed, /contract changed/);
  assert.equal(cli("arc", "verify", arc).state, "VERIFIED");
  return { version, newFingerprint: readded.measurement.fingerprint,
    oldReceiptState: old.state, newArc: arc };
});

experiment("8-identity-replacement-is-not-silently-accepted", () => {
  const stage = join(out, "quality-fork"), packDir = join(out, "pack-fork");
  mkdirSync(stage); mkdirSync(packDir);
  for (const name of ["tools.json", "contract.cjs", "entry.mjs", "README.md", "LICENSE"])
    writeFileSync(join(stage, name), originalQuality[name] ?? readFileSync(join(bundledQuality, name)));
  const pkg = JSON.parse(originalQuality["package.json"].toString("utf8"));
  pkg.name = "@arc-loop/effect-quality-fork";
  writeFileSync(join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
  const tgz = packStage(stage, packDir);
  npm("install", "--no-save", tgz);
  cli("tools", "remove", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  cli("tools", "add", "@arc-loop/effect-quality-fork", "--tool", "effect-file-diagnostics");
  const old = cli("arc", "verify", effectArc);
  assert.equal(old.state, "CONTRACT_UNAVAILABLE");
  const arc = planArc("The renamed provider measures its own facts.", criterionEffect, "clean.ts");
  const run = arcCheck(arc, "clean.ts");
  assert.equal(run.result.status, "SATISFIED");
  assert.equal(run.observations.checks[0].measurement.tool.package, "@arc-loop/effect-quality-fork");
  assert.equal(run.observations.checks[0].measurement.contractSha256, effectFingerprint);
  assert.equal(cli("arc", "verify", arc).state, "VERIFIED");
  return { oldReceiptState: old.state, forkPackage: "@arc-loop/effect-quality-fork", forkArc: arc };
});

experiment("9-disabled-and-removed-provider-leaves-facts-and-decisions-readable", () => {
  const cleanArc = report.cases["3-boundary-second-contract-through-same-path"].cleanArc;
  const before = cli("arc", "show", cleanArc);
  const beforeRun = before.loops[0].turns[0].runs[0];
  const boundaryDir = join(cwd, "node_modules/@arc-loop/arch-boundary");
  const marker = join(out, "DISABLED_CODE_EXECUTED");
  cli("tools", "disable", "@arc-loop/arch-boundary", "--tool", "effect-boundary");
  // Replace disabled provider code with a side-effect probe; reading must not execute it.
  writeFileSync(join(boundaryDir, "contract.cjs"),
    `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "contract"); throw Error("disabled contract executed");\n`);
  writeFileSync(join(boundaryDir, "modules/effect-boundary/index.mjs"),
    `import {writeFileSync} from "node:fs"; writeFileSync(${JSON.stringify(marker)}, "handler"); throw Error("disabled handler executed");\n`);
  const showDisabled = cli("arc", "show", cleanArc);
  const disabledRun = showDisabled.loops[0].turns[0].runs[0];
  assert.equal(disabledRun.state, "CONTRACT_UNAVAILABLE");
  assert.deepEqual(disabledRun.observations, beforeRun.observations);
  assert.equal(disabledRun.resultSha256, beforeRun.resultSha256);
  assert.deepEqual(disabledRun.decisions, beforeRun.decisions);
  assert.deepEqual(showDisabled.position, before.position);
  assert.equal(showDisabled.assessmentBasis[0].observed, before.assessmentBasis[0].observed);
  const verifyDisabled = cli("arc", "verify", cleanArc);
  assert.equal(verifyDisabled.state, "CONTRACT_UNAVAILABLE");
  assert.deepEqual(verifyDisabled.contractUnavailable, ["check-0001"]);
  assert.equal(verifyDisabled.result.status, "SATISFIED");
  assert.equal(existsSync(marker), false);

  cli("tools", "remove", "@arc-loop/arch-boundary", "--tool", "effect-boundary");
  rmSync(boundaryDir, { recursive: true, force: true });
  const showRemoved = cli("arc", "show", cleanArc);
  const removedRun = showRemoved.loops[0].turns[0].runs[0];
  assert.equal(removedRun.state, "CONTRACT_UNAVAILABLE");
  assert.deepEqual(removedRun.observations, beforeRun.observations);
  assert.deepEqual(removedRun.decisions, beforeRun.decisions);
  assert.deepEqual(showRemoved.position, before.position);
  const verifyRemoved = cli("arc", "verify", cleanArc);
  assert.equal(verifyRemoved.state, "CONTRACT_UNAVAILABLE");
  assert.equal(verifyRemoved.result.status, "SATISFIED");
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(boundaryDir), false);
  return { disabledState: disabledRun.state, removedState: removedRun.state,
    observationPreserved: true, decisionPreserved: true, markerExecuted: false };
});

experiment("10-export-selection-change-is-a-new-contract", () => {
  cli("tools", "remove", "@arc-loop/effect-quality-fork", "--tool", "effect-file-diagnostics");
  const makeStage = (name, interpretName, version) => {
    const stage = join(out, name), packDir = join(out, "pack-" + name);
    cpSync(bundledQuality, stage, { recursive: true }); mkdirSync(packDir);
    writeFileSync(join(stage, "contract.cjs"), `"use strict";
const pick = (tag) => (response, {target, revision}) => ({ outcome: "PASS", observed: tag, coverage: { target, revision } });
exports.input = ({target}) => ({ file: target });
exports.interpret = pick("strict interpretation");
exports.loose = pick("loose interpretation");
`);
    const catalog = JSON.parse(readFileSync(join(stage, "tools.json"), "utf8"));
    catalog.tools[0].measurement.interpret = interpretName;
    writeFileSync(join(stage, "tools.json"), JSON.stringify(catalog, null, 2) + "\n");
    const pkg = JSON.parse(readFileSync(join(stage, "package.json"), "utf8"));
    pkg.version = version;
    writeFileSync(join(stage, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
    return packStage(stage, packDir);
  };
  const firstTgz = makeStage("quality-select-strict", "interpret", "0.2.90");
  npm("install", "--no-save", firstTgz);
  const [strict] = cli("tools", "add", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  const firstArc = planArc("The selected export measures strictly.", criterionEffect, "clean.ts");
  const firstRun = arcCheck(firstArc, "clean.ts");
  assert.equal(firstRun.result.status, "SATISFIED");
  assert.equal(firstRun.observations.checks[0].observed, "strict interpretation");
  const secondTgz = makeStage("quality-select-loose", "loose", "0.2.91");
  npm("install", "--no-save", secondTgz);
  cli("tools", "remove", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  const [loose] = cli("tools", "add", "@arc-loop/effect-quality", "--tool", "effect-file-diagnostics");
  assert.notEqual(loose.measurement.fingerprint, strict.measurement.fingerprint);
  const old = cli("arc", "verify", firstArc);
  assert.equal(old.state, "CONTRACT_UNAVAILABLE");
  assert.equal(old.observations.checks[0].observed, "strict interpretation");
  const secondArc = planArc("The selected export measures loosely.", criterionEffect, "clean.ts");
  const secondRun = arcCheck(secondArc, "clean.ts");
  assert.equal(secondRun.result.status, "SATISFIED");
  assert.equal(secondRun.observations.checks[0].observed, "loose interpretation");
  return { strictFingerprint: strict.measurement.fingerprint, looseFingerprint: loose.measurement.fingerprint,
    oldReceiptState: old.state, strictObserved: "strict interpretation", looseObserved: "loose interpretation" };
});

report.cases["11-host-unchanged"] = { pass: sha(hostTgz) === report.hostSha256,
  hostSha256: report.hostSha256, version: hostVersion };
flush();
if (!Object.values(report.cases).every(x => x.pass)) process.exitCode = 1;
else console.log("all cases passed", join(out, "report.json"));
