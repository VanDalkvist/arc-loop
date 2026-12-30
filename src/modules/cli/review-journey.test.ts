import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const sha256 = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
const probe = { type: "manual", check: "Read the report", threshold: "Seen by recipient", tool: "Receipt" };
const visionFixture = {
  schemaVersion: 1, version: "vision-000001", name: "Review fixture", phase: "fixture",
  idealState: { l1: "Receipt", l2: "Visible output", l3: "Recipient sees report" },
  jobs: "Show a report", problem: "Unverified output", vision: "Observed receipt",
  outOfScope: "Unrelated work", language: "Receipt words", principles: "Source facts",
  constraints: "No silent ISA change",
  criteria: [
    { id: "ISC-1", criterion: "Recipient opens the first report", probe, verification: "Old receipt" },
    { id: "ISC-2", criterion: "Recipient opens the second report", probe },
    { id: "ISC-3", criterion: "Recipient opens the third report", probe },
    { id: "ISC-4", criterion: "Recipient opens the fourth report", probe },
  ],
  fog: [], milestone: { name: "Visible report", criteria: ["ISC-1", "ISC-2"], context: "First handoff" },
  testStrategyContext: "Exact receipts", decisions: [], verificationContext: "Project ISA",
  references: "Fixture",
};
const baseOf = (view: any) => ({ version: view.vision.version, sha256: view.sha256 });
const snapshotVision = (cwd: string) => Object.fromEntries(readdirSync(join(cwd, ".arc-loop/vision"), { recursive: true })
  .map(String).sort().flatMap(name => {
    const path = join(cwd, ".arc-loop/vision", name);
    return statSync(path).isFile() ? [[name, sha256(readFileSync(path))]] : [];
  }));

