import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInquiry } from "../inquiry/index.ts";
import { openStore } from "../artifact-store/index.ts";
import { digest } from "../records/index.ts";
import { createEvidenceDelivery, mappedObservation, type MeasurementVerification } from "./index.ts";
import type { MeasurementContract, ToolBinding } from "../project-tools/index.ts";

const revisionOf = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const bindingOf = (id: string, pkg: string, fingerprint: string): ToolBinding => ({
  id, package: pkg, version: "1.2.3", revision: "2".repeat(64), role: "sensor", execution: "computational",
  purpose: "fixture", inputSchema: { type: "object" },
  measurement: { contract: "contract-" + id, criterion: "Criterion for " + id + " is confirmed.", fingerprint },
});
const contractOf = (id: string, pkg: string, fingerprint: string): MeasurementContract => ({
  tool: { id, package: pkg }, contract: "contract-" + id, criterion: "Criterion for " + id + " is confirmed.", fingerprint,
  input: ({ target }: { target: string }) => ({ file: target }),
  interpret: (response: unknown, { target, revision }: { target: string; revision: string }) => {
    const r = response as { status?: string; file?: string; errors?: number } | null;
    if (!r || r.file !== target || r.status !== "observed" || !Number.isSafeInteger(r.errors) || (r.errors ?? 0) < 0)
      return { outcome: "INCONCLUSIVE", observed: id + ": no confirmed observation for the assigned file." };
    return { outcome: r.errors === 0 ? "PASS" : "FAIL", observed: `${id} checked 1/1; ${r.errors} errors.`,
      coverage: { target, revision } };
  },
});

