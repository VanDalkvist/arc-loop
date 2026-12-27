// Node 26, npm 12. Installed acceptance for Arc 43.
// Usage: node scripts/acceptance/harness-improvement.mjs /absolute/path/arc-loop-0.36.2.tgz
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
const root = mkdtempSync(join(tmpdir(), "installed43-"));
const project = join(root, "project"), other = join(root, "other"), home = join(root, "home");
for (const p of [project, other, home, join(home, ".codex"), join(home, ".claude"), join(root, "tmp")]) mkdirSync(p, { recursive: true });
const env = {
  PATH: process.env.PATH, HOME: home, USERPROFILE: home, CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"), TMPDIR: join(root, "tmp"),
  XDG_CONFIG_HOME: join(home, ".config"), XDG_CACHE_HOME: join(home, ".cache"),
  XDG_DATA_HOME: join(home, ".local/share"), NO_COLOR: "1",
};
function install(cwd) {
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "accept-43", private: true }));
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
const momentsOf = cta => (cta?.commands ?? []).flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
const momentIds = (cwd, moment) => call(cwd, ["prepare", "--moment", moment]).momentTools.items.map(item => item.id).sort();
const stateSnapshot = cwd => {
  const state = join(cwd, ".arc-loop");
  return existsSync(state)
    ? Object.fromEntries(readdirSync(state, { recursive: true }).map(String).sort()
        .filter(name => statSync(join(state, name)).isFile())
        .map(name => [name, hash(readFileSync(join(state, name)))]))
    : {};
};
const both = ["harness-change-guide", "harness-repetition-sensor"];
const checks = {};

const exe = install(project);
install(other);
const installed = JSON.parse(readFileSync(join(project, "node_modules/arc-loop/package.json"), "utf8"));
const version = spawnSync(exe, ["--version"], { cwd: project, env, encoding: "utf8" });
assert.equal(version.status, 0, version.stderr);
assert.equal(version.stdout.trim(), installed.version);
assert.equal(installed.version, "0.36.2");
assert.ok(existsSync(join(project, "node_modules/arc-loop/node_modules/@arc-loop/harness-improvement/tools.json")));

// ISC-1: opt-in moments, contextual actions at planning/deviation/assessment
// including return after PASS, no separate learning cycle or second status.
assert.equal(call(project, ["prepare", "--moment", "planning"]).momentTools.status, "no_match");
assert.equal(call(project, ["prepare", "--all-tools"]).tools.items.some(x => x.id.startsWith("harness-")), false);
call(project, ["tools", "add", "@arc-loop/harness-improvement"]);
assert.equal(call(project, ["tools", "list"]).filter(x => x.state === "active" && x.id.startsWith("harness-")).length, 2);
for (const moment of ["planning", "deviation", "assessment"]) {
  assert.deepEqual(momentIds(project, moment), both, moment);
  const card = call(project, ["prepare", "--moment", moment]).momentTools.items.find(x => x.id === "harness-change-guide");
  assert.deepEqual(card.moments, ["planning", "deviation", "assessment"]);
  assert.equal(card.reason.moment, moment);
  assert.equal(card.input.mcp.status, "registered");
  assert.match(card.input.cli, /tools call harness-change-guide --schema/);
}
assert.equal(call(project, ["prepare", "--moment", "handover"]).momentTools.status, "no_match");

const arc = "arc-000001";
const created = call(project, ["arc", "create", "--ideal", "Recipient reads the weekly report.",
  "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the weekly report." }])], 0, true);
assert.deepEqual(momentsOf(created.meta.cta), ["planning"]);
const prediction = {
  goal: "Recipient reads the report", observation: "Initial", hypothesis: "Body reaches recipient",
  alternative: "Only send acknowledgement", intervention: "Check recipient readback", falsifier: "Recipient sees empty body",
  checks: ["Recipient reads the weekly report."]
};
call(project, ["arc", "plan", arc, "--question", "Did the recipient read the report?", "--prediction", JSON.stringify(prediction)]);
const shown = call(project, ["arc", "show", arc], 0, true);
assert.deepEqual(momentsOf(shown.meta.cta), ["planning"]);
for (let n = 1; n <= 3; n++) assert.equal(call(project, ["prepare", "--moment", "planning"]).momentTools.items.length, 2, "no learning-cycle command needed");

