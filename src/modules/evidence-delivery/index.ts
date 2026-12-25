import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { Schema as S } from "effect";
import { digest, bytes, measurementIdentity, matchesMeasurementSelection, type Check, type Assignment, type Observation, type Observations, type RunKey } from "../records/index.ts";
import type { MeasurementContract, ProjectTools, ToolBinding } from "../project-tools/index.ts";
import { decodeMeasurement, type Measurement } from "./schema.ts";

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const fail = (why: string): never => { throw Error(why); };

const Coverage = S.Struct({
  target: S.String.check(S.isPattern(/\S/u)),
  revision: S.optionalKey(S.String.check(S.isPattern(/\S/u))),
});
const Interpretation = S.Struct({
  outcome: S.Literals(["PASS", "FAIL", "INCONCLUSIVE"]),
  observed: S.String.check(S.isPattern(/\S/u)),
  coverage: S.optionalKey(Coverage),
});
const decodeInterpretation = S.decodeUnknownSync(Interpretation, { onExcessProperty: "error" });

export type MeasurementVerification =
  | { readonly state: "VERIFIED" }
  | { readonly state: "CONTRACT_UNAVAILABLE"; readonly checks: readonly string[] };

type ContractPort = Pick<ProjectTools, "available" | "contract">;
type Resolved = { readonly binding: ToolBinding; readonly contract: MeasurementContract };

function interpret(contract: MeasurementContract, response: unknown,
  context: { target: string; revision: string }): { outcome: "PASS" | "FAIL" | "INCONCLUSIVE"; observed: string } {
  interface InterpretationResult {
    readonly outcome: "PASS" | "FAIL" | "INCONCLUSIVE";
    readonly observed: string;
    readonly coverage?: { readonly target: string; readonly revision?: string };
  }
  let raw: unknown;
  try { raw = contract.interpret(response, context); }
  catch (cause) { throw Error("INVALID_MEASUREMENT_INTERPRETATION", { cause }); }
  let result: InterpretationResult;
  try { result = decodeInterpretation(raw); }
  catch (cause) { throw Error("INVALID_MEASUREMENT_INTERPRETATION", { cause }); }
  // A conclusive provider claim must also name the assigned target and its
  // revision; otherwise the core itself refuses PASS/FAIL.
  if (result.outcome !== "INCONCLUSIVE") {
    const covered = result.coverage;
    if (!covered || covered.target !== context.target || covered.revision !== context.revision)
      return { outcome: "INCONCLUSIVE", observed: "Measurement contract did not confirm coverage of the assigned target." };
  }
  return { outcome: result.outcome, observed: result.observed };
}

// Common mechanism: the assigned check, target, revision and the provider's
// recorded identity are compared before the contract owner interprets a response.
export function mappedObservation(a: Assignment, input: unknown, contract: MeasurementContract): Observation {
  const receipt = decodeMeasurement(input);
  if (receipt.mapping !== contract.contract || receipt.contractSha256 !== contract.fingerprint ||
      receipt.tool.id !== contract.tool.id || receipt.tool.package !== contract.tool.package)
    return fail("UNKNOWN_MEASUREMENT_CONTRACT");
  const c = a.checks.find(x => x.id === receipt.checkId);
  if (!c || c.criterion !== contract.criterion || (c.measurementContract && !matchesMeasurementSelection(c.measurementContract,receipt)))
    return fail("NO_EXPLICIT_MEASUREMENT_MAPPING");
  if (receipt.assignmentSha256 !== digest(a) || receipt.target !== a.target ||
      receipt.revision !== a.revision || receipt.before !== a.revision)
    return fail("MEASUREMENT_ASSIGNMENT_MISMATCH");
  const witness = "measurement sha256:" + digest(receipt);
  if (receipt.after !== receipt.before)
    return { id: c.id, outcome: "INCONCLUSIVE", evidence: witness,
      observed: "Assigned file revision changed or could not be read after measurement.", measurement: receipt };
  const result = interpret(contract, receipt.response, { target: a.target, revision: a.revision });
  return { id: c.id, outcome: result.outcome, evidence: witness, observed: result.observed, measurement: receipt };
}

function candidates(tools: ContractPort, receipt: Measurement): ToolBinding[] {
  if (!receipt.contractSha256) return [];
  return tools.available().filter(binding =>
    binding.role === "sensor" && binding.execution === "computational" &&
    binding.measurement?.contract === receipt.mapping &&
    binding.measurement.fingerprint === receipt.contractSha256 &&
    binding.id === receipt.tool.id && binding.package === receipt.tool.package);
}
function resolveContract(tools: ContractPort, receipt: Measurement): Resolved | undefined {
  const matches = candidates(tools, receipt);
  if (matches.length !== 1) return undefined;
  try { return { binding: matches[0]!, contract: tools.contract(matches[0]!) }; }
  catch { return undefined; }
}

