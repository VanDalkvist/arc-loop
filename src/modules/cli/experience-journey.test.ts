import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const arc = "arc-000001";

test("project lessons surface by moment and a detachable experience guide keeps plan and lesson history readable", { timeout: 120000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-experience-"));
  const other = mkdtempSync(join(tmpdir(), "arc-experience-other-"));
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(other, { recursive: true, force: true }); });
  function call(cwd: string, args: string[], status = 0, full = false) {
    const p = spawnSync(process.execPath, [entry, ...args, ...(full ? ["--full-output"] : []), "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, status, p.stdout + p.stderr);
    return JSON.parse(p.stdout);
  }
  const snapshot = (cwd: string) => {
    const state = join(cwd, ".arc-loop");
    return existsSync(state)
      ? Object.fromEntries(readdirSync(state, { recursive: true }).map(String).sort()
          .filter(name => statSync(join(state, name)).isFile())
          .map(name => [name, readFileSync(join(state, name)).toString("base64")]))
      : {};
  };

  const base = { schemaVersion: 3,
    statement: "Old lesson: an acknowledgement does not prove delivery.",
    appliesWhen: "Only a send acknowledgement is available.",
    reconsiderWhen: "A recipient readback is available.",
    source: { kind: "reference", ref: "fixture:old" } };
  const lessons = [
    { ...base, lessonId: "lesson-000001" },
    { ...base, lessonId: "lesson-000002", title: "Verify recipient delivery before accepting",
      statement: "A send receipt is not delivery.",
      appliesWhen: "A report is accepted from a send acknowledgement.",
      reconsiderWhen: "A recipient readback is available.", moments: ["tool-choice", "assessment"] },
    { ...base, lessonId: "lesson-000003", title: "Reproduce the failure first",
      statement: "A repeat needs a minimal reproduction.",
      appliesWhen: "A failure repeats under a new formulation.",
      reconsiderWhen: "A deterministic test covers the failure.", moments: ["planning"] },
    { ...base, lessonId: "lesson-000004", title: "Give the successor the primary source",
      statement: "A handover carries the source and its boundary, not a paraphrase.",
      appliesWhen: "Work is handed to another participant.",
      reconsiderWhen: "The successor can read the primary source directly.", moments: ["handover"] },
  ];
  for (const lesson of lessons) call(root, ["memory", "add", "--payload", JSON.stringify(lesson)]);
  const compact = call(root, ["memory", "list", "--moment", "assessment"]);
  assert.deepEqual(compact.entries.map((e: { id: string }) => e.id), ["lesson-000001", "lesson-000002"]);
  assert.deepEqual(compact.entries.map((e: { momentMatch: string }) => e.momentMatch), ["unmarked", "declared"]);
  assert.equal(compact.omissions.moment, 2);
  assert.equal(compact.entries[1].heading, "Verify recipient delivery before accepting");
  assert.equal("statement" in compact.entries[1], false);
  assert.equal(call(root, ["memory", "show", "lesson-000001"]).statement, base.statement);
  const full = call(root, ["memory", "list", "--moment", "assessment", "--full"]);
  assert.equal(full.total, 4); assert.equal(full.matched, 2);
  assert.deepEqual(full.scope, compact.scope); assert.deepEqual(full.omissions, compact.omissions);
  assert.equal(full.entries[1].statement, "A send receipt is not delivery.");
  assert.equal(full.entries[1].source.ref, "fixture:old");

  // After the task changes from planning to a receipt, the CTA offers the
  // matching moment before the next choice; no lesson is applied automatically.
  const created = call(root, ["arc", "create", "--ideal", "Recipient receives the report.", "--criteria",
    JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the report." }])], 0, true);
  const momentsOf = (cta: { commands: { command: string }[] }) =>
    cta.commands.flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
  assert.deepEqual(momentsOf(created.meta.cta), ["planning"]);
  const shownBeforePlan = call(root, ["arc", "show", arc], 0, true);
  assert.deepEqual(momentsOf(shownBeforePlan.meta.cta), ["planning"]);
  const prediction = { goal: "Recipient reads report", observation: "Request accepted",
    hypothesis: "Recipient reads it", alternative: "Only queued", intervention: "Read report",
    falsifier: "Report missing", checks: ["Recipient reads the report."] };
  const planned = call(root, ["arc", "plan", arc, "--question", "Did the recipient read it?",
    "--prediction", JSON.stringify(prediction)], 0, true);
  assert.deepEqual(momentsOf(planned.meta.cta), ["handover"]);
  assert.ok(planned.meta.cta.commands.some((c: { command: string }) => /arc assign/.test(c.command)));
  const first = call(root, ["arc", "assign", arc, "--target", "report", "--revision", "rev1"]);
  const pendingShow = call(root, ["arc", "show", arc], 0, true);
  assert.ok(pendingShow.meta.cta.commands[0].command.includes("arc observe"));
  assert.ok(pendingShow.meta.cta.commands[0].command.includes(first.address));
  assert.deepEqual(momentsOf(pendingShow.meta.cta), ["planning"]);
  assert.match(pendingShow.meta.cta.description, /pending return/i);
  const incomplete = call(root, ["arc", "observe", arc, "--address", first.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "NOT_RUN", reason: "Recipient absent" }])], 0, true);
  assert.equal(incomplete.data.result.status, "INCOMPLETE");
  assert.deepEqual(momentsOf(incomplete.meta.cta), ["deviation"]);
  const secondPrediction = { ...prediction, hypothesis: "Recipient reads it after a readback",
    lessonRefs: ["lesson-000002"] };
  call(root, ["arc", "plan", arc, "--question", "Did the recipient read it?",
    "--prediction", JSON.stringify(secondPrediction)]);
  const second = call(root, ["arc", "assign", arc, "--hypothesis", "Recipient reads it after a readback",
    "--target", "report", "--revision", "rev2"]);
  const satisfied = call(root, ["arc", "observe", arc, "--address", second.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read the report.",
      evidence: "fixture:report" }])], 0, true);
  assert.equal(satisfied.data.result.status, "SATISFIED");
  assert.deepEqual(momentsOf(satisfied.meta.cta), ["assessment"]);
  assert.deepEqual(call(root, ["arc", "show", arc]).loops[0].turns[1].lessonRefs, ["lesson-000002"]);
  const afterTurns = call(root, ["arc", "show", arc], 0, true);
  assert.deepEqual(momentsOf(afterTurns.meta.cta), ["planning"],
    "an open arc after earlier turns still offers planning before a new question or replanning");
  assert.match(afterTurns.meta.cta.description, /new question or replan/i);

  // The optional guide selects candidate lessons from the core-owned index.
  call(root, ["tools", "add", "@arc-loop/experience-guide"]);
  assert.equal(call(root, ["tools", "list"]).filter((x: { id: string }) => x.id === "experience-guide").length, 1);
  const card = call(root, ["prepare", "--tool-role", "guide", "--query", "experience"]);
  assert.equal(card.tools.items.length, 1);
  assert.equal(card.tools.items[0].id, "experience-guide");
  const probe = join(root, "node_modules", "port-probe");
  mkdirSync(probe, { recursive: true });
  writeFileSync(join(probe, "package.json"), JSON.stringify({ name: "port-probe", version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs" } }));
  writeFileSync(join(probe, "tools.json"), JSON.stringify({ tools: [
    { id: "port-guide", role: "guide", execution: "inferential", purpose: "Fixture lesson port probe for a guide.",
      inputSchema: { type: "object", properties: { moment: { type: "string" } }, additionalProperties: false },
      entry: "./entry", export: "guideProbe" },
    { id: "port-sensor", role: "sensor", execution: "inferential", purpose: "Fixture lesson port probe for a sensor.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false }, entry: "./entry", export: "sensorProbe" },
    { id: "port-raw", role: "guide", execution: "inferential", purpose: "Fixture non-object lesson port probe.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false }, entry: "./entry", export: "rawProbe" },
  ] }));
  writeFileSync(join(probe, "entry.mjs"), "export function guideProbe(input, context) { return { has: typeof context.readLessons === \"function\", index: context.readLessons ? context.readLessons(input) : null }; } export function sensorProbe(input, context) { return { has: typeof context.readLessons === \"function\" }; } export function rawProbe(input, context) { return { value: context.readLessons(\"assessment\") }; }");
  call(root, ["tools", "add", "port-probe"]);
  const portAll = call(root, ["tools", "call", "port-guide", "--payload", "{}"]).result;
  assert.equal(portAll.has, true); assert.equal(portAll.index.total, 4); assert.equal(portAll.index.entries.length, 4);
  const portMoment = call(root, ["tools", "call", "port-guide", "--payload", JSON.stringify({ moment: "assessment" })]).result;
  assert.equal(portMoment.index.matched, 2);
  assert.deepEqual(portMoment.index.omissions, { otherArchiveScope: 0, moment: 2, query: 0 });
  assert.equal(call(root, ["tools", "call", "port-guide", "--payload", JSON.stringify({ moment: "" })], 2).code, "INVALID_LESSON_MOMENT");
  assert.equal(call(root, ["tools", "call", "port-guide", "--payload", JSON.stringify({ moment: "bogus" })], 2).code, "INVALID_LESSON_MOMENT");
  assert.deepEqual(call(root, ["tools", "call", "port-sensor", "--payload", "{}"]).result, { has: false });
  assert.equal(call(root, ["tools", "call", "port-raw", "--payload", "{}"], 2).code, "INVALID_LESSON_OPTIONS");
  const beforeTool = snapshot(root);
  const selected = call(root, ["tools", "call", "experience-guide", "--payload",
    JSON.stringify({ moment: "assessment", situation: "send acknowledgement before accepting delivery" })]).result;
  assert.equal(selected.scope, "candidate-lessons-not-transfer-decision");
  assert.deepEqual(selected.candidates.map((c: { id: string }) => c.id), ["lesson-000001", "lesson-000002"]);
  assert.deepEqual(selected.candidates.map((c: { momentMatch: string }) => c.momentMatch), ["unmarked", "declared"]);
  assert.equal(selected.omissions.moment, 2);
  assert.ok(selected.matchedByLiteralTerms.includes("lesson-000002"));
  assert.match(selected.questions[0], /forbids transfer/);
  assert.match(selected.boundary, /does not apply or edit lessons/);
  assert.deepEqual(snapshot(root), beforeTool, "candidate selection is read-only");

  const child = spawn(process.execPath, [entry, "--mcp"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  const exited = once(child, "exit"), lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const requestId = ++id;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
    for (;;) {
      const line = await lines.next();
      assert.equal(line.done, false);
      const reply = JSON.parse(line.value!);
      if (reply.id === requestId) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "experience-control", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const names = (await rpc("tools/list", {})).result.tools.map((x: { name: string }) => x.name);
  assert.ok(names.includes("tools_call_experience-guide"));
  const mcpList = await rpc("tools/call", { name: "memory_list", arguments: { moment: "assessment" } });
  assert.deepEqual(JSON.parse(mcpList.result.content[0].text).entries.map((e: { id: string }) => e.id), ["lesson-000001", "lesson-000002"]);
  const mcpTool = await rpc("tools/call", { name: "tools_call_experience-guide",
    arguments: { payload: { moment: "assessment", situation: "acknowledgement delivery" } } });
  assert.equal(mcpTool.result.isError ?? false, false, JSON.stringify(mcpTool));
  assert.deepEqual(JSON.parse(mcpTool.result.content[0].text).result.candidates.map((c: { id: string }) => c.id), ["lesson-000001", "lesson-000002"]);

  // Owner disables the guide: its action disappears, history stays readable.
  const historyBefore = snapshot(root);
  call(root, ["tools", "disable", "@arc-loop/experience-guide"]);
  assert.equal(call(root, ["tools", "list"]).find((x: { id: string }) => x.id === "experience-guide").state, "disabled");
  assert.equal(call(root, ["prepare", "--tool-role", "guide", "--query", "experience"]).tools.status, "no_match");
  assert.equal(call(root, ["tools", "call", "experience-guide", "--payload", "{}"], 2).code, "COMMAND_NOT_FOUND");
  const stale = await rpc("tools/call", { name: "tools_call_experience-guide", arguments: { payload: {} } });
  assert.ok(stale.error || stale.result.isError);
  assert.match(JSON.stringify(stale), /TOOL_NOT_ACTIVE/);
  assert.deepEqual(snapshot(root), historyBefore, "disabling writes no lesson or plan records");
  assert.deepEqual(call(root, ["arc", "show", arc]).loops[0].turns[1].lessonRefs, ["lesson-000002"]);
  const original = call(root, ["memory", "show", "lesson-000002"]);
  assert.equal(original.statement, "A send receipt is not delivery.");
  assert.equal(original.source.ref, "fixture:old");
  assert.equal(original.reconsiderWhen, "A recipient readback is available.");
  assert.equal(call(root, ["memory", "list"]).entries.length, 4);

  // Re-enabling does not duplicate connections or lessons; a fresh discovery
  // sees the action again while the old live session still needs reconnect.
  call(root, ["tools", "enable", "@arc-loop/experience-guide"]);
  const connections = call(root, ["tools", "list"]).filter((x: { id: string }) => x.id === "experience-guide");
  assert.equal(connections.length, 1);
  assert.equal(connections[0].state, "active");
  assert.deepEqual(snapshot(root), historyBefore, "returning the tool changes no history");
  assert.equal(call(root, ["memory", "list"]).entries.length, 4);
  assert.equal(call(root, ["tools", "call", "experience-guide", "--payload", "{}"]).result.candidates.length, 4);
  const restored = await rpc("tools/call", { name: "tools_call_experience-guide", arguments: { payload: {} } });
  assert.equal(restored.result.isError ?? false, false, JSON.stringify(restored));
  assert.equal(JSON.parse(restored.result.content[0].text).result.candidates.length, 4);
  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);

  // Another project has its own memory: attaching the same guide does not
  // import this project's lessons.
  call(other, ["tools", "add", "@arc-loop/experience-guide"]);
  assert.deepEqual(call(other, ["memory", "list"]).entries, []);
  const isolated = call(other, ["tools", "call", "experience-guide", "--payload", "{}"]).result;
  assert.deepEqual(isolated.candidates, []);
  assert.equal(isolated.total, 0);
  assert.deepEqual(snapshot(root), historyBefore, "another project reads no history from this one");
  assert.equal(existsSync(join(other, ".arc-loop")), false);
});

test("native MCP CTA before planning and before handover names only the upcoming moment", { timeout: 60000 }, async t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-experience-mcp-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const child = spawn(process.execPath, [entry, "--mcp"], { cwd, stdio: ["pipe", "pipe", "pipe"] });
  const exited = once(child, "exit"), lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const requestId = ++id;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
    for (;;) {
      const line = await lines.next();
      assert.equal(line.done, false);
      const reply = JSON.parse(line.value!);
      if (reply.id === requestId) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "experience-cta", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const momentsOf = (cta: { commands: { command: string }[] } | undefined) =>
    (cta?.commands ?? []).flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
  const created = await rpc("tools/call", { name: "arc_create", arguments: {
    ideal: "Recipient reads the report.", criteria: [{ id: "ISC-1", criterion: "Recipient reads the report." }],
  } });
  assert.equal(created.result.isError ?? false, false, JSON.stringify(created));
  assert.deepEqual(momentsOf(created.result._meta?.cta), ["planning"]);
  const shown = await rpc("tools/call", { name: "arc_show", arguments: { arc: "arc-000001" } });
  assert.deepEqual(momentsOf(shown.result._meta?.cta), ["planning"]);
  const planned = await rpc("tools/call", { name: "arc_plan", arguments: {
    arc: "arc-000001", question: "Did the recipient read it?",
    prediction: { goal: "Recipient reads report", observation: "Initial", hypothesis: "Read",
      alternative: "Not read", intervention: "Read", falsifier: "Missing", checks: ["Recipient reads the report."] },
  } });
  assert.equal(planned.result.isError ?? false, false, JSON.stringify(planned));
  assert.deepEqual(momentsOf(planned.result._meta?.cta), ["handover"]);
  const shownStarted = await rpc("tools/call", { name: "arc_show", arguments: { arc: "arc-000001" } });
  assert.equal(shownStarted.result.isError ?? false, false, JSON.stringify(shownStarted));
  assert.deepEqual(momentsOf(shownStarted.result._meta?.cta), ["planning"],
    "MCP arc_show offers planning again after the first plan in an open arc");
  assert.equal(shownStarted.result.structuredContent?.loops?.[0]?.turns?.length, 1);
  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);
});

test("arc show keeps pending returns first and does not suggest planning for a reached outcome", { timeout: 60000 }, t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-show-state-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const call = (args: string[], full = false, status = 0) => {
    const p = spawnSync(process.execPath, [entry, ...args, ...(full ? ["--full-output"] : []), "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, status, p.stdout + p.stderr);
    return JSON.parse(p.stdout);
  };
  const momentsOf = (cta: { commands: { command: string }[] } | undefined) =>
    (cta?.commands ?? []).flatMap(c => [...c.command.matchAll(/--moment ([a-z-]+)/g)].map(m => m[1]));
  const arcId = "arc-000001";
  call(["arc", "create", "--ideal", "Recipient reads report.", "--criteria",
    JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads report." }])]);
  const prediction = { goal: "Recipient reads report", observation: "Initial", hypothesis: "H1",
    alternative: "A1", intervention: "Read", falsifier: "Missing", checks: ["Recipient reads report."] };
  call(["arc", "plan", arcId, "--question", "Did the recipient read it?", "--prediction", JSON.stringify(prediction)]);
  const first = call(["arc", "assign", arcId, "--target", "report", "--revision", "rev1"]);
  const pending = call(["arc", "show", arcId], true);
  assert.ok(pending.meta.cta.commands[0].command.includes("arc observe"));
  assert.ok(pending.meta.cta.commands[0].command.includes(first.address));
  assert.deepEqual(momentsOf(pending.meta.cta), ["planning"]);
  call(["arc", "plan", arcId, "--question", "Did the recipient read it?", "--prediction",
    JSON.stringify({ ...prediction, hypothesis: "H2" })]);
  const second = call(["arc", "assign", arcId, "--hypothesis", "H2", "--target", "report", "--revision", "rev2"]);
  call(["arc", "observe", arcId, "--address", second.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "PASS", observed: "Recipient read it.", evidence: "fixture:report" }])]);
  const open = call(["arc", "show", arcId], true);
  assert.deepEqual(momentsOf(open.meta.cta), ["planning"]);
  call(["arc", "assess", arcId, "--judgement", JSON.stringify({
    verdict: "reached", summary: "Recipient read the report on the second attempt.", evidence: [{ criterionId: "ISC-1" }],
  })]);
  const reached = call(["arc", "show", arcId], true);
  assert.equal(reached.data.position.verdict, "reached");
  assert.equal(reached.data.orientation.pendingReturns.length, 1);
  assert.ok(reached.meta.cta.commands[0].command.includes("arc observe"));
  assert.ok(reached.meta.cta.commands[0].command.includes(first.address));
  assert.deepEqual(momentsOf(reached.meta.cta), [], "a reached outcome does not suggest planning");
  assert.match(reached.meta.cta.description, /reached/i);
});
