import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { Schema as S } from "effect";
import { digest, bytes, type Assignment, type Observation, type Observations, type RunKey } from "../records/index.ts";
import type { ProjectTools } from "../project-tools/index.ts";
import { decodeMeasurement, type Measurement } from "./schema.ts";

export const effectCriterion = "Effect diagnostics report no errors for the assigned file.";
const mapping = "effect-file-no-errors" as const;
// Reviewed v0.24.1 distribution change removed an unused peer dependency.
// 0.1.0 and 0.1.1 have identical entry.mjs and tools.json, and the same
// diagnostic response contract. Do not infer this from future SemVer alone.
const supportedEffectVersion = (version: string) => version === "0.1.0" || version === "0.1.1";

const sourceScope = "configured-effect-diagnostics-for-one-file";
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const fail = (why: string): never => { throw Error(why); };

function checkFor(a: Assignment, id: string) {
  const match = a.checks.find(c => c.id === id);
  if (!match || match.criterion !== effectCriterion) return fail("NO_EXPLICIT_MEASUREMENT_MAPPING");
  return match;
}

// The mapped criterion is deliberately narrow; a report never decides arbitrary product meaning.
export function mappedObservation(a: Assignment, input: unknown): Observation {
  const receipt = decodeMeasurement(input);
  if (receipt.mapping !== mapping || receipt.tool.id !== "effect-file-diagnostics" ||
      receipt.tool.package !== "@arc-loop/effect-quality" || !supportedEffectVersion(receipt.tool.version))
    return fail("UNKNOWN_MEASUREMENT_MAPPING");
  const c = checkFor(a, receipt.checkId);
  if (receipt.assignmentSha256 !== digest(a) || receipt.target !== a.target ||
      receipt.revision !== a.revision || receipt.before !== a.revision)
    return fail("MEASUREMENT_ASSIGNMENT_MISMATCH");
  const report: unknown = receipt.response;
  const witness = "measurement sha256:" + digest(receipt);
  const make = (outcome: "PASS"|"FAIL"|"INCONCLUSIVE", observed: string): Observation =>
    ({ id: c.id, outcome, evidence: witness, observed, measurement: receipt });
  if (receipt.after !== receipt.before)
    return make("INCONCLUSIVE", "Assigned file revision changed or could not be read after measurement.");
  if (!object(report) || report.status !== "observed" || report.scope !== sourceScope || report.file !== a.target)
    return make("INCONCLUSIVE", "No confirmed observation for the assigned file.");
  const s = report.summary, d = report.diagnostics;
  if (!object(s) || s.filesChecked !== 1 || s.totalFiles !== 1 ||
      !count(s.errors) || !count(s.warnings) || !count(s.messages) || !Array.isArray(d) ||
      !object(report.versions) || !["effect","typescript","@effect/language-service"].every(k => typeof report.versions === "object" && report.versions !== null && typeof (report.versions as Record<string,unknown>)[k] === "string") ||
      d.some(x => !object(x) || x.file !== a.target || !["error","warning","message"].includes(String(x.severity))) ||
      d.length !== s.errors + s.warnings + s.messages ||
      d.filter(x => x.severity === "error").length !== s.errors ||
      d.filter(x => x.severity === "warning").length !== s.warnings ||
      d.filter(x => x.severity === "message").length !== s.messages ||
      report.exitCode !== (s.errors > 0 ? 1 : 0))
    return make("INCONCLUSIVE", "Coverage, provider versions or diagnostic counts are not confirmed.");
  return make(s.errors === 0 ? "PASS" : "FAIL", `Effect checked 1/1 assigned files; ${s.errors} errors.`);
}

// Independent reading recomputes the narrow mapping, without executing the original tool.
export function verifyMeasuredObservations(a: Assignment, o: Observations) {
  for (const check of o.checks) {
    if ("measurement" in check && check.measurement !== undefined &&
        bytes(check) !== bytes(mappedObservation(a, check.measurement)))
      fail("MEASUREMENT_OBSERVATION_MISMATCH");
  }
}

function fileRevision(projectDir: string, target: string) {
  if (isAbsolute(target) || target.includes("\\") || target.includes("\0"))
    return fail("INVALID_MEASUREMENT_TARGET");
  const root = realpathSync(projectDir), file = realpathSync(resolve(root,target));
  const local = relative(root,file).split(sep).join("/");
  if (!local || local !== target || local === ".." || local.startsWith("../") || !statSync(file).isFile())
    return fail("INVALID_MEASUREMENT_TARGET");
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

type Port = Pick<ProjectTools,"available"|"invoke">;
export function createEvidenceDelivery(projectDir: string, tools: Port, readAssignment: (k: RunKey, expect: string)=>Assignment, record: (o: unknown)=>unknown) {
  async function capture(k: RunKey, expect: string, checkId: string, claim?:()=>void): Promise<Measurement> {
    const a = readAssignment(k, expect);
    checkFor(a, checkId);
    const before = fileRevision(projectDir,a.target);
    if (before !== a.revision) return fail("MEASUREMENT_REVISION_MISMATCH");
    const matches = tools.available().filter(t=>t.id === "effect-file-diagnostics" && t.package === "@arc-loop/effect-quality" &&
      supportedEffectVersion(t.version) && t.role === "sensor" && t.execution === "computational");
    if (matches.length !== 1) return fail("MEASUREMENT_TOOL_NOT_AVAILABLE");
    const binding = matches[0]!;
    claim?.();
    const response = await tools.invoke(binding,{file:a.target});
    let after: string|null;
    try { after = fileRevision(projectDir,a.target); } catch { after = null; }
    const tool = response.tool;
    if (tool.id !== binding.id || tool.package !== binding.package || tool.version !== binding.version ||
        tool.revision !== binding.revision || tool.role !== binding.role || tool.execution !== binding.execution)
      return fail("MEASUREMENT_TOOL_MISMATCH");
    return decodeMeasurement({assignmentSha256:digest(a),checkId,target:a.target,revision:a.revision,
      mapping,tool,before,after,response:S.decodeUnknownSync(S.Json)(response.result)});
  }
  function deliver(k: RunKey, expect: string, input: { measurements: readonly unknown[]; manual: readonly unknown[] }) {
    const a = readAssignment(k,expect);
    const measured = input.measurements.map(x=>mappedObservation(a,x));
    // Manual observations remain the agent's interpretation; keys and digest come from the frozen assignment.
    const manual = input.manual.map(x => {
      if (!object(x) || "measurement" in x) return fail("INVALID_MANUAL_OBSERVATION");
      if ("id" in x) return x;
      if (a.checks.length !== 1) return fail("AMBIGUOUS_MANUAL_CHECK");
      return {...x,id:a.checks[0]!.id};
    });
    return record({schemaVersion:2,arcId:a.arcId,loopId:a.loopId,turnId:a.turnId,runId:a.runId,
      assignmentSha256:digest(a),checks:[...measured,...manual]});
  }
  return {capture,deliver,revision:(target:string)=>fileRevision(projectDir,target)};
}