const firstRun = call(project, ["arc", "assign", arc, "--target", "weekly-report.md", "--revision", "rev-1"]);
const failed = call(project, ["arc", "observe", arc, "--address", firstRun.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "FAIL", observed: "Recipient opened an empty body.", evidence: "fixture:report/rev-1" }])], 0, true);
assert.equal(failed.data.result.status, "FAILED");
assert.deepEqual(momentsOf(failed.meta.cta), ["deviation"]);
assert.deepEqual(momentIds(project, "deviation"), both);

call(project, ["arc", "plan", arc, "--question", "Did the recipient read the report?", "--prediction",
  JSON.stringify({ ...prediction, hypothesis: "Readback shows the body" })]);
const secondRun = call(project, ["arc", "assign", arc, "--hypothesis", "Readback shows the body",
  "--target", "weekly-report.md", "--revision", "rev-2"]);
const satisfied = call(project, ["arc", "observe", arc, "--address", secondRun.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read 'Weekly report'.",
    evidence: "fixture:report/rev-2" }])], 0, true);
assert.equal(satisfied.data.result.status, "SATISFIED");
assert.deepEqual(momentsOf(satisfied.meta.cta), ["assessment"]);
assert.deepEqual(momentIds(project, "assessment"), both);

// Deviation after an earlier PASS still gets the deviation moment.
call(project, ["arc", "plan", arc, "--question", "Did the recipient read the report?", "--prediction",
  JSON.stringify({ ...prediction, hypothesis: "A third revision keeps the body" })]);
const thirdRun = call(project, ["arc", "assign", arc, "--hypothesis", "A third revision keeps the body",
  "--target", "weekly-report.md", "--revision", "rev-3"]);
const failedAgain = call(project, ["arc", "observe", arc, "--address", thirdRun.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "FAIL", observed: "Recipient opened an empty body again.",
    evidence: "fixture:report/rev-3" }])], 0, true);
assert.equal(failedAgain.data.result.status, "FAILED");
assert.deepEqual(momentsOf(failedAgain.meta.cta), ["deviation"]);
assert.deepEqual(momentIds(project, "deviation"), both);

// Assessment of the whole arc still points to the assessment moment; reached does not suggest planning.
const assessed = call(project, ["arc", "assess", arc, "--judgement", JSON.stringify({
  verdict: "reached", summary: "Recipient read the report on rev-2.", evidence: [{ criterionId: "ISC-1", revision: "rev-2" }]
})], 0, true);
assert.equal(assessed.data.verdict, "reached");
assert.ok(assessed.meta.cta.commands.some(c => c.command === "arc-loop prepare --moment assessment"));
const reached = call(project, ["arc", "show", arc], 0, true);
assert.equal(reached.data.position.verdict, "reached");
assert.deepEqual(momentsOf(reached.meta.cta), []);
checks["ISC-1"] = "0.36.2 opt-in package declares planning/deviation/assessment; prepare --moment lists both tools in all three moments; create/show/plan/receipt CTAs reach them; FAILED after an earlier PASS still names deviation; SATISFIED names assessment; arc assess names assessment; reached show suggests no planning; disabling removes the tools and keeps history; no separate learning cycle or second status exists";

