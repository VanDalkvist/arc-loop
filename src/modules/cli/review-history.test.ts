import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const history = fileURLToPath(new URL("../../../.arc-loop", import.meta.url));

test("the real 37 and 45 histories expose five and three distinct project criteria with all links, editions, facts and conditional counts", { timeout: 60000 }, t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-review-history-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  // Freeze the scenario at ISA 9 even as the developing project moves on.
  for (const dir of ["vision/versions", "arcs/arc-000037", "arcs/arc-000045", "memory"]) {
    cpSync(join(history, dir), join(cwd, ".arc-loop", dir), {
      recursive: true,
      filter: path => !/^vision-\d{6}$/.test(basename(path)) || basename(path) <= "vision-000009",
    });
  }
  const cli = (args: string[], code = 0) => {
    const p = spawnSync(process.execPath, [entry, ...args, "--json"], { cwd, encoding: "utf8" });
    assert.equal(p.status, code, p.stdout + p.stderr);
    return code === 0 ? JSON.parse(p.stdout) : p.stdout + p.stderr;
  };

  const compare37 = cli(["vision", "compare", "arc-000037"]);
  assert.equal(compare37.contributions.length, 7);
  assert.equal(compare37.distinct.length, 5);
  assert.deepEqual(compare37.distinct.map((x: any) => x.visionCriterionId), ["ISC-28", "ISC-42", "ISC-43", "ISC-18", "ISC-12"]);
  assert.equal(compare37.distinct.reduce((n: number, x: any) => n + x.links.length, 0), 7);
  assert.deepEqual(compare37.distinct.find((x: any) => x.visionCriterionId === "ISC-42").links.map((l: any) => l.arcCriterionId), ["ISC-2", "ISC-3"]);
  for (const item of compare37.distinct) {
    assert.equal(item.originalRevision.version, "vision-000009");
    assert.equal(item.currentRevision.version, "vision-000009");
    assert.equal(typeof item.probe.threshold, "string");
    assert.equal(typeof item.threshold, "string");
    assert.ok(item.original.criterion.length > 0);
    assert.ok(item.current.criterion.length > 0);
    assert.ok(item.facts.length > 0, item.visionCriterionId + " must show exact cited observations");
    for (const fact of item.facts) assert.ok(fact.observation && fact.checkId && fact.resultSha256);
    assert.equal(item.factReason, null);
  }
  assert.equal(compare37.distinct.find((x: any) => x.visionCriterionId === "ISC-12").confirmation.text.length > 0, true);
  assert.equal(compare37.distinct.find((x: any) => x.visionCriterionId === "ISC-42").confirmation, null);

  const compare45 = cli(["vision", "compare", "arc-000045"]);
  assert.equal(compare45.contributions.length, 4);
  assert.equal(compare45.distinct.length, 3);
  assert.deepEqual(compare45.distinct.map((x: any) => x.visionCriterionId), ["ISC-51", "ISC-8", "ISC-9"]);
  assert.equal(compare45.distinct.reduce((n: number, x: any) => n + x.links.length, 0), 4);
  assert.deepEqual(compare45.distinct.find((x: any) => x.visionCriterionId === "ISC-51").links.map((l: any) => l.arcCriterionId), ["ISC-1", "ISC-2"]);
  assert.equal(compare45.distinct.find((x: any) => x.visionCriterionId === "ISC-51").confirmation, null);
  assert.equal(compare45.distinct.find((x: any) => x.visionCriterionId === "ISC-8").confirmation.text.length > 0, true);
  assert.equal(compare45.distinct.find((x: any) => x.visionCriterionId === "ISC-9").confirmation.text.length > 0, true);
  for (const item of compare45.distinct) assert.ok(item.facts.length > 0, item.visionCriterionId);

  // Conditional arithmetic on a copy of ISA 9: confirm only 42, 43 and 51.
  let view = cli(["vision", "show"]);
  assert.deepEqual(view.progress, { reached: 9, total: 42 });
  assert.deepEqual(view.milestoneProgress, { reached: 0, total: 6 });
  for (const [arc, isc, check] of [
    ["arc-000037", "ISC-42", "/decision-000001"],
    ["arc-000037", "ISC-43", "/decision-000001"],
    ["arc-000045", "ISC-51", "/decision-000002"],
  ] as const) {
    const base = { version: view.vision.version, sha256: view.sha256 };
    const reviewed = cli(["vision", "review", arc, "--payload", JSON.stringify({
      visionCriterionId: isc, base, outcome: "confirm",
      reason: `Control arithmetic for ${isc} from its cited facts.`,
      verification: `Fixture confirmation ${isc} ${check}`,
    })]);
    assert.equal(reviewed.vision.source.arcId, arc);
    assert.equal(reviewed.vision.source.visionCriterionId, isc);
    view = cli(["vision", "show"]);
  }
  assert.deepEqual(view.progress, { reached: 12, total: 42 });
  assert.deepEqual(view.milestoneProgress, { reached: 2, total: 6 });

  // Revoking one milestone confirmation keeps the criterion and prior evidence.
  const beforeRevoke = cli(["vision", "show"]);
  const revoked = cli(["vision", "review", "arc-000037", "--payload", JSON.stringify({
    visionCriterionId: "ISC-42", base: { version: beforeRevoke.vision.version, sha256: beforeRevoke.sha256 },
    outcome: "revoke", reason: "A later real counterexample contradicts the confirmed reading.",
  })]);
  assert.equal(revoked.vision.overall.after.reached, 11);
  assert.equal(revoked.vision.milestone.after.reached, 1);
  const afterRevoke = cli(["vision", "show"]);
  const active42 = afterRevoke.vision.criteria.find((c: any) => c.id === "ISC-42");
  assert.equal(active42.verification, undefined); assert.equal(active42.archive, undefined);
  const old42 = cli(["vision", "show", beforeRevoke.vision.version]).vision.criteria.find((c: any) => c.id === "ISC-42");
  assert.ok(old42.verification.includes("ISC-42"));

  // An unrelated failure leaves an existing confirmation in place with a reasoned record.
  const retained = cli(["vision", "review", "arc-000037", "--payload", JSON.stringify({
    visionCriterionId: "ISC-43", base: { version: afterRevoke.vision.version, sha256: afterRevoke.sha256 },
    outcome: "retain", reason: "An unrelated failing check on another criterion does not invalidate this confirmation.",
  })]);
  assert.equal(retained.visionChanged, false);
  assert.equal(retained.review.previousVerification, cli(["vision", "show"]).vision.criteria.find((c: any) => c.id === "ISC-43").verification);
  const finalView = cli(["vision", "show"]);
  assert.equal(finalView.vision.version, afterRevoke.vision.version);
  assert.ok(finalView.vision.criteria.find((c: any) => c.id === "ISC-43").verification);
});
