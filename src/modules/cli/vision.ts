import { Cli, z } from "incur";
import { Schema } from "effect";
import {operation} from "./operation.ts";
import { payloadOptions } from "./index.ts";
import { parse } from "../records/index.ts";
import { changeSchema } from "../vision/change.ts";
import type { createVision } from "../vision/index.ts";
import type { createReviews } from "../review/index.ts";
import type { createProvenance } from "../provenance/index.ts";
import { fail } from "../failure/index.ts";

const doc=Schema.toJsonSchemaDocument(changeSchema,{onExcessProperty:"error"});
const shape=z.fromJSONSchema({...doc.schema,$defs:doc.definitions});
const changeCodec=z.codec(z.union([shape,z.string()]),shape,{
  decode:(value,ctx)=>{
    if(typeof value!=="string")return value;
    try{return parse(Buffer.from(value))}
    catch(error){ctx.issues.push({code:"custom",input:value,message:String(error)});return z.NEVER}
  },
  encode:value=>value,
});
const text=z.string().regex(/\S/);
const reviewShape=z.strictObject({
  schemaVersion:z.literal(1).optional(),
  decisionId:text.optional(),
  visionCriterionId:text,
  base:z.strictObject({version:text,sha256:text}),
  outcome:z.enum(["confirm","revoke","retain","open","authority"]),
  reason:text,
  verification:text.optional(),
  missing:text.optional(),
  continuation:text.optional(),
  question:text.optional(),
});
const reviewCodec=z.codec(z.union([reviewShape,z.string()]),reviewShape,{
  decode:(value,ctx)=>{
    if(typeof value!=="string")return value;
    try{return parse(Buffer.from(value)) as z.infer<typeof reviewShape>}
    catch(error){ctx.issues.push({code:"custom",input:value,message:String(error)});return z.NEVER}
  },
  encode:value=>value,
});
export function createVisionCommands(vision: ReturnType<typeof createVision>, reviews: ReturnType<typeof createReviews>, provenance: ReturnType<typeof createProvenance>) {
  return Cli.create("vision", { description: "Versioned project ISA; exact historical versions remain available." })
    .command("show", {
      description: "Read the current ISA or a pinned version, its digest, and derived progress. With --isc reconstruct one criterion's first edition, changes, declared contributions and explicit unknowns. With --decision resolve an addressed vision decision.",
      args: z.object({ version: z.string().optional().describe("Version ID; omit to read the latest.") }),
      options: z.object({
        isc: z.string().optional().describe("Exact VISION ISC for a provenance lineage across versions, declared arc contributions and explicit unknowns."),
        decision: z.string().optional().describe("Addressed decision version/decisions/index, e.g. vision-000009/decisions/20."),
      }),
      run: ({ args, options }) => operation(() => {
        if (args.version !== undefined && (options.isc !== undefined || options.decision !== undefined))
          fail("AMBIGUOUS_VISION_SHOW", "AMBIGUOUS_VISION_SHOW: select one of version, --isc or --decision");
        if (options.isc !== undefined && options.decision !== undefined)
          fail("AMBIGUOUS_VISION_SHOW", "AMBIGUOUS_VISION_SHOW: select one of version, --isc or --decision");
        if (options.isc !== undefined) return provenance.isc(options.isc);
        if (options.decision !== undefined) return vision.decision(options.decision);
        return vision.show(args.version);
      }),
    })
    .command("record", {
      description: "Authorized owner or delegate: record the first or next complete ISA version. Existing criteria and probes are immutable; archive with a reason and add a new ID.",
      options: payloadOptions("vision"),
      run: ({ options }) => operation(() => vision.record(options.payload)),
    })
    .command("change",{
      description:"Authorized owner or delegate: apply one explicit intention to an exact ISA parent: revise direction, add, confirm, archive, replace or revoke. A repeated intention returns its same revision.",
      options:z.object({payload:changeCodec}),
      run:({options})=>operation(()=>vision.change(options.payload)),
    })
    .command("compare",{
      description:"Compare an arc's pinned ISA criteria with their current state, without changing its original promise. Also shows per distinct linked project ISC the original/current revisions, probe, threshold, standing confirmation, exact cited observations or absence reason, and the latest reasoned conclusion or gap.",
      args:z.object({arc:z.string()}),
      run:({args})=>operation(()=>reviews.compareArc(args.arc)),
    })
    .command("review", {
      description: "The accepting agent records a reasoned conclusion for a linked project ISC after arc assessment. Ordinary owner-authorized Arc Loop work includes evidence-grounded confirm of a linked active current criterion after reached, unless project/task restrictions exclude it. No separate approval is needed for each such confirm. A local verdict cannot automatically confirm anything or grant authority. retain, open (missing and continuation) or authority (question) leaves ISA unchanged; use these when recording is permitted but ISA change is not. Read-only writes nothing. Revoke requires separate authority, as do changes of goals or scope.",
      args: z.object({ arc: z.string().describe("Arc whose latest assessment facts are reviewed, e.g. arc-000001") }),
      options: z.object({ payload: reviewCodec }),
      run: ({ args, options }) => operation(() => reviews.review(args.arc, options.payload)),
    });
}
