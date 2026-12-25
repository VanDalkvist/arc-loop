// Node 26, npm 12. Installed acceptance for Arc 41.
// Usage: node scripts/acceptance/experience.mjs /absolute/path/arc-loop-0.35.0.tgz
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tgz = resolve(process.argv[2] ?? "");
assert.ok(process.argv[2] && existsSync(tgz), "pass the packed arc-loop archive");
const hash = value => createHash("sha256").update(value).digest("hex");
const root = mkdtempSync(join(tmpdir(), "installed41-"));
const project = join(root, "project"), other = join(root, "other"), home = join(root, "home");
for (const p of [project, other, home, join(home, ".codex"), join(home, ".claude"), join(root, "tmp")]) mkdirSync(p, { recursive: true });
const env = {
  PATH: process.env.PATH, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"), TMPDIR: join(root, "tmp"),
  XDG_CONFIG_HOME: join(home, ".config"), XDG_CACHE_HOME: join(home, ".cache"),
  XDG_DATA_HOME: join(home, ".local/share"), NO_COLOR: "1",
};
function install(cwd) {
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "accept-41", private: true }));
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
const snapshot = cwd => {
  const state = join(cwd, ".arc-loop");
  return existsSync(state)
    ? Object.fromEntries(readdirSync(state, { recursive: true }).map(String).sort()
        .filter(name => statSync(join(state, name)).isFile())
        .map(name => [name, hash(readFileSync(join(state, name)))]))
    : {};
};

const exe = install(project), exeOther = install(other);
const installed = JSON.parse(readFileSync(join(project, "node_modules/arc-loop/package.json"), "utf8"));
const version = spawnSync(exe, ["--version"], { cwd: project, env, encoding: "utf8" });
assert.equal(version.status, 0, version.stderr);
assert.equal(version.stdout.trim(), installed.version);
assert.ok(existsSync(join(project, "node_modules/arc-loop/node_modules/@arc-loop/experience-guide/tools.json")));
const checks = {};

// ISC-1: a lesson beyond the old first page (16th, and a 17th old record)
// is visible by heading and conditions without an ID, line or offset.
const old = n => ({
  schemaVersion: 3, lessonId: "lesson-" + String(n).padStart(6, "0"),
  statement: `Old project lesson ${n}: an acceptance note is not recipient evidence.`,
  appliesWhen: `Only an acceptance note numbered ${n} is available.`,
  reconsiderWhen: `Recipient evidence is available for case ${n}.`,
  source: { kind: "reference", ref: `fixture:old/${n}` },
});
for (let n = 1; n <= 14; n++) call(project, ["memory", "add", "--payload", JSON.stringify(old(n))]);
const oldUnmarked = old(17);
const applicable = {
  schemaVersion: 3, lessonId: "lesson-000016",
  title: "Verify recipient delivery before accepting",
  statement: "A send acknowledgement is not proof that the recipient read the report.",
  appliesWhen: "A report is accepted while only a send acknowledgement is available.",
  reconsiderWhen: "A recipient readback is available.",
  moments: ["tool-choice", "assessment"],
  source: { kind: "reference", ref: "fixture:delivery/lesson" },
};
const otherMoment = {
  ...oldUnmarked, lessonId: "lesson-000015", title: "Reproduce the failure before repairing",
  statement: "A repeated failure needs a minimal reproduction.",
  appliesWhen: "A failure repeats under a new formulation.",
  reconsiderWhen: "A deterministic test covers the failure.", moments: ["planning"],
};
for (const lesson of [otherMoment, applicable, oldUnmarked])
  call(project, ["memory", "add", "--payload", JSON.stringify(lesson)]);
const prepared = call(project, ["prepare"]);
assert.equal(prepared.lessons.status, "ready");
assert.equal(prepared.lessons.total, 17);
assert.equal(prepared.lessons.shown, 17);
assert.equal(prepared.lessons.items.length, 17, "no first-page cutoff");
assert.equal(prepared.lessons.nextOffset, null);
const found = prepared.lessons.items.find(x => x.id === "lesson-000016");
assert.equal(found.heading, applicable.title);
assert.equal(found.headingSource, "title");
assert.equal(found.appliesWhen, applicable.appliesWhen);
assert.deepEqual(found.moments, ["tool-choice", "assessment"]);
assert.equal("statement" in found, false);
assert.equal("reconsiderWhen" in found, false);
assert.equal("source" in found, false);
const oldFound = prepared.lessons.items.find(x => x.id === "lesson-000017");
assert.equal(oldFound.heading, oldUnmarked.statement);
assert.equal(oldFound.headingSource, "statement");
assert.deepEqual(oldFound.moments, []);
assert.deepEqual(prepared.lessons.omissions, { otherArchiveScope: 0, moment: 0, query: 0 });
const detail = call(project, ["memory", "show", "lesson-000016"]);
assert.equal(detail.statement, applicable.statement);
assert.equal(detail.source.ref, "fixture:delivery/lesson");
assert.equal(detail.reconsiderWhen, applicable.reconsiderWhen);
assert.equal(detail.archived, false);
const oldDetail = call(project, ["memory", "show", "lesson-000017"]);
assert.equal(oldDetail.statement, oldUnmarked.statement);
assert.equal(oldDetail.archived, false);
checks["ISC-1"] = "17/17 compact headings and conditions in prepare without offset; 16th titled lesson visible; old unmarked 17th visible with statement heading; memory show reveals statement, source, reconsiderWhen";

