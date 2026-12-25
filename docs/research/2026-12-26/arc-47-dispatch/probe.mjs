import { mkdirSync, writeFileSync, readFileSync, existsSync, appendFileSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

const SLICE = fileURLToPath(new URL("./", import.meta.url));
const P = (p) => join(SLICE, p);
const { openStore } = await import(P("src/modules/artifact-store/index.ts"));
const { createInquiry } = await import(P("src/modules/inquiry/index.ts"));
const { createArcOutcomes } = await import(P("src/modules/arc-outcome/index.ts"));
const { createEvidenceDelivery } = await import(P("src/modules/evidence-delivery/index.ts"));
const { createProjectTools } = await import(P("src/modules/project-tools/index.ts"));
const { createActions } = await import(P("src/modules/arc-actions/index.ts"));
const { createPlanning } = await import(P("src/modules/arc-actions/planning.ts"));
const { createVision } = await import(P("src/modules/vision/index.ts"));
const { presentToolInput } = await import(P("src/modules/cli/project-tools.ts"));
const { measurementIdentity, measurementAddress, digest } = await import(P("src/modules/records/index.ts"));

const RUNS = mkdtempSync(join(tmpdir(), "arc47-"));


const CRITERION = "Synthetic criterion confirmed by fixture sensor.";
const PKG = "@fixture/sensor";
const TOOL_ID = "fixture-sensor";

function writeProvider(consumer, { entry, contract }) {
  const pkgRoot = join(consumer, "node_modules", "@fixture", "sensor");
  mkdirSync(dirname(pkgRoot), { recursive: true });
  mkdirSync(pkgRoot, { recursive: true });
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "isolated-consumer", private: true, type: "module" }, null, 2));
  writeFileSync(join(pkgRoot, "package.json"), JSON.stringify({
    name: PKG, version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs", "./contract": "./contract.cjs" }
  }, null, 2));
  writeFileSync(join(pkgRoot, "tools.json"), JSON.stringify({
    tools: [{
      id: TOOL_ID, role: "sensor", execution: "computational",
      purpose: "Synthetic fixture used only by the isolated boundary probe.",
      inputSchema: {
        type: "object",
        properties: { file: { type: "string", minLength: 1 } },
        required: ["file"], additionalProperties: false
      },
      entry: "./entry", export: "observe",
      measurement: { contract: "fixture-clean", criterion: CRITERION, entry: "./contract", input: "input", interpret: "interpret" }
    }]
  }, null, 2));
  writeFileSync(join(pkgRoot, "entry.mjs"), entry);
  writeFileSync(join(pkgRoot, "contract.cjs"), contract ?? `exports.input = ({ target }) => ({ file: target });
exports.interpret = (response, context) => ({ outcome: "INCONCLUSIVE", observed: "fixture response", coverage: { target: context.target, revision: context.revision } });
`);
  return pkgRoot;
}

function makeSession(consumer, { settings = {} } = {}) {
  const store = openStore(consumer);
  const vision = createVision(store);
  const projectTools = createProjectTools(consumer, { presentInputSchema: presentToolInput });
  projectTools.add(PKG, undefined, settings);
  let delivery;
  const inquiry = createInquiry(store,
    () => ({ sourceSha256: "1".repeat(64) }),
    () => null, undefined,
    (assignment, observations) => delivery.verify(assignment, observations));
  const outcomes = createArcOutcomes(store, inquiry);
  delivery = createEvidenceDelivery(consumer, projectTools, inquiry.writableAssignment, inquiry.record);
  const actions = createActions(store, inquiry, outcomes, delivery);
  const planning = createPlanning(inquiry, vision.show);
  return { consumer, store, vision, projectTools, inquiry, outcomes, delivery, actions, planning };
}

function planArc(s, target) {
  const { arcId } = s.planning.create("Synthetic boundary probe", [{ id: "ISC-1", criterion: CRITERION }]);
  const binding = s.projectTools.available().find(b => b.id === TOOL_ID);
  if (!binding) throw Error("fixture binding unavailable");
  const selection = measurementIdentity(binding);
  s.planning.plan(arcId, "Does the fixture sensor complete a local measurement?", {
    goal: "Observe the local measurement boundary.",
    observation: "A synthetic assignment exists.",
    hypothesis: "The fixture handler is invoked once.",
    alternative: "The fixture handler is never invoked.",
    intervention: "Run local check on the synthetic target.",
    falsifier: "OUTCOME_UNKNOWN without any handler call.",
    checks: [CRITERION]
  }, selection);
  writeFileSync(join(s.consumer, target), "synthetic target\n");
  return { arcId, selection, binding, target };
}

function inspect(s, arcId, consumer, run = 1) {
  const ledger = s.outcomes.ledger(arcId);
  const row = ledger.loops[0].turns[0].runs[run - 1];
  const runDir = join(consumer, ".arc-loop", "arcs", "arc-000001", "loops", "loop-000001", "turns", "turn-000001", "runs", `run-${String(run).padStart(6, "0")}`);
  const files = existsSync(runDir) ? readdirSync(runDir).sort() : [];
  return {
    delivery: row?.delivery ?? null,
    state: row?.state ?? null,
    observations: row?.observations ?? null,
    runFiles: files,
    dispatch: existsSync(join(runDir, "dispatch.json")),
    response: existsSync(join(runDir, "response.json")),
    result: existsSync(join(runDir, "result.json")),
    calls: existsSync(join(consumer, "calls.log")) ? readFileSync(join(consumer, "calls.log"), "utf8").trim().split("\n").filter(Boolean) : []
  };
}