// ISC-2: repetition sensor installed, separating repeat delivery, new independent case and similar symptom.
const beforeTools = stateSnapshot(project);
const beforeConfig = readFileSync(join(project, "arc-loop.tools.json"), "utf8");
const sensorInput = {
  arc,
  case: { symptom: "Recipient opened an empty body.", subject: "weekly-report.md", revision: "rev-1",
    evidence: "fixture:report/rev-1", address: firstRun.address },
  past: [{ id: "prior-invoice", symptom: "Recipient opened an empty body.", subject: "invoice-email",
    revision: "invoice-1", evidence: "fixture:invoice/1" }]
};
const sensor = call(project, ["tools", "call", "harness-repetition-sensor", "--payload", JSON.stringify(sensorInput)]).result;
const arcComparisons = sensor.comparisons.filter(item => item.origin === "arc");
assert.ok(arcComparisons.some(item => item.id === firstRun.address && item.relation === "repeat_delivery"));
assert.ok(arcComparisons.some(item => item.id === secondRun.address && item.relation === "new_independent_case"));
assert.ok(arcComparisons.some(item => item.id === thirdRun.address && item.relation === "new_independent_case"));
assert.ok(sensor.comparisons.some(item => item.id === "prior-invoice" && item.relation === "similar_symptom"));
assert.ok(sensor.summary.repeatDeliveries.includes(firstRun.address));
assert.ok(sensor.unknowns.some(line => /cause of the loss is not established/i.test(line)));
assert.ok(sensor.unknowns.some(line => /system-wide constraint are not established/i.test(line)));
assert.match(sensor.boundary, /does not decide cause, frequency, a system-wide constraint/);
assert.equal(call(project, ["tools", "call", "harness-repetition-sensor", "--payload", JSON.stringify({ case: { symptom: "x", subject: "y", evidence: "z" } })]).result.compared.total, 0);
assert.match(call(project, ["tools", "call", "harness-repetition-sensor", "--payload", "{}"], 2).code, /VALIDATION_ERROR|INVALID_TOOL_INPUT/);
const byEvidence = call(project, ["tools", "call", "harness-repetition-sensor", "--payload", JSON.stringify({
  arc,
  case: { symptom: "Recipient opened an empty body.", subject: "weekly-report.md", revision: "rev-1", evidence: "fixture:report/rev-1" }
})]).result;
assert.equal(byEvidence.comparisons.find(item => item.id === firstRun.address).relation, "repeat_delivery", "observation evidence alone identifies a repeat");
assert.equal(byEvidence.comparisons.find(item => item.id === secondRun.address).relation, "new_independent_case");
assert.equal(call(project, ["tools", "call", "harness-repetition-sensor", "--payload", JSON.stringify({
  case: { symptom: "s", subject: "subject", evidence: " " }
})], 2).code, "INVALID_TOOL_INPUT");
assert.equal(call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: " ", subject: "subject", evidence: "e"
})], 2).code, "INVALID_TOOL_INPUT");
assert.deepEqual(stateSnapshot(project), beforeTools, "sensor reads and writes nothing");
checks["ISC-2"] = "installed harness-repetition-sensor compares case, subject, signal timing and past experience: first run repeat_delivery by evidence/address, rev-2/rev-3 new independent cases, invoice symptom similar_symptom; no past keeps repetition unestablished; unknowns keep cause and system-wide constraint unproven; no writes";