// ISC-2: multiple moments narrow to tagged + unmarked; after entry a receipt
// CTA surfaces the matching moment before the next choice; old lessons stay.
const assessment = call(project, ["memory", "list", "--moment", "assessment"]);
assert.equal(assessment.matched, 16);
assert.deepEqual(assessment.omissions, { otherArchiveScope: 0, moment: 1, query: 0 });
assert.equal(assessment.entries.find(x => x.id === "lesson-000016").momentMatch, "declared");
assert.equal(assessment.entries.find(x => x.id === "lesson-000001").momentMatch, "unmarked");
assert.equal(assessment.entries.some(x => x.id === "lesson-000015"), false);
assert.equal(call(project, ["prepare", "--moment", "assessment"]).lessons.matched, 16);
assert.equal(call(project, ["prepare", "--moment", "planning"]).lessons.items.some(x => x.id === "lesson-000016"), false);
assert.equal(call(project, ["prepare", "--moment", "planning"]).lessons.items.some(x => x.id === "lesson-000015"), true);
const arc = "arc-000001";
call(project, ["arc", "create", "--ideal", "Recipient receives the report.", "--criteria",
  JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the report." }])]);
const prediction = {
  goal: "Recipient reads report", observation: "Request sent", hypothesis: "Recipient reads it",
  alternative: "Only queued", intervention: "Read the report", falsifier: "Recipient has no report",
  checks: ["Recipient reads the report."],
};
const planned = call(project, ["arc", "plan", arc, "--question", "Did the recipient read it?",
  "--prediction", JSON.stringify(prediction)], 0, true);
assert.ok(planned.meta.cta.commands.some(c => /prepare --moment tool-choice/.test(c.command)));
const first = call(project, ["arc", "assign", arc, "--target", "report", "--revision", "rev1"]);
const incomplete = call(project, ["arc", "observe", arc, "--address", first.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "NOT_RUN", reason: "Recipient absent" }])], 0, true);
assert.equal(incomplete.data.result.status, "INCOMPLETE");
assert.ok(incomplete.meta.cta.commands.some(c => /prepare --moment deviation/.test(c.command)));
call(project, ["arc", "plan", arc, "--question", "Did the recipient read it?", "--prediction",
  JSON.stringify({ ...prediction, hypothesis: "Recipient reads it after a readback", lessonRefs: ["lesson-000016"] })]);
const second = call(project, ["arc", "assign", arc, "--hypothesis", "Recipient reads it after a readback",
  "--target", "report", "--revision", "rev2"]);
