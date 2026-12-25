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
  ];
  for (const lesson of lessons) call(root, ["memory", "add", "--payload", JSON.stringify(lesson)]);
  const compact = call(root, ["memory", "list", "--moment", "assessment"]);
  assert.deepEqual(compact.entries.map((e: { id: string }) => e.id), ["lesson-000001", "lesson-000002"]);
  assert.deepEqual(compact.entries.map((e: { momentMatch: string }) => e.momentMatch), ["unmarked", "declared"]);
  assert.equal(compact.omissions.moment, 1);
  assert.equal(compact.entries[1].heading, "Verify recipient delivery before accepting");
  assert.equal("statement" in compact.entries[1], false);
  assert.equal(call(root, ["memory", "show", "lesson-000001"]).statement, base.statement);

  // After the task changes from planning to a receipt, the CTA offers the
  // matching moment before the next choice; no lesson is applied automatically.
  call(root, ["arc", "create", "--ideal", "Recipient receives the report.", "--criteria",
    JSON.stringify([{ id: "ISC-1", criterion: "Recipient reads the report." }])]);
  const prediction = { goal: "Recipient reads report", observation: "Request accepted",
    hypothesis: "Recipient reads it", alternative: "Only queued", intervention: "Read report",
    falsifier: "Report missing", checks: ["Recipient reads the report."] };
  const planned = call(root, ["arc", "plan", arc, "--question", "Did the recipient read it?",
    "--prediction", JSON.stringify(prediction)], 0, true);
  assert.ok(planned.meta.cta.commands.some((c: { command: string }) => /prepare --moment tool-choice/.test(c.command)));
  const first = call(root, ["arc", "assign", arc, "--target", "report", "--revision", "rev1"]);
  const incomplete = call(root, ["arc", "observe", arc, "--address", first.address, "--facts",
    JSON.stringify([{ id: "check-0001", outcome: "NOT_RUN", reason: "Recipient absent" }])], 0, true);
  assert.equal(incomplete.data.result.status, "INCOMPLETE");
  assert.ok(incomplete.meta.cta.commands.some((c: { command: string }) => /prepare --moment deviation/.test(c.command)));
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
  assert.ok(satisfied.meta.cta.commands.some((c: { command: string }) => /prepare --moment assessment/.test(c.command)));
  assert.deepEqual(call(root, ["arc", "show", arc]).loops[0].turns[1].lessonRefs, ["lesson-000002"]);

  // The optional guide selects candidate lessons from the core-owned index.
  call(root, ["tools", "add", "@arc-loop/experience-guide"]);
  assert.equal(call(root, ["tools", "list"]).filter((x: { id: string }) => x.id === "experience-guide").length, 1);
  const card = call(root, ["prepare", "--tool-role", "guide", "--query", "experience"]);
  assert.equal(card.tools.items.length, 1);
  assert.equal(card.tools.items[0].id, "experience-guide");
  const beforeTool = snapshot(root);
  const selected = call(root, ["tools", "call", "experience-guide", "--payload",
    JSON.stringify({ moment: "assessment", situation: "send acknowledgement before accepting delivery" })]).result;
  assert.equal(selected.scope, "candidate-lessons-not-transfer-decision");
  assert.deepEqual(selected.candidates.map((c: { id: string }) => c.id), ["lesson-000001", "lesson-000002"]);
  assert.deepEqual(selected.candidates.map((c: { momentMatch: string }) => c.momentMatch), ["unmarked", "declared"]);
  assert.equal(selected.omissions.moment, 1);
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
  assert.equal(call(root, ["memory", "list"]).entries.length, 3);

  // Re-enabling does not duplicate connections or lessons; a fresh discovery
  // sees the action again while the old live session still needs reconnect.
  call(root, ["tools", "enable", "@arc-loop/experience-guide"]);
  const connections = call(root, ["tools", "list"]).filter((x: { id: string }) => x.id === "experience-guide");
  assert.equal(connections.length, 1);
  assert.equal(connections[0].state, "active");
  assert.deepEqual(snapshot(root), historyBefore, "returning the tool changes no history");
  assert.equal(call(root, ["memory", "list"]).entries.length, 3);
  assert.equal(call(root, ["tools", "call", "experience-guide", "--payload", "{}"]).result.candidates.length, 3);
  const restored = await rpc("tools/call", { name: "tools_call_experience-guide", arguments: { payload: {} } });
  assert.equal(restored.result.isError ?? false, false, JSON.stringify(restored));
  assert.equal(JSON.parse(restored.result.content[0].text).result.candidates.length, 3);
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