test("linked project criteria surface pending conclusions after assessment and review records only grounded conclusions", { timeout: 60000 }, async t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-review-surface-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const cli = (args: string[], code = 0) => {
    const p = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, code, p.stdout + p.stderr);
    return code === 0 ? JSON.parse(p.stdout) : p.stdout + p.stderr;
  };
  const first = cli(["vision", "record", "--payload", JSON.stringify(visionFixture)]);
  const pin = baseOf(first);
  const criteria1 = [
    { id: "ISC-1", criterion: "First local observation" },
    { id: "ISC-2", criterion: "Second local observation" },
    { id: "ISC-3", criterion: "Third local observation" },
    { id: "ISC-4", criterion: "Fourth local observation" },
  ];
  const binding1 = { version: pin.version, contributions: [
    { arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" },
    { arcCriterionId: "ISC-2", visionCriterionId: "ISC-2" },
    { arcCriterionId: "ISC-3", visionCriterionId: "ISC-2" },
    { arcCriterionId: "ISC-4", visionCriterionId: "ISC-3" },
  ] };
  cli(["arc", "create", "--ideal", "Deliver four checked reports", "--criteria", JSON.stringify(criteria1),
    "--vision", JSON.stringify(binding1)]);
  cli(["arc", "plan", "arc-000001", "--question", "Did recipients read the four reports?", "--prediction", JSON.stringify({
    goal: "Recipients read reports", observation: "Delivery acknowledged", hypothesis: "Reports visible",
    alternative: "Only accepted", intervention: "Read recipient view", falsifier: "Missing report",
    checks: criteria1.map(c => c.criterion),
  })]);
  const address1 = cli(["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev1"]).address;
  cli(["arc", "observe", "arc-000001", "--address", address1, "--facts", JSON.stringify([1, 2, 3, 4].map(i => ({
    id: "check-" + String(i).padStart(4, "0"), outcome: "PASS",
    observed: `Observation ${i}`, evidence: `fixture:review/${i}`,
  })))]);
  cli(["arc", "assess", "arc-000001", "--judgement", JSON.stringify({
    verdict: "reached", summary: "All four local observations cited.",
    evidence: [1, 2, 3, 4].map(i => ({
      criterionId: "ISC-" + i, target: "report", revision: "rev1",
      checkId: "check-" + String(i).padStart(4, "0"),
    })),
  })]);

  // A second linked arc covers authority; a third has no project links and must not invent an obligation.
  const criteria2 = [{ id: "ISC-1", criterion: "Fourth project observation" }];
  cli(["arc", "create", "--ideal", "Deliver the fourth report", "--criteria", JSON.stringify(criteria2),
    "--vision", JSON.stringify({ version: pin.version, contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-4" }] })]);
  cli(["arc", "plan", "arc-000002", "--question", "Did the fourth recipient read it?", "--prediction", JSON.stringify({
    goal: "Fourth report read", observation: "Sent", hypothesis: "Read", alternative: "Not read",
    intervention: "Read view", falsifier: "Absent", checks: ["Fourth project observation"],
  })]);
  cli(["arc", "assess", "arc-000002", "--judgement", JSON.stringify({
    verdict: "open", summary: "No evidence", evidence: [],
    ownerDecision: {question: "May we measure?", reason: "Awaiting permission"},
  })]);
  const emptySnapshot = snapshotVision(cwd);
  assert.match(cli(["vision", "review", "arc-000002", "--payload", JSON.stringify({
    visionCriterionId: "ISC-4", base: pin, outcome: "confirm", reason: "No evidence", verification: "None",
  })], 2), /REVIEW_MISSING_POSITIVE_EVIDENCE/);
  assert.deepEqual(snapshotVision(cwd), emptySnapshot);
  const address2 = cli(["arc", "assign", "arc-000002", "--target", "fourth", "--revision", "rev4"]).address;
  cli(["arc", "observe", "arc-000002", "--address", address2, "--facts", JSON.stringify([
    { id: "check-0001", outcome: "PASS", observed: "Fourth seen", evidence: "fixture:review/4" },
  ])]);
  cli(["arc", "assess", "arc-000002", "--judgement", JSON.stringify({
    verdict: "reached", summary: "Fourth observation cited.",
    evidence: [{ criterionId: "ISC-1", target: "fourth", revision: "rev4", checkId: "check-0001" }],
  })]);

  // Independent work proceeds while project conclusions are still pending.
  cli(["arc", "create", "--ideal", "Independent control work", "--criteria", JSON.stringify([{ id: "ISC-1", criterion: "Control fact" }])]);
  cli(["arc", "plan", "arc-000003", "--question", "Did independent control happen?", "--prediction", JSON.stringify({
    goal: "Control", observation: "Sent", hypothesis: "Seen", alternative: "Not seen",
    intervention: "Read", falsifier: "Missing", checks: ["Control fact"],
  })]);
  const address3 = cli(["arc", "assign", "arc-000003", "--target", "control", "--revision", "rev1"]).address;
  cli(["arc", "observe", "arc-000003", "--address", address3, "--facts", JSON.stringify([
    { id: "check-0001", outcome: "PASS", observed: "Control seen", evidence: "fixture:review/control" },
  ])]);
  cli(["arc", "assess", "arc-000003", "--judgement", JSON.stringify({
    verdict: "reached", summary: "Independent control observed.",
    evidence: [{ criterionId: "ISC-1", target: "control", revision: "rev1", checkId: "check-0001" }],
  })]);

  const ledger1 = cli(["arc", "show", "arc-000001"]);
  assert.equal(ledger1.reassessment.linkCount, 4);
  assert.equal(ledger1.reassessment.distinctCount, 3);
  assert.deepEqual(ledger1.reassessment.pendingCriterionIds, ["ISC-1", "ISC-2", "ISC-3"]);
  assert.deepEqual(ledger1.reassessment.assessment.decisionId, "decision-000001");
  const [v1, v2, v3] = ledger1.reassessment.items;
  assert.equal(v1.visionCriterionId, "ISC-1"); assert.equal(v1.links.length, 1);
  assert.equal(v1.originalRevision.version, "vision-000001"); assert.equal(v1.currentRevision.version, "vision-000001");
  assert.equal(v1.probe.threshold, "Seen by recipient"); assert.equal(v1.threshold, "Seen by recipient");
  assert.equal(v1.confirmation.text, "Old receipt"); assert.equal(v1.originalConfirmation, "Old receipt");
  assert.equal(v1.facts.length, 1); assert.equal(v1.facts[0].observation.observed, "Observation 1");
  assert.equal(v1.factReason, null); assert.equal(v1.hasConclusion, false);
  assert.match(v1.conclusionAbsentReason, /decision-000001/);
  assert.equal(v2.visionCriterionId, "ISC-2"); assert.deepEqual(v2.links.map((l: any) => l.arcCriterionId), ["ISC-2", "ISC-3"]);
  assert.deepEqual(v2.facts.map((f: any) => f.observation.observed).sort(), ["Observation 2", "Observation 3"]);
  assert.equal(v2.confirmation, null);
  assert.equal(v3.visionCriterionId, "ISC-3"); assert.equal(v3.links.length, 1);
  assert.equal(v3.facts[0].observation.observed, "Observation 4");

  const compare1 = cli(["vision", "compare", "arc-000001"]);
  assert.equal(compare1.contributions.length, 4);
  assert.equal(compare1.distinct.length, 3);
  assert.deepEqual(compare1.distinct.map((x: any) => x.visionCriterionId), ["ISC-1", "ISC-2", "ISC-3"]);
  assert.deepEqual(compare1.reassessment.pendingCriterionIds, ["ISC-1", "ISC-2", "ISC-3"]);
  assert.equal(compare1.distinct[0].current.verification, "Old receipt");
  assert.equal(compare1.distinct[1].links[1].facts[0].observation.evidence, "fixture:review/3");

  const listed = cli(["arc", "list"]);
  assert.deepEqual(listed.arcs.find((a: any) => a.arcId === "arc-000001").reassessment.pendingCriterionIds, ["ISC-1", "ISC-2", "ISC-3"]);
  assert.equal("reassessment" in listed.arcs.find((a: any) => a.arcId === "arc-000003"), false);
  const controlLedger = cli(["arc", "show", "arc-000003"]);
  assert.equal("reassessment" in controlLedger, false);
  assert.deepEqual(cli(["vision", "compare", "arc-000003"]), { arcId: "arc-000003", binding: "not-recorded" });

  const judgement1 = {
    verdict: "reached", summary: "All four local observations cited.",
    evidence: [1, 2, 3, 4].map(i => ({
      criterionId: "ISC-" + i, target: "report", revision: "rev1",
      checkId: "check-" + String(i).padStart(4, "0"),
    })),
  };
  const replay = cli(["arc", "assess", "arc-000001", "--judgement", JSON.stringify(judgement1), "--full-output"]);
  assert.equal(replay.meta.cta.description.includes("ISC-1, ISC-2, ISC-3"), true);
  assert.match(replay.meta.cta.description, /retain.*open.*authority.*confirm.*revoke/);
  assert.equal(replay.meta.cta.commands[0].command, "arc-loop vision compare arc-000001");
  assert.match(ledger1.cta.description, /мандата менять ISA/);
  assert.equal(ledger1.cta.commands[0].command, "arc-loop vision compare arc-000001");
  assert.equal(controlLedger.cta, undefined);
  assert.equal(replay.meta.cta.commands.some((c: any) => String(c.command).includes("vision compare") && String(c.command).includes("arc-000001")), true);
  const beforeReviews = snapshotVision(cwd);

  const child = spawn(process.execPath, [entry, "--mcp"], { cwd, stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const exited = once(child, "exit");
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let seq = 0;
  async function rpc(method: string, params: unknown) {
    const id = ++seq;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    for (;;) {
      const row = await lines.next(); assert.equal(row.done, false);
      const reply = JSON.parse(row.value!); if (reply.id === id) return reply;
    }
  }
  await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "review-journey", version: "1" } });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const names = (await rpc("tools/list", {})).result.tools.map((x: any) => x.name);
  assert.ok(names.includes("vision_review") && names.includes("vision_compare") && names.includes("arc_show"));
  const call = async (name: string, args: unknown) => {
    const reply = await rpc("tools/call", { name, arguments: args });
    assert.equal(reply.result?.isError ?? false, false, JSON.stringify(reply));
    const data = reply.result.structuredContent ?? JSON.parse(reply.result.content[0].text.split("\n\n")[0]);
    return reply.result._meta?.cta ? { ...data, cta: reply.result._meta.cta } : data;
  };
  const mcpShow = await rpc("tools/call", { name: "arc_show", arguments: { arc: "arc-000001" } });
  assert.equal(mcpShow.result?.isError ?? false, false);
  assert.deepEqual({ ...mcpShow.result.structuredContent, cta: mcpShow.result._meta?.cta }, ledger1);
  assert.match(mcpShow.result.content[0].text, /мандата менять ISA/);
  const reviewDescriptor = (await rpc("tools/list", {})).result.tools.find((x: any) => x.name === "vision_review");
  assert.match(reviewDescriptor.description, /Ordinary owner-authorized.*confirm.*after reached.*restrictions/);
  assert.match(reviewDescriptor.description, /retain, open.*authority.*ISA unchanged/);
  assert.match(reviewDescriptor.description, /Read-only writes nothing.*Revoke requires separate authority/);
  assert.deepEqual(await call("vision_compare", { arc: "arc-000001" }), compare1);
  const mcpAssess = await rpc("tools/call", { name: "arc_assess", arguments: { arc: "arc-000001", judgement: judgement1 } });
  assert.equal(mcpAssess.result?.isError ?? false, false, JSON.stringify(mcpAssess));
  assert.deepEqual(mcpAssess.result.structuredContent, replay.data);
  assert.equal(mcpAssess.result.content[0].text.includes("ISC-1, ISC-2, ISC-3"), true);
  assert.equal(JSON.stringify(mcpAssess.result._meta?.cta).includes("vision compare"), true);
  assert.deepEqual(snapshotVision(cwd), beforeReviews, "bound reads and assessment replay write nothing");

  const retained = await call("vision_review", { arc: "arc-000001", payload: {
    visionCriterionId: "ISC-1", base: pin, outcome: "retain",
    reason: "Existing receipt still grounds the first criterion after the new local fact.",
  } });
  assert.equal(retained.idempotent, false); assert.equal(retained.visionChanged, false);
  assert.equal(retained.review.outcome, "retain"); assert.equal(retained.review.previousVerification, "Old receipt");
  assert.deepEqual(retained.vision.overall, { before: { reached: 1, total: 4 }, after: { reached: 1, total: 4 } });
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000001");
  assert.deepEqual(cli(["vision", "compare", "arc-000001"]).reassessment.pendingCriterionIds, ["ISC-2", "ISC-3"]);

  const confirmed = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-2", base: pin, outcome: "confirm",
    reason: "Both cited local observations support the second criterion.",
    verification: "Fresh review receipt check-0002/check-0003.",
  })]);
  assert.equal(confirmed.visionChanged, true);
  assert.deepEqual(confirmed.vision.before.progress, { reached: 1, total: 4 });
  assert.deepEqual(confirmed.vision.after.progress, { reached: 2, total: 4 });
  assert.deepEqual(confirmed.vision.milestone.before, { reached: 1, total: 2 });
  assert.deepEqual(confirmed.vision.milestone.after, { reached: 2, total: 2 });
  assert.equal(confirmed.vision.source.reviewId, confirmed.review.reviewId);
  assert.equal(confirmed.vision.source.arcId, "arc-000001");
  assert.equal(confirmed.vision.source.decisionId, "decision-000001");
  assert.deepEqual(confirmed.reassessment.pendingCriterionIds, ["ISC-3"]);
  const shownAfterConfirm = cli(["vision", "show"]);
  assert.equal(shownAfterConfirm.vision.version, "vision-000002");
  const secondCriterion = shownAfterConfirm.vision.criteria.find((c: any) => c.id === "ISC-2");
  assert.equal(secondCriterion.verification, "Fresh review receipt check-0002/check-0003.");
  assert.deepEqual(secondCriterion.verificationSource, {
    kind: "criterionReview", reviewId: confirmed.review.reviewId,
    arcId: "arc-000001", decisionId: "decision-000001",
  });
  const confirmedCompare = cli(["vision", "compare", "arc-000001"]);
  const confirmedItem = confirmedCompare.distinct.find((x: any) => x.visionCriterionId === "ISC-2");
  assert.equal(confirmedItem.status, "confirmed"); assert.equal(confirmedItem.hasConclusion, true);
  assert.equal(confirmedItem.confirmed, true); assert.equal(confirmedItem.conclusion.reviewId, confirmed.review.reviewId);
  assert.equal(confirmedItem.confirmation.source.reviewId, confirmed.review.reviewId);

  // An exact retry after a lost response returns the same record and does not create a new ISA version.
  const afterConfirmSnapshot = snapshotVision(cwd);
  const retryConfirm = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-2", base: pin, outcome: "confirm",
    reason: "Both cited local observations support the second criterion.",
    verification: "Fresh review receipt check-0002/check-0003.",
  })]);
  assert.equal(retryConfirm.idempotent, true); assert.equal(retryConfirm.visionChanged, false);
  assert.equal(retryConfirm.review.reviewId, confirmed.review.reviewId);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000002");
  assert.deepEqual(snapshotVision(cwd), afterConfirmSnapshot);

  const currentBase = baseOf(shownAfterConfirm);
  const opened = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-3", base: currentBase, outcome: "open",
    reason: "The fourth local fact did not observe the future recipient.",
    missing: "No read-back from a new recipient after delivery.",
    continuation: "Run an allowed read-back as the new recipient before claiming this criterion.",
  })]);
  assert.equal(opened.visionChanged, false);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000002");
  assert.deepEqual(opened.reassessment.pendingCriterionIds, []);
  assert.deepEqual(opened.reassessment.openCriterionIds, ["ISC-3"]);
  assert.equal(opened.reassessment.allConcluded, true);
  const openItem = cli(["vision", "compare", "arc-000001"]).distinct.find((x: any) => x.visionCriterionId === "ISC-3");
  assert.equal(openItem.status, "open"); assert.equal(openItem.hasConclusion, true);
  assert.equal(openItem.unresolved, true); assert.equal(openItem.confirmed, false);
  assert.match(openItem.conclusion.missing, /read-back/i); assert.match(openItem.conclusion.continuation, /recipient/i);

  const authority = cli(["vision", "review", "arc-000002", "--payload", JSON.stringify({
    visionCriterionId: "ISC-4", base: currentBase, outcome: "authority",
    reason: "The observation supports the criterion, but this task carries no ISA write mandate.",
    question: "May the owner delegate confirmation of ISC-4?",
  })]);
  assert.equal(authority.visionChanged, false);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000002");
  assert.deepEqual(authority.reassessment.pendingCriterionIds, []);
  assert.deepEqual(authority.reassessment.authorityCriterionIds, ["ISC-4"]);
  assert.equal(authority.reassessment.allConcluded, true);
  const authorityItem = cli(["vision", "compare", "arc-000002"]).distinct[0];
  assert.equal(authorityItem.status, "authority"); assert.equal(authorityItem.hasConclusion, true);
  assert.equal(authorityItem.unresolved, true); assert.equal(authorityItem.conclusion.question, "May the owner delegate confirmation of ISC-4?");

  // Invalid outcome fields are rejected without writing, and the independent control stays usable.
  const beforeInvalid = snapshotVision(cwd);
  cli(["vision", "review", "arc-000002", "--payload", JSON.stringify({
    visionCriterionId: "ISC-4", base: currentBase, outcome: "open", reason: "Missing details.",
  })], 2);
  assert.deepEqual(snapshotVision(cwd), beforeInvalid);
  assert.equal(cli(["arc", "show", "arc-000003"]).position.verdict, "reached");

  child.stdin.end(); assert.deepEqual(await exited, [0, null]);
});

