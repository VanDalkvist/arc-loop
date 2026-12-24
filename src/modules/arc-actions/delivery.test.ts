import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import {
  createEvidenceDelivery,
  effectCriterion,
  verifyMeasuredObservations,
} from "../evidence-delivery/index.ts";
import { createActions } from "./index.ts";
import { createPlanning } from "./planning.ts";
import { createVision } from "../vision/index.ts";
import type { ToolBinding } from "../project-tools/index.ts";

test("lost response vs stored response vs lost confirmation; independent work and cited facts survive", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "arc-return-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = "f.ts";
  writeFileSync(join(root, target), "const x=1;");
  const binding: ToolBinding = {
    id: "effect-file-diagnostics",
    package: "@arc-loop/effect-quality",
    version: "0.1.1",
    revision: "2".repeat(64),
    role: "sensor",
    execution: "computational",
    purpose: "diagnostics",
    inputSchema: { type: "object" },
  };
  let calls = 0,
    stop = "before-record";
  function session() {
    const store = openStore(root);
    const inquiry = createInquiry(
      store,
      () => ({ sourceSha256: "1".repeat(64) }),
      () => null,
      undefined,
      verifyMeasuredObservations,
    );
    const outcomes = createArcOutcomes(store, inquiry);
    const delivery = createEvidenceDelivery(
      root,
      {
        available: () => [binding],
        invoke: async () => {
          calls++;
          const runs = outcomes.ledger("arc-000001").loops[0].turns[0].runs;
          assert.equal(runs.at(-1)?.delivery, "OUTCOME_UNKNOWN");
          if (stop === "lost") throw Error("lost");
          const { purpose, inputSchema, ...tool } = binding;
          return {
            tool,
            result: {
              status: "observed",
              scope: "configured-effect-diagnostics-for-one-file",
              file: target,
              versions: { effect: "4", typescript: "5", "@effect/language-service": "0.87.5" },
              exitCode: 0,
              summary: { filesChecked: 1, totalFiles: 1, errors: 0, warnings: 0, messages: 0 },
              diagnostics: [],
            },
          };
        },
      },
      inquiry.writableAssignment,
      (input) => {
        if (stop === "before-record") throw Error("interrupted");
        return inquiry.record(input);
      },
    );
    return {
      ...createPlanning(inquiry, createVision(store).show),
      ...createActions(store, inquiry, outcomes, delivery),
      show: outcomes.ledger,
    };
  }
  const api = session();
  const criteria = [{ id: "ISC-1", criterion: "Diagnostics clean" }];
  const { arcId: a } = api.create("Clean build", criteria);
  const prediction = {
    goal: "clean",
    observation: "unknown",
    hypothesis: "valid",
    alternative: "invalid",
    intervention: "check",
    falsifier: "errors",
    checks: [effectCriterion],
  };
  api.plan(a, "Clean?", prediction);
  await assert.rejects(api.check(a, { target }), /interrupted/);
  const runs = () => session().show(a).loops[0].turns[0].runs;
  assert.equal(runs()[0].delivery, "RESPONSE_AVAILABLE");
  stop = "";
  const receipt = await session().check(a, { address: runs()[0].address });
  assert.equal(receipt.result.status, "SATISFIED");
  assert.deepEqual(await session().check(a, { target }), receipt);
  assert.equal(calls, 1);
  api.assess(a, { verdict: "reached", summary: "clean", evidence: [{ criterionId: "ISC-1" }] });
  writeFileSync(join(root, target), "const x=2;");
  stop = "lost";
  await assert.rejects(api.check(a, { target }), /lost/);
  assert.equal(runs()[1].delivery, "OUTCOME_UNKNOWN");
  await assert.rejects(session().check(a, { target }), /OUTCOME_UNKNOWN/);
  assert.equal(calls, 2);
  const { arcId: b } = api.create("Other work", criteria);
  api.plan(b, "Other?", prediction);
  const first = api.assign(b, { target, revision: "one" });
  api.assign(b, { target, revision: "two" });
  const facts = [{ outcome: "FAIL", observed: "not clean", evidence: "report:1" }];
  assert.throws(() => session().observe(b, {}, facts), /AMBIGUOUS/);
  assert.throws(
    () => session().observe(b, { address: first.address, revision: "two" }, facts),
    /NO_MATCHING/,
  );
  assert.equal(
    api.show(b).loops[0].turns[0].runs.every((r) => r.state === "AWAITING_RETURN"),
    true,
  );
  const returned = session().observe(b, { address: first.address }, facts);
  assert.deepEqual(session().observe(b, { address: first.address }, facts), returned);
  assert.throws(
    () => session().observe(b, { address: first.address }, [{ ...facts[0], outcome: "PASS" }]),
    /CONFLICT/,
  );
  stop = "";
  await session().check(a, { target, sample: "explicit retry" });
  assert.equal(calls, 3);
  assert.equal(runs().length, 3);
  assert.equal(api.show(a).assessmentBasis[0].reference.runId, receipt.result.runId);
  assert.throws(() => api.verify(a, {}), /AMBIGUOUS/);
  assert.deepEqual(api.verify(a, { revision: receipt.assignment.revision }), receipt);
  assert.equal(calls, 3);
});
