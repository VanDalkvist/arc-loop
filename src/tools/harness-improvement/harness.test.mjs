import { test } from "node:test";
import assert from "node:assert/strict";
import { changeGuide, repetitionSensor, repeatedWorkGuide } from "./entry.mjs";

const base = {
  symptom: "Recipient opened an empty weekly report.",
  subject: "weekly report delivered to recipient",
  evidence: "fixture:report/1"
};

test("guide separates absence, late, unclear and false-warning candidates without deciding", () => {
  const absence = changeGuide({ ...base, protection: { present: "no" } });
  assert.equal(absence.scope, "guide-questions-not-decision");
  const fit = id => absence.mechanisms.find(item => item.id === id).fit;
  assert.equal(fit("absence"), "consistent");
  assert.equal(fit("late-delivery"), "contradicted");
  assert.equal(fit("unclear"), "contradicted");
  assert.equal(fit("false-warning"), "contradicted");
  assert.equal(absence.options.find(item => item.action === "create").fit, "consistent");
  assert.equal(absence.options.find(item => item.action === "move-moment").fit, "not-indicated");
  assert.equal(absence.requiredJustification.complete, false);
  assert.deepEqual(absence.requiredJustification.missing, ["owner", "place", "authority", "reconsiderWhen"]);
  assert.match(absence.requiredJustification.localTestBoundary, /need not become a package/);
  assert.match(absence.boundary, /does not decide/);
  assert.equal("verdict" in absence, false);

  const late = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "true-warning" } });
  assert.equal(late.mechanisms.find(item => item.id === "late-delivery").fit, "consistent");
  assert.equal(late.mechanisms.find(item => item.id === "absence").fit, "contradicted");
  assert.equal(late.options.find(item => item.action === "move-moment").fit, "consistent");
  const lateCreate = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "true-warning" }, proposed: { action: "create" } });
  assert.match(lateCreate.requiredJustification.review.join(" "), /does not change the moment/);

  const unclear = changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "unclear", accuracy: "true-warning" } });
  assert.equal(unclear.mechanisms.find(item => item.id === "unclear").fit, "consistent");
  assert.equal(unclear.options.find(item => item.action === "change").fit, "consistent");
  assert.match(changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "unclear", accuracy: "true-warning" }, proposed: { action: "create" } }).requiredJustification.review.join(" "), /improve that signal/);

  const falseWarning = changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "clear", accuracy: "false-warning" } });
  assert.equal(falseWarning.mechanisms.find(item => item.id === "false-warning").fit, "consistent");
  assert.equal(falseWarning.options.find(item => item.action === "disable").fit, "consistent");
  assert.match(changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "clear", accuracy: "false-warning" }, proposed: { action: "create" } }).requiredJustification.review.join(" "), /narrow or disable/);

  const working = changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "clear", accuracy: "true-warning" } });
  assert.equal(working.signalWorked, true);
  assert.equal(working.mechanisms.every(item => item.fit === "contradicted"), true);
  assert.equal(working.options.find(item => item.action === "leave-alone").fit, "consistent");
});

test("guide requires owner, place, authority and reconsideration, and keeps recurrence honest", () => {
  const complete = changeGuide({ ...base, protection: { present: "no" }, proposed: {
    action: "create", owner: "project maintainer", place: "scripts/check-report.sh",
    authority: "current arc mandate", reconsiderWhen: "A recipient readback check exists."
  } });
  assert.equal(complete.requiredJustification.complete, true);
  assert.deepEqual(complete.requiredJustification.missing, []);
  assert.equal(complete.requiredJustification.review.some(line => line.includes("Name every required")), false);
  const noAuthority = changeGuide({ ...base, protection: { present: "no" }, proposed: { action: "create", owner: "owner", place: "somewhere" } });
  assert.equal(noAuthority.requiredJustification.complete, false);
  assert.ok(noAuthority.requiredJustification.missing.includes("authority"));
  assert.match(noAuthority.requiredJustification.review.join(" "), /Authority is not named/);
  const repeat = changeGuide({ ...base, protection: { present: "yes", timing: "before-decision", clarity: "clear", accuracy: "true-warning" }, recurrence: "repeat-delivery" });
  assert.match(repeat.requiredJustification.review.join(" "), /not established by a repeat delivery/);
  const unknown = changeGuide({ ...base });
  assert.equal(unknown.protection.present, "unknown");
  assert.equal(unknown.mechanisms.every(item => item.fit === "undetermined"), true);
});

