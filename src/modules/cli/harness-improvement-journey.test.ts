import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const arc = "arc-000001";

test("harness improvement tools are declared for planning, deviation and assessment and stay opt-in", { timeout: 120000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-harness-"));
  const other = mkdtempSync(join(tmpdir(), "arc-harness-other-"));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(other, { recursive: true, force: true }); });
  function call(cwd: string, args: string[], status = 0, full = false) {
    const p = spawnSync(process.execPath, [entry, ...args, ...(full ? ["--full-output"] : []), "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, status, p.stdout + p.stderr);
    return JSON.parse(p.stdout);
  }
  const momentsOf = (cta: { commands: { command: string }[] } | undefined) =>
    (cta?.commands ?? []).flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
  const momentIds = (cwd: string, moment: string) =>
    call(cwd, ["prepare", "--moment", moment]).momentTools.items.map((item: { id: string }) => item.id).sort();
  const snapshot = (cwd: string) => {
    const state = join(cwd, ".arc-loop");
    return existsSync(state)
      ? Object.fromEntries(readdirSync(state, { recursive: true }).map(String).sort()
          .filter(name => statSync(join(state, name)).isFile())
          .map(name => [name, readFileSync(join(state, name)).toString("base64")]))
      : {};
  };

  // Opt-in: the second project does not see the tools before an explicit owner add.
  assert.equal(call(other, ["prepare", "--all-tools"]).tools.items.some((x: { id: string }) => x.id === "harness-change-guide"), false);
  assert.equal(call(other, ["prepare", "--moment", "planning"]).momentTools.status, "no_match");

  assert.equal(call(root, ["prepare", "--moment", "planning"]).momentTools.status, "no_match");
  call(root, ["tools", "add", "@arc-loop/harness-improvement"]);
  assert.equal(call(root, ["tools", "list"]).filter((x: { id: string; state: string }) => x.state === "active" && x.id.startsWith("harness-")).length, 2);
  const allThree = ["harness-change-guide", "harness-repetition-sensor", "repeated-work-guide"];
  for (const moment of ["planning", "deviation", "assessment"]) {
    const expected = moment === "deviation" ? allThree.slice(0, 2) : allThree;
    assert.deepEqual(momentIds(root, moment), expected, moment);
    const card = call(root, ["prepare", "--moment", moment]).momentTools.items.find((x: { id: string }) => x.id === "harness-change-guide");
    assert.deepEqual(card.moments, ["planning", "deviation", "assessment"]);
    assert.equal(card.reason.moment, moment);
    assert.match(card.input.cli, /tools call harness-change-guide --schema/);
    assert.equal(card.input.mcp.status, "registered");
  }
  const repeatedCard = call(root, ["prepare", "--moment", "planning"]).momentTools.items.find((x: { id: string }) => x.id === "repeated-work-guide");
  assert.deepEqual(repeatedCard.moments, ["planning", "tool-choice", "assessment"]);
  assert.equal(repeatedCard.input.mcp.status, "registered");
  assert.equal(momentIds(root, "handover").length, 0);
  assert.equal(call(root, ["prepare", "--moment", "handover"]).momentTools.status, "no_match");

  // Planning: create/show/plan lead through prepare --moment; no handler runs during discovery.
  const created = call(root, ["arc", "create", "--ideal", "Recipient reads the weekly report.",
    "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the weekly report." }])], 0, true);
  assert.deepEqual(momentsOf(created.meta.cta), ["planning"]);
  const prediction = {
    goal: "Recipient reads the report", observation: "Initial", hypothesis: "Body reaches recipient",
    alternative: "Only send acknowledgement", intervention: "Check recipient readback", falsifier: "Recipient sees empty body",
    checks: ["Recipient reads the weekly report."]
  };
  call(root, ["arc", "plan", arc, "--question", "Did the recipient read the report?",
    "--prediction", JSON.stringify(prediction)]);
  const shown = call(root, ["arc", "show", arc], 0, true);
  assert.deepEqual(momentsOf(shown.meta.cta), ["planning"]);
  assert.equal(call(root, ["prepare", "--moment", "planning"]).tools.status, "not_requested");

  // Deviation: an unsuccessful return names the deviation moment; the declared tools are present there.
  const first = call(root, ["arc", "assign", arc, "--target", "weekly-report.md", "--revision", "rev-1"]);
  const failed = call(root, ["arc", "observe", arc, "--address", first.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "FAIL", observed: "Recipient opened an empty body.", evidence: "fixture:report/rev-1" }])], 0, true);
  assert.equal(failed.data.result.status, "FAILED");
  assert.deepEqual(momentsOf(failed.meta.cta), ["deviation"]);
  assert.deepEqual(momentIds(root, "deviation"), ["harness-change-guide", "harness-repetition-sensor"]);
  const before = snapshot(root);

  const sensorArgs = {
    arc,
    case: { symptom: "Recipient opened an empty body.", subject: "weekly-report.md", revision: "rev-1",
      evidence: "fixture:report/rev-1", address: first.address },
    past: [{ id: "prior-delivery", symptom: "Recipient opened an empty body.", subject: "invoice-email",
      revision: "rev-0", evidence: "fixture:invoice/rev-0" }]
  };
  const sensor = call(root, ["tools", "call", "harness-repetition-sensor", "--payload", JSON.stringify(sensorArgs)]).result;
  assert.ok(sensor.comparisons.some((item: { origin: string; relation: string }) => item.origin === "arc" && item.relation === "repeat_delivery"));
  assert.ok(sensor.comparisons.some((item: { id: string; relation: string }) => item.id === "prior-delivery" && item.relation === "similar_symptom"));
  assert.equal(sensor.summary.repeatDeliveries[0], first.address);
  assert.ok(sensor.unknowns.some((line: string) => /system-wide constraint/.test(line)));
  const guide = call(root, ["tools", "call", "harness-change-guide", "--payload", JSON.stringify({
    symptom: "Recipient opened an empty body.", subject: "weekly-report.md", evidence: "fixture:report/rev-1",
    protection: { present: "no" },
    proposed: { action: "create", owner: "project maintainer", place: "scripts/check-report.sh",
      authority: "current arc", reconsiderWhen: "A recipient readback check exists." }
  })]).result;
  assert.equal(guide.mechanisms.find((x: { id: string }) => x.id === "absence").fit, "consistent");
  assert.equal(guide.requiredJustification.complete, true);
  assert.match(guide.requiredJustification.localTestBoundary, /need not become a package/);
  const repeatGuide = call(root, ["tools", "call", "repeated-work-guide", "--payload", JSON.stringify({
    operation: "Pair every section of both variants by hand.", subject: "editorial comparison sheet",
    evidence: "fixture:variants/rev-1", repetition: "repeated",
    cost: { occurrences: 6, manualSteps: 12 },
    existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "editorial owner", place: "tools/compare-sheet",
      authority: "current arc", reconsiderWhen: "variants stop changing" }
  })]).result;
  assert.equal(repeatGuide.options.find((x: { action: string }) => x.action === "create-local").fit, "consistent");
  assert.equal(repeatGuide.requiredJustification.complete, true);
  assert.equal(repeatGuide.cost.occurrences, 6);
  assert.deepEqual(snapshot(root), before, "tool calls write nothing");

  // Return after PASS: a satisfying receipt gets the assessment moment and its tools.
  call(root, ["arc", "plan", arc, "--question", "Did the recipient read the report?", "--prediction",
    JSON.stringify({ ...prediction, hypothesis: "Readback shows the body" })]);
  const second = call(root, ["arc", "assign", arc, "--hypothesis", "Readback shows the body",
    "--target", "weekly-report.md", "--revision", "rev-2"]);
  const satisfied = call(root, ["arc", "observe", arc, "--address", second.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read 'Weekly report'.",
      evidence: "fixture:report/rev-2" }])], 0, true);
  assert.equal(satisfied.data.result.status, "SATISFIED");
  assert.deepEqual(momentsOf(satisfied.meta.cta), ["assessment"]);
  assert.deepEqual(momentIds(root, "assessment"), allThree);
  const stale = call(root, ["arc", "observe", arc, "--address", first.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "FAIL", observed: "Recipient opened an empty body.", evidence: "fixture:report/rev-1" }])]);
  assert.equal(stale.result.status, "FAILED", "a replay of the earlier return is not a new independent case");

  // Assessment: assess points to prepare --moment assessment for open, not_reached and reached.
  const assessed = call(root, ["arc", "assess", arc, "--judgement", JSON.stringify({
    verdict: "reached", summary: "Recipient read the report on rev-2.", evidence: [{ criterionId: "ISC-1", revision: "rev-2" }]
  })], 0, true);
  assert.ok(assessed.meta.cta.commands.some((c: { command: string }) => c.command === "arc-loop prepare --moment assessment"));
  const reachedShow = call(root, ["arc", "show", arc], 0, true);
  assert.deepEqual(momentsOf(reachedShow.meta.cta), [], "reached show still does not suggest planning");

  // MCP parity: current tools list, moment cards and direct calls match CLI.
  const child = spawn(process.execPath, [entry, "--mcp"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  const exited = once(child, "exit");
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let seq = 0;
  async function rpc(method: string, params: unknown) {
    const id = ++seq;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    for (;;) {
      const row = await lines.next();
      assert.equal(row.done, false);
      const reply = JSON.parse(row.value);
      if (reply.id === id) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "harness-test", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const names = (await rpc("tools/list", {})).result.tools.map((x: { name: string }) => x.name);
  assert.ok(names.includes("tools_call_harness-change-guide"));
  assert.ok(names.includes("tools_call_harness-repetition-sensor"));
  const mcpPrepare = await rpc("tools/call", { name: "prepare", arguments: { moment: "deviation" } });
  const mcpMoment = JSON.parse(mcpPrepare.result.content[0].text).momentTools;
  assert.deepEqual(mcpMoment.items.map((x: { id: string }) => x.id).sort(), ["harness-change-guide", "harness-repetition-sensor"]);
  const mcpSensor = await rpc("tools/call", { name: "tools_call_harness-repetition-sensor", arguments: { payload: sensorArgs } });
  assert.equal(mcpSensor.result.isError ?? false, false, JSON.stringify(mcpSensor));
  const mcpSummary = JSON.parse(mcpSensor.result.content[0].text).result.summary;
  assert.deepEqual(mcpSummary.repeatDeliveries, sensor.summary.repeatDeliveries);
  assert.deepEqual(mcpSummary.similarSymptoms, sensor.summary.similarSymptoms);
  assert.ok(mcpSummary.newIndependentCases.includes(second.address), "the rev-2 return is a separate case");

  // Disabling removes the tools from discovery and calls; history remains readable; enabling adds no duplicates.
  const history = snapshot(root);
  call(root, ["tools", "disable", "@arc-loop/harness-improvement"]);
  assert.equal(momentIds(root, "planning").length, 0);
  assert.equal(call(root, ["tools", "call", "harness-change-guide", "--payload", "{}"], 2).code, "COMMAND_NOT_FOUND");
  const staleMcp = await rpc("tools/call", { name: "tools_call_harness-change-guide", arguments: { payload: { symptom: "x", subject: "y", evidence: "z" } } });
  assert.ok(staleMcp.error || staleMcp.result.isError);
  assert.match(JSON.stringify(staleMcp), /TOOL_NOT_ACTIVE/);
  assert.deepEqual(snapshot(root), history);
  assert.equal(call(root, ["arc", "show", arc]).position.verdict, "reached");
  call(root, ["tools", "enable", "@arc-loop/harness-improvement"]);
  assert.equal(call(root, ["tools", "list"]).filter((x: { id: string; state: string }) => x.state === "active" && (x.id.startsWith("harness-") || x.id === "repeated-work-guide")).length, 3);
  assert.deepEqual(momentIds(root, "assessment"), allThree);
  child.stdin.end();
  await exited;

  // Isolation: the other project has its own empty memory and no imported composition.
  assert.equal(call(other, ["prepare", "--all-tools"]).tools.items.some((x: { id: string }) => x.id.startsWith("harness-")), false);
  assert.equal(existsSync(join(other, ".arc-loop")), false);
});
