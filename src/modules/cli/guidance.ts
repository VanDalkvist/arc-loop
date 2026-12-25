import type { ToolBinding } from "../project-tools/index.ts";

export type SuggestedAction = {
  command: string;
  args?: Record<string, unknown>;
  options?: Record<string, unknown>;
  description?: string;
};

// The agent chooses what is worth measuring. Carry the selected declaration
// through the transport without asking it to retype a known contract.
export function selectedMeasurement(available: () => readonly ToolBinding[], sensor: string) {
  const bindings = available();
  const selected = bindings.find(t => t.id === sensor && t.role === "sensor" &&
    t.execution === "computational" && t.measurement);
  if (!selected?.measurement) throw Error("MEASUREMENT_TOOL_NOT_AVAILABLE: refresh discovery and select an active computational measurement");
  const criterion = selected.measurement.criterion;
  if (bindings.filter(t => t.role === "sensor" && t.execution === "computational" &&
    t.measurement?.criterion === criterion).length !== 1)
    throw Error("AMBIGUOUS_MEASUREMENT_CONTRACT: the current measurement path requires one declared condition");
  const {id,package:pkg,version,revision}=selected;
  return { binding: selected, criterion, expectation:{id,package:pkg,version,revision,criterion} };
}

// A manual or historical plan may already declare the same single condition.
// This is an optional hint, not a prerequisite for planning if discovery fails.
export function matchingSensor(checks: readonly {criterion:string}[], available:()=>readonly ToolBinding[]) {
  if(checks.length!==1)return undefined;
  try{
    const candidates=available().filter(t=>t.role==="sensor"&&t.execution==="computational"&&t.measurement?.criterion===checks[0]!.criterion);
    return candidates.length===1?candidates[0]!.id:undefined;
  }catch{return undefined;}
}

// Incur formats CTA options as text; quote arbitrary domain strings.
const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
export function nextAfterPlan(arc: string, question: string, hypothesis: string, sensor?: string): SuggestedAction[] {
  const focus = { question: quote(question), hypothesis: quote(hypothesis) };
  return [
    ...(sensor ? [{
      command: "arc check", args: { arc }, options: { target: true, sensor, ...focus },
      description: "If this selected measurement can distinguish the prediction, measure the project-relative file. The contract is already in the plan.",
    }] : [{
      command: "prepare", options: { "tool-role": "sensor" },
      description: "If a sensor could obtain the missing fact, discover candidates by purpose; otherwise use a relevant primary source.",
    }]),
    { command: "arc assign", args: { arc }, options: { target: true, revision: true, ...focus },
      description: "Alternative if the fact requires external work or a different method; assign the subject before handing it off." },
  ];
}

export function nextAfterReceipt(arc: string): SuggestedAction[] {
  return [{ command: "arc show", args: { arc },
    description: "Read this promise, the actual facts and remaining gaps before judging sufficiency." }];
}