test("sensor separates repeat delivery, new independent case and merely similar symptom", () => {
  const pastEntry = {
    id: "run-000001", symptom: "Recipient opened an empty weekly report.", subject: "weekly report delivered to recipient",
    revision: "1", evidence: "fixture:report/run-1", address: "arc-000001/loop-000001/turn-000001/run-000001"
  };
  const repeat = repetitionSensor({
    case: { ...base, revision: "1", evidence: "fixture:report/run-1", address: "arc-000001/loop-000001/turn-000001/run-000001" },
    past: [pastEntry]
  });
  assert.equal(repeat.comparisons[0].relation, "repeat_delivery");
  assert.deepEqual(repeat.summary.repeatDeliveries, ["run-000001"]);
  assert.deepEqual(repeat.summary.newIndependentCases, []);
  assert.match(repeat.comparisons[0].reasons.join(" "), /same recorded return delivered again/);

  const similar = repetitionSensor({
    case: { ...base, revision: "2", evidence: "fixture:report/run-2" },
    past: [{ id: "lesson-case", symptom: "Recipient opened an empty weekly report.", subject: "invoice email to recipient", revision: "1", evidence: "fixture:invoice/1" }]
  });
  assert.equal(similar.comparisons[0].relation, "similar_symptom");
  assert.deepEqual(similar.summary.similarSymptoms, ["lesson-case"]);
  assert.match(similar.comparisons[0].reasons.join(" "), /merely similar symptom does not establish the same mechanism/);

  const fresh = repetitionSensor({
    case: { ...base, revision: "2", evidence: "fixture:report/run-2" },
    past: [pastEntry]
  });
  assert.equal(fresh.comparisons[0].relation, "new_independent_case");
  assert.deepEqual(fresh.summary.newIndependentCases, ["run-000001"]);
  assert.match(fresh.comparisons[0].reasons.join(" "), /new independent case/);
});

test("sensor keeps unknown timing, cause and system-wide constraint unproven", () => {
  const result = repetitionSensor({
    case: { ...base, signal: { timing: "after-decision" } },
    past: [{ id: "previous", symptom: base.symptom, subject: base.subject, evidence: "fixture:report/0", signal: { timing: "before-decision", clarity: "clear", accuracy: "true-warning" } }]
  });
  assert.equal(result.comparisons[0].relation, "new_independent_case");
  assert.deepEqual(result.comparisons[0].facts.signalDifferences, [{ field: "timing", current: "after-decision", past: "before-decision" }]);
  assert.ok(result.unknowns.some(item => /current signal\.clarity is unknown/i.test(item)));
  assert.ok(result.unknowns.some(item => /cause of the loss is not established/i.test(item)));
  assert.ok(result.unknowns.some(item => /system-wide constraint are not established/i.test(item)));
  assert.match(result.boundary, /does not decide cause, frequency, a system-wide constraint/);
  const empty = repetitionSensor({ case: base });
  assert.equal(empty.compared.total, 0);
  assert.deepEqual(empty.comparisons, []);
  assert.ok(empty.unknowns.some(item => /repetition is not established/i.test(item)));
});

