import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { createEvidenceDelivery } from "../evidence-delivery/index.ts";
import { createProjectTools } from "../project-tools/index.ts";
import { createActions } from "./index.ts";
import { createPlanning } from "./planning.ts";
import { createVision } from "../vision/index.ts";
import { presentToolInput } from "../cli/project-tools.ts";
import { measurementIdentity } from "../records/index.ts";
import type { MeasurementSelection } from "../records/index.ts";

const CRITERION = "Synthetic criterion confirmed by boundary fixture.";
const PKG = "@fixture/boundary";
const ID = "boundary-sensor";
const DISPATCH = ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json";
const INTERPRET = `exports.interpret = (response, context) => response.status === "observed" && response.file === context.target
  ? { outcome: "PASS", observed: "fixture checked 1/1", coverage: { target: context.target, revision: context.revision } }
  : { outcome: "INCONCLUSIVE", observed: "no confirmed observation" };
`;

function setup(t: { after: (fn: () => void) => void }, entry: string, contractInput = "({ target }) => ({ file: target })") {
  const consumer = mkdtempSync(join(tmpdir(), "arc-boundary-"));
  t.after(() => rmSync(consumer, { recursive: true, force: true }));
  const pkg = join(consumer, "node_modules", "@fixture", "boundary");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "boundary-consumer", private: true, type: "module" }));
  writeFileSync(join(pkg, "package.json"), JSON.stringify({
    name: PKG, version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs", "./contract": "./contract.cjs" },
  }));
  writeFileSync(join(pkg, "tools.json"), JSON.stringify({ tools: [{
    id: ID, role: "sensor", execution: "computational",
    purpose: "Boundary fixture sensor.", inputSchema: {
      type: "object", properties: { file: { type: "string", minLength: 1 } }, required: ["file"], additionalProperties: false,
    },
    entry: "./entry", export: "observe",
    measurement: { contract: "fixture-boundary", criterion: CRITERION, entry: "./contract", input: "input", interpret: "interpret" },
  }] }));
  writeFileSync(join(pkg, "entry.mjs"), entry);
  writeFileSync(join(pkg, "contract.cjs"), `exports.input = ${contractInput};\n${INTERPRET}`);
  const store = openStore(consumer);
  const vision = createVision(store);
  const projectTools = createProjectTools(consumer, { presentInputSchema: presentToolInput });
  projectTools.add(PKG);
  let delivery: ReturnType<typeof createEvidenceDelivery>;
  const inquiry = createInquiry(store, () => ({ sourceSha256: "1".repeat(64) }), () => null, undefined,
    (assignment, observations) => delivery.verify(assignment, observations));
  const outcomes = createArcOutcomes(store, inquiry);
  delivery = createEvidenceDelivery(consumer, projectTools, inquiry.writableAssignment, inquiry.record);
  const actions = createActions(store, inquiry, outcomes, delivery);
  const planning = createPlanning(inquiry, vision.show);
  const { arcId } = planning.create("Boundary fixture arc", [{ id: "ISC-1", criterion: CRITERION }]);
  const binding = projectTools.available().find(b => b.id === ID)!;
  const selection = measurementIdentity(binding)! as MeasurementSelection;
  planning.plan(arcId, "Does the boundary fixture finish?", {
    goal: "Observe the provider boundary.", observation: "Assignment exists.",
    hypothesis: "The fixture handler returns observed.", alternative: "The fixture handler is not reached.",
    intervention: "Run the local check.", falsifier: "Unexpected unknown outcome.", checks: [CRITERION],
  }, selection);
  writeFileSync(join(consumer, "target.txt"), "target\n");
  const run = () => outcomes.ledger(arcId).loops[0].turns[0].runs[0]!;
  return { consumer, actions, arcId, run };
}