async function attempt(label, fn) {
  try {
    const value = await fn();
    return { label, threw: false, value };
  } catch (error) {
    return { label, threw: true, name: error?.name, code: error?.code, tag: error?._tag, message: error?.message };
  }
}

async function scenario(name, { entry, contract, after, settings, expect }) {
  const consumer = join(RUNS, name);
  mkdirSync(consumer, { recursive: true });
  const provider = writeProvider(consumer, { entry, contract });
  const s = makeSession(consumer, { settings });
  const { arcId, target, binding } = planArc(s, "target.txt");
  const first = await attempt("first-check", () => s.actions.check(arcId, { target }));
  const afterFirst = inspect(s, arcId, consumer, 1);
  let afterFix = null, afterFixState = null, secondAssignment = null, secondState = null;
  if (after) {
    await after({ consumer, provider, s, arcId, target });
    const retry = await attempt("same-assignment-retry", () => s.actions.check(arcId, { target }));
    afterFix = { retry, state: inspect(s, arcId, consumer, 1) };
    const second = await attempt("fresh-sample", () => s.actions.check(arcId, { target, sample: "fresh-after-fix" }));
    secondAssignment = second;
    secondState = inspect(s, arcId, consumer, 2);
  }
  return { name, bindingRevision: binding.revision, first, afterFirst, afterFix, secondAssignment, secondState, expect };
}

const goodModule = (exportName = "observe", extra = "") => `import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
export const ${exportName} = (input, ctx) => {
  mkdirSync(ctx.projectDir, { recursive: true });
  const dispatchPath = ctx.settings?.dispatchPath ? join(ctx.projectDir, ctx.settings.dispatchPath) : null;
  appendFileSync(join(ctx.projectDir, "calls.log"), JSON.stringify({ file: input.file, dispatchSeen: dispatchPath ? existsSync(dispatchPath) : null }) + "\\n");
  ${extra}
  return { status: "observed", file: input.file };
};
`;
const goodBase = (extra = "") => goodModule("observe", extra);

const results = [];
// 1. Primary real case: provider entry imports a missing helper. describe() hashes only entry bytes, never imports.
results.push(await scenario("missing-helper-import", {
  entry: `import { observeImpl } from "./helper.mjs";\nexport const observe = observeImpl;\n`,
  settings: { dispatchPath: ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json" },
  after: async ({ provider }) => {
    writeFileSync(join(provider, "helper.mjs"), goodModule("observeImpl"));
  },
  expect: "before provider call; provider bytes/pin unchanged when helper is added"
}));

// 2. Missing named export: import succeeds, fn undefined check happens inside invoke after claim.
results.push(await scenario("missing-export", {
  entry: `export const notObserve = () => ({ status: "never" });\n`,
  expect: "before provider call; descriptor export does not exist"
}));

// 3. Contract.input produces payload rejected by invoke schema.
results.push(await scenario("invalid-payload-from-contract", {
  entry: goodBase(),
  contract: `exports.input = () => ({ wrong: true });
exports.interpret = () => ({ outcome: "INCONCLUSIVE", observed: "unused" });
`,
  expect: "before provider call; payload validation occurs inside invoke"
}));

// 4. False-similar: handler itself is entered and throws after side effect. Must stay OUTCOME_UNKNOWN.
results.push(await scenario("handler-throws-after-effect", {
  entry: goodBase(`throw new Error("handler failure after side effect");`),
  settings: { dispatchPath: ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json" },
  expect: "provider handler called once; unknown outcome is correct"
}));

// 4b. False-similar: handler throws an error whose text looks like a pre-call code.
results.push(await scenario("handler-throws-provision-code", {
  entry: goodBase(`throw new Error("MISSING_PROVIDER_EXPORT: handler failed after side effect");`),
  settings: { dispatchPath: ".arc-loop/arcs/arc-000001/loops/loop-000001/turns/turn-000001/runs/run-000001/dispatch.json" },
  expect: "provider handler called once; must stay OUTCOME_UNKNOWN despite code-like message"
}));

// 5. Clean control: valid handler success.
results.push(await scenario("success", {
  entry: goodBase(),
  expect: "provider handler called once; response/result stored"
}));

// 6. Pre-claim refusal control: revision mismatch before claim leaves no dispatch and can rerun.
{
  const consumer = join(RUNS, "preclaim-revision-mismatch");
  mkdirSync(consumer, { recursive: true });
  writeProvider(consumer, { entry: goodBase() });
  const s = makeSession(consumer);
  const { arcId, target } = planArc(s, "target.txt");
  const original = readFileSync(join(consumer, target), "utf8");
  const revision = s.delivery.revision(target);
  const key = { arcId, loopId: "loop-000001", turnId: "turn-000001", runId: "run-000001" };
  s.inquiry.start(key, target, revision, { localCheck: "check-0001" });
  writeFileSync(join(consumer, target), "changed before capture\n");
  const refused = await attempt("preclaim-check", () => s.actions.check(arcId, { address: `${arcId}/loop-000001/turn-000001/run-000001` }));
  const stateAfterRefusal = inspect(s, arcId, consumer, 1);
  writeFileSync(join(consumer, target), original);
  const resumed = await attempt("same-assignment-after-restore", () => s.actions.check(arcId, { address: `${arcId}/loop-000001/turn-000001/run-000001` }));
  const stateAfterResume = inspect(s, arcId, consumer, 1);
  results.push({ name: "preclaim-revision-mismatch", refused, stateAfterRefusal, resumed, stateAfterResume });
}

console.log(JSON.stringify(results, null, 2));
