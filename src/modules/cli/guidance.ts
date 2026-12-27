import type {ToolBinding} from "../project-tools/index.ts";
import {measurementIdentity,measurementAddress,type Plan} from "../records/index.ts";
import { fail } from "../failure/index.ts";

export type SuggestedAction = {
  command: string;
  args?: Record<string, unknown>;
  options?: Record<string, unknown>;
  description?: string;
};

// The agent chooses a sensor card. Its existing contract address is passed as
// one supplied argument, rather than asking it to reconstruct the declaration.
export function selectedMeasurement(available: () => readonly ToolBinding[], address: string) {
  for(const binding of available()){
    const selection=measurementIdentity(binding);
    if(selection&&measurementAddress(selection)===address)
      return {selection,criterion:binding.measurement!.criterion};
  }
  fail("MEASUREMENT_TOOL_NOT_AVAILABLE", "MEASUREMENT_TOOL_NOT_AVAILABLE: refresh discovery and select an active measurement card by its offered address");
}

// Experience help appears before the next choice without applying anything:
// the agent opens a heading/condition and decides whether the lesson transfers.
export function momentGuidance(
  moment: "planning" | "tool-choice" | "deviation" | "handover" | "assessment", why: string,
): SuggestedAction {
  return {command:"prepare",options:{moment},
    description:`${why} Read headings and conditions marked "${moment}" plus older lessons without moments, and active project tools declared for this moment; no lesson is applied and no work starts.`};
}

export function nextAfterPlan(plan:Plan,available:()=>readonly ToolBinding[]):SuggestedAction[] {
  const arc=plan.arcId,address=[arc,plan.loopId,plan.turnId].join("/");
  const ref=plan.checks.length===1?plan.checks[0]!.measurementContract:undefined;
  const discover={command:"prepare",options:{"tool-role":"sensor"},description:"Discover current candidates by purpose if another measurement is needed."};
  // A selected sensor leads to measuring with that tool; an ordinary plan leads
  // to handing the subject to another participant. Name the upcoming choice only.
  const toolChoice=momentGuidance("tool-choice","Before measuring with the selected sensor, read applicable experience.");
  const handover=momentGuidance("handover","Before handing work to another participant, read applicable experience.");
  if(ref){
    try{
      const current=selectedMeasurement(available,measurementAddress(ref));
      if(current.criterion===plan.checks[0]!.criterion)return [{
        command:"arc check",args:{arc},options:{plan:address,target:true},
        description:"Measure the assigned file using the exact contract already selected in this plan. No additional sensor selection is needed.",
      },toolChoice];
    }catch{ /* A historical retry remains readable, even without the old contract. */ }
    return [{command:"arc show",args:{arc},description:"The selected measurement is not currently available; inspect the immutable plan. No measurement is suggested."},discover,toolChoice];
  }
  return [discover,{command:"arc assign",args:{arc},options:{plan:address,target:true,revision:true},
    description:"If the fact requires external work or another method, assign the subject to this exact plan before handing it off."},handover];
}

export function nextAfterReceipt(arc:string,status?:string):SuggestedAction[] {
  const deviation=status==="FAILED"||status==="INCOMPLETE";
  return [{command:"arc show",args:{arc},
    description:"Read this promise, the actual facts and remaining gaps before judging sufficiency."},
    momentGuidance(deviation?"deviation":"assessment",deviation
      ?"Before deciding what to change after this deviation, read applicable experience."
      :"Before deciding whether this result is sufficient, read applicable experience.")];
}