test("invalid contract input refuses before provider code and leaves no dispatch", async t => {
  const entry = `import { writeFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
writeFileSync(fileURLToPath(new URL("../../../loaded.txt", import.meta.url)), "loaded");
export const observe = () => ({ status: "observed", file: "target.txt" });\n`;
  const { consumer, actions, arcId, run } = setup(t, entry, "() => ({ wrong: true })");
  await assert.rejects(() => actions.check(arcId, { target: "target.txt" }), (error: unknown) =>
    (error as { code?: string }).code === "INVALID_TOOL_INPUT");
  assert.equal(existsSync(join(consumer, "loaded.txt")), false);
  assert.equal(existsSync(join(consumer, DISPATCH)), false);
  assert.equal(run().delivery, "NOT_STARTED");
});

test("dispatch is recorded before provider import so a failing import stays unknown and is not repeated", async t => {
  const entry = `import { appendFileSync, existsSync } from "node:fs"; import { fileURLToPath } from "node:url";
const root = "../../../";
const seen = existsSync(fileURLToPath(new URL(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json", import.meta.url)));
appendFileSync(fileURLToPath(new URL(root + "import.log", import.meta.url)), JSON.stringify({ dispatchSeen: seen }) + "\\n");
throw new Error("import failed after marker");
export const observe = () => ({ status: "observed", file: "target.txt" });\n`;
  const { consumer, actions, arcId, run } = setup(t, entry);
  await assert.rejects(() => actions.check(arcId, { target: "target.txt" }), /import failed after marker/);
  assert.equal(existsSync(join(consumer, DISPATCH)), true);
  assert.equal(run().delivery, "OUTCOME_UNKNOWN");
  const lines = readFileSync(join(consumer, "import.log"), "utf8").trim().split("\n");
  assert.deepEqual(lines.map(x => JSON.parse(x)), [{ dispatchSeen: true }]);
  const address = `${arcId}/loop-000001/turn-000001/run-000001`;
  await assert.rejects(() => actions.check(arcId, { address }), (error: unknown) =>
    (error as { code?: string }).code === "OUTCOME_UNKNOWN");
  assert.equal(readFileSync(join(consumer, "import.log"), "utf8").trim().split("\n").length, 1);
});

test("handler failure with code-like text after dispatch stays unknown and the effect is not retried", async t => {
  const entry = `import { appendFileSync, existsSync } from "node:fs"; import { fileURLToPath } from "node:url";
export function observe(input, context) {
  const root = context.projectDir + "/";
  const seen = existsSync(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(root + "calls.log", JSON.stringify({ dispatchSeen: seen }) + "\\n");
  throw new Error("MISSING_PROVIDER_EXPORT: handler failed after side effect");
}\n`;
  const { consumer, actions, arcId, run } = setup(t, entry);
  await assert.rejects(() => actions.check(arcId, { target: "target.txt" }), /MISSING_PROVIDER_EXPORT/);
  assert.equal(run().delivery, "OUTCOME_UNKNOWN");
  assert.deepEqual(readFileSync(join(consumer, "calls.log"), "utf8").trim().split("\n").map(x => JSON.parse(x)), [{ dispatchSeen: true }]);
  const address = `${arcId}/loop-000001/turn-000001/run-000001`;
  await assert.rejects(() => actions.check(arcId, { address }), (error: unknown) =>
    (error as { code?: string }).code === "OUTCOME_UNKNOWN");
  assert.equal(readFileSync(join(consumer, "calls.log"), "utf8").trim().split("\n").length, 1);
});

test("valid measurement still records dispatch before the handler, response and result", async t => {
  const entry = `import { appendFileSync, existsSync } from "node:fs"; import { fileURLToPath } from "node:url";
export function observe(input, context) {
  const root = context.projectDir + "/";
  const seen = existsSync(root + ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json");
  appendFileSync(root + "calls.log", JSON.stringify({ dispatchSeen: seen }) + "\\n");
  return { status: "observed", file: input.file };
}\n`;
  const { consumer, actions, arcId } = setup(t, entry);
  const receipt = await actions.check(arcId, { target: "target.txt" });
  assert.equal(receipt.result.status, "SATISFIED");
  assert.equal(existsSync(join(consumer, DISPATCH)), true);
  assert.deepEqual(readFileSync(join(consumer, "calls.log"), "utf8").trim().split("\n").map(x => JSON.parse(x)), [{ dispatchSeen: true }]);
});