const satisfied = call(project, ["arc", "observe", arc, "--address", second.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read it.", evidence: "fixture:report" }])], 0, true);
assert.equal(satisfied.data.result.status, "SATISFIED");
assert.ok(satisfied.meta.cta.commands.some(c => /prepare --moment assessment/.test(c.command)));
const history = snapshot(project);
assert.deepEqual(call(project, ["arc", "show", arc]).loops[0].turns[1].lessonRefs, ["lesson-000016"]);
checks["ISC-2"] = "multi-moment lesson tagged tool-choice+assessment; assessment view 16/17 matched with 1 moment omission; old lessons remain unmarked candidates; plan/receipt CTAs offer tool-choice, deviation and assessment before choice without changing history";

// ISC-3: optional guide selects from the project's memory; disable removes its
// actions while plan/lesson history stays readable; re-enable makes no duplicates;
// another project receives no knowledge.
const defaults = call(project, ["tools", "list"]);
assert.equal(defaults.some(x => x.id === "experience-guide"), false, "experience guide is opt-in");
call(project, ["tools", "add", "@arc-loop/experience-guide"]);
assert.equal(call(project, ["tools", "list"]).filter(x => x.id === "experience-guide").length, 1);
assert.equal(call(project, ["prepare", "--tool-role", "guide", "--query", "experience"]).tools.items[0].id, "experience-guide");
const selected = call(project, ["tools", "call", "experience-guide", "--payload",
  JSON.stringify({ moment: "assessment", situation: "send acknowledgement before accepting report" })]).result;
assert.equal(selected.scope, "candidate-lessons-not-transfer-decision");
assert.deepEqual(selected.candidates.map(x => x.id), assessment.entries.map(x => x.id));
assert.equal(selected.omissions.moment, 1);
assert.match(selected.questions[0], /forbids transfer/);
assert.deepEqual(snapshot(project), history, "candidate selection wrote nothing");

const child = spawn(exe, ["--mcp"], { cwd: project, env, stdio: ["pipe", "pipe", "pipe"] });
const exited = new Promise(resolve => child.once("exit", resolve));
let stderr = "";
child.stderr.setEncoding("utf8");
child.stderr.on("data", chunk => { stderr += chunk; });
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
let sequence = 0;
async function rpc(method, params) {
  const id = ++sequence;
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  for (;;) {
    const row = await lines.next();
    assert.equal(row.done, false, "MCP closed before reply: " + stderr);
    const reply = JSON.parse(row.value);
    if (reply.id === id) return reply;
  }
}
await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "accept-41", version: "1" } });
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const names = (await rpc("tools/list", {})).result.tools.map(x => x.name);
assert.ok(names.includes("prepare") && names.includes("memory_show") && names.includes("memory_list"));
assert.ok(names.includes("tools_call_experience-guide"));
const mcpMemory = await rpc("tools/call", { name: "memory_list", arguments: { moment: "assessment" } });
assert.deepEqual(JSON.parse(mcpMemory.result.content[0].text).entries.map(x => x.id), assessment.entries.map(x => x.id));
const mcpSelected = await rpc("tools/call", { name: "tools_call_experience-guide",
  arguments: { payload: { moment: "assessment", situation: "acknowledgement delivery" } } });
assert.equal(mcpSelected.result.isError ?? false, false, JSON.stringify(mcpSelected));
assert.deepEqual(JSON.parse(mcpSelected.result.content[0].text).result.candidates.map(x => x.id), selected.candidates.map(x => x.id));
assert.deepEqual(snapshot(project), history);

call(project, ["tools", "disable", "@arc-loop/experience-guide"]);
assert.equal(call(project, ["tools", "list"]).find(x => x.id === "experience-guide").state, "disabled");
assert.equal(call(project, ["prepare", "--tool-role", "guide", "--query", "experience"]).tools.status, "no_match");
assert.equal(call(project, ["tools", "call", "experience-guide", "--payload", "{}"], 2).code, "COMMAND_NOT_FOUND");
const stale = await rpc("tools/call", { name: "tools_call_experience-guide", arguments: { payload: {} } });
assert.ok(stale.error || stale.result.isError);
assert.match(JSON.stringify(stale), /TOOL_NOT_ACTIVE/);
assert.deepEqual(snapshot(project), history, "disable preserved all records");
assert.deepEqual(call(project, ["arc", "show", arc]).loops[0].turns[1].lessonRefs, ["lesson-000016"]);
assert.equal(call(project, ["memory", "show", "lesson-000016"]).statement, applicable.statement);
assert.equal(call(project, ["memory", "list"]).entries.length, 17);
call(project, ["tools", "enable", "@arc-loop/experience-guide"]);
const reattached = call(project, ["tools", "list"]).filter(x => x.id === "experience-guide");
assert.equal(reattached.length, 1);
assert.equal(reattached[0].state, "active");
assert.deepEqual(snapshot(project), history, "re-enable preserved records");
assert.equal(call(project, ["memory", "list"]).entries.length, 17);
assert.equal(call(project, ["tools", "call", "experience-guide", "--payload", "{}"]).result.candidates.length, 17);
child.stdin.end();
await exited;

call(other, ["tools", "add", "@arc-loop/experience-guide"]);
assert.deepEqual(call(other, ["memory", "list"]).entries, []);
const isolated = call(other, ["tools", "call", "experience-guide", "--payload", "{}"]).result;
assert.deepEqual(isolated.candidates, []);
assert.equal(isolated.total, 0);
assert.deepEqual(snapshot(project), history);
assert.equal(existsSync(join(other, ".arc-loop")), false);
checks["ISC-3"] = "guide opt-in; CLI/MCP candidates match memory; disable removes action and rejects stale MCP leaf, plan lessonRefs and memory show/list still readable; re-enable keeps one connection and 17 lessons; second installed project has zero lessons";

const report = {
  arc: "arc-000041", version: installed.version, archive: tgz, archiveSha256: hash(readFileSync(tgz)),
  node: process.version, checks, root, project, other, exe: exeOther === undefined ? undefined : exe,
};
writeFileSync(join(root, "report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ report: join(root, "report.json"), version: report.version, archiveSha256: report.archiveSha256, checks }, null, 2));
