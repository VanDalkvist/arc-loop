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
const jsonText = JSON.stringify;

test("arc and vision expose provenance, addressed late decisions and project research without rewriting arc.json", { timeout: 120000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-intent-transfer-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = (args: string[], status = 0) => {
    const result = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd: root, encoding: "utf8", timeout: 60000, maxBuffer: 8 << 20 });
    assert.equal(result.status, status, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return JSON.parse(result.stdout);
  };
  const snapshot = () => {
    const dir = join(root, ".arc-loop");
    return Object.fromEntries(readdirSync(dir, { recursive: true }).map(String).sort()
      .filter(name => statSync(join(dir, name)).isFile())
      .map(name => [name, readFileSync(join(dir, name)).toString("base64")]));
  };

  const lesson = {
    schemaVersion: 3, lessonId: "lesson-000001",
    title: "Verify the original need, not only the name",
    statement: "The three actions were observed; the manual transfer was not tested.",
    appliesWhen: "Research is transferred into development.",
    reconsiderWhen: "The ordinary path preserves and tests the original need.",
    source: { kind: "reference", ref: "fixture:intent-trace" },
  };
  call(["memory", "add", "--payload", jsonText(lesson)]);
  const probe = { type: "manual", check: "Compare decision, promise and acceptance.", threshold: "Original need or explicit gap is visible.", tool: "Records" };
  const baseVision = {
    schemaVersion: 1, version: "vision-000001", name: "Fixture", phase: "fixture",
    idealState: { l1: "Detail", l2: "Summary", l3: "Direction" },
    jobs: "Jobs", problem: "Problem", vision: "Vision", outOfScope: "Out of scope", language: "Language",
    principles: "Principles", constraints: "Constraints",
    criteria: [
      { id: "ISC-1", criterion: "Recipient reads report", probe },
      { id: "ISC-19", criterion: "Old condition", probe },
    ],
    fog: [], milestone: { name: "Fixture", criteria: ["ISC-1"], context: "Fixture context" },
    testStrategyContext: "Test context", decisions: [], verificationContext: "Verification", references: "References",
  };
  const v1 = call(["vision", "record", "--payload", jsonText(baseVision)]);
  const pin = (recorded: { vision?: { version: string }; version: string; sha256: string }) =>
    ({ version: recorded.vision?.version ?? recorded.version, sha256: recorded.sha256 });
  const change = (base: { version: string; sha256: string }, reason: string, operation: unknown) =>
    call(["vision", "change", "--payload", jsonText({ base, reason, operation })]);
  call(["arc", "create", "--ideal", "Recipient reads report", "--criteria",
    jsonText([{ id: "ISC-1", criterion: "Recipient reads report" }]), "--vision",
    jsonText({ version: v1.vision.version, contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" }] })]);
  const arcFile = join(root, ".arc-loop", "arcs", "arc-000001", "arc.json");
  const arcBytes = readFileSync(arcFile);
  call(["arc", "plan", "arc-000001", "--question", "Does the recipient read?", "--prediction", jsonText({
    goal: "Recipient reads report", observation: "Plan recorded", hypothesis: "Recipient reads",
    alternative: "Only request is queued", intervention: "Open as recipient",
    falsifier: "Report unavailable", checks: ["Recipient reads report"], lessonRefs: ["lesson-000001"],
  })]);
  const assigned = call(["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev1"]);
  call(["arc", "observe", "arc-000001", "--address", assigned.address, "--facts", jsonText([
    { outcome: "PASS", observed: "Recipient opened the report.", evidence: "fixture:report/rev1" },
  ])]);
  call(["arc", "assess", "arc-000001", "--judgement", jsonText({
    verdict: "reached", summary: "The report was read on rev1.",
    evidence: [{ criterionId: "ISC-1", address: assigned.address }],
  })]);
  call(["memory", "archive", "lesson-000001", "--reason", "superseded fixture"]);
  const v2 = change(pin(v1), "Decision D: the route now needs an independent arrival.", { kind: "revise", idealState: { l1: "Detail", l2: "Summary", l3: "Changed direction" } });
  const v3 = change(pin(v2), "New need: independent arrival is recorded as a criterion.", {
    kind: "add", criterion: { id: "ISC-2", criterion: "Passenger arrives independently", probe },
  });
  const v4 = change(pin(v3), "Another need is added.", {
    kind: "add", criterion: { id: "ISC-3", criterion: "Passenger follows the shown route", probe },
  });
  const v5 = change(pin(v4), "A route was observed once.", { kind: "confirm", id: "ISC-3", verification: "Observed once" });
  const v6 = change(pin(v5), "Old condition no longer applies.", { kind: "archive", id: "ISC-19" });
  const v7 = change(pin(v6), "Receipt A confirms the original report criterion.", { kind: "confirm", id: "ISC-1", verification: "Receipt A" });
  assert.equal(v7.vision.version, "vision-000007");

  call(["arc", "create", "--ideal", "Second promise without a linked condition", "--criteria", jsonText([{ id: "ISC-1", criterion: "Second result" }])]);

  assert.deepEqual(readFileSync(arcFile), arcBytes, "vision evolution and planning never rewrite arc.json");
  const beforeResearch = snapshot();
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "a.md"), "# Primary source\n");
  writeFileSync(join(root, "arc-loop.research.json"), jsonText({
    schemaVersion: 1,
    arcs: {
      "arc-000001": [
        { title: "Primary doc", path: "docs/a.md" },
        { title: "Missing doc", path: "docs/missing.md" },
        { title: "Escape", path: "../outside.md" },
        { title: "Accepted decision", decision: "vision-000002/decisions/0" },
        { title: "Unconfirmed need", decision: "vision-000002/decisions/0", need: "ISC-2" },
        { title: "Confirmed need", decision: "vision-000002/decisions/0", need: "ISC-3" },
        { title: "Lesson pointer", lesson: "lesson-000001" },
      ],
    },
  }, null, 2) + "\n");

  const shown = call(["arc", "show", "arc-000001"]);
  assert.deepEqual(readFileSync(arcFile), arcBytes);
  assert.deepEqual(snapshot(), beforeResearch, "arc show reads without writing history");
  assert.equal(shown.vision.version, "vision-000001");
  assert.equal(shown.vision.sha256, v1.sha256);
  assert.equal(shown.position.verdict, "reached");
  const turn = shown.loops[0].turns[0];
  assert.deepEqual(turn.lessonRefs, ["lesson-000001"]);
  assert.equal(turn.appliedLessons.length, 1);
  assert.equal(turn.appliedLessons[0].statement, lesson.statement);
  assert.equal(turn.appliedLessons[0].appliesWhen, lesson.appliesWhen);
  assert.equal(turn.appliedLessons[0].reconsiderWhen, lesson.reconsiderWhen);
  assert.equal(turn.appliedLessons[0].source.ref, "fixture:intent-trace");
  assert.equal(turn.appliedLessons[0].archived, true);
  assert.equal(turn.appliedLessons[0].archivedReason, "superseded fixture");

  assert.equal(shown.research.status, "ready");
  assert.equal(shown.research.source, "arc-loop.research.json");
  const [ready, missing, escape, decision, unconfirmed, confirmed, lessonRef] = shown.research.items;
  assert.deepEqual([ready.kind, ready.status, ready.path], ["file", "ready", "docs/a.md"]);
  assert.deepEqual([missing.kind, missing.status, missing.code], ["file", "missing", "FILE_NOT_FOUND"]);
  assert.deepEqual([escape.kind, escape.status, escape.code], ["file", "invalid", "OUTSIDE_PROJECT"]);
  assert.equal(decision.kind, "decision");
  assert.equal(decision.status, "ready");
  assert.equal(decision.decision.address, "vision-000002/decisions/0");
  assert.match(decision.decision.text, /Decision D/);
  assert.equal(decision.decision.canonical, "vision-000002/decisions/0");
  assert.equal(decision.decision.introducedAfter.version, "vision-000001");
  assert.equal(unconfirmed.kind, "decision");
  assert.equal(unconfirmed.need.status, "unconfirmed");
  assert.match(unconfirmed.need.missing, /ISC-2.*не записано/);
  assert.deepEqual(unconfirmed.need.contributions, []);
  assert.equal(unconfirmed.need.lineage.cli, "arc-loop vision show --isc ISC-2");
  assert.equal(confirmed.kind, "decision");
  assert.equal(confirmed.need.status, "confirmed");
  assert.equal(confirmed.need.confirmation.recorded, true);
  assert.equal(confirmed.need.confirmation.verification, "Observed once");
  assert.equal(confirmed.need.missing, null);
  assert.equal(lessonRef.kind, "lesson");
  assert.equal(lessonRef.status, "ready");
  assert.equal(lessonRef.lesson.lessonId, "lesson-000001");
  assert.equal(lessonRef.lesson.archived, true);
  assert.equal(lessonRef.lesson.archivedReason, "superseded fixture");
  const second = call(["arc", "show", "arc-000002"]);
  assert.deepEqual(second.research, { arcId: "arc-000002", status: "empty", source: "arc-loop.research.json", items: [] });
  assert.deepEqual(second.loops, []);

  const reassessment = shown.reassessment;
  assert.deepEqual(reassessment.decisionsSincePin.map((d: { address: string }) => d.address), [
    "vision-000002/decisions/0", "vision-000003/decisions/1", "vision-000004/decisions/2",
    "vision-000005/decisions/3", "vision-000006/decisions/4", "vision-000007/decisions/5",
  ]);
  assert.equal(reassessment.items[0].lineage.cli, "arc-loop vision show --isc ISC-1");
  assert.equal(reassessment.items[0].originalRevision.version, "vision-000001");
  assert.equal(reassessment.items[0].currentRevision.version, "vision-000007");
  assert.equal(reassessment.items[0].status, "pending");

  const lineage = call(["vision", "show", "--isc", "ISC-1"]);
  assert.equal(lineage.status, "active");
  assert.equal(lineage.first.version, "vision-000001");
  assert.equal(lineage.first.sha256, v1.sha256);
  assert.equal(lineage.first.criterion.verification, undefined);
  assert.deepEqual(lineage.editions, { total: 7, unchanged: 5, changed: 1 });
  assert.equal(lineage.changes.length, 1);
  assert.equal(lineage.changes[0].version, "vision-000007");
  assert.equal(lineage.changes[0].kind, "verification-added");
  assert.deepEqual(lineage.changes[0].fields, ["verification"]);
  assert.equal(lineage.confirmation.recorded, true);
  assert.equal(lineage.confirmation.verification, "Receipt A");
  assert.equal(lineage.provenance.motive, null);
  assert.equal(lineage.provenance.author, null);
  assert.equal(lineage.provenance.globalConfirmation, "Receipt A");
  assert.equal(lineage.contributions.length, 1);
  assert.equal(lineage.contributions[0].arcId, "arc-000001");
  assert.equal(lineage.contributions[0].localCriterionId, "ISC-1");
  assert.equal(lineage.contributions[0].localCriterion, "Recipient reads report");
  assert.deepEqual(lineage.contributions[0].originalVision, { version: "vision-000001", sha256: v1.sha256 });
  assert.equal(lineage.contributions[0].position.verdict, "reached");
  assert.equal(lineage.contributions[0].position.decisionId, "decision-000001");
  assert.equal(lineage.contributions[0].reversePath.cli, "arc-loop arc show arc-000001");

  const archived = call(["vision", "show", "--isc", "ISC-19"]);
  assert.equal(archived.status, "archived");
  assert.deepEqual(archived.editions, { total: 7, unchanged: 5, changed: 1 });
  assert.equal(archived.changes[0].version, "vision-000006");
  assert.equal(archived.changes[0].kind, "archived");
  assert.deepEqual(archived.changes[0].fields, ["archive"]);
  assert.equal(archived.confirmation.recorded, false);
  assert.equal(archived.confirmation.verification, null);
  assert.equal(archived.provenance.globalConfirmation, null);
  assert.deepEqual(archived.contributions, []);
  const newNeed = call(["vision", "show", "--isc", "ISC-2"]);
  assert.equal(newNeed.first.version, "vision-000003");
  assert.deepEqual(newNeed.changes, []);
  assert.equal(newNeed.confirmation.recorded, false);
  assert.equal(newNeed.provenance.globalConfirmation, null);

  const resolvedDecision = call(["vision", "show", "--decision", "vision-000005/decisions/3"]);
  assert.equal(resolvedDecision.text, "confirm ISC-3: A route was observed once.");
  assert.equal(resolvedDecision.canonical, "vision-000005/decisions/3");
  assert.equal(resolvedDecision.versionSha256, v5.sha256);
  assert.equal(resolvedDecision.introducedAfter.version, "vision-000004");
  assert.equal(resolvedDecision.introducedAfter.decisionsCount, 3);
  assert.equal(resolvedDecision.source.cli, "arc-loop vision show --decision vision-000005/decisions/3");

  assert.equal(call(["vision", "show", "--isc", "ISC-999"], 2).code, "UNKNOWN_VISION_ISC");
  assert.equal(call(["vision", "show", "--decision", "vision-000001/decisions/9"], 2).code, "UNKNOWN_VISION_DECISION");
  assert.equal(call(["vision", "show", "--decision", "bad"], 2).code, "INVALID_VISION_DECISION_ADDRESS");
  assert.equal(call(["vision", "show", "vision-000001", "--isc", "ISC-1"], 2).code, "AMBIGUOUS_VISION_SHOW");
  assert.equal(call(["vision", "show", "vision-000001", "--decision", "vision-000001/decisions/0"], 2).code, "AMBIGUOUS_VISION_SHOW");

  const compare = call(["vision", "compare", "arc-000001"]);
  assert.equal(compare.pinned.version, "vision-000001");
  assert.equal(compare.current.version, "vision-000007");
  assert.equal(compare.decisionsSincePin.length, 6);
  assert.equal(compare.decisionsSincePin[0].address, "vision-000002/decisions/0");
  assert.equal(compare.contributions.length, 1);
  assert.equal(compare.contributions[0].original.verification, undefined);
  assert.equal(compare.contributions[0].current.verification, "Receipt A");
  assert.equal(compare.contributions[0].change, "verification-changed");
  assert.equal(compare.distinct[0].lineage.cli, "arc-loop vision show --isc ISC-1");

  const prepared = call(["prepare", "--isc", "ISC-1"]);
  assert.equal(prepared.vision.lineage.cli, "arc-loop vision show --isc ISC-1");
  assert.equal(prepared.vision.criteria.items[0].id, "ISC-1");
  assert.equal(prepared.vision.criteria.items[0].verification, "Receipt A");
  assert.deepEqual(prepared.contributions.items.map((x: { arcId: string }) => x.arcId), ["arc-000001"]);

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
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "intent-transfer-fixture", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const callMcp = async (name: string, args: unknown) => {
    const reply = await rpc("tools/call", { name, arguments: args });
    assert.equal(reply.result?.isError ?? false, false, JSON.stringify(reply));
    return reply.result;
  };
  const valueOf = (result: any) => {
    const data = result.structuredContent ?? JSON.parse(result.content[0].text.split("\n\n")[0]);
    return result._meta?.cta ? { ...data, cta: result._meta.cta } : data;
  };
  assert.deepEqual(valueOf(await callMcp("vision_show", { isc: "ISC-1" })), lineage);
  assert.deepEqual(valueOf(await callMcp("vision_show", { decision: "vision-000005/decisions/3" })), resolvedDecision);
  assert.deepEqual(valueOf(await callMcp("vision_compare", { arc: "arc-000001" })), compare);
  assert.deepEqual(valueOf(await callMcp("arc_show", { arc: "arc-000001" })), shown);
  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);
  assert.deepEqual(snapshot(), beforeResearch, "CLI and MCP reads leave all project records unchanged");
});