test("sensor compares recorded arc runs through readArc and refuses a missing reader", () => {
  const ledger = {
    loops: [{ loopId: "loop-000002", question: "Was the report readable?", turns: [{ turnId: "turn-000001", hypothesis: "Body reaches recipient", checks: [{ id: "check-0001", criterion: "Recipient reads the weekly report." }], runs: [
      { runId: "run-000001", address: "arc-000002/loop-000002/turn-000001/run-000001", target: "report.md", revision: "rev-1", status: "FAILED", source: ".arc-loop/arcs/arc-000002/loop-000002/turn-000001/run-000001/assignment.json", observations: [{ id: "check-0001", outcome: "FAIL" }] },
      { runId: "run-000002", address: "arc-000002/loop-000002/turn-000001/run-000002", target: "report.md", revision: "rev-2", status: "SATISFIED", source: ".arc-loop/arcs/arc-000002/loop-000002/turn-000001/run-000002/assignment.json", observations: [{ id: "check-0001", outcome: "PASS" }] }
    ] }] }]
  };
  const repeat = repetitionSensor({
    arc: "arc-000002",
    case: { symptom: "Recipient opened an empty weekly report.", subject: "report.md", revision: "rev-1", evidence: ledger.loops[0].turns[0].runs[0].source, address: ledger.loops[0].turns[0].runs[0].address }
  }, { readArc: arc => { assert.equal(arc, "arc-000002"); return ledger; } });
  assert.equal(repeat.compared.arcRuns, 2);
  assert.ok(repeat.comparisons.some(item => item.origin === "arc" && item.relation === "repeat_delivery"));
  assert.ok(repeat.comparisons.some(item => item.origin === "arc" && item.relation === "new_independent_case"));
  assert.throws(() => repetitionSensor({ arc: "arc-000002", case: base }, {}), /SENSOR_REQUIRES_ARC_READER/);
});

test("false-warning contradicts late-delivery and move-moment; blank inputs are rejected", () => {
  const lateFalse = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "false-warning" } });
  assert.equal(lateFalse.mechanisms.find(item => item.id === "late-delivery").fit, "contradicted");
  assert.equal(lateFalse.mechanisms.find(item => item.id === "false-warning").fit, "consistent");
  assert.equal(lateFalse.options.find(item => item.action === "move-moment").fit, "not-indicated");
  const proposed = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "false-warning" },
    proposed: { action: "move-moment", owner: "maintainer", place: "check.sh", authority: "arc", reconsiderWhen: "warning becomes true" } });
  assert.match(proposed.requiredJustification.review.join(" "), /false warning: moving its moment does not fix its inaccuracy/);
  assert.throws(() => changeGuide({ symptom: " ", subject: "subject", evidence: "e" }), /INVALID_TOOL_INPUT/);
  assert.throws(() => changeGuide({ symptom: "s", subject: "subject", evidence: " " }), /INVALID_TOOL_INPUT/);
  assert.throws(() => repetitionSensor({ case: { symptom: "s", subject: "subject", evidence: " " } }), /INVALID_TOOL_INPUT/);
  assert.throws(() => repetitionSensor({ case: { symptom: "s", subject: "subject", evidence: "e" },
    past: [{ id: " ", symptom: "s", subject: "subject", evidence: "e" }] }), /INVALID_TOOL_INPUT/);
});

