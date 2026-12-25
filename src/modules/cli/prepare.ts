import { Cli, z } from "incur";
import {operation} from "./operation.ts";
import type { createPrepare } from "../prepare/index.ts";

export function createPrepareCommand(prepare: ReturnType<typeof createPrepare>) {
  return Cli.create("prepare",{
    description:"Read project direction, milestone, lessons, work orientation and tool availability. Ask for help by role or literal purpose; use --all-tools for the complete catalog. No task guessed, no handlers executed, no records written.",
    options:z.object({
      query:z.string().optional().describe("Literal search of available descriptions, arcs and lessons; no semantic ranking."),
      toolRole:z.enum(["guide","sensor","gate"]).optional().describe("Choose a kind of help for the current decision. Filter current metadata; no handler executes."),
      allTools:z.boolean().optional().describe("Reveal the complete available tool catalog separately from ordinary orientation."),
      isc:z.string().optional().describe("Exact VISION ISC, including declared arc contributions, not inferred work."),
      limit:z.number().int().min(1).max(100).optional().describe("Maximum items per section; default 12."),
      offset:z.number().int().min(0).optional().describe("Page offset; repeat with same filters to read remaining items."),
    }),
    run:({options})=>operation(()=>prepare(options)),
  });
}
