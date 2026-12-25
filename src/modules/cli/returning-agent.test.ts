import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));

test("a returning agent reads compact orientation from prepare without a keyword match, ID, writes or handlers", { timeout: 120000 }, async t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-returning-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const cli = (args: string[], code = 0) => {
    const p = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, code, p.stdout + p.stderr);
    return JSON.parse(p.stdout);
  };
  const create = (ideal: string, criterion: string) => cli(["arc", "create", "--ideal", ideal,
    "--criteria", JSON.stringify([{ id: "ISC-1", criterion }])]);
  const plan = (arc: string, criterion: string) => cli(["arc", "plan", arc,
    "--question", "Does the recipient see the requested result?",
    "--prediction", JSON.stringify({ goal: criterion, observation: "Request recorded", hypothesis: "Result visible",
      alternative: "Only request recorded", intervention: "Read recipient view", falsifier: "Missing result",
      checks: [criterion] })]);
  const observe = (arc: string, address: string, outcome: string, observed: string, evidence: string) =>
    cli(["arc", "observe", arc, "--address", address, "--facts", JSON.stringify([{ outcome, observed, evidence }])]);
  const assess = (arc: string, judgement: unknown) => cli(["arc", "assess", arc, "--judgement", JSON.stringify(judgement)]);

  // a: a real assessment basis, then a newer fact outside that basis, then an awaited return.
  const a = "arc-000001";
  create("Recipient reads the exported report in the shared folder.",
    "Recipient opens the exported report attachment.");
  plan(a, "Recipient opens the exported report attachment.");
  const first = cli(["arc", "assign", a, "--target", "report", "--revision", "rev1"]);
  observe(a, first.address, "PASS", "Recipient opened the report on rev1.", "fixture:report/rev1");
  assess(a, { verdict: "open", summary: "Report opened on rev1; attachment still unproven.",
    evidence: [{ criterionId: "ISC-1", address: first.address }] });
  const second = cli(["arc", "assign", a, "--target", "report", "--revision", "rev2"]);
  observe(a, second.address, "FAIL", "Recipient opened an empty attachment on rev2.", "fixture:report/rev2");
  const third = cli(["arc", "assign", a, "--target", "attachment", "--revision", "rev3"]);

  // b: a similar promise with no decision yet.
  const b = "arc-000002";
  create("Recipient receives the exported spreadsheet by mail.",
    "Spreadsheet attachment is delivered to the recipient.");

  // c: an explicit owner fork with no facts.
  const c = "arc-000003";
  create("Recipient gets a redacted public summary.", "Recipient reads the redacted summary.");
  assess(c, { verdict: "open", summary: "Owner must choose audience.",
    ownerDecision: { question: "May the recipient see the full report?", reason: "Changes audience and risk." }, evidence: [] });

  // d: open after evidence, waiting for a new comparable case, no owner decision.
  const d = "arc-000004";
  create("Recipient keeps the archive after rerun.", "Archive remains readable after rerun.");
  plan(d, "Archive remains readable after rerun.");
  const dfact = cli(["arc", "assign", d, "--target", "archive", "--revision", "rev1"]);
  observe(d, dfact.address, "PASS", "Archive stayed readable on rev1.", "fixture:archive/rev1");
  assess(d, { verdict: "open", summary: "Only an unrelated case exists; a new comparable case is still required.",
    evidence: [{ criterionId: "ISC-1", address: dfact.address }] });

  // e: reached unrelated work, so open work never becomes the whole picture.
  const e = "arc-000005";
  create("Unrelated payment receipt is accepted.", "Payment provider confirms the charge.");
  plan(e, "Payment provider confirms the charge.");
  const efact = cli(["arc", "assign", e, "--target", "payment", "--revision", "rev1"]);
  observe(e, efact.address, "PASS", "Payment provider confirmed.", "fixture:payment/rev1");
  assess(e, { verdict: "reached", summary: "Payment receipt confirmed.", evidence: [{ criterionId: "ISC-1", address: efact.address }] });

  // Empty trailing reservations are not assessments, facts or returns.
  const reservedAssessment = join(cwd, ".arc-loop", "arcs", a, "assessments", "decision-000002");
  const reservedLoop = join(cwd, ".arc-loop", "arcs", d, "loops", "loop-000002");
  mkdirSync(reservedAssessment);
  mkdirSync(reservedLoop);

  // A provider whose entry must never be imported or called by orientation.
  const module = join(cwd, "node_modules", "marker-tools");
  mkdirSync(module, { recursive: true });
  writeFileSync(join(module, "package.json"), JSON.stringify({ name: "marker-tools", version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs" } }));
  writeFileSync(join(module, "tools.json"), JSON.stringify({ tools: [{ id: "marker-sensor", role: "sensor",
    execution: "computational", purpose: "Marker provider for orientation control.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }, entry: "./entry", export: "probe" }] }));
  const marker = join(cwd, "provider-executed");
  writeFileSync(join(module, "entry.mjs"), `import{appendFileSync}from"node:fs";appendFileSync(${JSON.stringify(marker)},"import");export function probe(){appendFileSync(${JSON.stringify(marker)},"call");return {seen:true};}`);
  cli(["tools", "add", "marker-tools"]);

  const snapshot = () => {
    const files: Record<string, string> = {};
    const walk = (dir: string, prefix = "") => {
      for (const name of readdirSync(dir).sort()) {
        const file = join(dir, name), key = prefix + name;
        if (statSync(file).isDirectory()) walk(file, key + "/");
        else files[key] = readFileSync(file).toString("base64");
      }
    };
    walk(join(cwd, ".arc-loop"));
    const config = join(cwd, "arc-loop.tools.json");
    if (existsSync(config)) files["arc-loop.tools.json"] = readFileSync(config).toString("base64");
    return files;
  };
  const readBaseline = snapshot();
  const arcCount = cli(["arc", "list"]).arcs.length;
  assert.equal(arcCount, 5);
  assert.deepEqual(snapshot(), readBaseline);

  // A new wording has no literal match. It neither guesses an arc nor creates one.
  const newWording = "courier password reset notice";
  const noMatch = cli(["prepare", "--query", newWording]);
  assert.equal(noMatch.arcs.status, "no_match");
  assert.equal(noMatch.arcs.total, 5);
  assert.equal(noMatch.arcs.matched, 0);
  assert.deepEqual(noMatch.arcs.items, []);
  assert.deepEqual(cli(["arc", "list", "--query", newWording]),
    { arcs: [], selection: { query: newWording, kind: "no-match" } });
  assert.deepEqual(snapshot(), readBaseline);

  // Without a topic, prepare exposes all promises and bases for semantic comparison, not a latest/open choice.
  const orientation = cli(["prepare"]);
  assert.equal(orientation.mode, "orientation");
  assert.equal(orientation.arcs.status, "ready");
  assert.deepEqual([orientation.arcs.total, orientation.arcs.matched, orientation.arcs.shown, orientation.arcs.offset,
    orientation.arcs.remaining, orientation.arcs.nextOffset], [5, 5, 5, 0, 0, null]);
  assert.deepEqual(orientation.arcs.items.map((x: any) => x.arcId), [a, b, c, d, e]);
  for (const item of orientation.arcs.items) {
    assert.equal(typeof item.idealState, "string");
    assert.ok(item.criteria.length > 0);
    assert.equal(item.reason.kind, "available_index");
    assert.equal(item.source.cli, `arc-loop arc show ${item.arcId}`);
    assert.deepEqual(item.source.mcp, { name: "arc_show", arguments: { arc: item.arcId } });
    assert.equal(item.orientation.source.cli, `arc-loop arc show ${item.arcId}`);
    assert.equal(item.orientation.nextRead, `arc show ${item.arcId}`);
  }
  const cardA = orientation.arcs.items.find((x: any) => x.arcId === a);
  assert.equal(cardA.orientation.verdict, "open");
  assert.equal(cardA.orientation.lastAssessment.decisionId, "decision-000001");
  assert.equal(cardA.orientation.lastAssessment.verdict, "open");
  assert.equal(cardA.orientation.lastAssessment.basis.length, 1);
  assert.equal(cardA.orientation.lastAssessment.basis[0].runId, "run-000001");
  assert.equal(cardA.orientation.lastAssessment.basis[0].outcome, "PASS");
  assert.equal(cardA.orientation.lastAssessment.basis[0].source,
    `.arc-loop/arcs/${a}/loops/loop-000001/turns/turn-000001/runs/run-000001/observations.json`);
  assert.equal(cardA.orientation.unassessedFacts.length, 1);
  assert.equal(cardA.orientation.unassessedFacts[0].runId, "run-000002");
  assert.equal(cardA.orientation.unassessedFacts[0].outcome, "FAIL");
  assert.match(cardA.orientation.unassessedFacts[0].observed, /empty attachment/);
  assert.equal(cardA.orientation.unassessedFacts[0].source,
    `.arc-loop/arcs/${a}/loops/loop-000001/turns/turn-000001/runs/run-000002/observations.json`);
  assert.equal(cardA.orientation.pendingReturns.length, 1);
  const pending = cardA.orientation.pendingReturns[0];
  assert.equal(pending.address, third.address);
  assert.equal(pending.state, "AWAITING_RETURN");
  assert.equal(pending.kind, "external");
  assert.deepEqual(pending.missing, [{ id: "check-0001", criterion: "Recipient opens the exported report attachment." }]);
  assert.ok(pending.continueWith.cli.includes(`arc observe ${a} --address ${third.address}`));
  assert.equal(pending.source, `.arc-loop/arcs/${a}/loops/loop-000001/turns/turn-000001/runs/run-000003/assignment.json`);
  assert.equal(cardA.orientation.ownerDecision, null);
  assert.ok(existsSync(join(cwd, pending.source)));
  assert.ok(existsSync(join(cwd, cardA.orientation.unassessedFacts[0].source)));

  const cardB = orientation.arcs.items.find((x: any) => x.arcId === b);
  assert.equal(cardB.orientation.verdict, "unknown");
  assert.equal(cardB.orientation.lastAssessment, null);
  assert.deepEqual(cardB.orientation.unassessedFacts, []);
  assert.deepEqual(cardB.orientation.pendingReturns, []);
  assert.equal(cardB.orientation.ownerDecision, null);

  const cardC = orientation.arcs.items.find((x: any) => x.arcId === c);
  assert.equal(cardC.orientation.verdict, "open");
  assert.deepEqual(cardC.orientation.ownerDecision,
    { question: "May the recipient see the full report?", reason: "Changes audience and risk." });
  assert.equal(cardC.orientation.lastAssessment.verdict, "open");
  assert.deepEqual(cardC.orientation.lastAssessment.basis, []);
  assert.deepEqual(cardC.orientation.pendingReturns, []);

  const cardD = orientation.arcs.items.find((x: any) => x.arcId === d);
  assert.equal(cardD.orientation.verdict, "open");
  assert.equal(cardD.orientation.ownerDecision, null);
  assert.equal(cardD.orientation.lastAssessment.basis.length, 1);
  assert.deepEqual(cardD.orientation.unassessedFacts, []);
  assert.deepEqual(cardD.orientation.pendingReturns, []);
  assert.equal(cardD.questions.length, 1, "empty loop reservation is not a question");

  const cardE = orientation.arcs.items.find((x: any) => x.arcId === e);
  assert.equal(cardE.orientation.verdict, "reached");
  assert.equal(cardE.orientation.lastAssessment.basis.length, 1);
  assert.deepEqual(orientation.arcs.items.map((x: any) => x.orientation.verdict).sort(),
    ["open", "open", "open", "reached", "unknown"]);

  // Sample bounds are visible and pagination uses the same filters.
  const page1 = cli(["prepare", "--limit", "2", "--offset", "1"]);
  assert.deepEqual([page1.arcs.status, page1.arcs.total, page1.arcs.matched, page1.arcs.shown,
    page1.arcs.offset, page1.arcs.remaining, page1.arcs.nextOffset], ["truncated", 5, 5, 2, 1, 2, 3]);
  assert.deepEqual(page1.arcs.items.map((x: any) => x.arcId), [b, c]);
  const queryPage = cli(["prepare", "--query", "recipient", "--limit", "2"]);
  assert.equal(queryPage.arcs.status, "truncated");
  assert.equal(queryPage.arcs.total, 5);
  assert.equal(queryPage.arcs.matched, queryPage.arcs.items.length > 0 ? queryPage.arcs.matched : 0);
  if (queryPage.arcs.matched > 2) assert.equal(queryPage.arcs.nextOffset, 2);

  // The detailed view presents the same orientation, and the old facts stay untouched.
  const shown = cli(["arc", "show", a]);
  assert.deepEqual(shown.orientation, cardA.orientation);
  assert.deepEqual(shown.assessmentBasis.map((x: any) => x.observation.id), ["check-0001"]);
  assert.deepEqual(shown.orientation.unassessedFacts.map((x: any) => x.runId), ["run-000002"]);
  assert.equal(shown.loops[0].turns[0].runs.length, 3);
  assert.equal(shown.loops[0].turns[0].runs[2].state, "AWAITING_RETURN");
  // Reading the orientation did not repeat an earlier completed run or change any record.
  assert.deepEqual(snapshot(), readBaseline);
  assert.equal(existsSync(marker), false, "orientation must not import or call provider code");

  // MCP exposes the same read-only projection.
  const child = spawn(process.execPath, [entry, "--mcp"], { cwd, stdio: ["pipe", "pipe", "pipe"] });
  const done = once(child, "exit"), lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n");
    for (;;) {
      const row = await lines.next();
      assert.equal(row.done, false);
      const reply = JSON.parse(row.value!);
      if (reply.id === id) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "returning-agent", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const mcp = async (name: string, args: unknown) => {
    const r = await rpc("tools/call", { name, arguments: args });
    assert.equal(r.result?.isError ?? false, false, JSON.stringify(r));
    const data = r.result.structuredContent ?? JSON.parse(r.result.content[0].text);
    return r.result._meta?.cta ? { ...data, cta: r.result._meta.cta } : data;
  };
  assert.deepEqual(await mcp("prepare", {}), orientation);
  assert.deepEqual(await mcp("arc_show", { arc: a }), shown);
  assert.deepEqual(snapshot(), readBaseline);
  assert.equal(existsSync(marker), false);
  child.stdin.end();
  assert.deepEqual(await done, [0, null]);

  // The empty reservations and the unmatched query produced no arcs or facts.
  assert.equal(cli(["arc", "list"]).arcs.length, arcCount);
  assert.equal(existsSync(join(cwd, ".arc-loop", "arcs", "arc-000006")), false);
  assert.ok(existsSync(reservedAssessment) && existsSync(reservedLoop));
});