test("sensor matches observation evidence of recorded arc runs without requiring address", () => {
  const ledger = {
    loops: [{ loopId: "loop-000001", question: "Was the report readable?", turns: [{ turnId: "turn-000001",
      hypothesis: "Body reaches recipient", checks: [{ id: "check-0001", criterion: "Recipient reads the weekly report." }],
      runs: [
        { runId: "run-000001", address: "arc-000002/loop-000001/turn-000001/run-000001", target: "weekly-report.md", revision: "rev-1",
          status: "FAILED", source: ".arc-loop/arcs/arc-000002/loop-000001/turn-000001/run-000001/assignment.json",
          observations: [{ id: "check-0001", outcome: "FAIL", observed: "Recipient opened an empty body.", evidence: "fixture:report/rev-1" }] },
        { runId: "run-000002", address: "arc-000002/loop-000001/turn-000001/run-000002", target: "weekly-report.md", revision: "rev-2",
          status: "SATISFIED", source: ".arc-loop/arcs/arc-000002/loop-000001/turn-000001/run-000002/assignment.json",
          observations: [{ id: "check-0001", outcome: "PASS", observed: "Recipient read the report.", evidence: "fixture:report/rev-2" }] }
      ] }] }]
  };
  const same = repetitionSensor({
    arc: "arc-000002",
    case: { symptom: "Recipient opened an empty body.", subject: "weekly-report.md", revision: "rev-1", evidence: "fixture:report/rev-1" }
  }, { readArc: () => ledger });
  const first = same.comparisons.find(item => item.id === "arc-000002/loop-000001/turn-000001/run-000001");
  assert.equal(first.relation, "repeat_delivery");
  assert.equal(first.facts.sameEvidence, true);
  const second = same.comparisons.find(item => item.id === "arc-000002/loop-000001/turn-000001/run-000002");
  assert.equal(second.relation, "new_independent_case");
  const fresh = repetitionSensor({
    arc: "arc-000002",
    case: { symptom: "Recipient opened a different empty attachment.", subject: "weekly-report.md", revision: "rev-3", evidence: "fixture:report/rev-3" }
  }, { readArc: () => ledger });
  assert.ok(fresh.comparisons.every(item => item.relation === "new_independent_case"));
});

test("unknown signal accuracy leaves late-delivery and move-moment undetermined, with an explicit review", () => {
  const unknownAccuracy = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision" },
    proposed: { action: "move-moment", owner: "maintainer", place: "check.sh", authority: "arc", reconsiderWhen: "accuracy is observed" } });
  assert.equal(unknownAccuracy.mechanisms.find(item => item.id === "late-delivery").fit, "undetermined");
  assert.equal(unknownAccuracy.options.find(item => item.action === "move-moment").fit, "undetermined");
  assert.match(unknownAccuracy.requiredJustification.review.join(" "), /accurate signal arrives late/);
  const trueAccuracy = changeGuide({ ...base, protection: { present: "yes", timing: "after-decision", clarity: "clear", accuracy: "true-warning" } });
  assert.equal(trueAccuracy.mechanisms.find(item => item.id === "late-delivery").fit, "consistent");
  assert.equal(trueAccuracy.options.find(item => item.action === "move-moment").fit, "consistent");
});

