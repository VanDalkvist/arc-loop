import { Cli, z } from "incur";
import {operation} from "./operation.ts";
import type { createPrepare } from "../prepare/index.ts";

export function createPrepareCommand(prepare: ReturnType<typeof createPrepare>) {
  return Cli.create("prepare",{
    description:"Read current project direction, milestone, active lessons, existing work orientation and currently available tool cards before choosing work. Optional literal query or exact ISC; no task guessed, no handlers executed, no records written.",
    options:z.object({
      query:z.string().optional().describe("Literal search of available descriptions, arcs and lessons; no semantic ranking."),
      isc:z.string().optional().describe("Exact VISION ISC, including declared arc contributions, not inferred work."),
      limit:z.number().int().min(1).max(100).optional().describe("Maximum items per section; default 12."),
      offset:z.number().int().min(0).optional().describe("Page offset; repeat with same filters to read remaining items."),
    }),
    run:({options})=>operation(()=>prepare(options)),
  });
}