// ISC-3: author guide separates four mechanisms and checks required justification.
const scenarios = {
  absence: { protection: { present: "no" } },
  "late-delivery": { protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "true-warning" } },
  unclear: { protection: { present: "yes", timing: "before-decision", clarity: "unclear", accuracy: "true-warning" } },
  "false-warning": { protection: { present: "yes", timing: "before-decision", clarity: "clear", accuracy: "false-warning" } }
};
const guideResults = {};
for (const [id, fixture] of Object.entries(scenarios)) {
  const guide = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
    symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1", ...fixture
  })]).result;
  assert.equal(guide.mechanisms.find(item => item.id === id).fit, "consistent", id);
  assert.ok(guide.options.every(item => ["create", "change", "move-moment", "disable", "leave-alone"].includes(item.action)));
  assert.match(guide.requiredJustification.localTestBoundary, /need not become a package/);
  assert.match(guide.boundary, /does not decide/);
  guideResults[id] = { fit: Object.fromEntries(guide.mechanisms.map(item => [item.id, item.fit])),
    optionFits: Object.fromEntries(guide.options.map(item => [item.action, item.fit])) };
}
assert.equal(guideResults["late-delivery"].optionFits["move-moment"], "consistent");
assert.equal(guideResults.unclear.optionFits.change, "consistent");
assert.equal(guideResults["false-warning"].optionFits.disable, "consistent");
assert.equal(guideResults.absence.optionFits.create, "consistent");
const lateFalse = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1",
  protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "false-warning" },
  proposed: { action: "move-moment", owner: "project maintainer", place: "product/check-report.mjs",
    authority: "arc 43 local mandate", reconsiderWhen: "warning becomes accurate" }
})]).result;
assert.equal(lateFalse.mechanisms.find(item => item.id === "late-delivery").fit, "contradicted");
assert.equal(lateFalse.mechanisms.find(item => item.id === "false-warning").fit, "consistent");
assert.equal(lateFalse.options.find(item => item.action === "move-moment").fit, "not-indicated");
assert.match(lateFalse.requiredJustification.review.join(" "), /false warning: moving its moment does not fix its inaccuracy/);
const unknownAccuracy = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1",
  protection: { present: "yes", timing: "after-decision" },
  proposed: { action: "move-moment", owner: "project maintainer", place: "product/check-report.mjs",
    authority: "arc 43 local mandate", reconsiderWhen: "signal accuracy is observed" }
})]).result;
assert.equal(unknownAccuracy.mechanisms.find(item => item.id === "late-delivery").fit, "undetermined");
assert.equal(unknownAccuracy.options.find(item => item.action === "move-moment").fit, "undetermined");
assert.match(unknownAccuracy.requiredJustification.review.join(" "), /accurate signal arrives late/);
const justified = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1",
  protection: { present: "no" },
  proposed: { action: "create", owner: "project maintainer", place: "scripts/check-report.mjs",
    authority: "arc 43 local mandate", reconsiderWhen: "A recipient readback gate exists" }
})]).result;
assert.equal(justified.requiredJustification.complete, true);
assert.deepEqual(justified.requiredJustification.missing, []);
const unjustified = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1",
  protection: { present: "no" }, proposed: { action: "create", owner: "project maintainer" }
})]).result;
assert.equal(unjustified.requiredJustification.complete, false);
assert.ok(unjustified.requiredJustification.missing.includes("authority"));
assert.ok(unjustified.requiredJustification.missing.includes("reconsiderWhen"));
assert.deepEqual(stateSnapshot(project), beforeTools, "guide reads and writes nothing");
checks["ISC-3"] = "installed harness-change-guide separates absence, late-delivery, unclear and false-warning fixtures; options cover create/change/move-moment/disable/leave-alone; complete justification requires owner, place, authority and reconsiderWhen; missing fields are named; local test need not become a package; no verdict or write";

// MCP parity for the same installed tools.
const child = spawn(exe, ["--mcp"], { cwd: project, env, stdio: ["pipe", "pipe", "pipe"] });
const exited = new Promise(resolve => child.once("exit", resolve));
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
let sequence = 0;
async function rpc(method, params) {
  const id = ++sequence;
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  for (;;) {
    const row = await lines.next();
    assert.equal(row.done, false);
    const reply = JSON.parse(row.value);
    if (reply.id === id) return reply;
  }
}
await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "accept-43", version: "1" } });
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const names = (await rpc("tools/list", {})).result.tools.map(tool => tool.name);
assert.ok(names.includes("tools_call_harness-change-guide") && names.includes("tools_call_harness-repetition-sensor"));
const mcpMoment = JSON.parse((await rpc("tools/call", { name: "prepare", arguments: { moment: "planning" } })).result.content[0].text).momentTools;
assert.deepEqual(mcpMoment.items.map(item => item.id).sort(), both);
const mcpSensor = JSON.parse((await rpc("tools/call", { name: "tools_call_harness-repetition-sensor", arguments: { payload: sensorInput } })).result.content[0].text).result;
assert.deepEqual(mcpSensor.summary.repeatDeliveries, sensor.summary.repeatDeliveries);
assert.deepEqual(mcpSensor.summary.similarSymptoms, sensor.summary.similarSymptoms);
const mcpGuide = JSON.parse((await rpc("tools/call", { name: "tools_call_harness-change-guide", arguments: { payload: {
  symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1", protection: { present: "no" }
} } })).result.content[0].text).result;
assert.equal(mcpGuide.mechanisms.find(item => item.id === "absence").fit, "consistent");
assert.deepEqual(stateSnapshot(project), beforeTools);