test("repeated-work guide separates ready analog, one-off, local tool and changed local tool", () => {
  const base = {
    operation: "Pair every section of both variants with its adjacent text and decision link.",
    subject: "editorial comparison sheet",
    evidence: "fixture:variants+v1/decisions-v3"
  };
  const ready = repeatedWorkGuide({ ...base, repetition: "repeated",
    existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "exists", readyAnalogName: "npm run compare-sheet" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "editorial owner", place: "tools/", authority: "current arc", reconsiderWhen: "comparison stops recurring" }
  });
  assert.equal(ready.options.find(item => item.action === "use-ready").fit, "consistent");
  assert.equal(ready.options.find(item => item.action === "create-local").fit, "not-indicated");
  assert.match(ready.requiredJustification.review.join(" "), /ready analog exists: use it|product command or ready analog exists/i);

  const oneOff = repeatedWorkGuide({ ...base, repetition: "one-off", existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "owner", place: "tools/", authority: "current arc", reconsiderWhen: "second request" }
  });
  assert.equal(oneOff.options.find(item => item.action === "leave-alone").fit, "consistent");
  assert.equal(oneOff.options.find(item => item.action === "create-local").fit, "not-indicated");
  assert.match(oneOff.requiredJustification.review.join(" "), /one-off task does not justify/);

  const incomplete = repeatedWorkGuide({ ...base, repetition: "repeated",
    existingMeans: { productCommand: "absent", projectTools: "not-checked", readyAnalog: "none" },
    productBoundary: { acceptedDecision: "Keep sections side by side" },
    proposed: { action: "create-local", owner: "owner", place: "tools/", authority: "current arc", reconsiderWhen: "comparison stops recurring" }
  });
  assert.equal(incomplete.options.find(item => item.action === "create-local").fit, "undetermined");
  assert.match(incomplete.requiredJustification.review.join(" "), /Check the product's standard command/);
  assert.match(incomplete.requiredJustification.review.join(" "), /accepted product decision and this product's exclusion/);
  assert.equal(incomplete.productBoundary.complete, false);

  const create = repeatedWorkGuide({ ...base, repetition: "repeated",
    cost: { occurrences: 6, manualSteps: 12, note: "one pairing per section per variant" },
    existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none", checked: "npm test and tools list checked" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "editorial owner", place: "tools/compare-sheet", authority: "current arc", reconsiderWhen: "variants stop changing" }
  });
  assert.equal(create.options.find(item => item.action === "create-local").fit, "consistent");
  assert.equal(create.requiredJustification.complete, true);
  assert.deepEqual(create.requiredJustification.missing, []);
  assert.equal(create.cost.occurrences, 6);
  assert.equal(create.cost.manualSteps, 12);
  assert.match(create.requiredJustification.localToolBoundary, /need not become a shared package/);
  assert.match(create.boundary, /does not decide/);
  assert.equal("verdict" in create, false);

  const change = repeatedWorkGuide({ ...base, repetition: "repeated",
    cost: { occurrences: 6, manualSteps: 12 },
    existingMeans: { productCommand: "absent", projectTools: "matching", readyAnalog: "none" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "change-local", owner: "editorial owner", place: "tools/compare-sheet", authority: "current arc", reconsiderWhen: "rule changes again" }
  });
  assert.equal(change.options.find(item => item.action === "change-local").fit, "consistent");
  assert.equal(change.options.find(item => item.action === "create-local").fit, "not-indicated");
  const duplicate = repeatedWorkGuide({ ...base, repetition: "repeated",
    existingMeans: { productCommand: "absent", projectTools: "matching", readyAnalog: "none" },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "editorial owner", place: "tools/compare-sheet", authority: "current arc", reconsiderWhen: "rule changes again" }
  });
  assert.equal(duplicate.options.find(item => item.action === "create-local").fit, "not-indicated");
  assert.match(duplicate.requiredJustification.review.join(" "), /already matches: change or narrow it/);

  assert.throws(() => repeatedWorkGuide({ ...base, operation: " " }), /INVALID_TOOL_INPUT/);
});

test("repeated-work guide treats an available product command as ready and requires measured cost for completion", () => {
  const base = {
    operation: "Pair every section of both variants with its adjacent text and decision link.",
    subject: "editorial comparison sheet",
    evidence: "fixture:variants/issue-04",
    repetition: "repeated",
    cost: { occurrences: 2, manualSteps: 9 },
    productBoundary: { acceptedDecision: "Keep sections side by side", exclusion: "Exclude retired promo section" },
    proposed: { action: "create-local", owner: "editorial owner", place: "tools/", authority: "current arc", reconsiderWhen: "comparison stops recurring" }
  };
  const commandReady = repeatedWorkGuide({ ...base,
    existingMeans: { productCommand: "available", projectTools: "none", readyAnalog: "none" }
  });
  assert.equal(commandReady.options.find(item => item.action === "use-ready").fit, "consistent");
  assert.equal(commandReady.options.find(item => item.action === "create-local").fit, "not-indicated");
  assert.match(commandReady.requiredJustification.review.join(" "), /product command or ready analog exists/);
  const noCost = repeatedWorkGuide({ ...base, cost: {},
    existingMeans: { productCommand: "absent", projectTools: "none", readyAnalog: "none" }
  });
  assert.equal(noCost.options.find(item => item.action === "create-local").fit, "undetermined");
  assert.equal(noCost.requiredJustification.complete, false);
  assert.deepEqual(noCost.requiredJustification.cost.missing, ["cost.occurrences", "cost.manualSteps"]);
  assert.match(noCost.requiredJustification.review.join(" "), /Measure the repeated cost/);
});
