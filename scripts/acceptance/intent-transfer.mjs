// node scripts/acceptance/intent-transfer.mjs /absolute/path/to/arc-loop.tgz [snapshotDir] ; Node 26, npm 12, POSIX.
// Installed proof for Arc 44: provenance of one ISC, addressed Vision decisions,
// applied lesson references and project research pointers readable from arc show.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";

const json = JSON.stringify;
const read = p => readFileSync(p, "utf8");
const parse = p => JSON.parse(read(p));
const sha = p => createHash("sha256").update(readFileSync(p)).digest("hex");
const probe = { type: "manual", check: "Compare decision and acceptance.", threshold: "Need or gap visible.", tool: "Records" };

function install(root, tgz) {
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "package.json"), json({ name: "arc44-installed-proof", private: true, type: "module" }));
  const installed = spawnSync("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", tgz], {
    cwd: root, encoding: "utf8", timeout: 180_000, maxBuffer: 8 << 20,
  });
  assert.equal(installed.status, 0, installed.stderr + installed.stdout);
  return join(root, "node_modules", ".bin", "arc-loop");
}
function snapshot(dir) {
  const state = join(dir, ".arc-loop");
  return Object.fromEntries(readdirSync(state, { recursive: true }).map(String).sort()
    .filter(name => statSync(join(state, name)).isFile())
    .map(name => [name, sha(join(state, name))]));
}
function cliCall(cli, cwd, args, status = 0) {
  const result = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd, encoding: "utf8", timeout: 60_000, maxBuffer: 8 << 20 });
  assert.equal(result.status, status, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`);
  return JSON.parse(result.stdout);
}

if (import.meta.main) {
  assert.ok(process.argv[2], "usage: node scripts/acceptance/intent-transfer.mjs /path/arc-loop.tgz [snapshotDir]");
  const tgz = resolve(process.argv[2]);
  const snapshotDir = process.argv[3] ? resolve(process.argv[3]) : null;
  const out = mkdtempSync(join(tmpdir(), "arc44-installed-"));
  const report = { tgz, sha256: sha(tgz), node: process.version, npm: spawnSync("npm", ["-v"], { encoding: "utf8" }).stdout.trim(), cases: {} };
  const save = () => writeFileSync(join(out, "report.json"), json(report, null, 2) + "\n");
  save();
  console.log("evidence", out);

  const root = join(out, "fixture");
  const cli = install(root, tgz);
  const version = spawnSync(process.execPath, [cli, "--version"], { cwd: root, encoding: "utf8" });
  assert.equal(version.status, 0, version.stderr);
  report.version = version.stdout.trim();
  const skill = read(join(root, "node_modules", "arc-loop", "src", "skills", "arc-loop", "SKILL.md"));
  assert.match(skill, /vision show --isc/);
  assert.match(skill, /arc-loop\.research\.json/);
  assert.match(skill, /appliedLessons/);
  report.cases.shipped = { version: report.version, skillProvenanceGuidance: true };
  save();

  // Reconstruct real history: an arc pinned to v1; later editions add a
  // decision, new criteria, a confirmation and an archive without touching arc.json.
  const lesson = {
    schemaVersion: 3, lessonId: "lesson-000001",
    title: "Keep the original need visible",
    statement: "The name was observed; the manual transfer was not tested.",
    appliesWhen: "Research is transferred into development.",
    reconsiderWhen: "The ordinary path tests the original need.",
    source: { kind: "reference", ref: "fixture:intent-trace" },
  };
  cliCall(cli, root, ["memory", "add", "--payload", json(lesson)]);
  const baseVision = {
    schemaVersion: 1, version: "vision-000001", name: "Fixture", phase: "fixture",
    idealState: { l1: "Detail", l2: "Summary", l3: "Direction" },
    jobs: "Jobs", problem: "Problem", vision: "Vision", outOfScope: "Out of scope", language: "Language",
    principles: "Principles", constraints: "Constraints",
    criteria: [{ id: "ISC-1", criterion: "Recipient reads report", probe }, { id: "ISC-19", criterion: "Old condition", probe }],
    fog: [], milestone: { name: "Fixture", criteria: ["ISC-1"], context: "Fixture" },
    testStrategyContext: "Test", decisions: [], verificationContext: "Verification", references: "References",
  };
  const v1 = cliCall(cli, root, ["vision", "record", "--payload", json(baseVision)]);
  const base = v => ({ version: v.vision.version, sha256: v.sha256 });
  const change = (previous, reason, operation) =>
    cliCall(cli, root, ["vision", "change", "--payload", json({ base: base(previous), reason, operation })]);
  cliCall(cli, root, ["arc", "create", "--ideal", "Recipient reads report", "--criteria",
    json([{ id: "ISC-1", criterion: "Recipient reads report" }]), "--vision",
    json({ version: "vision-000001", contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" }] })]);
  const arcFile = join(root, ".arc-loop", "arcs", "arc-000001", "arc.json");
  const arcBytes = read(arcFile);
  cliCall(cli, root, ["arc", "plan", "arc-000001", "--question", "Did the recipient read?", "--prediction", json({
    goal: "Recipient reads report", observation: "Plan recorded", hypothesis: "Recipient reads",
    alternative: "Only request queued", intervention: "Open as recipient",
    falsifier: "Report unavailable", checks: ["Recipient reads report"], lessonRefs: ["lesson-000001"],
  })]);
  const assigned = cliCall(cli, root, ["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev1"]);
  cliCall(cli, root, ["arc", "observe", "arc-000001", "--address", assigned.address, "--facts",
    json([{ outcome: "PASS", observed: "Recipient opened the report.", evidence: "fixture:report/rev1" }])]);
  cliCall(cli, root, ["arc", "assess", "arc-000001", "--judgement", json({
    verdict: "reached", summary: "The report was read on rev1.",
    evidence: [{ criterionId: "ISC-1", address: assigned.address }],
  })]);
  cliCall(cli, root, ["memory", "archive", "lesson-000001", "--reason", "superseded fixture"]);
  const v2 = change(v1, "Decision D: the route now needs an independent arrival.", { kind: "revise", idealState: { l1: "Detail", l2: "Summary", l3: "Changed direction" } });
  const v3 = change(v2, "New need: independent arrival is recorded.", { kind: "add", criterion: { id: "ISC-2", criterion: "Passenger arrives independently", probe } });
  const v4 = change(v3, "Another need is added.", { kind: "add", criterion: { id: "ISC-3", criterion: "Passenger follows the shown route", probe } });
  const v5 = change(v4, "A route was observed once.", { kind: "confirm", id: "ISC-3", verification: "Observed once" });
  const v6 = change(v5, "Old condition no longer applies.", { kind: "archive", id: "ISC-19" });
  const v7 = change(v6, "Receipt A confirms the original report criterion.", { kind: "confirm", id: "ISC-1", verification: "Receipt A" });
  assert.deepEqual(read(arcFile), arcBytes, "later Vision editions must not rewrite arc.json");
  assert.equal(sha(arcFile), createHash("sha256").update(arcBytes).digest("hex"));

  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "primary.md"), "# Primary source\n");
  const manifestPath = join(root, "arc-loop.research.json");
  const manifest = {
    schemaVersion: 1,
    arcs: { "arc-000001": [
      { title: "Primary document", path: "docs/primary.md" },
      { title: "Missing document", path: "docs/missing.md" },
      { title: "Escaping path", path: "../outside.md" },
      { title: "Accepted decision", decision: "vision-000002/decisions/0" },
      { title: "Unconfirmed need", decision: "vision-000002/decisions/0", need: "ISC-2" },
      { title: "Confirmed need", decision: "vision-000002/decisions/0", need: "ISC-3" },
      { title: "Archived lesson", lesson: "lesson-000001" },
    ] },
  };
  writeFileSync(manifestPath, json(manifest, null, 2) + "\n");
  const manifestBytes = read(manifestPath);
  const before = snapshot(root);

  const shown = cliCall(cli, root, ["arc", "show", "arc-000001"]);
  assert.deepEqual(snapshot(root), before, "arc show must not write history");
  assert.deepEqual(read(arcFile), arcBytes);
  assert.deepEqual(read(manifestPath), manifestBytes);
  assert.equal(shown.vision.version, "vision-000001");
  assert.equal(shown.loops[0].turns[0].appliedLessons[0].statement, lesson.statement);
  assert.equal(shown.loops[0].turns[0].appliedLessons[0].archived, true);
  assert.equal(shown.loops[0].turns[0].appliedLessons[0].archivedReason, "superseded fixture");
  const [fileReady, fileMissing, fileEscape, decision, unconfirmed, confirmed, lessonRef] = shown.research.items;
  assert.deepEqual([fileReady.status, fileMissing.status, fileMissing.code], ["ready", "missing", "FILE_NOT_FOUND"]);
  assert.deepEqual([fileEscape.status, fileEscape.code], ["invalid", "OUTSIDE_PROJECT"]);
  assert.equal(decision.decision.address, "vision-000002/decisions/0");
  assert.match(decision.decision.text, /Decision D/);
  assert.equal(unconfirmed.need.status, "unconfirmed");
  assert.match(unconfirmed.need.missing, /ISC-2.*не записано/);
  assert.equal(confirmed.need.status, "confirmed");
  assert.equal(confirmed.need.confirmation.verification, "Observed once");
  assert.equal(lessonRef.lesson.archived, true);
  assert.deepEqual(shown.reassessment.decisionsSincePin.map(x => x.address), [
    "vision-000002/decisions/0", "vision-000003/decisions/1", "vision-000004/decisions/2",
    "vision-000005/decisions/3", "vision-000006/decisions/4", "vision-000007/decisions/5",
  ]);
  assert.equal(shown.reassessment.items[0].lineage.cli, "arc-loop vision show --isc ISC-1");
  assert.deepEqual(shown.reassessment.items[0].links.map(x => x.arcCriterionId), ["ISC-1"]);
  report.cases.arcShow = { researchReady: true, appliedLessonResolved: true, decisionsSincePin: 6, arcBytesUnchanged: true };
  save();

  const lineage = cliCall(cli, root, ["vision", "show", "--isc", "ISC-1"]);
  assert.deepEqual(lineage.editions, { total: 7, unchanged: 5, changed: 1 });
  assert.equal(lineage.first.version, "vision-000001");
  assert.equal(lineage.changes[0].version, "vision-000007");
  assert.equal(lineage.changes[0].kind, "verification-added");
  assert.equal(lineage.confirmation.recorded, true);
  assert.deepEqual([lineage.provenance.motive, lineage.provenance.author, lineage.provenance.globalConfirmation], [null, null, "Receipt A"]);
  assert.equal(lineage.contributions[0].arcId, "arc-000001");
  assert.deepEqual(lineage.contributions[0].originalVision, { version: "vision-000001", sha256: v1.sha256 });
  assert.equal(lineage.contributions[0].reversePath.cli, "arc-loop arc show arc-000001");
  const old = cliCall(cli, root, ["vision", "show", "--isc", "ISC-19"]);
  assert.equal(old.status, "archived");
  assert.deepEqual(old.changes.map(x => [x.version, x.kind, x.fields]), [["vision-000006", "archived", ["archive"]]]);
  assert.equal(old.provenance.globalConfirmation, null);
  const unconfirmedNeed = cliCall(cli, root, ["vision", "show", "--isc", "ISC-2"]);
  assert.equal(unconfirmedNeed.first.version, "vision-000003");
  assert.equal(unconfirmedNeed.provenance.globalConfirmation, null);
  const decisionView = cliCall(cli, root, ["vision", "show", "--decision", "vision-000005/decisions/3"]);
  assert.equal(decisionView.text, "confirm ISC-3: A route was observed once.");
  assert.equal(decisionView.versionSha256, v5.sha256);
  const compare = cliCall(cli, root, ["vision", "compare", "arc-000001"]);
  assert.equal(compare.pinned.version, "vision-000001");
  assert.equal(compare.current.version, "vision-000007");
  assert.equal(compare.decisionsSincePin.length, 6);
  assert.equal(compare.contributions[0].original.verification, undefined);
  assert.equal(compare.contributions[0].current.verification, "Receipt A");
  assert.equal(compare.distinct[0].lineage.cli, "arc-loop vision show --isc ISC-1");
  const prepared = cliCall(cli, root, ["prepare", "--isc", "ISC-1"]);
  assert.equal(prepared.vision.lineage.cli, "arc-loop vision show --isc ISC-1");
  assert.equal(cliCall(cli, root, ["vision", "show", "--isc", "ISC-999"], 2).code, "UNKNOWN_VISION_ISC");
  assert.equal(cliCall(cli, root, ["vision", "show", "--decision", "bad"], 2).code, "INVALID_VISION_DECISION_ADDRESS");
  report.cases.provenance = { lineage: true, archived: true, unconfirmedExplicit: true, decisionAddress: true, compareDecisions: true };
  save();

  // Malformed project research pointer is explicit, and an absent file is not a defect.
  const badRoot = join(out, "bad-manifest");
  const badCli = install(badRoot, tgz);
  cliCall(badCli, badRoot, ["arc", "create", "--ideal", "No links", "--criteria", json([{ id: "ISC-1", criterion: "Result" }])]);
  const absent = cliCall(badCli, badRoot, ["arc", "show", "arc-000001"]);
  assert.equal(absent.research.status, "absent");
  writeFileSync(join(badRoot, "arc-loop.research.json"), "{not json");
  const malformed = cliCall(badCli, badRoot, ["arc", "show", "arc-000001"]);
  assert.deepEqual([malformed.research.status, malformed.research.code], ["error", "INVALID_PROJECT_RESEARCH_FILE"]);
  report.cases.negative = { absent: "absent", malformed: "INVALID_PROJECT_RESEARCH_FILE" };
  save();

  // D-1 fix: rewriting previous decisions through vision record is accepted raw,
  // but derived decision addresses fail explicitly instead of guessing origin.
  {
    const historyRoot = join(out, "inconsistent-decisions");
    const historyCli = install(historyRoot, tgz);
    const inconsistentBase = { ...baseVision, decisions: ["original decision"] };
    const raw = cliCall(historyCli, historyRoot, ["vision", "record", "--payload", json(inconsistentBase)]);
    cliCall(historyCli, historyRoot, ["arc", "create", "--ideal", "Recipient reads report", "--criteria",
      json([{ id: "ISC-1", criterion: "Recipient reads report" }]), "--vision",
      json({ version: "vision-000001", contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" }] })]);
    const rewritten = cliCall(historyCli, historyRoot, ["vision", "record", "--payload", json({
      ...inconsistentBase, version: "vision-000002",
      previous: { version: "vision-000001", sha256: raw.sha256 },
      decisions: ["rewritten decision after raw import"],
    })]);
    assert.equal(rewritten.vision.version, "vision-000002");
    assert.equal(cliCall(historyCli, historyRoot, ["vision", "show", "--decision", "vision-000002/decisions/0"], 2).code,
      "VISION_DECISION_HISTORY_MISMATCH");
    assert.equal(cliCall(historyCli, historyRoot, ["vision", "compare", "arc-000001"], 2).code,
      "VISION_DECISION_HISTORY_MISMATCH");
    assert.equal(cliCall(historyCli, historyRoot, ["arc", "show", "arc-000001"], 2).code,
      "VISION_DECISION_HISTORY_MISMATCH");
    assert.equal(cliCall(historyCli, historyRoot, ["vision", "show", "vision-000001"]).vision.version, "vision-000001");
    report.cases.inconsistentDecisionHistory = { decisionReadRefused: true, compareRefused: true, rawSnapshotReadable: true };
    save();
  }

  // MCP returns the same values for the changed reads.
  const child = spawn(process.execPath, [cli, "--mcp"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  const exited = once(child, "exit"), lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function rpc(method, params) {
    const requestId = ++id;
    child.stdin.write(json({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
    for (;;) {
      const line = await lines.next();
      if (line.done) throw Error("MCP closed early");
      const reply = JSON.parse(line.value);
      if (reply.id === requestId) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "arc44-installed", version: "1" } });
  child.stdin.write(json({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const mcp = async (name, args) => {
    const reply = await rpc("tools/call", { name, arguments: args });
    assert.equal(reply.result?.isError ?? false, false, json(reply));
    const data = reply.result.structuredContent ?? JSON.parse(reply.result.content[0].text.split("\n\n")[0]);
    return reply.result._meta?.cta ? { ...data, cta: reply.result._meta.cta } : data;
  };
  assert.deepEqual(await mcp("vision_show", { isc: "ISC-1" }), lineage);
  assert.deepEqual(await mcp("vision_show", { decision: "vision-000005/decisions/3" }), decisionView);
  assert.deepEqual(await mcp("vision_compare", { arc: "arc-000001" }), compare);
  assert.deepEqual(await mcp("arc_show", { arc: "arc-000001" }), shown);
  child.stdin.end();
  assert.deepEqual(await exited, [0, null]);
  assert.deepEqual(snapshot(root), before, "MCP reads must not write history");
  report.cases.mcp = { visionShow: true, decision: true, compare: true, arcShow: true, wroteNothing: true };
  save();

  // Optional real-history snapshot: 24/37/44 keep their immutable records and
  // expose the research pointers and ISC provenance from the installed CLI.
  if (snapshotDir) {
    const historyRoot = join(out, "history");
    const historyCli = install(historyRoot, tgz);
    cpSync(join(snapshotDir, ".arc-loop"), join(historyRoot, ".arc-loop"), { recursive: true });
    cpSync(join(snapshotDir, "docs", "research"), join(historyRoot, "docs", "research"), { recursive: true });
    cpSync(join(snapshotDir, "arc-loop.research.json"), join(historyRoot, "arc-loop.research.json"));
    const originalBytes = name => sha(join(snapshotDir, ".arc-loop", "arcs", name, "arc.json"));
    const beforeHistory = snapshot(historyRoot);
    const arc24 = cliCall(historyCli, historyRoot, ["arc", "show", "arc-000024"]);
    const arc37 = cliCall(historyCli, historyRoot, ["arc", "show", "arc-000037"]);
    const arc44 = cliCall(historyCli, historyRoot, ["arc", "show", "arc-000044"]);
    assert.equal(arc24.position.verdict, "reached");
    assert.match(arc24.position.summary, /3\/3|3 distinct|three|3 different/i);
    const guide24 = arc24.research.items.find(item => item.kind === "lesson" && item.lessonId === "lesson-000016");
    assert.match(guide24.lesson.statement, /различимость трёх действий проверили.*вручную переносить связи.*нет/s);
    const late24 = arc24.research.items.find(item => item.kind === "decision" && item.address === "vision-000009/decisions/20");
    assert.ok(late24);
    assert.equal(late24.need.status, "confirmed");
    assert.match(late24.decision.text, /группа arc.*переименование само по себе недостаточно/s);
    const decision37 = arc37.research.items.find(item => item.kind === "decision" && item.address === "vision-000009/decisions/20");
    assert.equal(decision37.need.status, "confirmed");
    assert.equal(arc37.loops[0].turns[0].appliedLessons.some(x => x.lessonId === "lesson-000016"), true);
    assert.ok(arc44.research.items.some(item => item.kind === "file" && item.status === "ready"));
    assert.equal(arc44.vision.version, "vision-000009");
    assert.equal(arc44.vision.sha256, "3c72b6f87b0d207f4e30d85c0054b4d656a24caa8154c235f2e0e484bd67b8d8");
    const isc42 = cliCall(historyCli, historyRoot, ["vision", "show", "--isc", "ISC-42"]);
    assert.equal(isc42.first.version, "vision-000009");
    assert.equal(isc42.confirmation.recorded, true);
    assert.ok(isc42.contributions.some(c => c.arcId === "arc-000037" && c.originalVision.version === "vision-000009"));
    const isc19 = cliCall(historyCli, historyRoot, ["vision", "show", "--isc", "ISC-19"]);
    assert.equal(isc19.status, "archived");
    assert.deepEqual(isc19.changes.map(x => [x.version, x.kind]), [["vision-000005", "archived"]]);
    const isc28 = cliCall(historyCli, historyRoot, ["vision", "show", "--isc", "ISC-28"]);
    assert.equal(isc28.first.version, "vision-000002");
    assert.deepEqual([...new Set(isc28.contributions.map(c => c.arcId))].sort(), ["arc-000024", "arc-000037"]);
    const isc44 = cliCall(historyCli, historyRoot, ["vision", "show", "--isc", "ISC-44"]);
    assert.equal(isc44.first.version, "vision-000009");
    assert.equal(isc44.provenance.motive, null);
    assert.equal(isc44.provenance.author, null);
    assert.equal(isc44.provenance.globalConfirmation, null);
    const compare44 = cliCall(historyCli, historyRoot, ["vision", "compare", "arc-000044"]);
    assert.equal(compare44.pinned.version, "vision-000009");
    assert.ok(compare44.decisionsSincePin.length > 0);
    assert.equal(compare44.distinct.some(x => x.lineage?.cli === "arc-loop vision show --isc ISC-44"), true);
    for (const name of ["arc-000024", "arc-000037", "arc-000044"])
      assert.equal(sha(join(historyRoot, ".arc-loop", "arcs", name, "arc.json")), originalBytes(name));
    assert.deepEqual(snapshot(historyRoot), beforeHistory, "real-history reads must not write records");
    report.cases.history = {
      arc24: { guide: "lesson-000016", decision: "vision-000009/decisions/20", need: "ISC-42 confirmed" },
      arc37: { appliedLesson: "lesson-000016", decision: "vision-000009/decisions/20" },
      arc44: { pinned: "vision-000009", decisionsSincePin: compare44.decisionsSincePin.length },
      isc: { isc42: "confirmed", isc19: "archived vision-000005", isc28: "links 24/37" },
      originalArcBytesUnchanged: true,
    };
    save();
  }

  console.log("report", join(out, "report.json"));
}