test("an inconsistent decision history is refused by addressed decision reads and arc views without hiding valid snapshots", { timeout: 60000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-decision-history-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = (args: string[], status = 0) => {
    const result = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd: root, encoding: "utf8", timeout: 60000, maxBuffer: 8 << 20 });
    assert.equal(result.status, status, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
    return JSON.parse(result.stdout);
  };
  const probe = { type: "manual", check: "Read", threshold: "Seen", tool: "Record" };
  const base = {
    schemaVersion: 1, version: "vision-000001", name: "Fixture", phase: "fixture",
    idealState: { l1: "Detail", l2: "Summary", l3: "Direction" },
    jobs: "Jobs", problem: "Problem", vision: "Vision", outOfScope: "Other", language: "Language",
    principles: "Principles", constraints: "Constraints",
    criteria: [{ id: "ISC-1", criterion: "Recipient reads report", probe }],
    fog: [], milestone: { name: "Fixture", criteria: ["ISC-1"], context: "Fixture" },
    testStrategyContext: "Test", decisions: ["original decision A"], verificationContext: "Verification", references: "Refs",
  };
  const v1 = call(["vision", "record", "--payload", jsonText(base)]);
  call(["arc", "create", "--ideal", "Recipient reads report", "--criteria",
    jsonText([{ id: "ISC-1", criterion: "Recipient reads report" }]), "--vision",
    jsonText({ version: "vision-000001", contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" }] })]);
  const rewritten = call(["vision", "record", "--payload", jsonText({
    ...base, version: "vision-000002",
    previous: { version: "vision-000001", sha256: v1.sha256 },
    decisions: ["rewritten decision B"],
  })]);
  assert.equal(rewritten.vision.version, "vision-000002");

  const invalid = call(["vision", "show", "--decision", "vision-000002/decisions/0"], 2);
  assert.equal(invalid.code, "VISION_DECISION_HISTORY_MISMATCH");
  assert.equal(call(["vision", "show", "--decision", "vision-000001/decisions/0"], 2).code, "VISION_DECISION_HISTORY_MISMATCH");
  assert.equal(call(["vision", "compare", "arc-000001"], 2).code, "VISION_DECISION_HISTORY_MISMATCH");
  assert.equal(call(["arc", "show", "arc-000001"], 2).code, "VISION_DECISION_HISTORY_MISMATCH");
  // A raw pinned snapshot remains a historical read; only derived decision addresses refuse.
  assert.equal(call(["vision", "show", "vision-000001"]).vision.decisions[0], "original decision A");
  assert.equal(call(["vision", "show", "vision-000002"]).vision.decisions[0], "rewritten decision B");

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
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "decision-history-control", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const reply = await rpc("tools/call", { name: "vision_show", arguments: { decision: "vision-000002/decisions/0" } });
  assert.ok(reply.error || reply.result?.isError, JSON.stringify(reply));
  assert.match(JSON.stringify(reply), /VISION_DECISION_HISTORY_MISMATCH/);
  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);
});