function targetFile(projectDir: string, target: string) {
  if (isAbsolute(target) || target.includes("\\") || target.includes("\0"))
    return fail("INVALID_MEASUREMENT_TARGET");
  const root = realpathSync(projectDir), file = realpathSync(resolve(root, target));
  const local = relative(root, file).split(sep).join("/");
  if (!local || local !== target || local === ".." || local.startsWith("../") || !statSync(file).isFile())
    return fail("INVALID_MEASUREMENT_TARGET");
  return file;
}
function fileRevision(projectDir: string, target: string) {
  return createHash("sha256").update(readFileSync(targetFile(projectDir, target))).digest("hex");
}

export function createEvidenceDelivery(projectDir: string, tools: ContractPort & Pick<ProjectTools, "invoke">,
  readAssignment: (k: RunKey, expect: string) => Assignment, record: (o: unknown) => unknown) {
  function selectBinding(check:Check):ToolBinding {
    const matches=tools.available().filter(t=>t.role==="sensor"&&t.execution==="computational"&&t.measurement?.criterion===check.criterion&&
      (!check.measurementContract||bytes(measurementIdentity(t))===bytes(check.measurementContract)));
    if(matches.length!==1)return fail(matches.length?"AMBIGUOUS_MEASUREMENT_CONTRACT":"MEASUREMENT_TOOL_NOT_AVAILABLE");
    return matches[0]!;
  }
  async function capture(k: RunKey, expect: string, checkId: string, claim?: () => void): Promise<Measurement> {
    const a = readAssignment(k, expect);
    const check = a.checks.find(c => c.id === checkId) ?? fail("NO_EXPLICIT_MEASUREMENT_MAPPING");
    const file = targetFile(projectDir, a.target);
    const sourceBytes = readFileSync(file);
    const before = createHash("sha256").update(sourceBytes).digest("hex");
    if (before !== a.revision) return fail("MEASUREMENT_REVISION_MISMATCH");
    const binding = selectBinding(check), contract = tools.contract(binding);
    const payload = contract.input({ target: a.target, revision: a.revision, source: sourceBytes.toString("utf8") });
    claim?.();
    const response = await tools.invoke(binding, payload);
    let after: string | null;
    try { after = fileRevision(projectDir, a.target); } catch { after = null; }
    const tool = response.tool;
    if (tool.id !== binding.id || tool.package !== binding.package || tool.version !== binding.version ||
        tool.revision !== binding.revision || tool.role !== binding.role || tool.execution !== binding.execution)
      return fail("MEASUREMENT_TOOL_MISMATCH");
    return decodeMeasurement({
      assignmentSha256: digest(a), checkId, target: a.target, revision: a.revision,
      mapping: contract.contract, contractSha256: contract.fingerprint,
      tool, before, after, response: S.decodeUnknownSync(S.Json)(response.result),
    });
  }
  function deliver(k: RunKey, expect: string, input: { measurements: readonly unknown[]; manual: readonly unknown[] }) {
    const a = readAssignment(k, expect);
    const measured = input.measurements.map(x => {
      const receipt = decodeMeasurement(x);
      const matches = candidates(tools, receipt);
      if (matches.length !== 1) return fail("UNKNOWN_MEASUREMENT_CONTRACT");
      return mappedObservation(a, receipt, tools.contract(matches[0]!));
    });
    // Manual observations remain the agent's interpretation; keys and digest come from the frozen assignment.
    const manual = input.manual.map(x => {
      if (!object(x) || "measurement" in x) return fail("INVALID_MANUAL_OBSERVATION");
      if ("id" in x) return x;
      if (a.checks.length !== 1) return fail("AMBIGUOUS_MANUAL_CHECK");
      return { ...x, id: a.checks[0]!.id };
    });
    return record({ schemaVersion: 2, arcId: a.arcId, loopId: a.loopId, turnId: a.turnId, runId: a.runId,
      assignmentSha256: digest(a), checks: [...measured, ...manual] });
  }
  // Recompute stored measurement observations through the currently active,
  // identity-matching contract; a missing old contract is explicitly unavailable.
  function verify(a: Assignment, o: Observations): MeasurementVerification {
    const unavailable: string[] = [];
    for (const check of o.checks) {
      if (!("measurement" in check) || check.measurement === undefined) continue;
      const selected=a.checks.find(c=>c.id===check.id)?.measurementContract;
      if(selected&&!matchesMeasurementSelection(selected,check.measurement))return fail("NO_EXPLICIT_MEASUREMENT_MAPPING");
      const resolved = resolveContract(tools, check.measurement);
      if (!resolved) { unavailable.push(check.id); continue; }
      if (bytes(check) !== bytes(mappedObservation(a, check.measurement, resolved.contract)))
        return fail("MEASUREMENT_OBSERVATION_MISMATCH");
    }
    return unavailable.length ? { state: "CONTRACT_UNAVAILABLE", checks: unavailable } : { state: "VERIFIED" };
  }
  return { capture, deliver, verify, assertAvailable:(check:Check)=>{selectBinding(check);}, revision: (target: string) => fileRevision(projectDir, target) };
}
