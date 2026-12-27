import { Cli, z } from "incur";
import {operation} from "./operation.ts";
import {lessonMoments} from "../records/index.ts";
import type { createPrepare } from "../prepare/index.ts";

export function createPrepareCommand(prepare: ReturnType<typeof createPrepare>) {
  return Cli.create("prepare",{
    description:"Read project direction, milestone, lessons, work orientation and tool availability. The lesson section is the complete compact index of headings and conditions (no page cutoff); open one with memory show. An explicit --moment also lists active project tools that declared that moment. Ask for tools by role or literal purpose; use --all-tools for the complete catalog. No task guessed, no handlers executed, no records written.",
    options:z.object({
      query:z.string().optional().describe("Literal search of available descriptions, arcs and lessons; no semantic ranking."),
      moment:z.enum(lessonMoments).optional().describe("Decision moment: narrow lessons to those marked for it plus older unmarked lessons, and list active project tools that declared this moment."),
      toolRole:z.enum(["guide","sensor","gate"]).optional().describe("Choose a kind of help for the current decision. Filter current metadata; no handler executes."),
      allTools:z.boolean().optional().describe("Reveal the complete available tool catalog separately from ordinary orientation."),
      isc:z.string().optional().describe("Exact VISION ISC, including declared arc contributions, not inferred work."),
      limit:z.number().int().min(1).max(100).optional().describe("Maximum items for paged sections (criteria, arcs, contributions, tools); default 12. The lesson index is complete and not cut off by this page."),
      offset:z.number().int().min(0).optional().describe("Page offset for paged sections; repeat with same filters to read remaining items."),
    }),
    run:({options})=>operation(()=>prepare(options)),
  });
}
