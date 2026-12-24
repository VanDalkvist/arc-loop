import { Cli, z } from "incur";
import { Schema } from "effect";
import {operation} from "./operation.ts";
import { payloadOptions } from "./index.ts";
import { parse, type Arc } from "../records/index.ts";
import { changeSchema } from "../vision/change.ts";
import type { createVision } from "../vision/index.ts";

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
export function createVisionCommands(vision: ReturnType<typeof createVision>,readArc:(arcId:string)=>Arc) {
  return Cli.create("vision", { description: "Versioned project ISA; exact historical versions remain available." })
    .command("show", {
      description: "Read the current ISA or a pinned version, its digest, and derived progress.",
      args: z.object({ version: z.string().optional().describe("Version ID; omit to read the latest.") }),
      run: ({ args }) => operation(() => vision.show(args.version)),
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
      description:"Compare an arc's pinned ISA criteria with their current state, without changing its original promise.",
      args:z.object({arc:z.string()}),
      run:({args})=>operation(()=>vision.compareArc(readArc(args.arc))),
    });
}
