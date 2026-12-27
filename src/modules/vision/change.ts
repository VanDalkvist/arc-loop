import { Schema as S } from "effect";
import { fail } from "../failure/index.ts";
import type { Vision } from "./index.ts";
import { bytes } from "../records/index.ts";

const text = S.String.check(S.isPattern(/\S/u));
const id = S.String.check(S.isPattern(/^ISC-[1-9][0-9]*$/u));
const probe = S.Struct({type:text,check:text,threshold:text,tool:text});
const criterion = S.Struct({id,criterion:text,probe});
const milestone = S.Struct({name:text,criteria:S.Array(id).check(S.isMinLength(1),S.isUnique()),context:text});
const source = S.Struct({kind:S.Literal("criterionReview"),reviewId:S.String.check(S.isPattern(/^review-[0-9]{6}$/u)),
  arcId:S.String.check(S.isPattern(/^arc-[0-9]{6}$/u)),decisionId:S.String.check(S.isPattern(/^decision-[0-9]{6}$/u))});
const operation = S.Union([
  S.Struct({kind:S.Literal("revise"),idealState:S.Struct({l1:text,l2:text,l3:text})}),
  S.Struct({kind:S.Literal("add"),criterion}),
  S.Struct({kind:S.Literal("confirm"),id,verification:text,source:S.optionalKey(source)}),
  S.Struct({kind:S.Literal("archive"),id,milestone:S.optionalKey(milestone)}),
  S.Struct({kind:S.Literal("replace"),id,criterion,milestone:S.optionalKey(milestone)}),
  S.Struct({kind:S.Literal("revoke"),id}),
]);
export const changeSchema = S.Struct({
  base:S.Struct({version:S.String.check(S.isPattern(/^vision-[0-9]{6}$/u)),sha256:S.String.check(S.isPattern(/^[a-f0-9]{64}$/u))}),
  reason:text, operation,
});
export const decodeChange = S.decodeUnknownSync(changeSchema,{onExcessProperty:"error"});
type Change = typeof changeSchema.Type;
const same = (a:unknown,b:unknown) => bytes(a)===bytes(b);
export function applyChange(source:Vision, change:Change):Vision {
  const op=change.operation;
  const criteria=[...source.criteria];
  const find=(id:string)=>criteria.findIndex(c=>c.id===id&&!c.archive);
  const existing=(id:string)=>{const index=find(id);if(index<0)fail("UNKNOWN_ACTIVE_VISION_ISC", "UNKNOWN_ACTIVE_VISION_ISC:"+id);return index};
  const add=(c:typeof criterion.Type)=>{
    if(criteria.some(old=>old.id===c.id))fail("DUPLICATE_VISION_CRITERION");
    criteria.push(c);
  };
  let idealState=source.idealState, milestone=source.milestone;
  let label:string=op.kind;
  switch(op.kind){
    case "revise": idealState=op.idealState; break;
    case "add":add(op.criterion);label+=" "+op.criterion.id;break;
    case "confirm": {const i=existing(op.id);const {verification:old,verificationSource:oldSource,...rest}=criteria[i];
      criteria[i]={...rest,verification:op.verification,...(op.source?{verificationSource:op.source}:{})};label+=" "+op.id;break;}
    case "revoke": {const i=existing(op.id);const {verification,verificationSource,...rest}=criteria[i];if(verification===undefined)fail("VISION_ISC_NOT_CONFIRMED");criteria[i]=rest;label+=" "+op.id;break;}
    case "archive":
    case "replace": {
      const i=existing(op.id); criteria[i]={...criteria[i],archive:{reason:op.kind==="replace"?change.reason+"; replacement: "+op.criterion.id:change.reason}};
      label+=" "+op.id;
      if(op.kind==="replace"){add(op.criterion);label+=" -> "+op.criterion.id;}
      if(op.milestone)milestone=op.milestone;
      break;
    }
  }
  if(same(criteria,source.criteria)&&same(idealState,source.idealState)&&same(milestone,source.milestone))fail("NO_VISION_CHANGE");
  return {...source,version:"vision-"+String(Number(source.version.slice(7))+1).padStart(6,"0"),
    previous:change.base,idealState,criteria,milestone,decisions:[...source.decisions,label+": "+change.reason]};
}