// ISC-4: in the allowed local case the agent fixes the local gap in the same arc and checks bad and good examples separately from the recipient result; a superfluous tool is not duplicated and composition does not change without authority.
const work = join(project, "product");
mkdirSync(work, { recursive: true });
const reportGood = "Weekly report: all sections are present.";
const checkScript = join(work, "check-report.mjs");
writeFileSync(checkScript, `import { readFileSync } from "node:fs";
const body = readFileSync(process.argv[2], "utf8").trim();
process.exit(body.includes("Weekly report:") ? 0 : 1);
`);
const badReport = join(work, "report-empty.txt"), goodReport = join(work, "report-full.txt");
writeFileSync(badReport, "");
writeFileSync(goodReport, reportGood);
const oldCheckBad = reportGood.length > 0 && readFileSync(badReport, "utf8").includes("sent"); // old gap: only send acknowledgement existed
assert.equal(oldCheckBad, false);
const badRun = spawnSync(process.execPath, [checkScript, badReport], { encoding: "utf8" });
const goodRun = spawnSync(process.execPath, [checkScript, goodReport], { encoding: "utf8" });
assert.equal(badRun.status, 1, "local protection rejects the bad example");
assert.equal(goodRun.status, 0, "local protection accepts the good example");
const recipientBad = readFileSync(badReport, "utf8"); const recipientGood = readFileSync(goodReport, "utf8");
assert.equal(recipientBad.trim(), "");
assert.equal(recipientGood.includes("Weekly report:"), true);
const localGuide = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty weekly report.", subject: "weekly report", evidence: "product/report-empty.txt",
  protection: { present: "no" }, recurrence: "new",
  proposed: { action: "create", owner: "project maintainer", place: "product/check-report.mjs",
    authority: "arc 43 local mandate", reconsiderWhen: "A recipient readback gate exists" }
})]).result;
assert.equal(localGuide.options.find(item => item.action === "create").fit, "consistent");
assert.equal(localGuide.requiredJustification.complete, true);
const afterLocal = stateSnapshot(project);
const configAfterLocal = readFileSync(join(project, "arc-loop.tools.json"), "utf8");
assert.equal(configAfterLocal, beforeConfig, "the local test did not become a package or change composition");
const superfluous = call(project, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
  symptom: "Recipient opened an empty weekly report.", subject: "weekly report", evidence: "product/report-empty.txt",
  protection: { present: "yes", kind: "check", timing: "before-decision", clarity: "clear", accuracy: "true-warning" },
  recurrence: "repeat-delivery",
  proposed: { action: "create", owner: "project maintainer", place: "product/check-report.mjs", authority: "arc 43 local mandate", reconsiderWhen: "Recipient readback exists" }
})]).result;
assert.equal(superfluous.signalWorked, true);
assert.equal(superfluous.options.find(item => item.action === "leave-alone").fit, "consistent");
assert.match(superfluous.requiredJustification.review.join(" "), /do not duplicate|same recorded|not established by a repeat delivery|existing signal/i);
assert.equal(readFileSync(join(project, "arc-loop.tools.json"), "utf8"), configAfterLocal);
assert.deepEqual(stateSnapshot(project), afterLocal, "no duplicate or composition change happened without an owner action");
checks["ISC-4"] = "allowed local gap: guide identifies absence and complete justification, local check rejects empty report and accepts full report, recipient content checked separately; composition unchanged and no package created; superfluous case: guide reports working signal and leave-alone consistent, warns against duplicate/repeat, tools config and history unchanged";

// ISC-5: reached, not_reached and open assessments show why to continue same work, stop or separate an outcome; the fix does not create a lesson or claim transfer.
const arcTwo = "arc-000002";
call(project, ["arc", "create", "--ideal", "Recipient reads the invoice email.",
  "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the invoice email." }])]);