test("review applies and revokes at the exact ISA revision, keeps history, conflicts on stale facts and recovers interrupted writes", { timeout: 60000 }, t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-review-change-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const cli = (args: string[], code = 0) => {
    const p = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, code, p.stdout + p.stderr);
    return code === 0 ? JSON.parse(p.stdout) : p.stdout + p.stderr;
  };
  const first = cli(["vision", "record", "--payload", JSON.stringify({
    ...visionFixture,
    criteria: visionFixture.criteria.slice(0, 2),
  })]);
  const pin = baseOf(first);
  const criteria = [{ id: "ISC-1", criterion: "First local fact" }, { id: "ISC-2", criterion: "Second local fact" }];
  cli(["arc", "create", "--ideal", "Check both reports", "--criteria", JSON.stringify(criteria),
    "--vision", JSON.stringify({ version: pin.version, contributions: [
      { arcCriterionId: "ISC-1", visionCriterionId: "ISC-1" },
      { arcCriterionId: "ISC-2", visionCriterionId: "ISC-2" },
    ] })]);
  cli(["arc", "plan", "arc-000001", "--question", "Did both recipients read?", "--prediction", JSON.stringify({
    goal: "Both read", observation: "Delivered", hypothesis: "Read", alternative: "Not read",
    intervention: "Read view", falsifier: "Missing", checks: criteria.map(c => c.criterion),
  })]);
  const address1 = cli(["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev1"]).address;
  cli(["arc", "observe", "arc-000001", "--address", address1, "--facts", JSON.stringify([
    { id: "check-0001", outcome: "PASS", observed: "First fact rev1", evidence: "fixture:change/1" },
    { id: "check-0002", outcome: "PASS", observed: "Second fact rev1", evidence: "fixture:change/2" },
  ])]);
  cli(["arc", "assess", "arc-000001", "--judgement", JSON.stringify({
    verdict: "reached", summary: "Both rev1 facts cited.",
    evidence: [
      { criterionId: "ISC-1", target: "report", revision: "rev1", checkId: "check-0001" },
      { criterionId: "ISC-2", target: "report", revision: "rev1", checkId: "check-0002" },
    ],
  })]);

  const confirmPayload = {
    visionCriterionId: "ISC-2", base: pin, outcome: "confirm",
    reason: "The rev1 observation supports the second criterion.", verification: "Rev1 review receipt.",
  };
  const confirmed = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify(confirmPayload)]);
  assert.equal(confirmed.vision.after.version, "vision-000002");
  assert.deepEqual(confirmed.vision.overall.after, { reached: 2, total: 2 });
  const v2Base = baseOf(cli(["vision", "show"]));
  const oldVersionFile = join(cwd, ".arc-loop/vision/versions/vision-000002/vision.json");
  const oldBytes = readFileSync(oldVersionFile);

  const revokePayload = {
    visionCriterionId: "ISC-2", base: v2Base, outcome: "revoke",
    reason: "The cited observation no longer grounds the confirmation.",
  };
  const revoked = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify(revokePayload)]);
  assert.equal(revoked.visionChanged, true);
  assert.equal(revoked.vision.after.version, "vision-000003");
  assert.deepEqual(revoked.vision.overall, { before: { reached: 2, total: 2 }, after: { reached: 1, total: 2 } });
  assert.deepEqual(revoked.vision.milestone, { name: "Visible report", before: { reached: 2, total: 2 }, after: { reached: 1, total: 2 } });
  const revokedVision = cli(["vision", "show"]);
  const revokedCriterion = revokedVision.vision.criteria.find((c: any) => c.id === "ISC-2");
  assert.equal(revokedCriterion.verification, undefined); assert.equal(revokedCriterion.verificationSource, undefined);
  assert.equal(revokedCriterion.archive, undefined);
  assert.ok(revokedVision.vision.decisions.some((d: string) => d.includes("revoke ISC-2") && d.includes(revoked.review.reviewId)));
  assert.deepEqual(readFileSync(oldVersionFile), oldBytes, "past confirmation snapshot remains byte-identical");
  const revokedCompare = cli(["vision", "compare", "arc-000001"]);
  const revokedItem = revokedCompare.distinct.find((x: any) => x.visionCriterionId === "ISC-2");
  assert.equal(revokedItem.status, "revoked"); assert.equal(revokedItem.hasConclusion, true);
  assert.equal(revokedItem.confirmed, false); assert.equal(revokedItem.conclusion.reviewId, revoked.review.reviewId);
  const revokeRetry = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify(revokePayload)]);
  assert.equal(revokeRetry.idempotent, true); assert.equal(revokeRetry.visionChanged, false);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000003");

  const retained = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-1", base: baseOf(revokedVision), outcome: "retain",
    reason: "Original confirmation still applies to the unchanged first fact.",
  })]);
  assert.equal(retained.visionChanged, false);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000003");

  // Concurrent/stale ISA change: a stale decision must not apply or write a review record.
  const revised = cli(["vision", "change", "--payload", JSON.stringify({
    base: baseOf(revokedVision), reason: "Clarify direction without touching criteria",
    operation: { kind: "revise", idealState: { l1: "Receipt", l2: "Visible output", l3: "Clarified direction" } },
  })]);
  const beforeStale = snapshotVision(cwd);
  cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-2", base: baseOf(revokedVision), outcome: "confirm",
    reason: "Stale confirmation must conflict.", verification: "Stale receipt.",
  })], 2);
  assert.deepEqual(snapshotVision(cwd), beforeStale);
  assert.equal(cli(["vision", "show"]).vision.version, revised.vision.version);

  // New facts invalidate only the affected linked project criterion, preserving its processed review as history.
  const address2 = cli(["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev2"]).address;
  cli(["arc", "observe", "arc-000001", "--address", address2, "--facts", JSON.stringify([
    { id: "check-0001", outcome: "PASS", observed: "First fact rev1 reused", evidence: "fixture:change/1-reused" },
    { id: "check-0002", outcome: "PASS", observed: "Second fact rev2 changed", evidence: "fixture:change/2-rev2" },
  ])]);
  cli(["arc", "assess", "arc-000001", "--judgement", JSON.stringify({
    verdict: "open", summary: "Second criterion has a new rev2 observation; reassessment remains open.",
    evidence: [
      { criterionId: "ISC-1", target: "report", revision: "rev1", checkId: "check-0001" },
      { criterionId: "ISC-2", target: "report", revision: "rev2", checkId: "check-0002" },
    ],
  })]);
  // Both checks ran again. A new review can explicitly retain the first one.
  const beforeRetain = cli(["vision", "compare", "arc-000001"]);
  assert.deepEqual(beforeRetain.reassessment.pendingCriterionIds, ["ISC-1", "ISC-2"]);
  cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-1", base: baseOf(revised), outcome: "retain",
    reason: "The second read agrees with the first receipt.",
  })]);
  const afterNewFacts = cli(["vision", "compare", "arc-000001"]);
  assert.deepEqual(afterNewFacts.reassessment.pendingCriterionIds, ["ISC-2"]);
  const item1 = afterNewFacts.distinct.find((x: any) => x.visionCriterionId === "ISC-1");
  const item2 = afterNewFacts.distinct.find((x: any) => x.visionCriterionId === "ISC-2");
  assert.equal(item1.status, "retained"); assert.equal(item1.hasConclusion, true);
  assert.equal(item2.status, "pending"); assert.equal(item2.hasConclusion, false);
  assert.equal(item2.previousReview.reviewId, revoked.review.reviewId);
  assert.match(item2.conclusionAbsentReason, /decision-000002/);
  assert.match(item2.conclusionAbsentReason, new RegExp(revoked.review.reviewId));
  assert.equal(item2.facts[0].observation.observed, "Second fact rev2 changed");

  // Interrupt after the ISA write but before the review record is published; retry completes without another version.
  const v4Base = baseOf(cli(["vision", "show"]));
  const recoveredPayload = {
    visionCriterionId: "ISC-2", base: v4Base, outcome: "confirm",
    reason: "The rev2 fact now grounds the second criterion.", verification: "Rev2 review receipt.",
  };
  const initialConfirm = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify(recoveredPayload)]);
  assert.equal(initialConfirm.vision.after.version, "vision-000005");
  const reviewDir = join(cwd, ".arc-loop/vision/reviews", initialConfirm.review.reviewId);
  rmSync(reviewDir, { recursive: true, force: true });
  const recovered = cli(["vision", "review", "arc-000001", "--payload", JSON.stringify(recoveredPayload)]);
  assert.equal(recovered.review.reviewId, initialConfirm.review.reviewId);
  assert.equal(recovered.visionChanged, false);
  assert.equal(cli(["vision", "show"]).vision.version, "vision-000005");
  assert.equal(readdirSync(join(cwd, ".arc-loop/vision/versions")).includes("vision-000006"), false);
  const recoveredCompare = cli(["vision", "compare", "arc-000001"]);
  assert.equal(recoveredCompare.distinct.find((x: any) => x.visionCriterionId === "ISC-2").status, "confirmed");

  const late = cli(["arc", "assign", "arc-000001", "--target", "report", "--revision", "rev3"]).address;
  cli(["arc", "observe", "arc-000001", "--address", late, "--facts", JSON.stringify([
    { id: "check-0001", outcome: "PASS", observed: "Seen again", evidence: "fixture:first" },
    { id: "check-0002", outcome: "FAIL", observed: "Missing report", evidence: "fixture:second" },
  ])]);
  const lateView = cli(["vision", "compare", "arc-000001"]);
  assert.equal(lateView.reassessment.allConcluded, false);
  assert.deepEqual(lateView.reassessment.pendingCriterionIds, ["ISC-1", "ISC-2"]);
  assert.equal(lateView.distinct[1].unseen[0].checks[0].observed, "Missing report");
  assert.equal(lateView.distinct[1].confirmed, true, "no automatic revocation");
  cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-1", base: baseOf(cli(["vision", "show"])), outcome: "retain",
    reason: "The first report remains visible.",
  })]);
  // Archive/replace does not transfer a conclusion to the replacement ISC.
  const replaced = cli(["vision", "change", "--payload", JSON.stringify({
    base: baseOf(cli(["vision", "show"])), reason: "Replace the second criterion",
    operation: { kind: "replace", id: "ISC-2",
      criterion: { id: "ISC-3", criterion: "Recipient opens the replacement report", probe },
      milestone: { name: "Visible report", criteria: ["ISC-1", "ISC-3"], context: "First handoff" } },
  })]);
  assert.equal(replaced.vision.version, "vision-000006");
  const afterReplace = cli(["vision", "compare", "arc-000001"]);
  assert.equal(afterReplace.distinct.some((x: any) => x.visionCriterionId === "ISC-3"), false);
  const archivedItem = afterReplace.distinct.find((x: any) => x.visionCriterionId === "ISC-2");
  assert.equal(archivedItem.status, "archived"); assert.equal(archivedItem.hasConclusion, false);
  assert.match(archivedItem.conclusionAbsentReason, /архивировано/i);
  assert.deepEqual(afterReplace.reassessment.pendingCriterionIds, []);
  cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-2", base: baseOf(cli(["vision", "show"])), outcome: "confirm",
    reason: "Cannot confirm an archived criterion.", verification: "Not applicable.",
  })], 2);
  cli(["vision", "review", "arc-000001", "--payload", JSON.stringify({
    visionCriterionId: "ISC-3", base: baseOf(cli(["vision", "show"])), outcome: "confirm",
    reason: "Cannot transfer onto an unlinked replacement.", verification: "Not linked.",
  })], 2);
});