test("one common path captures, delivers and verifies two independent measurement contracts", async t => {
  const root = mkdtempSync(join(tmpdir(), "arc-measurement-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "a.ts"), "const a=1;");
  writeFileSync(join(root, "b.md"), "# b\n");
  const printing = ["a".repeat(64), "b".repeat(64)];
  const bindings = [bindingOf("tool-a", "pkg-a", printing[0]!), bindingOf("tool-b", "pkg-b", printing[1]!)];
  const contracts = new Map([[bindings[0]!.id, contractOf("tool-a", "pkg-a", printing[0]!)],
    [bindings[1]!.id, contractOf("tool-b", "pkg-b", printing[1]!)]]);
  let available = [...bindings], calls = 0, contractLoads = 0;
  let response = { status: "observed", errors: 0, file: "a.ts" };
  const port = {
    available: () => [...available],
    contract: (b: ToolBinding) => {
      contractLoads++;
      const c = contracts.get(b.id);
      if (!c) throw Error("MEASUREMENT_CONTRACT_NOT_AVAILABLE");
      return c;
    },
    invoke: async (binding: ToolBinding, input: unknown) => {
      calls++;
      if (binding.id === "tool-b") response = { status: "observed", errors: 0, file: "b.md" };
      else response = { status: "observed", errors: 0, file: "a.ts" };
      return { tool: { id: binding.id, package: binding.package, version: binding.version,
        revision: binding.revision, role: binding.role, execution: binding.execution }, result: response };
    },
  };
  let delivery: ReturnType<typeof createEvidenceDelivery>;
  const q = createInquiry(openStore(root), () => ({ sourceSha256: "1".repeat(64) }), () => null, undefined,
    (a, o): MeasurementVerification => delivery.verify(a, o));
  delivery = createEvidenceDelivery(root, port, q.writableAssignment, q.record);
  const open = (arcId: string, file: string, criterion: string, k: { arcId: string; loopId: string; turnId: string; runId: string }) => {
    q.open(arcId, "Measure " + file, [{ id: "ISC-1", criterion: "Receipt measured." }]);
    q.openLoop(k, "Can a known measurement be delivered independently?");
    const { runId: _, ...turn } = k;
    q.propose({ ...turn, schemaVersion: 2, goal: "Measure", observation: "No receipt yet", hypothesis: "One response",
      alternative: "Another response", intervention: "capture", falsifier: "two calls",
      checks: [{ id: "check-0001", criterion }] });
    return q.start(k, file, revisionOf(join(root, file)));
  };
  const ka = { arcId: "arc-000001", loopId: "loop-000001", turnId: "turn-000001", runId: "run-000001" };
  const kb = { arcId: "arc-000002", loopId: "loop-000001", turnId: "turn-000001", runId: "run-000001" };
  const firstA = open(ka.arcId, "a.ts", bindings[0]!.measurement!.criterion, ka);
  const nextA = { ...ka, runId: "run-000002" };
  const neighbourA = q.start(nextA, "a.ts", revisionOf(join(root, "a.ts")));
  const firstB = open(kb.arcId, "b.md", bindings[1]!.measurement!.criterion, kb);

  const receiptA = await delivery.capture(ka, firstA.observations.assignmentSha256, "check-0001");
  assert.equal(receiptA.mapping, "contract-tool-a");
  assert.equal(receiptA.contractSha256, printing[0]);
  assert.equal(receiptA.tool.version, "1.2.3");
  assert.equal(calls, 1);
  const deliveredA = delivery.deliver(ka, digest(firstA.assignment), { measurements: [receiptA], manual: [] });
  assert.deepEqual(delivery.deliver(ka, digest(firstA.assignment), { measurements: [receiptA], manual: [] }), deliveredA);
  assert.equal(q.verify(ka, digest(firstA.assignment)).status, "SATISFIED");
  assert.equal(calls, 1);
  assert.equal(q.readReceipt(ka).state, "VERIFIED");

  const receiptB = await delivery.capture(kb, firstB.observations.assignmentSha256, "check-0001");
  assert.equal(receiptB.mapping, "contract-tool-b");
  assert.equal(receiptB.contractSha256, printing[1]);
  delivery.deliver(kb, digest(firstB.assignment), { measurements: [receiptB], manual: [] });
  assert.equal(q.verify(kb, digest(firstB.assignment)).status, "SATISFIED");
  assert.equal(q.readReceipt(kb).state, "VERIFIED");
  assert.equal(calls, 2);

  // A foreign assignment, replaced identity or unconfirmed contract cannot be delivered or become PASS.
  assert.throws(() => delivery.deliver(nextA, digest(neighbourA.assignment), { measurements: [receiptA], manual: [] }),
    /MEASUREMENT_ASSIGNMENT_MISMATCH/);
  assert.throws(() => delivery.deliver(ka, digest(firstA.assignment),
    { measurements: [{ ...receiptA, contractSha256: "c".repeat(64) }], manual: [] }), /UNKNOWN_MEASUREMENT_CONTRACT/);
  assert.throws(() => delivery.deliver(ka, digest(firstA.assignment),
    { measurements: [{ ...receiptA, tool: { ...receiptA.tool, package: "pkg-other" } }], manual: [] }), /UNKNOWN_MEASUREMENT_CONTRACT/);
  assert.throws(() => delivery.deliver(ka, digest(firstA.assignment),
    { measurements: [{ ...receiptA, mapping: "unknown-contract" }], manual: [] }), /UNKNOWN_MEASUREMENT_CONTRACT/);
  assert.throws(() => mappedObservation(firstA.assignment, { ...receiptA, tool: { ...receiptA.tool, id: "other-tool" } },
    contracts.get("tool-a")!), /UNKNOWN_MEASUREMENT_CONTRACT/);
  assert.equal(mappedObservation(firstA.assignment, { ...receiptA, after: null }, contracts.get("tool-a")!).outcome, "INCONCLUSIVE");
  const baseContract = contracts.get("tool-a")!;
  const selfOnly = { ...baseContract,
    interpret: () => ({ outcome: "PASS" as const, observed: "provider self-assessment only" }) };
  const selfObservation = mappedObservation(firstA.assignment, receiptA, selfOnly);
  assert.equal(selfObservation.outcome, "INCONCLUSIVE");
  assert.match(selfObservation.observed, /did not confirm coverage of the assigned target/);
  const wrongCoverage = { ...baseContract,
    interpret: () => ({ outcome: "PASS" as const, observed: "ok", coverage: { target: "other.ts" } }) };
  assert.equal(mappedObservation(firstA.assignment, receiptA, wrongCoverage).outcome, "INCONCLUSIVE");
  const missingRevision = { ...baseContract,
    interpret: () => ({ outcome: "PASS" as const, observed: "ok", coverage: { target: "a.ts" } }) };
  assert.equal(mappedObservation(firstA.assignment, receiptA, missingRevision).outcome, "INCONCLUSIVE");
  const wrongRevision = { ...baseContract,
    interpret: () => ({ outcome: "PASS" as const, observed: "ok", coverage: { target: "a.ts", revision: "e".repeat(64) } }) };
  assert.equal(mappedObservation(firstA.assignment, receiptA, wrongRevision).outcome, "INCONCLUSIVE");

  // The recorded response is re-interpreted through the contract; tampering with the observation fails.
  assert.throws(() => q.record({ ...firstA.observations,
    checks: [{ ...mappedObservation(firstA.assignment, receiptA, contracts.get("tool-a")!), outcome: "FAIL" }] }),
    /MEASUREMENT_OBSERVATION_MISMATCH/);
  // Revision change after capture is inconclusive rather than clean.
  const changed = { ...receiptA, after: "d".repeat(64) };
  assert.equal(mappedObservation(firstA.assignment, changed, contracts.get("tool-a")!).outcome, "INCONCLUSIVE");

  // A valid receipt from another contract cannot satisfy an explicitly chosen
  // measurement even if its own criterion and assignment digest are valid.
  const bound={...firstA.assignment,checks:[{...firstA.assignment.checks[0]!,measurementContract:{tool:{id:"tool-b",package:"pkg-b"},contract:"contract-tool-b",fingerprint:printing[1]!}}]};
  const foreign={...receiptA,assignmentSha256:digest(bound)};
  assert.throws(()=>mappedObservation(bound,foreign,contracts.get("tool-a")!),/NO_EXPLICIT_MEASUREMENT_MAPPING/);

  // A compatible packaging change keeps the same contract fingerprint and identity: the old fact still verifies.
  available = [{ ...bindings[0]!, version: "1.2.4", revision: "3".repeat(64) }, bindings[1]!];
  assert.equal(q.readReceipt(ka).state, "VERIFIED");

  // Unknown/disabled provider: stored fact and result remain readable, distinct from current verification.
  available = [];
  const before = contractLoads;
  const readable = q.readReceipt(ka);
  assert.equal(readable.state, "CONTRACT_UNAVAILABLE");
  assert.ok("contractUnavailable" in readable);
  assert.deepEqual(readable.contractUnavailable, ["check-0001"]);
  assert.equal(readable.result.status, "SATISFIED");
  assert.equal(contractLoads, before);
  assert.throws(() => delivery.deliver(ka, digest(firstA.assignment), { measurements: [receiptA], manual: [] }),
    /UNKNOWN_MEASUREMENT_CONTRACT/);

  // Provider returning an ambiguous contradiction for one check cannot be captured twice.
  available = [bindings[0]!, { ...bindings[0]!, id: "tool-a2", package: "pkg-a2" }];
  await assert.rejects(delivery.capture(nextA, digest(neighbourA.assignment), "check-0001"), /AMBIGUOUS_MEASUREMENT_CONTRACT/);
  available = [bindings[0]!];
  const mismatch = createEvidenceDelivery(root, { ...port, invoke: async () => ({
    tool: { id: bindings[0]!.id, package: bindings[0]!.package, version: "9.9.9",
      revision: bindings[0]!.revision, role: "sensor", execution: "computational" },
    result: response }) }, q.writableAssignment, q.record);
  await assert.rejects(mismatch.capture(nextA, digest(neighbourA.assignment), "check-0001"), /MEASUREMENT_TOOL_MISMATCH/);
  writeFileSync(join(root, "a.ts"), "const a=2;");
  await assert.rejects(delivery.capture(nextA, digest(neighbourA.assignment), "check-0001"), /MEASUREMENT_REVISION_MISMATCH/);
  assert.equal(calls, 2);
  delivery.deliver(nextA, digest(neighbourA.assignment), { measurements: [],
    manual: [{ outcome: "INCONCLUSIVE", observed: "Manual review", evidence: "fixture:manual" }] });
  assert.equal(q.verify(nextA).status, "INCOMPLETE");
  assert.equal(q.verify(ka).status, "SATISFIED");
});