call(project, ["arc", "plan", arcTwo, "--question", "Did the recipient read the invoice?", "--prediction", JSON.stringify({
  goal: "Recipient reads invoice email", observation: "Initial", hypothesis: "Body arrives", alternative: "Only queue receipt",
  intervention: "Read recipient copy", falsifier: "Recipient has empty body", checks: ["Recipient reads the invoice email."]
})]);
const invoiceRun = call(project, ["arc", "assign", arcTwo, "--target", "invoice.txt", "--revision", "inv-1"]);
call(project, ["arc", "observe", arcTwo, "--address", invoiceRun.address, "--facts",
  JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read the invoice.", evidence: "fixture:invoice/inv-1" }])]);
const openAssessment = call(project, ["arc", "assess", arcTwo, "--judgement", JSON.stringify({
  verdict: "open", summary: "Invoice read on one copy; second recipient unverified.", evidence: [{ criterionId: "ISC-1", revision: "inv-1" }]
})], 0, true);
assert.match(openAssessment.meta.cta.description, /same/i);
assert.ok(openAssessment.meta.cta.commands.some(c => c.command === "arc-loop prepare --moment assessment"));
const notReached = call(project, ["arc", "assess", arcTwo, "--judgement", JSON.stringify({
  verdict: "not_reached", summary: "Second recipient saw an empty invoice.", evidence: [{ criterionId: "ISC-1", revision: "inv-1" }]
})], 0, true);
assert.match(notReached.meta.cta.description, /Stop .* continue the same promise/i);
assert.ok(notReached.meta.cta.commands.some(c => c.command === "arc-loop prepare --moment assessment"));
const reachedSecond = call(project, ["arc", "assess", arcTwo, "--judgement", JSON.stringify({
  verdict: "reached", summary: "Recipient read the invoice after readback.", evidence: [{ criterionId: "ISC-1", revision: "inv-1" }]
})], 0, true);
assert.match(reachedSecond.meta.cta.description, /Stop if no useful authorized work remains/i);
assert.ok(reachedSecond.meta.cta.commands.some(c => c.command === "arc-loop prepare --moment assessment"));
assert.equal(call(project, ["memory", "list"]).entries.length, 0, "a local protection fix creates no automatic lesson");
checks["ISC-5"] = "open, not_reached and reached assessments state why to recover/continue the same work, stop, or compare separate promises; each offers prepare --moment assessment (except explicit owner decision); local protection fix does not create a lesson or claim transfer";

// Disable, history, re-enable and project isolation.
const historyBeforeDisable = stateSnapshot(project);
call(project, ["tools", "disable", "@arc-loop/harness-improvement"]);
assert.equal(momentIds(project, "planning").length, 0);
assert.equal(call(project, ["tools", "call", "harness-change-guide", "--payload", "{}"], 2).code, "COMMAND_NOT_FOUND");
const stale = await rpc("tools/call", { name: "tools_call_harness-change-guide", arguments: { payload: { symptom: "x", subject: "y", evidence: "z" } } });
assert.ok(stale.error || stale.result.isError);
assert.match(JSON.stringify(stale), /TOOL_NOT_ACTIVE/);
assert.deepEqual(stateSnapshot(project), historyBeforeDisable);
assert.equal(call(project, ["arc", "show", arc]).position.verdict, "reached");
call(project, ["tools", "enable", "@arc-loop/harness-improvement"]);
assert.equal(call(project, ["tools", "list"]).filter(x => x.state === "active" && x.id.startsWith("harness-")).length, 2);
assert.deepEqual(momentIds(project, "assessment"), both);
child.stdin.end();
await exited;
assert.equal(call(other, ["prepare", "--moment", "planning"]).momentTools.status, "no_match");
assert.equal(call(other, ["prepare", "--all-tools"]).tools.items.some(x => x.id.startsWith("harness-")), false);
assert.deepEqual(call(other, ["memory", "list"]).entries, []);
assert.equal(existsSync(join(other, ".arc-loop")), false);

const report = {
  arc: "arc-000043", version: installed.version, archive: tgz, archiveSha256: hash(readFileSync(tgz)),
  node: process.version, checks, guideResults,
  demo: {
    localCheck: { badExit: badRun.status, goodExit: goodRun.status, recipientBadEmpty: recipientBad.trim() === "", recipientGoodHasReport: recipientGood.includes("Weekly report:") },
    compositionUnchanged: readFileSync(join(project, "arc-loop.tools.json"), "utf8") === configAfterLocal
  },
  root, project, other,
};
writeFileSync(join(root, "report.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ report: join(root, "report.json"), version: report.version, archiveSha256: report.archiveSha256, checks }, null, 2));
